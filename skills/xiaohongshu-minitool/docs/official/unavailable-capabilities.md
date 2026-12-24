# 不可用能力

了解容器中明确禁用或不支持的 Web 能力与行为。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/unavailable-capabilities)

以下 Web API 与行为在容器内**已被禁用**，调用会失败（抛出异常、返回空值或被拦截），请勿使用。
定位、陀螺仪可使用 [API 一览](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-list.md) 列出的平台 JS API。

## 4.1 已禁用的 Web API

| 分类 | 能力 |
| --- | --- |
| 定位 | Web 地理定位 `navigator.geolocation`；单次定位使用平台 [`getLocation`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-location.md) |
| 剪贴板 | `navigator.clipboard`、`execCommand('copy'/'cut'/'paste')` |
| 硬件连接 | 蓝牙、USB、HID、串口 |
| 传感器 | Web 加速度计、陀螺仪、磁力计、环境光、设备运动 / 朝向；陀螺仪角速度使用 [平台陀螺仪 API](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-gyroscope.md) |
| 实时通信 | WebRTC、WebSocket、EventSource（SSE） |
| 共享 / 持久后台线程 | SharedWorker、Service Worker。classic Dedicated Worker 支持客户端 9.53 及以上，见 §2.8。 |
| 屏幕 | 屏幕共享、全屏 `requestFullscreen`（全屏由容器统一管理）、Web Screen Wake Lock；屏幕常亮使用平台 [`setKeepScreenOn`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-keep-screen-on.md) |
| 设备信息 | 电池状态、网络信息、媒体设备枚举 |
| 存储进阶 | 浏览器持久化授权 / 跨域存储访问；正常业务持久数据使用容器 Storage，已知旧版本必要兼容按 [§3.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md) 单独实现 |
| 凭据 | WebAuthn / `navigator.credentials`、Web Locks |
| 窗口 | `window.open`（弹新窗口）、`window.prompt` |

## 4.2 已禁用的行为

| 行为 | 说明 |
| --- | --- |
| **网络请求** | `fetch` / `XMLHttpRequest`、加载外部图片 / 字体 / 媒体等网页对外联网请求。资源须完整放入上传包；[§2.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-asset-optimization.md) 的资源外移与取回由平台和容器处理，不开放页面直连 CDN |
| 动态执行代码 | `eval()`、`new Function()` |
| WebAssembly | WASM 编译执行（依赖 WASM 的库无法运行，见 §5） |
| iframe | 页面内嵌 iframe / 被外部页面嵌入 |
| 表单跳转提交 | `<form>` 提交跳转 |
| 插件 | Flash 等浏览器插件 |
| 文件下载 | `a[download]`、blob 下载等；保存图片请用 `saveImageToPhotosAlbum`（见 §3.4） |
| 打开外链 / 新窗口 | `target="_blank"`、跳转站外 |
| 跳转其他小工具 | 小工具间互相跳转 |
| 长按菜单 | 已禁用 |

## 4.3 移动端不支持

以下能力移动端 WebView 本身不支持，无法使用：支付
`PaymentRequest`、系统通知 / 推送、NFC、MIDI、XR / AR /
VR、后台同步 / 下载、PWA 安装、窗口管理、指针 / 键盘锁定等。
