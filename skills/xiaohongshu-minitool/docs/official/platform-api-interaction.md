# interactionOpenApi 发布评论

从小工具发起评论互动。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-interaction)

## 3.9 interactionOpenApi — 发布评论

> 评论区能力需要客户端 **9.49+**，并应由用户点击等主动操作触发。

用于唤起评论区并携带评论草稿；草稿字段遵循评论侧契约。容器会统一关闭小工具后再拉起评论区。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `payload` | object | **是** | 评论草稿；由评论侧定义字段 |
| `payload.action` | string | 按评论侧契约 | 发布评论时使用 `post_comment` |
| `payload.content` | string | 否 | 评论文本 |
| `payload.media_bean` | array | 否 | 有序图片列表；媒体路径使用本地文件句柄 |
| `payload.miniToolSnapshotInfo` | string | 否 | 小工具附加状态的 JSON 字符串，最大 2KB；超限时该字段无效 |
| `saveToAlbum` | boolean | 否 | 是否将 payload 中的图片同步保存到相册，默认 `true` |

### 发布评论示例

```js
const result = await window.xhs.miniTool.interactionOpenApi({
  payload: {
    action: "post_comment",
    content: "快来和我 PK！",
    media_bean: [{
      media_type: "image",
      cover_image_url: imageFilePath,
    }],
    miniToolSnapshotInfo: JSON.stringify({ page: "result" }),
  },
  saveToAlbum: true,
});

// { routed, savedToAlbum, albumFailReason? }
```

- 目前仅支持图片，使用 `{ media_type: "image", cover_image_url }`；视频和实况图不支持。
- 媒体路径必须是容器可访问的本地文件句柄；网络 URL、`data:` URI 和绝对路径不可用。
- `miniToolSnapshotInfo` 有效时，用户从评论区重新打开小工具可读取该数据，用于恢复对应业务状态；恢复逻辑由开发者自行实现。
- `routed` 表示评论侧路由是否成功。请求保存相册但失败时，失败原因会通过可选字段 `albumFailReason` 返回。
