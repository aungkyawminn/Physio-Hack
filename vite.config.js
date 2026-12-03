import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { LEGAL_TABS } from './src/services/legalContent.js';
import { buildStaticLegalHtml, buildStaticEvidenceHtml } from './src/services/legalStaticHtml.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(() => {
  return {
    plugins: [
      vue(),
      tailwindcss(),
      // Copies src/assets into dist/ and generates standalone static HTML pages
      // for /privacy, /terms, /disclaimer, and /evidence so direct URLs return HTTP 200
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
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      allowedHosts: true,
      cors: true,
    },
  };
});
