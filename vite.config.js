import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import { LEGAL_TABS } from './src/services/legalContent.js';
import {
  buildStaticLandingHtml,
  buildStaticLegalHtml,
  buildStaticEvidenceHtml,
} from './src/services/legalStaticHtml.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveFirebaseProxyTarget(mode) {
  const env = loadEnv(mode || 'development', __dirname, '');
  let projectId = (env.VITE_FIREBASE_PROJECT_ID || '').trim();
  if (!projectId) {
    try {
      const appletCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      if (fs.existsSync(appletCfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(appletCfgPath, 'utf8'));
        if (parsed?.projectId && parsed.projectId !== 'remixed-project-id') {
          projectId = String(parsed.projectId).trim();
        }
      }
    } catch {
      // Ignore missing or unreadable local config
    }
  }
  if (!projectId) return undefined;
  return {
    '/__/auth': {
      target: `https://${projectId}.firebaseapp.com`,
      changeOrigin: true,
      secure: true,
    },
  };
}

export default defineConfig(({ mode }) => {
  const authProxy = resolveFirebaseProxyTarget(mode);
  return {
    plugins: [
      vue(),
      tailwindcss(),
      // Copies src/assets into dist/ and generates standalone static HTML pages
      // for /, /privacy, /terms, /disclaimer, and /evidence so direct URLs return HTTP 200
      // with page-specific SEO tags and full readable content for crawlers & verifiers.
      {
        name: 'copy-unbundled-src-assets-and-legal-pages',
        apply: 'build',
        closeBundle(error) {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          const distIndexPath = path.resolve(distDir, 'index.html');
          if (fs.existsSync(distIndexPath)) {
            const baseHtml = fs.readFileSync(distIndexPath, 'utf8');
            for (const tab of LEGAL_TABS) {
              const targetDir = path.resolve(distDir, tab);
              fs.mkdirSync(targetDir, { recursive: true });
              fs.writeFileSync(
                path.resolve(targetDir, 'index.html'),
                buildStaticLegalHtml(baseHtml, tab),
                'utf8'
              );
            }

            const evidenceDir = path.resolve(distDir, 'evidence');
            fs.mkdirSync(evidenceDir, { recursive: true });
            fs.writeFileSync(
              path.resolve(evidenceDir, 'index.html'),
              buildStaticEvidenceHtml(baseHtml),
              'utf8'
            );

            fs.writeFileSync(distIndexPath, buildStaticLandingHtml(baseHtml), 'utf8');
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    server: {
      allowedHosts: true,
      cors: true,
      proxy: authProxy,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      allowedHosts: true,
      cors: true,
      proxy: authProxy,
    },
  };
});
