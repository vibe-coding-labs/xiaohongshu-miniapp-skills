---
name: xiaohongshu-minitool
description: >-
  开发小红书小工具（MiniTool，App 内离线 H5 容器应用）的全套指引，内置官方文档整站离线快照与本地校验脚本。
  覆盖容器沙箱限制（Chrome 61 / ES2017、禁止联网与内联脚本）、平台 JS API（window.xhs：相册保存、发笔记、share、
  Storage、文件系统、云存储、排行榜、定位、振动、陀螺仪、AI 文本生成、窗口信息）、ZIP 打包与体积门禁、
  首屏/性能预算、WebGL/Worker 边界、改写已有 H5 或小程序。适用于「做一个小红书小工具」「把网页/小程序改成小工具」
  「小工具打包 ZIP」「window.xhs API 怎么调」「小工具为什么报错白屏」「核对小工具能不能用某个 Web 能力」。
compatibility: 内置 docs/official 离线快照（无网络可用）；联网或装了 redminitool 时可同步最新官方文档。
metadata:
  version: "0.2.0"
---

# 小红书小工具开发

小红书小工具（MiniTool）是运行在小红书 App 内**受限沙箱容器**里的离线 H5（HTML/CSS/JS），以 ZIP 上传、从 `index.html` 启动。**不是微信小程序**：没有 WXML、自定义组件、`wx.*` API。本 Skill 同时提供：官方文档整站离线快照、压缩速查、开发/改写流程、API 接入规范、ZIP 打包验收，以及三个可离线运行的脚本（文档同步、静态检查、打包检查）。

## 任务开场（30 秒）

1. **确认任务类型**：新建小工具 / 改写已有页面或小程序 / 接某个平台 API / 打包交付 / 排查报错。
2. **确认交付形态**：只要源码目录，还是要能上传的 ZIP？要 ZIP 才走打包验收。
3. **确认目标版本**：默认 Android 10+ / iOS 18.4+，Android 内核基线 Chrome / WebView 61；用到平台 API 的逐个核对版本门槛。
4. **先读速查**：`references/platform-basics.md`（硬性基线、版本门槛表、包体门禁）。它已经覆盖大部分日常问题，读完仍不够时再深入 `docs/official/` 对应篇。

## 按任务加载

| 任务 | 必读 | 按需加读 |
| --- | --- | --- |
| 从零做新小工具 | `references/workflow-from-scratch.md`、`references/platform-basics.md` | `references/zip-acceptance.md`、`docs/official/getting-started.md` |
| 改写现有 H5 / 小程序 | `references/workflow-rewrite.md` | `docs/official/h5-rewrite.md`、`docs/official/unavailable-capabilities.md` |
| 接平台 API（相册/发笔记/分享/存储/云/榜单/定位/AI/窗口…） | `references/api-cookbook.md`、`references/platform-basics.md` 版本表 | `docs/official/platform-api-<name>.md`、`docs/official/platform-api-convention.md`、`docs/official/platform-api-version.md` |
| 打包 ZIP / 交付验收 | `references/zip-acceptance.md` | `docs/official/h5-zip.md`、`docs/official/performance-budget.md` |
| 自查容器约束（脚本是否合规） | `references/constraints.md` | 运行 `scripts/lint-h5.mjs` |
| 首屏慢、包体大、WebGL/Worker 性能 | `docs/official/performance-startup.md`、`docs/official/performance-budget.md`、`docs/official/webgl-boundaries.md` | `docs/official/performance-build.md`、`docs/official/capability-asset-optimization.md` |
| 文档是否过期 / 要同步最新 | `references/doc-sync.md` | 运行 `scripts/check-docs.mjs` |
| 找某篇文档 / 排查报错 | `references/docs-index.md`、`docs/official/container-faq.md` | `docs/official/unavailable-capabilities.md` |
| 选技术栈 / 脚手架（要不要 React/Vue、Vite 还是零构建、Canvas/Pixi/Three） | `references/tech-stack.md` | `docs/official/performance-frameworks.md`、`docs/official/performance-build.md` |
| 本地预览 / 模拟平台环境（客户端版本、能力失败、胶囊按钮） | 下方「本地预览」段 | `scripts/dev-server.mjs`、`scripts/lib/dev-mock.js` |

## 脚手架（开箱即用）

复制一个模板目录到新位置就是项目；全部满足容器约束，可直接 `pack.mjs` 打包上传。

```sh
node scripts/new-project.mjs --list                       # 看可用模板
node scripts/new-project.mjs --template canvas-poster --dir ../my-poster --name "我的海报"
node scripts/new-project.mjs --template vite-starter --dir ../my-app   # 需 npm install
```

生成后零依赖模板会立刻 lint；vite-starter 只做配置语法自检，`npm install && npm run build` 后再 `npm run lint` / `npm run pack`。

| 模板 | 依赖 | 适合 | 关键演示 |
| --- | --- | --- | --- |
| `templates/starter` | 无 | 最小起步骨架 | 版本守卫、安全区、相册保存 |
| `templates/canvas-poster` | 无 | Canvas 出图 → 相册 / 发笔记 | `toDataURL`、`writeTempFile` 换路径 |
| `templates/todo-storage` | 无 | 持久化列表 | Storage 读写、空串语义、失败不回退 |
| `templates/api-playground` | 无 | 平台能力联调 | 每项能力的版本门槛与降级 |
| `templates/vite-starter` | vite 6 | 现代工程链 | ES2017/Chrome 61 IIFE、CSS 降级、复制入口 |

三套零依赖模板共用的能力守卫在 `templates/_shared/platform.js`（复制到每个项目根，`window.XhsPlatform`）。

## 本地预览（平台 Mock）

```sh
node scripts/dev-server.mjs --dir templates/canvas-poster
# 打开 http://127.0.0.1:8787/ ；只绑 127.0.0.1，Mock 只注入预览响应，不进产物
node scripts/dev-server.mjs --dir ./dist --client-version 9.42.0          # 低版本：9.49+ 能力消失
node scripts/dev-server.mjs --dir ./dist --client-version unknown         # 版本未知：守卫应全部拒绝
node scripts/dev-server.mjs --dir ./dist --client-version none            # 完全没有 window.xhs
node scripts/dev-server.mjs --dir ./dist --no-minitool                    # 有 launchOptions 无 miniTool
node scripts/dev-server.mjs --dir ./dist --fail share --fail-code share=10001   # 失败注入
node scripts/dev-server.mjs --dir ./dist --fail AI                        # AI 失败注入 AI_NOT_ALLOWED
```

Mock 按官方 §3.1/§3.6/§3.7 语义实现：Promise/回调双形态、`errMsg: "<api>:ok"`、失败纯对象 `{errMsg, errCode}`、版本未知时方法仍在但业务必须拒绝。右下角有调用日志面板（`--no-panel` 关闭）。

## 已有资产

- `docs/official/`：官方文档站 52 篇 Markdown 全文快照（2026-12-27 刷新），保留原文章节号与 `[网页原文]` 链接；`docs/manifest.json` 记录 slug、标题、摘要、专题、正文修订号。
- `docs/llms.txt`、`docs/skill.md`、`docs/topics.json`、`docs/install.md`：官方 Agent 入口文件快照（4 个入口全部离线化，`manifest.json` 的 `entries` 记录各自 etag/修订号）。
- `references/further-reading.md`：官方正文引用的 23 条站外链接，按主题登记并写明「为什么读」与对应官方章节。
- `references/`：`platform-basics.md`（离线速查）、`docs-index.md`（52 篇→该读哪篇）、`further-reading.md`（站外外链清单）、`workflow-from-scratch.md`、`workflow-rewrite.md`、`api-cookbook.md`、`zip-acceptance.md`、`constraints.md`、`doc-sync.md`、`tech-stack.md`（技术栈/脚手架选型）。
- `templates/`：`starter`（最小骨架）、`canvas-poster`（Canvas 出图）、`todo-storage`（Storage 列表）、`api-playground`（能力试验台）、`vite-starter`（Vite 6 构建）、`_shared/platform.js`（共用能力守卫）。
- `scripts/`：`check-docs.mjs`（文档比对/同步）、`lint-h5.mjs`（静态约束检查）、`pack.mjs`（打包 + 门禁）、`dev-server.mjs` + `lib/dev-mock.js`（本地预览与平台 Mock）、`test-mock.mjs`（Mock 行为自测）、`test-templates.mjs`（模板冒烟）、`linkcheck.mjs`（文档链接检查）、`new-project.mjs`（从模板生成项目）、`regress.mjs`（全量回归）。全部只用 Node 标准库。

## 铁律（写代码前记住）

- **页面不能联网**：`fetch` / `XHR` / WebSocket / SSE / WebRTC 全禁；所有资源装包、用相对路径。
- **脚本必须外置**：禁止内联 `<script>`、`onclick=` 等行内事件、`javascript:` URI；事件用 `addEventListener`。
- **禁止动态执行与 WASM**：`eval()`、`new Function()`、WebAssembly 都不可用。
- **兼容 Chrome 61 / ES2017**：更现代的语法靠构建链转译，现代 CSS/Web API 只作增强并保留降级。
- **ZIP 根必须只有一个 `index.html`**；允许类型仅 `.html .css .js .png .jpg .jpeg .gif .webp .svg .woff .woff2 .json`。
- **平台能力三级判空**：`window.xhs.miniTool` → 客户端版本达标 → 方法存在；版本未知一律当不可用，**不要回退浏览器存储**。
- **媒体字段只收 `data:` base64 或本地文件路径**，不收网络 URL；保存/发布必须由用户点击等手势触发。
- **权限勾选**：相机、麦克风、头像昵称等未在上传时勾选会被拦截（2026-12-22 起对已上线小工具同样生效）。

## 开工前必做的三件事

```sh
# 1) （联网时）确认离线快照是否过期；不过期就用本地文档，过期先 --sync
node scripts/check-docs.mjs            # 或 node scripts/check-docs.mjs --sync

# 2) 写完后静态自检（有 error 必须修，warning 按 constraints.md 判断）
node scripts/lint-h5.mjs --dir ./dist

# 3) 打包并做结构/体积/完整性检查
node scripts/pack.mjs --dir ./dist --out ./tool.zip
```

三个脚本只做静态检查，**通过≠验收通过**；交付仍需创服模拟器 + Android/iOS 真机验证（Canvas/WebGL 作品加做 Android 图形稳定性自检）。

## 交付说明必须写清

- 本 Skill 版本（`metadata.version`）与引用过的官方文档 slug + 修订号（取自 `docs/manifest.json`；快照离线时注明抓取日期）。
- 改写了什么（被移除的网络请求、被替换的系统能力、被合并的页面跳转）、每条降级的触发条件。
- ZIP 路径、字节数、条目数、校验结果；已验证范围与未验证项。
- 用户项目的创服口令若指定了官方 Skill 版本或规范，**以口令为准**，本 Skill 作为离线兜底与本地校验。
