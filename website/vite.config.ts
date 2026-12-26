import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages project site: served from /<repo>/
export default defineConfig({
  base: '/xiaohongshu-miniapp-skills/',
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false }
})
