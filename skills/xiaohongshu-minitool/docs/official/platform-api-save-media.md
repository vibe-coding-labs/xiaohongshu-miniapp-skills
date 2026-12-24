# saveMediaToPhotosAlbum 保存媒体到相册

将图片、视频与 Live Photo 保存到系统相册，支持单项或混合批量保存。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-media)

## 3.21 saveMediaToPhotosAlbum — 统一媒体保存

通过 `window.xhs.miniTool.saveMediaToPhotosAlbum` 将图片、视频和 Live Photo 保存到系统相册。[saveImageToPhotosAlbum](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-image.md) 继续可用，新接入使用统一媒体保存接口。

> [!NOTE]
> iOS 和 Android 9.56+ 支持 Live Photo。调用前参考[客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)，并由用户主动操作触发保存。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `items` | Array | 是 | 非空数组。一项为单次保存，多项为批量保存，数量上限尚未规定 |
| `items[].type` | string | 是 | `image`、`video` 或 `livePhoto` |
| `items[].filePath` | string | `image` / `video` | 图片或视频引用 |
| `items[].coverFilePath` | string | `livePhoto` | Live Photo 封面图片引用 |
| `items[].videoFilePath` | string | `livePhoto` | Live Photo 视频引用 |
| `success` / `fail` / `complete` | function | 否 | 遵循[通用回调约定](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)。均不传时返回 Promise |

路径必须为非空且非全空白的字符串，仅接受当前小工具的 `xhsfile://` 引用或对应媒体的 Data URI（图片为 `data:image/...`，视频为 `data:video/...`）。HTTP(S)、Blob URL、`file://`、手机绝对路径和裸 base64 均不可用。普通图片或视频的 `filePath` 与 Live Photo 的配对字段不能混用。

SDK 原样透传业务参数。客户端校验参数结构、类型、媒体引用和实际内容，并负责解码与保存。

### 返回结果

逐项处理完成后返回 `{ errMsg: "saveMediaToPhotosAlbum:ok", results }`，`results` 按输入顺序排列。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `index` | number | 输入项的索引，从 `0` 开始 |
| `errCode` | number | `0` 表示该项成功，非零表示该项失败 |
| `errMsg` | string | 该项的结果说明 |

> [!NOTE]
> 顶层 `:ok` 表示逐项处理完毕，即使所有项都失败也返回 `results`。请遍历结果判断哪些项已保存。整批失败走 reject / `fail`，仅返回 `{ errCode, errMsg }`。

### 错误码

| 情况 | 错误码 | 失败范围 |
| --- | --- | --- |
| `items` 缺失、非数组、为空，或某项结构、类型、路径非法及字段混用 | `10001` | 整批失败 |
| 用户拒绝相册权限 | `20001` | 整批失败 |
| 实际内容与 `type` 不符或内容无法识别 | `10001` | 该项失败 |
| 文件不存在 / 文件引用无效 | `50202` / `50203` | 该项失败 |
| 设备不支持 Live Photo，或 Android Live Photo 视频为 MOV / WebM | `10002` | 该项失败 |
| 保存失败，包括 iOS Photos 拒绝不兼容格式 | `15101` | 该项失败 |

客户端先校验整批参数，再申请一次相册权限。权限通过后按输入顺序逐项读取和保存，某项失败后继续处理，已成功的项不会撤销。保存成功表示文件已写入，并已执行媒体库登记或扫描通知，无需等待相册界面刷新。

### 媒体格式与平台差异

- 普通图片沿用现有保存规则。客户端根据实际内容校验文件类型，不只看扩展名或声明的 MIME，也不自动修改 `type`。
- Android 普通视频支持 MP4、MOV 和 WebM，保存时保留原格式。是否能在系统相册展示和播放取决于机型与编码。
- iOS 普通视频以 Photos 写入结果为准，WebM 未列为支持格式。不兼容格式返回逐项 `15101`。
- Android Live Photo 视频暂限 MP4。设备支持范围取决于机型与包类型，不支持时返回逐项 `10002`。
- iOS 使用封面和视频配对生成 Live Photo，生成时会重新编码。生成或写入失败返回逐项 `15101`。

### 混合保存示例

复用[客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)中的 `getMiniToolForClient`，并传入当前小工具生成的文件引用。

```js
async function saveMedia({ imageFilePath, videoFilePath, coverFilePath }) {
  const miniTool = await getMiniToolForClient(9560, ["saveMediaToPhotosAlbum"]);
  if (!miniTool) return;
  try {
    const { results } = await miniTool.saveMediaToPhotosAlbum({
      items: [
        { type: "image", filePath: imageFilePath },
        { type: "video", filePath: videoFilePath },
        { type: "livePhoto", coverFilePath, videoFilePath },
      ],
    });
    for (const result of results) {
      if (result.errCode !== 0) {
        console.log("保存失败", result.index, result.errCode, result.errMsg);
      }
    }
  } catch (error) {
    console.log("整批保存失败", error.errCode, error.errMsg);
  }
}
```
