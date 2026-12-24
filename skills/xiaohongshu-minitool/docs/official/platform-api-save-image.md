# saveImageToPhotosAlbum 保存图片到相册

把本地临时图片保存到用户相册，并处理授权与失败结果。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-image)

## 3.4 saveImageToPhotosAlbum — 保存图片到相册

保存视频、Live Photo 或批量保存媒体，请使用 [saveMediaToPhotosAlbum](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-media.md)。

> `saveImageToPhotosAlbum` API 需要客户端 **9.42+**。可复用
> [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md) 的 `getBuildVersion` 与
> `isClientVersionAtLeast`，以 `9420` 作为最低客户端版本判断。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `filePath` | string | **是** | 本地图片：`data:` base64 或 `writeTempFile` 返回的路径；**不支持** `http(s)://` 网络地址 |

### 保存图片示例

```js
// Canvas 导出直接保存
const dataUrl = canvas.toDataURL("image/png");
await window.xhs.miniTool.saveImageToPhotosAlbum({ filePath: dataUrl });
```

### 授权与大图处理

- 需由用户主动操作（点击等）触发，首次调用可能弹出系统相册权限弹窗；用户拒绝授权会走失败回调。
- 大图建议先 `writeTempFile` 落成文件再保存，避免超长 base64 上行。
