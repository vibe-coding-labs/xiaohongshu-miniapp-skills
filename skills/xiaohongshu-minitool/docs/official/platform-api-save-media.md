# saveMediaToPhotosAlbum 保存媒体到相册

将图片、视频与 Live Photo 保存到系统相册，支持单项或混合批量保存。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-media)

## 3.21 saveMediaToPhotosAlbum — 统一媒体保存

通过 `window.xhs.miniTool.saveMediaToPhotosAlbum` 将图片、视频和 Live Photo 保存到系统相册。[saveImageToPhotosAlbum](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-image.md) 继续可用，新接入使用统一媒体保存接口。

> [!NOTE]
> iOS / Android：普通图片与视频需确认客户端支持统一保存接口，并检查 SDK 方法是否可用；Live Photo 需要客户端 9.56+。调用前参考[客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)，核对对应能力和方法是否可用，并由用户主动操作触发保存。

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

### 单文件额度

以下为当前源码默认值，单工具有效配置可覆盖；不代表全部客户端构建或线上工具的固定限制。

| 适用端与规则 | 普通图片 / Live Photo 封面 | 普通视频 / Live Photo 视频 |
| --- | --- | --- |
| iOS | 各 10 MiB | 各 30 MiB |
| Android（启用新额度时） | 各 10 MiB | 各 30 MiB |

上述规则按输入原始字节计（1 MiB = 1,048,576 字节）：本地文件取实际大小，Data URI 取 Base64 解码后大小；Android 新额度的四类素材可独立配置，Live 封面与视频分别校验。

Android 全局源码默认仍采用兼容规则，有效单工具配置可覆盖。兼容路径中，普通图片本地文件上限为 13,977,518 字节，Data URI 比较完整字符串长度（13,977,518 个字符）；普通视频默认 30 MiB，Data URI 还会检查字符串长度。

建议优先传已有文件句柄，图片压至 10 MiB 以下、视频压至 30 MiB 以下并留余量，实际是否成功以逐项回执为准。超限时减小对应素材再重试已确认失败的项。

> [!NOTE]
> 文件系统有余量且文件已写完，仍可能超过相册单文件上限。`getFileStorageInfo()` 查不到相册额度。

### 返回结果

逐项处理完成后返回 `{ errMsg: "saveMediaToPhotosAlbum:ok", results }`，`results` 按输入顺序排列。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `index` | number | 输入项的索引，从 `0` 开始 |
| `errCode` | number | `0` 表示该项成功，非零表示该项失败 |
| `errMsg` | string | 该项的结果说明 |

> [!NOTE]
> 顶层 `:ok` 表示逐项处理完毕，即使所有项都失败也返回 `results`。请遍历结果判断哪些项已保存。整批失败走 reject / `fail`，仅返回 `{ errCode, errMsg }`。有逐项回执时只重试已确认失败且已排除原因的项；未取得逐项回执时，先核对实际保存结果，不自动重试整批，以免重复保存。

### 错误码

| 情况 | 错误码 | 失败范围 |
| --- | --- | --- |
| `items` 缺失、非数组、为空，或某项结构、类型、路径非法及字段混用 | `10001` | 整批失败 |
| 未声明权限（按需授权生效时可能返回） | `10003` | 整批失败 |
| 工具授权拒绝 | `20002` | 整批失败 |
| 系统相册权限拒绝 | `20001` | 整批失败 |
| 单项超过相册单文件上限（`errMsg` 含 `reason=too_large`） | `10001` | 该项失败 |
| 实际内容与 `type` 不符或内容无法识别 | `10001` | 该项失败 |
| 文件不存在 / 文件引用无效 | `50202` / `50203` | 该项失败 |
| 设备不支持 Live Photo，或 Android Live Photo 视频为 MOV / WebM | `10002` | 该项失败 |
| 保存失败，包括 iOS Photos 拒绝不兼容格式 | `15101` | 该项失败 |

客户端先校验整批参数，再申请一次相册权限。权限通过后按输入顺序逐项读取和保存，某项失败后继续处理，已成功的项不会撤销。保存成功表示文件已写入，并已执行媒体库登记或扫描通知，无需等待相册界面刷新。

### 媒体格式与平台差异

- 普通图片沿用现有保存规则。客户端根据实际内容校验文件类型，不只看扩展名或声明的 MIME，也不自动修改 `type`。
- Android 普通视频可处理 MP4、MOV、WebM；系统相册能否展示、播放仍取决于机型与编码，录制格式和保存后的编码需另行核对。
- iOS 普通视频以 Photos 写入结果为准，WebM 未列为支持格式。不兼容格式返回逐项 `15101`。
- Android Live Photo 视频暂限 MP4。设备支持范围取决于机型与包类型，不支持时返回逐项 `10002`。
- iOS 使用封面和视频配对生成 Live Photo，以 Photos 实际写入为准。生成或写入失败返回逐项 `15101`。
- 能接收某种输入格式，不等于网页一定能录出该格式；不保证水印或 Live Photo 处理后仍原样输出。

### 混合保存示例

复用[客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)中的 `getMiniToolForClient`。示例包含 Live Photo，因此使用 9.56+ 判断；优先传已确认有效的文件句柄，图片和视频按上文建议压缩并留余量。

```js
async function saveMedia({ imageFilePath, videoFilePath, coverFilePath, liveVideoFilePath }) {
  const miniTool = await getMiniToolForClient(9560, ["saveMediaToPhotosAlbum"]);
  if (!miniTool) return;
  try {
    const response = await miniTool.saveMediaToPhotosAlbum({
      items: [
        { type: "image", filePath: imageFilePath },
        { type: "video", filePath: videoFilePath },
        { type: "livePhoto", coverFilePath, videoFilePath: liveVideoFilePath },
      ],
    });
    const results = response && response.results;
    if (!Array.isArray(results)) {
      console.log("未收到逐项回执，请核对实际保存结果");
      return; // 不自动重试整批。
    }
    for (const result of results) {
      if (result.errCode !== 0) {
        console.log("保存失败", result.index, result.errCode, result.errMsg);
      }
    }
  } catch (error) {
    // 无逐项回执，先核对实际保存结果，不自动重试整批。
    console.log("整批保存失败", error.errCode, error.errMsg);
  }
}
```
