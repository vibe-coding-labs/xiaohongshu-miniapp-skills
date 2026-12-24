# API 一览

按能力域查看平台 JS API 的完整清单。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-list)

## 3.2 API 一览

### 接口速查表

| API | 能力 | 可替代 / 适用场景 | 形态 |
| --- | --- | --- | --- |
| [`postNote`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-post-note.md) | 唤起笔记发布页，带入标题 / 正文 / 图片 / 视频 | 网页无法直接发布笔记时使用 | 异步 |
| [`saveImageToPhotosAlbum`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-image.md) | 保存图片到系统相册 | 替代 `<a download>` / Blob 下载保存图片 | 异步 |
| [`saveMediaToPhotosAlbum`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-media.md) | 保存图片、视频与 Live Photo 到相册 | 支持混合批量保存（Live Photo 支持 iOS / Android 9.56+） | 异步 |
| [`writeTempFile`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-write-temp-file.md) | 把 base64 数据写成容器内临时文件，换取 `filePath` | 需要向其他端 API 传本地路径时使用 | 异步 |
| [`getLaunchOptions`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md) | 异步获取客户端启动参数 | 读取 `miniToolEnv.buildVersion` 做客户端版本判断 | 异步 |
| [`setStorage` / `getStorage` / `getStorageInfo` / `removeStorage` / `clearStorage`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md) | 小工具本地缓存（版本要求见 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)） | 替代 `localStorage` / `IndexedDB` / Cookie / Cache API | 异步 |
| [`saveFile` / `writeFile` / `appendFile` / `readFile` / `readDir` / `statFile` / `unlink` / `mkdir` / `getFileStorageInfo`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-file-system.md) | 小工具本地文件的保存、读写、查询与管理 | 持久文件、二进制数据和大文件分片读写（客户端 9.49+） | 异步 |
| [`interactionOpenApi`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-interaction.md) | 携带评论草稿打开评论编辑器 | 分享小工具生成的文本或图片（客户端 9.49+） | 异步 |
| [`AI.createModel(...).generateText(...)`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-ai.md) | 调用平台对话模型生成文本 | AI 对话、文案生成、灵感辅助与个性化解读（内测加白） | Promise / 非流式 |
| [`rewardAuthor`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-reward.md) | 调起当前小工具的赞赏流程 | 用户主动点击自定义赞赏入口时使用 | 异步 |
| [`setCloseRetentionEnabled`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-close-retention.md) | 设置关闭当前容器时是否允许拉起赞赏挽留 | 需配合赞赏使用，无法单独使用 | 异步 |
| [`getWindowInfo`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-window-info.md) | 获取容器窗口尺寸、安全区和顶部按钮位置 | 页面布局与原生按钮避让（客户端 9.49+；胶囊避让信息 9.55+） | 异步 |
| [`getLocation`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-location.md) | 获取单次定位 | 替代网页 `navigator.geolocation`（客户端 9.49+） | 异步 |
| [`vibrateShort`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-vibrate.md) | 触发短振动，指定轻 / 中 / 重强度 | 点击等操作的触感反馈（客户端 9.50+） | 异步 |
| [`vibrateLong`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-vibrate.md) | 触发长振动 | 需要长振动的交互反馈（客户端 9.50+） | 异步 |
| [`startGyroscope`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-gyroscope.md) | 开始陀螺仪采集 | 获取角速度前启动采集（客户端 9.50+） | 异步 |
| [`stopGyroscope`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-gyroscope.md) | 停止陀螺仪采集 | 结束使用时停止采集（客户端 9.50+） | 异步 |
| [`onGyroscopeChange`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-gyroscope.md) | 注册角速度数据监听 | 接收 `x / y / z` 数据（客户端 9.50+） | 同步注册监听 |
| [`offGyroscopeChange`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-gyroscope.md) | 移除角速度数据监听 | 解除指定或全部监听（客户端 9.50+） | 同步移除监听 |
| [`share`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-share.md) | 拉起小工具分享面板 | 分享小工具卡片或指定图片，仅全屏容器可用（客户端 9.53+） | 异步 |
| [`addCloudStorage` / `updateCloudStorage` / `queryCloudStorage` / `removeCloudStorage`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-cloud-storage.md) | 云存储：同账号跨设备恢复的个人数据 | 替代浏览器本地存储做存档、草稿跨设备同步（客户端 9.51+） | 异步 |
| [`submitScore` / `getRankList` / `getMyRank`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-leaderboard.md) | 排行榜：公开成绩榜单与本人排名 | 游戏计分与排行榜展示（客户端 9.51+） | 异步 |
| [`setKeepScreenOn`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-keep-screen-on.md) | 设置当前小工具的屏幕常亮 | 游戏等持续交互期间防止自动熄屏（客户端 9.55+） | 异步 |

### 媒体字段与文件路径

> [!NOTE]
> 媒体类字段（图片 / 视频 / 封面）只接受 `data:` base64
> 或本地文件路径（这些媒体字段**不接受网络地址**）。体积较大的 base64
> 建议先用 `writeTempFile` 换成 `filePath` 再传。
