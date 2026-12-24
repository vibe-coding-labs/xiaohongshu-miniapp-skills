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
| `saveFile` | `tempFilePath: string`、`filePath?: string \| null` | 将临时文件移动到持久目录，返回 `{ savedFilePath }` |
| `writeFile` | `filePath: string`、`data: string`、`encoding: "utf8" \| "base64"` | 覆盖写入，返回 `{ writtenBytes }` |
| `appendFile` | `filePath: string`、`data: string`、`encoding: "utf8" \| "base64"` | 向文件末尾追加，返回 `{ writtenBytes }` |
| `readFile` | `filePath: string`、`encoding: "utf8" \| "base64"`、`position?: number`、`length?: number` | 读取一个文件分片，返回 `{ data, bytesRead, eof }` |
| `readDir` | `dirPath: string` | 读取目录直接子项，返回 `{ files, truncated }` |
| `statFile` | `filePath: string` | 读取文件或目录信息，返回 `{ size, lastModified, isDir }` |
| `unlink` | `filePath: string` | 删除持久目录中的文件 |
| `mkdir` | `dirPath: string`、`recursive?: boolean` | 创建持久文件目录 |
| `getFileStorageInfo` | 无 | 返回 `{ usedBytes, limitBytes, fileCount, tmpUsedBytes, writeChunkMaxBytes, readChunkMaxBytes }` |

### 读写文件示例

```js
const miniTool = window.xhs && window.xhs.miniTool;
const launchOptions = await miniTool.getLaunchOptions();
const userDataPath = launchOptions.miniToolEnv.userDataPath;
const filePath = userDataPath + "/drafts/note.json";

await miniTool.writeFile({
  filePath,
  data: JSON.stringify({ title: "草稿" }),
  encoding: "utf8",
});

const { data } = await miniTool.readFile({
  filePath,
  encoding: "utf8",
});
```

### 分片读写与数据保留

- `writeFile` 覆盖写入，`appendFile` 追加写入。大文件由业务自行分片：第一片用 `writeFile`，后续片串行调用 `appendFile`。
- 分片大小以 `getFileStorageInfo` 返回的 `writeChunkMaxBytes` 和 `readChunkMaxBytes` 为准，不要硬编码。
- 图片和视频渲染时直接使用文件句柄作为 `img.src`、`video.src` 或 CSS 资源；需要文件字节时才使用 `readFile`。
- `usr` 是本地工作区而非备份空间。它不随容器关闭清空，但卸载、清数据或包清理后仍可能丢失，重要数据应可重建或引导用户导出。
