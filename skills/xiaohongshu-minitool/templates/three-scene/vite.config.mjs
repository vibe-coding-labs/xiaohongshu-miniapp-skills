// Three.js r160 + Vite 6 模板：小工具用的 ES2017 / Chrome 61 经典 IIFE 构建。
//
// 为什么钉 r160（最后一批支持 WebGL1 的版本）：
//   Three.js 从 r163 起 WebGLRenderer 只支持 WebGL2，容器 WebView 是 Chrome 61（只有
//   WebGL1），更高版本会直接抛错。r160 的 WebGLRenderer 在 WebGL1 上仍可用。
// 为什么只命名导入：三方库的 index 会把 FileLoader/ImageLoader 等带 fetch 的模块一起拉进来，
//   容器禁止 fetch（静态预检会扫源码）。只 import 用到的类，Rollup 才能把它们摇掉。
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // 库模式不会替换 process.env.NODE_ENV（Three 开发分支会一起打进产物）。
  define: {
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  build: {
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    sourcemap: false,
    minify: 'esbuild',
    assetsInlineLimit: 0,
    lib: {
      entry: 'src/main.js',
      formats: ['iife'],
      name: 'MiniToolThreeApp',
      fileName: () => 'app.js',
      cssFileName: 'style'
    }
  }
})
