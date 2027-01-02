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
| `filePath` | string | **是** | 图片 Data URI 或 `writeTempFile` 返回的临时路径；iOS 旧接口的本地引用仅承诺 `xhsfile://tmp/…` 临时目录。**不支持** `http(s)://` 网络地址 |

### 保存图片示例

```js
// Canvas 导出直接保存
const dataUrl = canvas.toDataURL("image/png");
await window.xhs.miniTool.saveImageToPhotosAlbum({ filePath: dataUrl });
```

### 授权与大图处理

- 需由用户主动操作（点击等）触发，首次保存可能出现授权提示；无需预先打开主 App 的发布相册。用户拒绝授权会走失败回调，区分发布未声明（按需授权生效时可能为 `10003`）、工具授权拒绝（`20002`）和系统权限拒绝（`20001`）。
- 大图建议先 `writeTempFile` 落成文件再保存，减少 base64 传输开销；相册入口仍会检查大小。不要将统一媒体保存的全部路径范围套用于旧接口。

文件已写入 tmp 不代表符合相册额度。旧单图接口按自身回执处理，不使用统一相册接口的 `usr` 路径或 `results[]`；大小校验按客户端回执处理，不套用[统一媒体保存](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-media.md)或[临时文件](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-write-temp-file.md)的额度。
