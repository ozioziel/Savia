import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  build: {
    // three y la escena viven en un chunk propio que se carga diferido.
    chunkSizeWarningLimit: 1400,
  },
})
