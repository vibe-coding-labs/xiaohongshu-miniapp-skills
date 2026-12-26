// Vue 3 + Vite 6 模板：小工具用的 ES2017 / Chrome 61 经典 IIFE 构建。
// 与官方 performance-build 示例一致：base './'、target es2017/chrome61、cssTarget chrome61、
// sourcemap false、lib 模式 iife 单入口。产物 dist/ 根目录只有一个 index.html，可直接 pack。
//
// 注意：Vue 3 默认产物带运行时编译器（~ 60 KiB gzip 前）。这里用 runtime-only 构建
// （@vitejs/plugin-vue 已把 .vue 预编译成 render 函数），体积接近 vue.runtime.esm-bundler。
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue()],
  // 库模式不会替换 process.env.NODE_ENV，Vue 会把开发分支（警告/校验/性能提示）一起打进产物。
  // 产物是最终 ZIP，这里显式钉死为 production。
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
      entry: 'src/main.js',
      formats: ['iife'],
      name: 'MiniToolVueApp',
      fileName: () => 'app.js',
      cssFileName: 'style'
    }
  }
})
