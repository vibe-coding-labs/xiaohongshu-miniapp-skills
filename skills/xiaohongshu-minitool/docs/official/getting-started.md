# 开始使用

从一个离线 H5 页面开始，完成开发、ZIP 打包和真机验证。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/getting-started)

小工具是运行在小红书客户端里的离线 H5 应用。先准备一个 `index.html`，把它和页面需要的脚本、样式、图片一起打包成 ZIP。

> [!NOTE]
> **使用编码 Agent？** 先读 [Agent 安装与召回](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/agent-setup.md)，让 Agent 按规范生成项目结构。

## 平台通知

- [作者关注功能调整公告](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/notice-follow-popup-retirement.md)
- [小工具权限校验升级，请检查权限配置](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/notice-permission-check.md)
- [小工具 AI 文本生成模型下线通知](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/notice-ai-text-model-retirement.md)

## 开发流程

1. ### 准备页面入口

   想清楚用户需要完成的核心操作。新项目可以从下面的 HTML 开始，已有项目可按 [离线 H5 改写规范](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-rewrite.md) 调整。

   ```html
   <!doctype html>
   <html lang="zh-CN">
   <head>
     <meta charset="utf-8">
     <meta name="viewport" content="width=device-width, initial-scale=1">
     <title>我的小工具</title>
   </head>
   <body>
     <h1>我的小工具</h1>
   </body>
   </html>
   ```

2. ### 实现页面与交互

   先在浏览器预览首屏和主要操作，再按 [H5 兼容与跨端适配](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-compatibility.md) 检查布局、触摸和安全区。需要原生能力时，按 [平台 API](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-list.md) 检查客户端版本和调用条件。

3. ### 打包并验证

   压缩构建输出目录里的内容，让 `index.html` 位于 ZIP 根目录。按 [ZIP 打包与验收](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-zip.md) 自检，在创服模拟器和 Android、iOS 真机验证同一个 ZIP，再按创服平台指引提交审核。

> [!WARNING]
> **入口及普通包内资源使用相对路径。** 入口脚本和样式使用 `./app.js` 这样的相对路径。参与外移的资源须放在包根 `assets/` 目录，从根页面可使用 `./assets/` 或同源 `/assets/` 路径引用。核对文件已装入 ZIP，且文件名大小写一致。

## ZIP 包结构

| 文件或目录 | 用途 |
| --- | --- |
| `index.html` | 页面入口，必须位于 ZIP 根目录。 |
| `app.js`、`style.css` | 示例脚本和样式文件，按项目实际产物引用。 |
| `assets/` | 可按需放置符合 [资源加载规则](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading.md) 的图片、字体等静态资源。 |

了解页面组成和开发准备，可继续阅读 [开发指南](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/development.md)。
