# 常见问题 FAQ

整理开发与发布过程中最常见的容器限制和用法问题。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/container-faq)

## 创作与运行环境

### 创作或改写小工具应该从哪里开始？

从小工具上传页开始。在“第一步：调整为符合小红书规范的代码格式”中完整复制改写口令，
发送给工作区内的 AI 助手执行。口令会指导 AI 下载当前版本 Skill、读取
`SKILL.md`、校验和修复代码并打包；不要只把本页能力清单当作改写提示词。

## 文件、脚本和网络

### `<input type="file" accept="video/*">` 为什么只能选图片？

iOS 与 Android 的网页选择器对 `accept`、`multiple` 的处理可能不同：选择器只面向图片和视频；分别在目标端验证筛选和多选，通过 `input.files` 核对实际类型和数量，取消时保留上次素材。要从相册选择实况照片，使用 [chooseMedia 选材](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-choose-media.md)（小红书 iOS / Android 9.59.0+）。详情见[媒体与文件](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-media.md)。

### 页面里的 `<script>` 不执行 / 报 CSP 错误？

容器禁止内联脚本与行内事件处理器（`onclick="..."`）。请把 JS
放进包内 `.js` 文件用
`<script src="./app.js">` 引入，事件用
`addEventListener` 绑定。详见 §2.6。

### 能不能请求我自己的服务端接口 / 加载线上图片？

网页不能通过 `fetch`、`XMLHttpRequest` 等方式请求外部服务，线上资源也不能直接加载。
页面、脚本、图片、字体和静态数据必须完整放入上传包。
[§2.7 静态资源优化策略](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-asset-optimization.md)由容器透明取回平台管理的资源，页面仍使用同源路径，不能直连 CDN。

### 需要服务端实时推送怎么办？

不支持 WebSocket / SSE / WebRTC 或通过 `fetch` 轮询自建服务。
平台 AI 提供非流式和流式文本生成，见 [§3.10](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-ai.md)。流式能力不等于开放网页 SSE。

### 第三方库报安全错误 / 无法运行？

请排查 §4 中的动态执行、WebAssembly 和网络请求限制。使用 Worker 的库还需符合 §2.8 的脚本、配额和运行限制。

## 媒体、发布与 AI 能力

### 怎么把小工具生成的图片保存到相册 / 发成笔记？

用容器注入的 JS API：`writeTempFile` 将完整 Base64 Data URI（`data:<mime>;base64,...`）转换为
`filePath`，再传给 `saveImageToPhotosAlbum` 或
`postNote`。批量或视频、Live Photo 相册保存见[统一媒体保存](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-media.md)；文件系统余量不代表相册单文件额度，保存应按逐项回执确认。

### 小工具能不能直接做 AI 对话、文案生成或灵感助手？

可以。使用 `window.xhs.AI` 调用平台对话模型，无需 API key 或自建服务。
AI 文本生成已全量开放，无需申请。发布小工具时勾选「AI 对话」即可。支持非流式和流式文本生成，流式需满足客户端版本和接口要求；接入与限制见 [§3.10](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-ai.md)。

## JS API 排查

### `window.xhs` 是 `undefined`？

说明当前环境未注入平台能力（如在普通浏览器中预览）。请按需检查
`window.xhs && window.xhs.miniTool` 或
`window.xhs && window.xhs.AI`。原生 API 还需独立核对有效客户端最低版本、方法存在、容器开放与权限；
不可用时停用功能、提示或只在内存保留未保存内容，不伪造成功。
版本未知、缺 SDK / 方法、拒绝、超额或失败不得回退浏览器存储、私有 bridge 或外部请求；已知低版本必要兼容按 [§3.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md) 单独实现。

### JS API 传网络图片地址为什么失败？

这些媒体字段不接受网络地址。不同接口支持的引用范围不同，请查对应接口参数；例如旧单图支持图片 Data URI 与临时文件路径，不把统一媒体保存的路径范围套用于旧接口。

### 能不能调用文档里没列出的其他原生能力？

不能。[§3.2 API 一览](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-list.md)列出的即为全部可用 JS API，未列出的能力不受支持。
