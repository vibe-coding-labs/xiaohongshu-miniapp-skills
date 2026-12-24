# writeTempFile base64 转临时文件

把 base64 数据写成平台可读取的临时文件。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-write-temp-file)

## 3.5 writeTempFile — base64 转临时文件

把内存里的 base64（Canvas 导出、选图预览结果等）写成容器内的临时文件，换取可传给其他 JS API 的
`filePath`。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `data` | string | **是** | base64 数据（支持带 `data:` 前缀的 data URI） |
| `filePath`（返回） | string | — | 写入后的临时文件路径 |

### 写入临时文件示例

```js
const { filePath } = await window.xhs.miniTool.writeTempFile({
  data: canvas.toDataURL("image/png"),
});

await window.xhs.miniTool.saveImageToPhotosAlbum({ filePath });
// 或带入发布页
await window.xhs.miniTool.postNote({
  mediaInfo: { image_resources: [{ url: filePath }] },
});
```

### 文件类型与有效期

- 返回的是**临时文件**，不保证长期有效，请即用即弃，不要持久化保存该路径。
- 仅支持常见图片 / 视频类型（png、jpeg、webp、gif、mp4），其他类型会失败。
