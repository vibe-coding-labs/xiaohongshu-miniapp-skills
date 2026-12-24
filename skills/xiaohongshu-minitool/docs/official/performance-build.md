# 工程与产物

治理构建目标、按需分片、ZIP 目录和最终产物。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-build)

## 7.3 工程构建与产物治理

### 目标内核与构建边界

先确认目标 WebView、现有工具链和包内路径，再决定转译、分片和压缩方案。以下配置仅供参考，
应按项目锁定版本与实测选择。最终产物须满足 [§2.2 兼容基线](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-compatibility.md#section-2-2-js-css-兼容基线) 和
[§2.6 CSP 与资源规则](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading.md#section-2-6-资源加载规则)。

### 从源码到最终 ZIP 的四个检查点

1. **入口与依赖。** 保留静态首屏和关键 CSS。列出入口必需模块、桥接能力、后续场景及其资源。检查依赖和插件是否引入外域请求、动态代码执行、WASM 或不支持的 Worker。
2. **语法与 API。** 分别核对业务 JS、第三方依赖、打包器运行时和延迟分片。转译新语法之后，仍要检查运行期 API、CSS 回退和经典脚本执行方式。
3. **生产优化。** 先删除未用依赖、重复语言包和素材，再做 tree shaking、常规压缩及局部变量改名。保留注册逻辑、样式等副作用和公开桥接字段，关闭属性混淆等高风险选项。
4. **打包与复现。** 清理专用输出目录再构建，补齐 HTML 与静态文件，检查 ZIP 根入口、文件白名单和分片路径。调试映射保留在开发侧，交付包排除 `.map`。同一包完成浏览器、模拟器与真机验收。

### webpack 5：将重功能编译为包内经典分片

将编辑器等低频功能设为动态导入边界。应用入口继续使用外置经典脚本，webpack 运行时从包内加载异步分片。
下面只展示输出和预算片段。项目仍需配置源码与必要依赖的转译，例如用 Babel 面向 Chrome 61。

```js
module.exports = {
  mode: 'production',
  target: ['web', 'es2017'],
  devtool: false,
  output: {
    filename: 'app.js',
    chunkFilename: 'chunks/[name].[contenthash].js',
    publicPath: './',
    chunkLoading: 'jsonp',
    iife: true
  },
  performance: { hints: 'warning', maxEntrypointSize: 300 * 1024 }
};
```

300 KiB 是示例预算。入口告警按 webpack 产物计量，手工复制的资源和最终 ZIP 另行审计。
对需要独立文件的图片可考虑 `asset/resource`，按依赖决定留主包还是输出到 `assets/`。
如果增加 runtime 或入口 vendor chunk，按生成顺序加载完整入口集合。
[webpack · 分片](https://webpack.js.org/guides/code-splitting/) ·
[运行时目标](https://webpack.js.org/configuration/target/) ·
[资源模块](https://webpack.js.org/guides/asset-modules/)

### Vite 6：小型入口的 IIFE 构建

已用 Vite 的轻量项目可评估单入口 IIFE，并保留自定义 `index.html`。
库模式合并后的启动脚本仍需整体读取和解析。需要大型功能独立加载时，先实测当前入口，
再评估独立经典入口或支持经典分片的构建流程。

```js
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    sourcemap: false,
    lib: {
      entry: 'src/app.js',
      formats: ['iife'],
      name: 'MiniToolApp',
      fileName: () => 'app.js',
      cssFileName: 'style'
    }
  }
});
```

构建后将入口模板复制到 ZIP 根，按实际产物引用 `app.js` 和生成的样式。
Vite 6 库模式会内联导入的静态资源，`assetsInlineLimit: 0` 在该模式下不生效。
要保留平台可外移的素材，应复制独立文件并使用包内路径。换 Vite 主版本时核对对应版本的选项和构建后端。
[Vite 6 · Build Options](https://v6.vite.dev/config/build-options)

### 检查最终目录和加载关系

```text
tool.zip
├── index.html                  # 静态首屏与经典入口引用
├── app.js                      # 主包入口
├── style.css                   # 若构建有独立的首屏样式
├── chunks/editor.[hash].js     # 用户触发后按需加载
├── critical/logo.svg           # 主包首屏资源
└── assets/detail.webp          # 可参与平台静态资源优化
```

检查分片名大小写、CSS 相对路径、缺资源时的回退，以及重复构建是否留下旧分片。
将上传 ZIP 大小、解压后总量、入口及延迟分片大小分别记录。构建告警用于定位，ZIP 规范和运行验证用于交付。

### 案例：图片工具的高级编辑器延后加载

先保留选图、预览与基础操作。用户打开编辑器时加载分片和专用样式，失败允许重试并保留当前图片。
比较拆分前后的入口 JS 字节、解析和执行耗时、预览可用时间，以及编辑器首次打开耗时。
若首用等待增加，再评估核心就绪后有限预热或合并小分片。
