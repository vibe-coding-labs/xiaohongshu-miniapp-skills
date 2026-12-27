import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * 首屏语言引导：把 src/lang.js 去掉 export 内联成经典脚本，塞进 <head> 最前面。
 * 这样 <html lang> 与 <title> 在解析 HTML 时就按浏览器环境定好，React 之后再接管，
 * 不会出现「先英文、再变中文」的闪烁，也不需要额外发一次请求。
 */
function langBoot(): Plugin {
  return {
    name: 'minitool-lang-boot',
    transformIndexHtml() {
      const source = readFileSync(fileURLToPath(new URL('./src/lang.js', import.meta.url)), 'utf8')
      const classic = source
        .replace(/^export\s+/gm, '')
        .replace(/^import[^;]+;?\s*$/gm, '')
        .trim()
      return [
        {
          tag: 'script',
          attrs: { 'data-lang-boot': '1' },
          children: `(function(){var g=globalThis;${classic}\ntry{g.__MINITOOL_APPLY_BOOT_LANG=applyBootLang;}catch(e){}
try{applyBootLang({doc:document,nav:navigator,storage:g.localStorage,search:location.search});}catch(e){}})();`,
          injectTo: 'head-prepend'
        }
      ]
    }
  }
}

// GitHub Pages project site: served from /<repo>/
export default defineConfig({
  base: '/xiaohongshu-miniapp-skills/',
  plugins: [react(), langBoot()],
  build: { outDir: 'dist', sourcemap: false }
})
