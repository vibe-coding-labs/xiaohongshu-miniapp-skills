# 指标与验收

用启动、交互、渲染和对照指标完成真机验收。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-metrics)

## 7.7 指标与验收

作品使用 Canvas 或 WebGL 时，同一 ZIP 提交前请在 Android 真机完成[图形稳定性自检](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/webgl-boundaries.md#section-android-小工具图形稳定性自检-canvas-2d-webgl)。

### 启动、交互与对照指标

- **版本记录。** 分别记录操作系统（Android 10+ / iOS 18.4+）、实际 WebView 内核与客户端版本；Android 产物仍须兼容 Chrome / WebView 61 + ES2017。系统或客户端版本不能代替内核兼容性，原生能力按各 API 最低客户端版本判断。
- **启动。** 分别记录打开到页面可见、FP / FCP、核心操作可用或首关可玩。容器准备耗时只有在宿主有数据时单列。
- **交互与渲染。** 固定操作与画质，记录点击响应、前台帧间隔 p95 和降档。应用帧提交次数与屏幕实际呈现分开记录。
- **对照。** 同一设备、容器版本、网络与缓存条件下比较前后产物，覆盖冷启动、暖启动、弱网、离线和前后台切换。 标明样本量、包版本和未实测项。浏览器、模拟器与真机结果分别记录。

[W3C · Paint Timing](https://www.w3.org/TR/paint-timing/) ·
[W3C · User Timing](https://www.w3.org/TR/user-timing/) ·
[Chrome 团队 · Web Vitals](https://web.dev/articles/vitals)
