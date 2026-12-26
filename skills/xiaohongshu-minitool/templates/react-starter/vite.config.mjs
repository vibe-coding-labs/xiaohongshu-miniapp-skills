// React 18 + Vite 6 模板：小工具用的 ES2017 / Chrome 61 经典 IIFE 构建。
// 与官方 performance-build 示例一致：base './'、target es2017/chrome61、cssTarget chrome61、
// sourcemap false、lib 模式 iife 单入口。产物 dist/ 根目录只有一个 index.html，可直接 pack。
//
// 体积参考（本仓库实测）：react + react-dom 生产构建约 140 KiB（gzip 前），
// 若首屏预算紧，优先考虑零依赖模板或 Preact（见 references/library-catalog.md 的体积表）。
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  // 库模式不会替换 process.env.NODE_ENV，React 会同时打包 development 与 production
  // 两份实现（体积翻 3 倍）。产物是最终 ZIP，这里显式钉死为 production。
  define: {
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  build: {
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    sourcemap: false,
    // 库模式默认不压缩（Vite 假设产物会再经消费者打包）；小工具产物是最终 ZIP，
    // 必须自己压缩，否则 app.js 会大 3~4 倍。
    minify: 'esbuild',
    assetsInlineLimit: 0,
    lib: {
      entry: 'src/main.jsx',
      formats: ['iife'],
      name: 'MiniToolReactApp',
      fileName: () => 'app.js',
      cssFileName: 'style'
    }
  }
})
