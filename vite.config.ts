import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { stampServiceWorker } from './scripts/serviceWorkerStamp.ts';

/** Gives the built service worker its build's name and file list. */
function serviceWorker(): Plugin {
  let out = 'dist';
  return {
    name: 'service-worker-stamp',
    apply: 'build',
    configResolved: (config) => void (out = resolve(config.root, config.build.outDir)),
    closeBundle: () => stampServiceWorker(out),
  };
}

// GitHub Pages serves this repo at /last-light/. Override with VITE_BASE (e.g. "/" for a custom domain).
export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const base =
    command === 'build' || isPreview
      ? (process.env.VITE_BASE ?? env.VITE_BASE ?? '/last-light/')
      : '/';
  return {
    base,
    plugins: [serviceWorker()],
    build: {
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        input: {
          main: fileURLToPath(new URL('./index.html', import.meta.url)),
          showcase: fileURLToPath(new URL('./showcase.html', import.meta.url)),
        },
      },
    },
  };
});
