// Vite build of the Solid client; the dev server uses port 8081 like the container.
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';

export default defineConfig({
  plugins: [solid()],
  server: { port: 8081, strictPort: true },
});
