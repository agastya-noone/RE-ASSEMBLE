import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {createHash} from 'node:crypto';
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
        },
      },
      {
        name: 'generate-versioned-pwa-cache',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }

          const distDir = path.resolve(import.meta.dirname, 'dist');
          const workerPath = path.resolve(distDir, 'service-worker.js');
          if (!fs.existsSync(workerPath)) {
            throw new Error('PWA service worker is missing from the production build.');
          }

          const allowedExtensions = new Set([
            '.html', '.js', '.css', '.webmanifest', '.png', '.svg', '.webp', '.jpg', '.jpeg',
            '.json', '.woff2', '.mp3', '.mp4', '.glb', '.gltf', '.bin', '.ktx2', '.basis',
            '.hdr', '.wasm',
          ]);
          const maxAssetBytes = 24 * 1024 * 1024;
          const maxCacheBytes = 64 * 1024 * 1024;
          const files: Array<{ relativePath: string; url: string; size: number; essential: boolean; priority: number }> = [];

          const collectFiles = (directory: string): void => {
            for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
              const absolutePath = path.resolve(directory, entry.name);
              if (entry.isDirectory()) {
                collectFiles(absolutePath);
                continue;
              }
              if (!entry.isFile()) continue;

              const relativePath = path.relative(distDir, absolutePath).split(path.sep).join('/');
              if (relativePath === 'service-worker.js' || relativePath.endsWith('.map')) continue;
              if (!allowedExtensions.has(path.extname(relativePath).toLowerCase())) continue;

              const isBrandingIcon =
                /^assets\/icons\/icon-(?:192|512|maskable-512)\.png$/i.test(relativePath);
              const isStartupSplash = /^assets\/branding\/splash-screen\.png$/i.test(relativePath);
              const isEssential =
                /(^|\/)index\.html$/i.test(relativePath)
                || /\.(html|js|css|webmanifest)$/i.test(relativePath)
                || isBrandingIcon
                || isStartupSplash;
              const priority = /\.(html|js|css|webmanifest)$/i.test(relativePath)
                ? 0
                : isBrandingIcon
                  ? 1
                  : isStartupSplash
                    ? 2
                    : /\.(mp3|mp4)$/i.test(relativePath)
                      ? 3
                      : 4;
              files.push({
                relativePath,
                url: `/${relativePath}`,
                size: fs.statSync(absolutePath).size,
                essential: isEssential,
                priority,
              });
            }
          };

          collectFiles(distDir);
          files.sort((a, b) => a.priority - b.priority || a.relativePath.localeCompare(b.relativePath));

          const selected: typeof files = [];
          let selectedBytes = 0;
          for (const file of files) {
            if (file.essential && file.size > maxAssetBytes) {
              throw new Error(`Essential PWA asset exceeds the per-file offline budget: ${file.url}`);
            }
            if (file.essential && selectedBytes + file.size > maxCacheBytes) {
              throw new Error('Essential PWA assets exceed the offline cache budget.');
            }
            if (file.size > maxAssetBytes || selectedBytes + file.size > maxCacheBytes) {
              console.warn(`[RE:ASSEMBLE] Asset excluded from offline precache (${file.size} bytes): ${file.url}`);
              continue;
            }
            selected.push(file);
            selectedBytes += file.size;
          }

          const essentialUrls = selected.filter((file) => file.essential).map((file) => file.url);
          const optionalUrls = selected.filter((file) => !file.essential).map((file) => file.url);
          if (!essentialUrls.includes('/index.html')) {
            throw new Error('PWA precache could not include the application shell.');
          }

          const hash = createHash('sha256');
          hash.update(fs.readFileSync(workerPath));
          for (const file of selected) {
            hash.update(file.relativePath);
            hash.update(fs.readFileSync(path.resolve(distDir, file.relativePath)));
          }
          const cacheVersion = hash.digest('hex').slice(0, 16);
          const worker = fs.readFileSync(workerPath, 'utf8')
            .replace('__CACHE_VERSION__', cacheVersion)
            .replace('__ESSENTIAL_URLS__', JSON.stringify([...new Set(['/','/index.html', ...essentialUrls])]))
            .replace('__OPTIONAL_URLS__', JSON.stringify(optionalUrls));
          if (worker.includes('__CACHE_VERSION__')
            || worker.includes('__ESSENTIAL_URLS__')
            || worker.includes('__OPTIONAL_URLS__')) {
            throw new Error('PWA service worker placeholders were not fully replaced.');
          }
          fs.writeFileSync(workerPath, worker);
          console.info(
            `[RE:ASSEMBLE] PWA precache generated (${selected.length} files, ${(selectedBytes / 1024 / 1024).toFixed(1)} MiB).`,
          );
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
