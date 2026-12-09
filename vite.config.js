import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// base './' so the built files load from file:// inside Electron
export default defineConfig({
  base: './',
  plugins: [vue(), tailwindcss()],
  server: { port: 5173, strictPort: true },
})
