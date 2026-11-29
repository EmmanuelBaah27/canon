import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { labApi } from './vite/lab-api.ts'
import { visualCheckpoint } from './vite/visual-checkpoint.ts'

export default defineConfig({
  plugins: [visualCheckpoint(), react(), tailwindcss(), labApi(import.meta.dirname)],
  resolve: {
    alias: { '@': resolve(import.meta.dirname, 'src') },
    dedupe: ['react', 'react-dom'],
  },
  server: { port: 5420 },
  build: {
    rollupOptions: {
      input: { lab: resolve(import.meta.dirname, 'index.html'), film: resolve(import.meta.dirname, 'film.html') },
    },
  },
})
