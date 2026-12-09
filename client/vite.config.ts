// Vite and Vitest configuration: the default mode builds the web entry, `--mode mobile` the Android one.
// Two builds rather than one multi-page build: Capacitor needs a folder whose own index.html is the mobile page.
import { fileURLToPath } from 'node:url';
import solid from 'vite-plugin-solid';
import { defineConfig } from 'vitest/config';

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ mode }) => ({
  plugins: [solid()],
  root: mode === 'mobile' ? here('mobile') : here('.'),
  build: {
    outDir: mode === 'mobile' ? here('dist/mobile') : here('dist/web'),
    emptyOutDir: true,
  },
  test: {
    root: here('.'),
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: [here('test/setup.ts')],
  },
}));
