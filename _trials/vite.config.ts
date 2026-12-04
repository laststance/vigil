import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/**
 * Standalone harness for the Laststance radar pattern trials.
 *
 * There is no `../src` to alias into yet — this is a greenfield product, so the trials are
 * the only implementation. The winner gets promoted out of `_trials/` in Phase 8.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./', import.meta.url)) },
  },
  server: { host: '127.0.0.1', port: 4180 },
})
