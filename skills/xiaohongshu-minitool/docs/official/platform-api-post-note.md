# postNote 发布笔记

从小工具发起发布笔记流程。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-post-note)

## 3.3 postNote — 发布笔记

唤起 App 笔记发布页，并带入小工具产出的内容与媒体。用户在发布页可继续编辑或取消。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `title` | string | 否 | 标题，最长 20 字 |
| `content` | string | 否 | 正文，最长 1000 字 |
| `pageType` | string | 否 | 页面类型：`video_publish` / `photo_publish` / `slides_edit`（客户端 9.43+） |
| `mediaInfo` | object | **是** | 媒体信息，下列三种资源**至少传一种，可同时传** |
| `mediaInfo.image_resources` | `{ url }[]` | 否 | 图片，1–18 张；`url` 为 base64 或本地路径 |
| `mediaInfo.video_resources` | `{ video_url, cover_url? }` | 否 | 单个视频，`cover_url` 为可选封面 |
| `mediaInfo.live_photo_resources` | `{ url, video_url }[]` | 否 | 实况照片，1–18 组；`url` 为封面，`video_url` 为视频（客户端 9.43+） |

### 图文、视频与实况示例

```js
// 图文笔记
await window.xhs.miniTool.postNote({
  title: "我的作品",
  content: "用小工具生成的",
  pageType: "photo_publish",
  mediaInfo: {
    image_resources: [{ url: "data:image/png;base64,iVBORw0KGgo..." }],
  },
});

// 视频笔记
await window.xhs.miniTool.postNote({
  pageType: "video_publish",
  mediaInfo: {
    video_resources: { video_url: videoPath, cover_url: coverPath },
  },
});

// 实况笔记（客户端 9.43+）
await window.xhs.miniTool.postNote({
  pageType: "slides_edit",
  mediaInfo: {
    live_photo_resources: [{ url: coverPath, video_url: videoPath }],
  },
});
```

> 成功回调只代表**发布页已被唤起并由用户点击发布**，不代表笔记最终审核通过。请勿依赖它做强一致的业务状态。
