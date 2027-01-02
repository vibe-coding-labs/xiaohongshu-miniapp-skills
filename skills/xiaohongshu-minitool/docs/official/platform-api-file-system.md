# 文件系统

读写持久文件和二进制数据。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-file-system)

## 3.8 文件系统

> 文件系统 API 需要客户端 **9.49+**。可复用 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md) 的
> `getBuildVersion` 与 `isClientVersionAtLeast`，以
> `9490` 作为最低客户端版本判断。

文件和二进制数据使用文件系统保存。持久目录根路径由
`launchOptions.miniToolEnv.userDataPath` 提供；请只在该路径后拼接相对路径，
不要硬编码、解析或改写端上返回的文件句柄。

### 文件操作接口

| API | 参数 | 结果 / 说明 |
| --- | --- | --- |
| `saveFile` | `tempFilePath: string`、`filePath?: string \| null` | 将临时文件移动到持久目录，不覆盖已有目标；返回 `{ savedFilePath }`，成功后使用返回的新句柄 |
| `writeFile` | `filePath: string`、`data: string`、`encoding: "utf8" \| "base64"` | 覆盖写入，返回 `{ writtenBytes }` |
| `appendFile` | `filePath: string`、`data: string`、`encoding: "utf8" \| "base64"` | 向文件末尾追加，返回 `{ writtenBytes }` |
| `readFile` | `filePath: string`、`encoding: "utf8" \| "base64"`、`position?: number`、`length?: number` | 读取一个文件分片，返回 `{ data, bytesRead, eof }` |
| `readDir` | `dirPath: string` | 读取目录直接子项，最多返回 1,000 项；返回 `{ files, truncated }`，检查 `truncated` |
| `statFile` | `filePath: string` | 读取文件或目录信息，返回 `{ size, lastModified, isDir }` |
| `unlink` | `filePath: string` | 删除持久目录中的文件 |
| `mkdir` | `dirPath: string`、`recursive?: boolean` | 创建持久文件目录 |
| `getFileStorageInfo` | 无 | 返回 `{ usedBytes, limitBytes, fileCount, tmpUsedBytes, writeChunkMaxBytes, readChunkMaxBytes }` |

### 读写文件示例

```js
const miniTool = window.xhs && window.xhs.miniTool;
const launchOptions = await miniTool.getLaunchOptions();
const filePath = launchOptions.miniToolEnv.userDataPath + "/note.json";
const note = JSON.stringify({ title: "草稿" });
const bytes = new TextEncoder().encode(note);
const { writeChunkMaxBytes, readChunkMaxBytes } =
  await miniTool.getFileStorageInfo();
if (![writeChunkMaxBytes, readChunkMaxBytes].every(
  n => Number.isSafeInteger(n) && n > 0
)) throw new Error("文件分片额度不可用");

// Base64 只传裸载荷，逐块编码原始字节，避免截断编码组。
function toBase64(chunk) {
  let binary = "";
  for (const byte of chunk) binary += String.fromCharCode(byte);
  return btoa(binary);
}
for (let offset = 0; offset < bytes.length;) {
  const chunk = bytes.subarray(offset, offset + writeChunkMaxBytes);
  const request = { filePath, data: toBase64(chunk), encoding: "base64" };
  const result = offset === 0
    ? await miniTool.writeFile(request)
    : await miniTool.appendFile(request);
  if (result.writtenBytes !== chunk.length) throw new Error("写入校验失败");
  offset += result.writtenBytes;
}
const { size } = await miniTool.statFile({ filePath });
if (size !== bytes.length) throw new Error("写入大小校验失败");

const restored = new Uint8Array(size);
let position = 0;
let eof = false;
while (!eof) {
  const result = await miniTool.readFile({
    filePath, encoding: "base64", position,
    length: readChunkMaxBytes,
  });
  const chunk = Uint8Array.from(atob(result.data), c => c.charCodeAt(0));
  if (chunk.length !== result.bytesRead || position + chunk.length > size ||
      (!result.eof && result.bytesRead === 0)) throw new Error("读取校验失败");
  restored.set(chunk, position);
  position += result.bytesRead;
  eof = result.eof;
}
if (position !== size) throw new Error("读取大小校验失败");
const data = new TextDecoder().decode(restored);
```

### 分片读写与数据保留

- `writeFile` 覆盖写入，`appendFile` 追加写入。大文件由业务自行分片：第一片用 `writeFile`，后续片串行调用 `appendFile`。
- `encoding: "utf8"` 按 UTF-8 字节计，`encoding: "base64"` 传裸 Base64 载荷、按解码后字节计，不按字符串长度计量；读取的 `position`、`length` 和 `bytesRead` 同样按字节。读操作按 `bytesRead` 推进偏移并检查 `eof`。
- 当前 iOS / Android 普通默认 usr 目录总容量为 200 MiB，读、写分片各 2 MiB。实际使用 `getFileStorageInfo()` 返回的 `limitBytes`、`writeChunkMaxBytes` 和 `readChunkMaxBytes`，不要硬编码默认值。
- `limitBytes` 是 usr 总额度；`tmpUsedBytes` 仅用于统计，不能用它推算临时写入或相册剩余额度。当前源码默认不限制一次打开期间累计写入量；旧构建或配置回退仍可能限制累计量。200 MiB 是目录容量默认值，不是单次打开的累计写入额度。
- 写分片或 usr 总容量超限时，按实际错误回执处理并停止追加。重新读取 `getFileStorageInfo()`，减小分片或清理业务确认不再需要的文件后再写入；写入失败时停止后续追加，保留源数据，核对目标文件实际大小和状态，避免重复写入。不要把失败当作已保存，也不要自动回退浏览器存储。
- 图片和视频渲染时直接使用文件句柄作为 `img.src`、`video.src` 或 CSS 资源；需要文件字节时才使用 `readFile`。
- `usr` 是本地工作区而非备份空间。它不随容器关闭清空，但卸载、清数据或包清理后仍可能丢失，重要数据应可重建或引导用户导出。
