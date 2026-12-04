/**
 * Physio Hack — Production Cloud Run Server & Firebase Custom Auth Domain Proxy
 *
 * Serves the built Vite `dist/` bundle AND reverse-proxies `/__/auth/*` + `/__/firebase/init.json`
 * to `<projectId>.firebaseapp.com` so Google SSO on `physiohack.com` displays
 * "to continue to physiohack.com" instead of `gen-lang-client-*.firebaseapp.com`.
 */
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PHYSIO_HACK_CUSTOM_AUTH_DOMAIN,
  isFirebaseAuthProxyPath,
  resolveFirebaseRuntimeConfig,
} from './src/services/firebaseAuthConfig.js';
import { localizeStaticHtmlForRequest } from './src/services/legalStaticHtml.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.wasm': 'application/wasm',
});

function loadAppletJson() {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    }
  } catch {
    // Ignore unreadable local config
  }
  return null;
}

const runtimeFirebaseConfig = resolveFirebaseRuntimeConfig({
  env: process.env,
  applet: loadAppletJson(),
});

function handleFirebaseInitJson(res) {
  if (!runtimeFirebaseConfig) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Firebase config unavailable' }));
    return;
  }
  const publicInitPayload = {
    apiKey: runtimeFirebaseConfig.apiKey,
    authDomain: runtimeFirebaseConfig.authDomain || PHYSIO_HACK_CUSTOM_AUTH_DOMAIN,
    projectId: runtimeFirebaseConfig.projectId,
    storageBucket: runtimeFirebaseConfig.storageBucket,
    messagingSenderId: runtimeFirebaseConfig.messagingSenderId,
    appId: runtimeFirebaseConfig.appId,
    ...(runtimeFirebaseConfig.measurementId
      ? { measurementId: runtimeFirebaseConfig.measurementId }
      : {}),
  };
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
  });
  res.end(JSON.stringify(publicInitPayload));
}

function proxyFirebaseAuth(req, res, rawUrlPath) {
  const projectId = runtimeFirebaseConfig?.projectId;
  if (!projectId) {
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Firebase projectId is not configured.');
    return;
  }

  const upstreamHost = `${projectId}.firebaseapp.com`;
  const upstreamReq = https.request(
    {
      hostname: upstreamHost,
      port: 443,
      path: rawUrlPath,
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: {
        host: upstreamHost,
        accept: req.headers.accept || '*/*',
        'accept-encoding': 'identity',
        'accept-language': req.headers['accept-language'] || 'en-US,en;q=0.9',
        'user-agent': req.headers['user-agent'] || 'PhysioHack-AuthProxy/1.0',
      },
    },
    (upstreamRes) => {
      const outHeaders = {};
      const passthroughHeaders = [
        'content-type',
        'cache-control',
        'location',
        'set-cookie',
        'content-length',
        'etag',
        'last-modified',
      ];
      for (const h of passthroughHeaders) {
        if (upstreamRes.headers[h] !== undefined) {
          outHeaders[h] = upstreamRes.headers[h];
        }
      }
      res.writeHead(upstreamRes.statusCode || 200, outHeaders);
      upstreamRes.pipe(res);
    }
  );

  upstreamReq.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Failed to reach upstream Firebase Auth handler.');
  });

  upstreamReq.end();
}

function resolveStaticFile(pathname) {
  let decoded = '/';
  try {
    decoded = decodeURIComponent(pathname || '/');
  } catch {
    return null;
  }

  const sanitizedRelative = decoded.replace(/^\/+/, '');
  const candidate = path.resolve(distDir, sanitizedRelative);
  if (candidate !== distDir && !candidate.startsWith(`${distDir}${path.sep}`)) {
    return null;
  }

  if (fs.existsSync(candidate)) {
    const stat = fs.statSync(candidate);
    if (stat.isFile()) {
      return candidate;
    }
    if (stat.isDirectory()) {
      const nestedIndex = path.join(candidate, 'index.html');
      if (fs.existsSync(nestedIndex) && fs.statSync(nestedIndex).isFile()) {
        return nestedIndex;
      }
    }
  }

  // Clean URL support (e.g. /privacy -> dist/privacy/index.html)
  const cleanHtml = path.join(candidate, 'index.html');
  if (
    cleanHtml.startsWith(`${distDir}${path.sep}`) &&
    fs.existsSync(cleanHtml) &&
    fs.statSync(cleanHtml).isFile()
  ) {
    return cleanHtml;
  }

  // If requesting a missing asset extension (e.g. .js, .css, .png), return 404 instead of SPA HTML
  if (path.extname(candidate)) {
    return null;
  }

  const rootIndex = path.join(distDir, 'index.html');
  return fs.existsSync(rootIndex) ? rootIndex : null;
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url || '/';
  const [rawPathname, rawQuery = ''] = rawUrl.split('?');
  const pathname = rawPathname || '/';

  if (pathname === '/__/firebase/init.json') {
    handleFirebaseInitJson(res);
    return;
  }

  if (isFirebaseAuthProxyPath(pathname)) {
    proxyFirebaseAuth(req, res, rawUrl);
    return;
  }

  const filePath = resolveStaticFile(pathname);
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isHtml = ext === '.html';
  const cacheControl = isHtml
    ? 'no-cache, no-store, must-revalidate'
    : filePath.includes(`${path.sep}assets${path.sep}`)
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=3600';

  if (isHtml && rawQuery) {
    const queryLang = (new URLSearchParams(rawQuery).get('lang') || '').trim().toLowerCase();
    if (queryLang === 'my' || queryLang === 'mm') {
      try {
        const rawHtml = fs.readFileSync(filePath, 'utf8');
        const localizedHtml = localizeStaticHtmlForRequest(rawHtml, {
          pathname,
          locale: 'my',
        });
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': cacheControl,
          Vary: 'Accept-Language',
        });
        res.end(req.method === 'HEAD' ? undefined : localizedHtml);
        return;
      } catch {
        // Fall through to normal file stream if reading fails
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  });
  stream.pipe(res);
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, '0.0.0.0', () => {
  console.log(`Physio Hack server listening on http://0.0.0.0:${port}`);
});
