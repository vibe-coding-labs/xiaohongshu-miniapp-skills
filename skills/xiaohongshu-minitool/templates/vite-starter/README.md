# 小红书小工具 Vite 6 模板

面向「想用现代工程链」的项目。构建目标是 **ES2017 / Chrome 61 的经典 IIFE**，不是 ESM——容器只认外置经典脚本。

## 目录

```text
vite-starter/
├── index.html          # 入口模板：构建时复制到 dist/ 并改写引用
├── vite.config.mjs     # base './'、target es2017/chrome61、cssTarget chrome61、sourcemap false、lib iife
├── src/
│   ├── app.js          # 业务入口
│   ├── style.css       # 入口样式（构建后输出 style.css）
│   └── platform.js     # 平台能力守卫（与 templates/_shared/platform.js 同源）
├── scripts/copy-html.mjs  # vite build 后复制/改写 index.html
└── package.json
```

## 流程

```sh
npm install            # 需要网络；只装 vite
npm run build          # → dist/index.html + dist/app.js + dist/style.css
npm run lint           # 静态约束检查（复用 ../scripts/lint-h5.mjs）
npm run pack           # → ./tool.zip（复用 ../scripts/pack.mjs）
npm run preview        # 本地预览 dist，带 window.xhs Mock（复用 ../scripts/dev-server.mjs）
```

`npm run preview` 里的 `../scripts/` 是相对 skill 目录的路径：把模板复制到别处用时，改成你自己的脚本路径，或直接 `node <skill目录>/scripts/dev-server.mjs --dir ./dist`。

## 为什么是 lib 模式 + IIFE

- 容器里脚本必须以**经典脚本**从包内加载；ESM 不是交付形态。
- 官方 `performance-build` 建议单入口 IIFE；大功能用动态导入切成独立经典分片（见下节）。
- `target: ['es2017', 'chrome61']` 让 Vite/esbuild 把 `?.`、`??`、对象展开等转译掉；`cssTarget: chrome61` 负责 CSS 语法降级。

## 静态资源与平台优化

- `assetsInlineLimit: 0`：避免图片被内联成 base64。需要参与平台静态资源优化的大图/字体放到 `public/assets/`，构建后进 `dist/assets/`。
- Vite 库模式对 `import` 进来的静态资源会内联，**不要 `import png from './x.png'`**，用 `public/` 或显式复制。
- 交付包根目录仍必须有且只有一个 `index.html`；`copy-html.mjs` 负责这件事。

## 转译范围要自己核对

`target` 只控制语法。以下仍要手动检查：

1. 第三方依赖是否把 `new Function` / `eval` / WASM 带进来（容器禁用）；
2. 依赖是否默认从 CDN 加载解码器、字体；
3. 用到的 Web API（`ResizeObserver`、`visualViewport`…）是否检测并降级；
4. 现代 CSS（`:has`、`clamp`、`gap`）在 Chrome 61 是否有兜底。

构建后务必跑 `npm run lint`，它比构建告警更贴近容器规则。

## 离线兜底

没有网络 / 装不上 npm 时，不要卡在 Vite：

- 用 `templates/starter`、`templates/canvas-poster`、`templates/todo-storage`、`templates/api-playground`——它们零依赖、直接可打包；
- 或者手写 ES2017 语法交付，按 `references/constraints.md` 自查。

## 需要分片时

低频的大功能（编辑器、复杂图表）改成动态导入：

```js
document.getElementById('openEditor').addEventListener('click', function () {
  import('./editor.js').then(function (mod) { mod.open(); }, function () {
    setStatus('编辑器加载失败，请重试');
  });
});
```

构建后检查 `dist/` 是否出现 `chunks/`，并把分片路径、缺分片时的回退一起验证（官方 performance-build 的案例）。

## 官方参考

- `docs/official/performance-build.md`（webpack 5 / Vite 6 示例与四个检查点）
- `docs/official/performance-frameworks.md`（React/Vue/引擎的取舍）
- `docs/official/capability-compatibility.md`（ES2017 / Chrome 61 基线）
