import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

// GitHub Pages serves this repo at /last-light/. Override with VITE_BASE (e.g. "/" for a custom domain).
export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const base =
    command === 'build' || isPreview
      ? (process.env.VITE_BASE ?? env.VITE_BASE ?? '/last-light/')
      : '/';
  return {
    base,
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
