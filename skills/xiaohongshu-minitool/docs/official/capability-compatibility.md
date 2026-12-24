# JS / CSS 兼容基线

了解 JavaScript、CSS 和 Chrome 61 兼容要求。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-compatibility)

## 2.2 JS / CSS 兼容基线

系统支持 **Android 10 及以上**、**iOS 18.4 及以上**；
Android 产物的最低兼容内核仍为 **Chrome / WebView 61**。
系统门槛与内核门槛同时保留；不能把 61 当作 Android 10 的出厂内核，也不能由系统或内核版本保证 WebGL2 或具体 API 可用。

### 转译与能力检测

- **JavaScript**：最终交付代码须编译到 **ES2017 / Chrome 61**；更高版本语法由构建工具转译。
- **CSS**：最终样式须兼容 **Chrome 61**；更高版本 CSS 只能作为增强，并保留基础样式。
- **能力检测**：使用 Chrome 61 基线外的高级 Web API 或 CSS 能力前，必须先检测是否支持；支持时启用增强，不支持时走降级路径。

### 开发与打包

**开发方式**：请复制小工具上传页提供的完整改写口令，让 AI 助手加载对应版本 Skill，
并严格按照 `SKILL.md` 完成开发、兼容处理、校验和打包。具体开发规则以 Skill 为准。
