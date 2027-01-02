# 小红书小工具平台基础（离线速查）

这是**离线基线速查**：不联网也能让 Agent 写出符合容器约束的代码。内容压缩自官方文档 `docs/official/`，规则冲突时以 `docs/official/<slug>.md` 原文为准，索引见 `docs/manifest.json`。

## 它是什么

小红书小工具（MiniTool）是运行在小红书 App 内**受限沙箱容器**里的纯 Web 应用（HTML / CSS / JS），以 ZIP 上传，从 `index.html` 启动。不是微信小程序，没有 WXML / 自定义组件 / npm 构建框架——就是一份离线 H5。

## 硬性兼容基线

- 系统门槛：Android 10+、iOS 18.4+；Android 产物的最低 Web 内核是 **Chrome / WebView 61**。
- JS 交付为 **ES2017**（`async/await` 可用）；可选链、空值合并、对象展开等新语法必须由构建链转译，依赖、Worker、分片产物一并检查。
- CSS 以 Chrome 61 可解析为基础；`gap`(flex)、`:has()`、容器查询、`clamp()`、逻辑属性等只作增强，须保留基础写法。
- 新 Web API 必须做能力检测（如 `ResizeObserver` 不可用则退回 `resize`）。

## 资源与网络铁律

| 项 | 规则 |
| --- | --- |
| 页面联网 | **一律禁止**：`fetch` / `XMLHttpRequest` / WebSocket / SSE / WebRTC 全部不可用；资源必须随包上传 |
| 脚本 | **必须外置**为包内 `.js`，用 `<script src="./app.js">`；禁止内联 `<script>`、`onclick=` 行内事件、`javascript:` URI |
| 样式 | `<style>` 与 `style=""` 内联均可，也可引用包内样式表；禁止外域样式 |
| 图片/字体 | 包内相对路径、`data:` URI、`blob:`（`URL.createObjectURL`）；禁止外域 |
| iframe / object | 全部禁止 |
| 动态执行 | `eval()`、`new Function()`、WebAssembly 全部禁止 |
| 下载 / 外链 | `a[download]`、Blob 下载、`window.open`、`target="_blank"` 跳站外均禁止（保存图片走平台 API） |
| 允许的包内文件类型 | `.html`（有且仅有一个入口 `index.html`）、`.css`、`.js`、`.png` `.jpg` `.jpeg` `.gif` `.webp` `.svg`、`.woff` `.woff2`、`.json` |

更多禁用能力（定位、剪贴板、蓝牙、传感器、SharedWorker/Service Worker、全屏、`PaymentRequest`、推送、NFC 等）见 `docs/official/unavailable-capabilities.md`。

## 包体门禁与预算

| 检查项 | 值 |
| --- | --- |
| 最终 ZIP | 上传预检上限 **10 MiB**，性能目标建议 ≤ **2 MiB** |
| 解压总量 / 条目数 | ≤ 30 MiB / ≤ 2000 条 |
| 单文件 `.html/.css/.js/.json` | > 2 MiB 告警；解压文本合计 > 5 MiB 告警 |
| 单条 base64 | 解码后 > 100 KiB 优先拆成独立包内资源，> 1 MiB 必须拆分 |
| `index.html` | 必须位于 **ZIP 根目录**，且只有一个 |

## 平台 JS API（`window.xhs`）

容器自动注入，无需引入脚本。调用方式：`<api>(options)`，传 `success`/`fail`/`complete` 任一回调返回 `undefined`，否则返回 Promise。成功 `errMsg: "<api>:ok"`，失败 `{ errMsg, errCode? }`，`errCode` 一律按**整数**判断。

调用前必须三级判空：`window.xhs && window.xhs.miniTool` → 客户端版本达标 → 目标方法 `typeof === "function"`。版本判断统一用 `docs/official/platform-api-version.md` 的 `getBuildVersion` / `isClientVersionAtLeast`（`buildVersion` 末 3 位是编译序号，需 `/1000` 取整）。

**客户端版本门槛速查（判断值 = 客户端版本去掉小数点）**：

| API | 最低客户端 | 判断值 | 备注 |
| --- | --- | --- | --- |
| `saveImageToPhotosAlbum` | 9.42+ | `9420` | 新接入优先 `saveMediaToPhotosAlbum` |
| `postNote`（`slides_edit` 实况） | 9.43+ | `9430` | 探活只代表发布页被唤起 |
| `setStorage` 等 Storage | 9.46.0 | `9460` | 正常业务统一用它，**禁止回退浏览器存储** |
| 文件系统 `saveFile/writeFile/...` | 9.49+ | `9490` | 持久文件、二进制 |
| `interactionOpenApi`（评论） | 9.49+ | `9490` | 仅图片 |
| `getWindowInfo` | 9.49+ | `9490` | 胶囊 `capsule` 需 9.55+ |
| `getLocation` | 9.49+ | `9490` | 单次定位 |
| `vibrateShort` / `vibrateLong` | 9.50+ | `9500` | |
| 陀螺仪 `startGyroscope` 等 | 9.50+ | `9500` | 角速度 rad/s |
| 云存储 `addCloudStorage` 等 | 9.51+ | `9510` | |
| 排行榜 `submitScore` 等 | 9.51+ | `9510` | |
| `share` | 9.53+ | `9530` | 仅全屏容器 |
| Worker（classic Dedicated） | 9.53 | `9530` | 每页最多 1 个 |
| 静态资源外移（`assets/`） | 9.53.3 | — | |
| `rewardAuthor` | 9.53.3+ | `9533` | |
| `setCloseRetentionEnabled` | 9.53.3+ | `9533` | 必须配合赞赏 |
| `setKeepScreenOn` | 9.55+ | `9550` | |
| `saveMediaToPhotosAlbum` | 9.56（Live Photo） | `9560` | 统一媒体保存 |
| 图像处理 `prepareAlgorithm` / `runAlgorithm` / `releaseAlgorithm` | 9.56+（内测） | `9560` | 本地图抠图/肤色/姿态/人脸/3D 人脸/网格/宠物，成品图不出小工具 |
| `chooseMedia`（选材） | 9.59+ | `9590` | 相册选图/视频/实况，`1 ≤ min ≤ max ≤ 18` |
| 好友榜 `setImRankData` / `getImRankList` | 9.61+（内测） | `9610` | `rankType` 只支持 week/month/all |
| 活动邀请 `shareWithInvite` / `getShareEntryResult` / `getMyInviteStats` | 9.61+（内测） | `9610` | `activityId` 1~10 位字母数字；每日分享上限 5 次 |
| `postNote` 的 `mentionAuthor` | 9.62+ | `9620` | 发布时 @ 作者，需先鉴权拿到 `sec_uid` |
| `window.xhs.AI` 文本生成 | 需发布时勾选「AI 对话」 | — | 未勾选「AI 对话」返回 `AI_NOT_ALLOWED` |

完整的字段、错误码、示例在 `docs/official/` 对应文件；没有列出的原生能力一律视为不支持。

## 数据与状态

- 本地键值：`setStorage/getStorage/...`，单 key ≤ 1 MB，全量 ≤ 10 MB，`data` 必须是 JSON 字符串；iOS 读取不存在的 key 会成功返回 `data: ""`，不能直接 `JSON.parse`。
- 版本未知、SDK 缺失、权限拒绝、超额、调用失败**都不得回退** `localStorage/IndexedDB/Cookie`。
- 持久文件/二进制走文件系统 API，根路径取 `launchOptions.miniToolEnv.userDataPath`。
- 同账号跨设备走云存储；单批 ≤ 100 条、单条 content ≤ 64KB；接口按“小工具 × 接口”限频 150 QPS。

## 媒体保存与发布

- 媒体字段（图片/视频/封面）**不接受网络 URL**，只接受 `data:` base64 或本地文件路径；保存/发布前用 `writeTempFile` 把大 base64 落成 `filePath`。
- 相册保存必须由用户点击等主动操作触发；批量保存 `saveMediaToPhotosAlbum` 返回 `results`，要逐项判 `errCode`，顶层 `:ok` 不代表每项成功。

## 首屏与性能基线

- 静态首屏先给标题、用途、加载提示，再加载脚本（可用 `defer`）；失败要有重试。
- 包体、WebGL 预算按 `docs/official/performance-budget.md` 实现（默认档 DPR ≤ 1.5、约 200 万像素，每帧 draw call ≤ 100）。
- 页面隐藏时停动画、暂停绘制循环；回前台重置帧时间，保证只有一条绘制循环。

## 安全区与宿主按钮

- `getWindowInfo()` 返回逻辑像素的 `safeArea`、`menuButtons`（`capsule` 优先，无则用 `back/me/share`）。
- 顶部留白取 `max(safeArea.top, 可见按钮 bottom) + 自定义间距`，不要硬编码状态栏高度；9.55+ 胶囊容器默认禁用左侧滑关闭手势。
