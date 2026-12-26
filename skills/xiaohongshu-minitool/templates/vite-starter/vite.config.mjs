// Vite 6 模板：小工具用的 ES2017 / Chrome 61 经典 IIFE 构建。
// 与官方 performance-build 示例一致：base './'、target es2017/chrome61、cssTarget chrome61、
// sourcemap false、lib 模式 iife 单入口。产物 dist/ 根目录只有一个 index.html，可直接 pack。
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // 库模式不会替换 process.env.NODE_ENV（三方库会把开发分支一起打进来），显式钉死 production。
  define: {
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  build: {
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    sourcemap: false,
    // 产物是最终 ZIP，必须自己压缩（不设时部分 Vite 版本库模式不压缩）。
    minify: 'esbuild',
    // 库模式下 Vite 会内联导入的静态资源；把需要参与平台静态资源优化的图片/字体
    // 放到 public/ 或直接复制到 dist/assets/，不要 import 进 JS。
    assetsInlineLimit: 0,
    lib: {
      entry: 'src/app.js',
      formats: ['iife'],
      name: 'MiniToolApp',
      fileName: () => 'app.js',
      cssFileName: 'style'
    }
  }
})
