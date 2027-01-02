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
  version: "0.4.0"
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
| 接平台 API（相册/发笔记/分享/存储/云/榜单/定位/AI/窗口…） | `references/api-cookbook.md`、`references/platform-basics.md` 版本表 | 对应 `docs/official/platform-api-*.md`（按 `docs/official/platform-api-list.md` 查篇名）、`docs/official/platform-api-convention.md`、`docs/official/platform-api-version.md` |
| 打包 ZIP / 交付验收 | `references/zip-acceptance.md` | `docs/official/h5-zip.md`、`docs/official/performance-budget.md` |
| 自查容器约束（脚本是否合规） | `references/constraints.md` | 运行 `scripts/lint-h5.mjs` |
| 首屏慢、包体大、WebGL/Worker 性能 | `docs/official/performance-startup.md`、`docs/official/performance-budget.md`、`docs/official/webgl-boundaries.md` | `docs/official/performance-build.md`、`docs/official/capability-asset-optimization.md` |
| 文档是否过期 / 要同步最新 | `references/doc-sync.md` | 运行 `scripts/check-docs.mjs` |
| 找某篇文档 / 排查报错 | `references/docs-index.md`、`docs/official/container-faq.md` | `docs/official/unavailable-capabilities.md` |
| 选技术栈 / 脚手架（要不要 React/Vue、Vite 还是零构建、Canvas/WebGL/Three） | `references/tech-stack.md`、`references/library-catalog.md` | `docs/official/performance-frameworks.md`、`docs/official/performance-build.md` |
| 要现成的小库（图表/动画/二维码/日期/排版/Storage）或照抄一个完整 demo | `references/library-catalog.md` | `libraries/`、`templates/demos/` |
| 做图像创作 / 选材 / 批量保存（相册选图选视频、多张一起存） | `docs/official/image-creation-faq.md`、`docs/official/platform-api-choose-media.md`、`docs/official/platform-api-save-media.md` | `docs/official/capability-media.md`、`references/api-cookbook.md` §4 |
| 做好友榜（互关好友成绩竞争）或活动邀请（拉新分享） | `docs/official/platform-api-friend-rank.md`、`docs/official/platform-api-invite.md` | `references/platform-basics.md` 版本表（均 9.61+ 内测）、`references/api-cookbook.md` §4 |
| 用图像处理内测能力（抠图/肤色/姿态/人脸/3D 人脸/网格/宠物） | `docs/official/platform-api-image-processing.md`、`docs/official/image-creation-faq.md` | `docs/official/platform-api-write-temp-file.md`、`references/api-cookbook.md` §4（prepare→run→release） |
| 本地预览 / 模拟平台环境（客户端版本、能力失败、胶囊按钮） | 下方「本地预览与调试」段 | `scripts/dev-server.mjs`（含 `--gallery`）、`scripts/lib/dev-mock.js` |
| 想看全部模板长什么样 / 要截图验收 / 查控制台报错 | 下方「无头浏览器自检」 | `scripts/visual-check.mjs`（`--shots`） |

## 脚手架（开箱即用）

复制一个模板目录到新位置就是项目；全部满足容器约束，可直接 `pack.mjs` 打包上传。
完整索引（含体积、预算、选型建议）见 `references/library-catalog.md`。

```sh
node scripts/new-project.mjs --list                       # 看模板 / demo / 库（含体积）
node scripts/new-project.mjs --template canvas-poster --dir ../my-poster --name "我的海报"
node scripts/new-project.mjs --template vue-starter --dir ../my-app     # 需 npm install
node scripts/new-project.mjs --template lucky-wheel --dir ../my-wheel   # 直接复制一个 demo
```

生成后零依赖模板/demo 会立刻 lint；构建型模板只做配置语法自检，`npm install && npm run build` 后再 `npm run lint` / `npm run pack`。

| 模板 | 依赖 | 体积（ZIP） | 适合 |
| --- | --- | --- | --- |
| `starter` | 无 | 3.2 KiB | 最小起步骨架：版本守卫、安全区、相册保存 |
| `canvas-poster` | 无 | 7.4 KiB | Canvas 出图 → 相册 / 发笔记 |
| `todo-storage` | 无 | 6.8 KiB | 持久化列表，Storage 空串语义与失败降级 |
| `api-playground` | 无 | 8.1 KiB | 平台能力联调，逐项版本门槛与降级 |
| `webgl-lite` | 无 | 6.0 KiB | 手写 WebGL1（顶点 + 着色器），**不用 Pixi/Three 也能做 WebGL** |
| `vite-starter` | vite ^6 | 2.3 KiB | 现代工程链：ES2017 / Chrome 61 IIFE |
| `vue-starter` | vue ^3.5 + vite ^6 | 29.2 KiB | Vue 3 runtime-only，组件多的业务 |
| `react-starter` | react ^18.3 + vite ^6 | 47.9 KiB | React 18（已钉 production NODE_ENV） |
| `three-scene` | three ^0.160 + vite ^6 | 113.1 KiB | Three.js r160（最后支持 WebGL1 的版本） |

**十一套快速 demo**（`templates/demos/`，独立小工具，可直接复制/打包）：`lucky-wheel`（抽奖轮盘）、
`qr-card`（二维码名片）、`spend-track`（记账 + 柱状图）、`pomodoro`（番茄钟）；另 7 套由「一句话场景生成」产出：
`counter`（计数器）、`poll`（投票器）、`lucky-draw`（抽奖转盘）、`countdown`（倒计时）、`scoreboard`（记分板）、
`checkin`（打卡）、`todo`（待办清单）。

**一句话生成小工具**（`scripts/new-demo.mjs`，按场景渲染整份 demo）：

```sh
node scripts/new-demo.mjs --list                     # 场景清单：中文名 / 用途 / 所需平台能力
node scripts/new-demo.mjs --match "做个投票器"         # 一句话需求 → 最接近的场景 + 生成命令
node scripts/new-demo.mjs --scene poll --dir ./my-poll # 生成完整小工具（自动 lint 0 error + pack ≤ 2 MiB）
```

场景源在 `templates/recipes/<id>/`（`meta.json` + `body.html` + `style.css` + `app.js` 四件套）。生成器负责
拼 `index.html`、复制 `platform.js` 与场景声明的库、替换存储命名空间，并保证**三件套版本守卫**
（`window.xhs.miniTool` → 版本达标 → 方法存在）与**能力缺失时降级**（版本未知一律拒绝，绝不回退浏览器存储）。

**从一句需求到 ZIP 的 5 步**（用户只给一句话时，Agent 照这五步走，不要从空目录手写）：

| 步 | 做什么 | 命令 / 依据 |
| --- | --- | --- |
| 1 选场景 | 用需求关键词匹配最接近的配方，拿到场景 id 与所需平台能力 | `new-demo.mjs --match "<用户原话>"`；没命中就用 `--list` 挑最接近的 |
| 2 生成 | 按场景渲染整份项目（`index.html` + `platform.js` + 命中的库 + `app.js`） | `new-demo.mjs --scene <id> --dir ./<name>`（已自动 lint + pack） |
| 3 定制 | **只改**场景里的文案、配色与业务字段；`app.js` 的守卫/降级/存储命名空间保持不动 | 改 `templates/recipes/<id>/{body.html,style.css,app.js}` 对应的生成产物 |
| 4 预览 | 用 Mock 跑一遍正常态、低版本态、能力缺失态 | `dev-server.mjs --dir ./<name>`（`--client-version 9.42.0` / `unknown`） |
| 5 检查打包 | 零 error 后打包，确认 ZIP 门禁 | `lint-h5.mjs --fix ./<name>` → `pack.mjs ./<name>` → `zip-acceptance.md` |

**定制边界**（五步里最容易做坏的）：

- 改文案/配色/题面字段：直接改，不影响守卫。
- 增删功能涉及的平台能力（Storage / vibrate / 排行榜 / 分享）：必须同步 `meta.json` 的 `requires`，
  让生成器把它写进 `getMiniToolForClient(minClientVersion, methodNames)` 的方法清单；能力缺失时保持「内存态 + 明确提示」的降级路径。
- **不要**把守卫换成 `typeof window.xhs !== 'undefined'` 一类的弱判断，也不要在守卫失败时回退浏览器存储——
  生成器写好的 `XhsPlatform` 已经是平台唯一认可的写法，改了就等于自断版本判断。

**六个可直接复制的库**（`libraries/`，经典脚本 IIFE，合计 51.8 KiB）：
`anim-lite`（补间/缓动）、`chart-mini`（柱状/折线/环形图）、`date-lite`（日期/倒计时）、
`layout-lite`（Canvas 文字折行/排版）、`qr-lite`（离线二维码编码，已对拍 Python qrcode 逐模块一致）、
`storage-lite`（平台 Storage 安全封装）。

三套零依赖模板共用的能力守卫在 `templates/_shared/platform.js`（复制到每个项目根，`window.XhsPlatform`）。

### 构建期必须显式设置的两项（踩过坑）

库模式（`build.lib`）下 Vite 不会自动压缩、也不替换 `process.env.NODE_ENV`：
产物是最终 ZIP，必须自己 `minify: 'esbuild'` 并 `define` 钉死 `'process.env.NODE_ENV': JSON.stringify('production')`，
否则 React 会把开发版打进去（实测 478 KiB → 147.9 KiB）。另外**不要用 PixiJS**：其产物含
`new Function` 与 `fetch`，官方预检会拦；需要 2D 引擎能力时用 `webgl-lite`。

## 本地预览与调试（平台 Mock + 画廊 + 无头自检）

```sh
node scripts/dev-server.mjs --gallery          # 画廊：一个页面列出全部 9 模板 + 11 demo，逐个可点开
node scripts/dev-server.mjs --dir templates/canvas-poster
# 打开 http://127.0.0.1:8787/ ；只绑 127.0.0.1，Mock 只注入预览响应，不进产物
node scripts/dev-server.mjs --dir ./dist --client-version 9.42.0          # 低版本：9.49+ 能力消失
node scripts/dev-server.mjs --dir ./dist --client-version unknown         # 版本未知：守卫应全部拒绝
node scripts/dev-server.mjs --dir ./dist --client-version none            # 完全没有 window.xhs
node scripts/dev-server.mjs --dir ./dist --no-minitool                    # 有 launchOptions 无 miniTool
node scripts/dev-server.mjs --dir ./dist --fail share --fail-code share=10001   # 失败注入
node scripts/dev-server.mjs --dir ./dist --fail AI                        # AI 失败注入，默认 AI_NOT_ALLOWED
node scripts/dev-server.mjs --dir ./dist --fail AI --ai-mode AI_QUOTA_EXCEEDED    # 或 AI_CONTENT_BLOCKED
node scripts/dev-server.mjs --dir ./dist --log-json ./calls.json         # 调用日志实时落盘
# 写完代码自查「我调了哪些 API、什么顺序、有没有走降级」：
curl -s http://127.0.0.1:8787/__calls.json | head -c 2000
```

**AI 失败码**（业务按 `errMsg` 分发，别用 `errCode` 硬编码做文案）：`AI_NOT_ALLOWED`（10002，用户没勾选 AI 能力）、
`AI_CONTENT_BLOCKED`（10003，命中内容风控）、`AI_QUOTA_EXCEEDED`（10004，配额用完）；`--fail-code AI=xxxx` 可覆盖数字。
成功时 Mock 返回 `{choices:[{message:{role,content},finishReason}], usage, model}`；本地替身不调真模型。

**调用日志导出**：Mock 把每次 `window.xhs` 调用记进 `__MINITOOL_DEV_LOG__`，注入的采集脚本每秒把
`__MINITOOL_DEV_EXPORT__()` 的 `{items,state}` POST 回服务；`GET /__calls.json` 读最新快照，每条含
`api / args / outcome / errCode / at`。开 `--log-json <路径>` 时服务端整份覆盖写盘，进程退出/崩溃也留下最后一次完好快照；
不开就只在内存里。Agent 可以用 `POST /__calls.json` 直接手工灌一条（body 同 `{items,state}`），便于脱离浏览器测试。

`--gallery` 模式把 `/` 渲染成零外链的画廊页，每个条目走 `/preview/<名字>/`（同样注入 Mock）；
构建型模板预览 `dist/`，没构建就标「先 npm run build」而不是 404。加 `--client-version`/`--fail`
等参数时，画廊里所有条目共用同一套注入配置，适合一次性给甲方演示全部模板与降级路径。

Mock 按官方 §3.1/§3.6/§3.7 语义实现：Promise/回调双形态、`errMsg: "<api>:ok"`、失败纯对象 `{errMsg, errCode}`、版本未知时方法仍在但业务必须拒绝。右下角有调用日志面板（`--no-panel` 关闭）。

**`current` = 9.62**，因此选材（`chooseMedia` 9.59）、图像处理（`prepareAlgorithm` 等 9.56）、
好友榜与活动邀请（9.61）在本地预览里都能调到；要验证低版本降级就显式传 `--client-version 9.42.0`。这四组的替身语义：

| 接口 | Mock 支持 | 失败注入 |
| --- | --- | --- |
| `chooseMedia` | 按 `mediaTypes`/`min~max`(≤18) 校验，返回 `tempFiles[]`（`xhsfile://tmp/…`、实况带 `liveVideoTempFilePath`）；`--choose-media-count`/`--choose-media-types` 控制返回数量与类型 | `--fail chooseMedia --fail-code chooseMedia=10102`（用户取消）、`=90001`（未全部导入） |
| `prepareAlgorithm` / `runAlgorithm` / `releaseAlgorithm` | 先 prepare 再 run，漏了报 17001；网络地址/assetId 报 17004；`outputs.artifact` 是 `Uint8Array`，`outputs.data` 带 `contours/poses/…`；release 后回到未准备 | `--algorithms-ready body`（未列入的报 17003）、`--algorithms-busy body`（报 17002） |
| `setImRankData` / `getImRankList` | `value` 十进制字符串 ±1,000,000、`display` ≤ 10 字、`rankType` 只有 week/month/all、同一实例重复拉回报 10001 | `--fail getImRankList --fail-code getImRankList=10001` |
| `shareWithInvite` / `getShareEntryResult` / `getMyInviteStats` | 每日 5 次上限（第 6 次 15503）、`status` 只认 success 才计数、首次读取才可能 `isNewUser:true`；`--invite-entry`/`--invite-count` 配置进入来源与累计 | `--invite-status cancelled`、`--invite-daily-limit 2` |

参数清单见 `node scripts/test-mock.mjs`（130 条断言）与 `references/api-cookbook.md` §4 示例。

无头浏览器自检（真浏览器跑一遍，抓控制台错误与未捕获异常，可出截图）：

```sh
node scripts/visual-check.mjs                  # 全部条目，0 错误才算过；找不到 Chrome 自动 skip（退出码 0）
node scripts/visual-check.mjs --shots          # 同时存截图到 .visual-shots/（已 gitignore）
node scripts/visual-check.mjs --only=pomodoro,webgl-lite
MINITOOL_CHROME=none node scripts/visual-check.mjs   # 显式禁用浏览器（CI 不想装浏览器时）
```

无显存机器上脚本会给 Chrome 加 `--enable-unsafe-swiftshader --use-angle=swiftshader`，Three/WebGL 才拿得到
WebGL1 上下文。`scripts/regress.mjs` 的 `10. visual-check` 已覆盖它：没浏览器记 SKIP（告警不算失败），
`--no-visual` 可跳过。

## 已有资产

- `docs/official/`：官方文档站 57 篇 Markdown 全文快照（2027-01-02 刷新），保留原文章节号与 `[网页原文]` 链接；`docs/manifest.json` 记录 slug、标题、摘要、专题、正文修订号。
- `docs/llms.txt`、`docs/skill.md`、`docs/topics.json`、`docs/install.md`：官方 Agent 入口文件快照（4 个入口全部离线化，`manifest.json` 的 `entries` 记录各自 etag/修订号）。
- `references/further-reading.md`：官方正文引用的 24 条站外链接，按主题登记并写明「为什么读」与对应官方章节。
- `references/`：`platform-basics.md`（离线速查）、`docs-index.md`（57 篇→该读哪篇）、`further-reading.md`（站外外链清单）、`workflow-from-scratch.md`、`workflow-rewrite.md`、`api-cookbook.md`、`zip-acceptance.md`、`constraints.md`、`doc-sync.md`、`tech-stack.md`（技术栈选型）、`library-catalog.md`（模板/库/demo 总索引 + 体积预算 + 选型表）。
- `templates/`：9 套模板（`starter`、`canvas-poster`、`todo-storage`、`api-playground`、`webgl-lite`、`vite-starter`、`vue-starter`、`react-starter`、`three-scene`）、11 套 demo（`demos/lucky-wheel`、`demos/qr-card`、`demos/spend-track`、`demos/pomodoro` + 7 套 new-demo 场景产物 `counter`/`poll`/`lucky-draw`/`countdown`/`scoreboard`/`checkin`/`todo`）、`recipes/`（7 个场景的四件素材，`new-demo.mjs --asset` 据此重渲染 demo）、`_shared/platform.js`（共用能力守卫）、`manifest.json`（全量元数据，脚本的唯一事实来源）。
- `libraries/`：6 个可直接复制的零依赖小库（`anim-lite`、`chart-mini`、`date-lite`、`layout-lite`、`qr-lite`、`storage-lite`），体积 5.0~16.8 KiB，均已 lint 通过。
- `scripts/`：`check-docs.mjs`（文档比对/同步）、`lint-h5.mjs`（静态约束检查，`--fix` 自动修内联脚本/行内事件/外域 URL/绝对路径/浏览器存储）、`pack.mjs`（打包 + 门禁）、`dev-server.mjs` + `lib/dev-mock.js`（本地预览与平台 Mock）、`test-mock.mjs`（Mock 行为自测）、`test-templates.mjs`（模板与 demo 冒烟）、`new-demo.mjs`（一句话场景生成）、`test-new-demo.mjs`（场景生成链路自测，含平台 API 成功/降级冒烟）、`test-fix.mjs`（`--fix` 自动修复自测）、`linkcheck.mjs`（文档链接检查）、`new-project.mjs`（从模板/demo 生成项目）、`visual-check.mjs`（无头 Chrome 视觉/运行时自检，自带 CDP 客户端不依赖 puppeteer）、`regress.mjs`（全量回归 15 项，含 `libraries/` 逐个语法+lint+全局名检查、`dev-server` 自测与画廊模式、`visual-check`）。除 `visual-check` 需要本机浏览器外全部只用 Node 标准库。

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
#    能机械修的常见违规可以直接自动修：内联脚本、行内 onclick、外域 URL、
#    根绝对路径、localStorage/sessionStorage。修完会重跑检查，残留的 error
#    进 unfixable 并给出手动修改原因（eval / WASM / fetch 这类不会被乱改）。
node scripts/lint-h5.mjs --dir ./dist --fix

# 3) 打包并做结构/体积/完整性检查
node scripts/pack.mjs --dir ./dist --out ./tool.zip
```

三个脚本只做静态检查，**通过≠验收通过**；交付仍需创服模拟器 + Android/iOS 真机验证（Canvas/WebGL 作品加做 Android 图形稳定性自检）。

## 交付说明必须写清

- 本 Skill 版本（`metadata.version`）与引用过的官方文档 slug + 修订号（取自 `docs/manifest.json`；快照离线时注明抓取日期）。
- 改写了什么（被移除的网络请求、被替换的系统能力、被合并的页面跳转）、每条降级的触发条件。
- ZIP 路径、字节数、条目数、校验结果；已验证范围与未验证项。
- 用户项目的创服口令若指定了官方 Skill 版本或规范，**以口令为准**，本 Skill 作为离线兜底与本地校验。
