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
| `payload.miniToolSnapshotInfo` | string | 否 | 小工具附加状态的 JSON 字符串；Android 评论侧默认最多 2,048 个 UTF-16 码元，超限仅忽略该字段；iOS 独立快照上限未确认 |
| `saveToAlbum` | boolean | 否 | 是否将 payload 中的图片同步保存到相册，默认 `true` |

### 草稿大小与校验顺序

当前双端草稿总量默认 **4,096 字节**，按容器替换媒体路径后、URL 编码前的最终 JSON UTF-8 字节数计，不能用 JavaScript 字符串长度代替。H5 可先估算并留余量；超限时精简正文、图片项或可选字段。Android 默认在入册前校验，iOS 仍可能先入册、后因超限未路由。快照字段另有额度，不代表草稿总量上限。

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
- `routed` 表示评论侧路由是否成功，不代表评论页已经展示或评论已发送。
- `savedToAlbum` 表示相册保存结果；`false` 不表示一张也没有保存。请求保存相册但失败时，可通过 `albumFailReason` 了解原因。
- 已确认素材入册、路由未完成且本地文件句柄仍有效时，重试评论可传 `saveToAlbum: false`，避免重复入册。未确认结果时先核对相册，不自动重复保存。
