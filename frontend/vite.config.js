import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Two ways to run the same UI:
//   default mode  talks to the FastAPI backend (npm run dev from the repo root)
//   pages mode    searches entirely in the browser; this is what GitHub Pages serves
export default defineConfig(({ mode }) => {
  const pages = mode === 'pages'
  return {
    plugins: [react()],
    base: pages ? '/bible-verse-finder/' : '/',
    define: {
      __ENGINE__: JSON.stringify(pages ? 'browser' : 'api'),
    },
    worker: { format: 'es' },
    build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
    server: {
      port: 5173,
      proxy: pages
        ? undefined
        : {
            '/recommend': 'http://127.0.0.1:8000',
            '/traditions': 'http://127.0.0.1:8000',
            '/health': 'http://127.0.0.1:8000',
          },
    },
    preview: { port: 4173 },
  }
})
