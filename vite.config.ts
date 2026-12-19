import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const pdfjsDist = path.resolve(import.meta.dirname, 'node_modules/pdfjs-dist');
          const outPdfjs = path.resolve(distDir, 'pdfjs');
          if (fs.existsSync(distDir) && fs.existsSync(pdfjsDist)) {
            fs.mkdirSync(outPdfjs, {recursive: true});
            const workerSrc = path.join(pdfjsDist, 'legacy/build/pdf.worker.min.mjs');
            if (fs.existsSync(workerSrc)) {
              fs.copyFileSync(workerSrc, path.join(outPdfjs, 'pdf.worker.min.mjs'));
            }
            for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
              const from = path.join(pdfjsDist, dir);
              if (fs.existsSync(from)) {
                fs.cpSync(from, path.join(outPdfjs, dir), {recursive: true, force: true});
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
