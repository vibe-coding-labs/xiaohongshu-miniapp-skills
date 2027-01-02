# writeTempFile base64 转临时文件

把 base64 数据写成平台可读取的临时文件。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-write-temp-file)

## 3.5 writeTempFile — base64 转临时文件

> 调用前确认客户端支持本接口，并检查 `writeTempFile` 方法是否可用。不要把其他 API 的最低客户端版本直接套用于本接口。

把内存里的 base64（Canvas 导出、选图预览结果等）写成容器内的临时文件，换取可传给其他 JS API 的
`filePath`。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `data` | string | **是** | 完整 `data:<mime>;base64,...`，声明的 MIME 与实际内容匹配，推荐标准无换行 Base64 |
| `filePath`（返回） | string | — | 写入后的临时文件路径 |

### 写入临时文件示例

```js
async function prepareImage(canvas) {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.writeTempFile !== "function") return;
  try {
    const { filePath } = await miniTool.writeTempFile({
      data: canvas.toDataURL("image/png"),
    });
    return filePath;
  } catch (error) {
    console.log("临时文件写入失败", error.errCode, error.errMsg);
  }
}

// 用户选择操作后，传入有效的 filePath：
const filePath = await prepareImage(canvas);
if (filePath) {
  await window.xhs.miniTool.saveImageToPhotosAlbum({ filePath });
  // 或带入发布页：window.xhs.miniTool.postNote({
  //   mediaInfo: { image_resources: [{ url: filePath }] },
  // });
}
```

### 文件类型与有效期

- 返回的是**临时文件**，不保证长期有效，请即用即弃，不要持久化保存该路径。
- 双端共同支持 PNG / JPEG / WebP / GIF 图片及 MP4 视频。
- 改用返回的文件句柄可减少下游 API 的传输开销；下游仍会检查媒体类型和单文件大小。

### 额度与错误码

在支持本接口的 iOS / Android 客户端中，普通默认图片单件 10 MiB、视频单件 30 MiB，临时目录默认 2 GiB；额度可配置。单件按 Data URI 解码后的字节数计算，目录按文件占用量统计。`getFileStorageInfo()` 的 `tmpUsedBytes` 仅为用量统计，不能推算临时写入剩余额度或相册额度。

| 情况 | errCode | 处理 |
| --- | --- | --- |
| 单件或临时目录超限 | `50201` | 压缩素材、减少重复生成临时文件；若临时目录额度不足，待容器回收后再试（`unlink` 仅支持持久目录） |
| 输入非法 | `10001` | 检查完整 Data URI、文件格式与 Base64 |
| 落盘失败 | `50101` | 提示未写入成功，保留源数据，避免误用文件句柄 |

当前双端单件或目录超限返回 `50201`；部分旧 Android 构建的临时视频超限可能返回 `10001`。按实际回执及输入判断，不依赖端内子错误码（subCode）。
