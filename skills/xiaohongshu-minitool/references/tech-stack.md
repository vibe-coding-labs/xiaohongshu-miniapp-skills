# 技术栈与脚手架选型

按「要做什么」选栈。核心原则：**容器是 Chrome 61 的离线沙箱，一律以经典脚本、ES2017、包内相对路径交付**；框架/引擎只是可选加速器，能带来可测收益才引入。

## 总览

| 场景 | 推荐 | 避免 | 落地模板 | 官方文档 |
| --- | --- | --- | --- | --- |
| 静态信息页 / 表单 / 轻交互 | 直接写 HTML+CSS+ES2017，零构建 | 为了「工程化」引入框架 | `templates/starter` | §7.1 首屏、§2.2 基线 |
| 出图 / 海报 / 卡片 / 成绩单 | Canvas 2D | 依赖网络图片、超大 base64 | `templates/canvas-poster` | §3.4/§3.5 相册与临时文件 |
| 列表、打卡、记录类（持久化） | 平台 Storage + 原生 DOM | localStorage / IndexedDB | `templates/todo-storage` | §3.7 Storage |
| 能力联调 / 真机摸底 | 试验台逐项调用 | 一上来就写业务 | `templates/api-playground` | §3.2 API 一览 |
| 中大型 SPA、多模块 | Vite 6 构建（ES2017 + Chrome 61，IIFE 单入口） | 直接交付 ESM / 现代语法 | `templates/vite-starter` | §7.3 工程构建 |
| 组件开发、需要框架 | Vue 3（构建期模板编译、runtime-only） | 全量引入组件库/主题 | `templates/vue-starter` | §7.4 框架与引擎 |
| 更重度的 React 项目 | React 18 + 构建期预渲染 | 挂载时清空静态首屏 | `templates/react-starter` | §7.4 |
| 2D 游戏 / 粒子 / 自定义着色器 | 手写 WebGL1（`templates/webgl-lite`，6 KiB） | **PixiJS 7/8**（产物含 `new Function` + `fetch`，预检会拦） | `templates/webgl-lite` | §7.4、`docs/official/webgl-boundaries.md` |
| 3D 场景 / 模型动手 | Three.js r160（**r163+ 仅 WebGL2 会挂**） | 依赖 WASM 解码器、外部贴图 | `templates/three-scene` | §5 图形能力 |
| 后台计算（解析、加密、编码） | Dedicated Worker（9.53+） | module Worker / blob 入口 | 看 `docs/official/capability-worker.md` | §2.8 Worker |
| 跨设备存档 | 云存储（9.51+） | 自建网络同步 | 在 todo-storage 上加云存储 | §3.16 云存储 |
| 成绩排名 | 排行榜（9.51+） | 自存昵称 | api-playground 里加卡片 | §3.17 排行榜 |
| 要图表 / 二维码 / 补间 / 日期 / 排版 | `libraries/` 里现成的小库 | ECharts（WebGL 渲染器要 Worker）、dayjs 全量、qrcode | `references/library-catalog.md` | — |

## 框架什么时候值得

引入框架的代价是首屏字节、解析与运行期开销。满足下面任意两条再考虑：

- 页面有 >3 个互相联动的视图状态（表单 → 结果 → 分享）；
- 团队已在用同一框架，构建链现成；
- 能把静态首屏写在框架挂载点之外，并做到首次输出一致。

搭好之后必须验证：入口产物里没有未用的主题/图标/组件；首屏绘制、首次输入响应、页面切换的开销可测且不比原生写法差。

## 构建链对照

| | 零构建（推荐起点） | Vite 6 | webpack 5 |
| --- | --- | --- | --- |
| 适用 | 单页、少量脚本 | 中型、多模块、需要 HMR | 已有 webpack 项目、需要经典分片 |
| 产物 | 原样 ES2017 | IIFE 单入口 + 独立 CSS | IIFE 入口 + `chunks/` |
| 关键配置 | 无 | `base:'./'`、`target:['es2017','chrome61']`、`cssTarget:'chrome61'`、`lib.formats:['iife']` | `target:['web','es2017']`、`output.publicPath:'./'`、`chunkLoading:'jsonp'`、`iife:true` |
| 入口 HTML | 手写 | 库模式需自己复制/改写（模板已带 `copy-html.mjs`） | HtmlWebpackPlugin 或手动 |
| 官方示例 | — | §7.3 | §7.3 |

无论哪种构建，最终都过同一套检查：`lint-h5.mjs`（容器约束）+ `pack.mjs`（ZIP 门禁）+ `dev-server.mjs`（Mock 预览）+ 创服模拟器/真机。

## 资产策略

- **首屏关键、体积小**（logo、首屏图标）：随主包下发，放 `critical/`。
- **体积大、非首屏**（详情图、装饰字体）：放 `assets/` 独立文件，走平台静态资源优化（9.53.3+，仅新发布生效）。
- **绝不内联**：要参与优化的资源不用 base64；页内 base64 单条 >100 KiB 改独立文件，>1 MiB 必须拆分。
- 选图预览、Canvas 导出这类运行时内容用 `data:` / `blob:` 是允许的。

## 常见错误的栈决策

| 错误 | 后果 | 正确做法 |
| --- | --- | --- |
| 引入未转译的现代库 | Chrome 61 白屏 | 构建到 ES2017 并核对运行期 API |
| 依赖 CDN 字体/图标 | 断网即缺失 | 放进包内，`@font-face` 指向本地 |
| 用 localStorage 兜底 Storage | 版本未知时数据行为不可控 | 不做回退，明确提示不可用 |
| 上 WASM 解码器（如部分图片/模型库） | 容器禁用 WASM | 换纯 JS 解码或预转换资产 |
| 用 module Worker | 入口被拒 | 经典 `.js` 包内脚本，9.53+ |
| 全量注册组件库 | 首屏慢 | 按需导入并核对产物 |

## 脚手架一览

| 模板 | 零依赖 | 有构建 | 适合 |
| --- | --- | --- | --- |
| `templates/starter` | ✅ | ❌ | 最小可跑通骨架 |
| `templates/canvas-poster` | ✅ | ❌ | Canvas 出图 + 保存/发布 |
| `templates/todo-storage` | ✅ | ❌ | Storage 持久化列表 |
| `templates/api-playground` | ✅ | ❌ | 平台能力联调 |
| `templates/vite-starter` | 需 npm | ✅ | 现代工程链（ES2017 交付） |

一键生成新项目：

```sh
node scripts/new-project.mjs --template canvas-poster --dir ./my-poster
node scripts/new-project.mjs --list          # 查看全部模板
```

## 官方参考

- `docs/official/performance-frameworks.md`
- `docs/official/performance-build.md`
- `docs/official/performance-startup.md`
- `docs/official/performance-budget.md`
- `docs/official/capability-asset-optimization.md`
- `docs/official/capability-worker.md`
- `docs/official/webgl-boundaries.md`
- `docs/official/performance-games.md`
