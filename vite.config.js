import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  /* Three.js da solo pesa più di 500 kB: alziamo la soglia del solo avviso di grandezza. */
  build: {
    chunkSizeWarningLimit: 900,
  },
})
