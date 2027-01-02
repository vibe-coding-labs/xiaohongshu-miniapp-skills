# chooseMedia 选材

从相册选择图片、视频或实况照片，读取所选素材的临时文件路径（小红书 iOS / Android 9.59.0+）。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-choose-media)

## 3.24 chooseMedia — 选材

从系统相册选择图片、视频或实况照片。用户完成选择后，`window.xhs.miniTool.chooseMedia` 返回本次所选素材的临时文件路径，不会上传素材。

**最低客户端版本：小红书 iOS / Android 9.59.0。** 按[客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)检查版本（判断值 `9590`），再确认方法存在。普通图片和视频也可以使用网页文件选择器；它不能替代实况照片选材。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `mediaTypes` | string[] | 是 | 非空、不重复；可选 `image`、`video`、`livePhoto` |
| `minSelectCount` | integer | 是 | 最少选择数量 |
| `maxSelectCount` | integer | 是 | 最多选择数量，**1 ≤ minSelectCount ≤ maxSelectCount ≤ 18**；一张实况照片算一项 |
| `guideText` | string | 否 | 相册提示语。省略或为空白时显示默认提示 |
| `allowedMimeTypes` | string[] | 否 | 按源文件 MIME 类型筛选；实况按主图匹配。省略使用默认范围，空数组表示没有可选素材 |
| `maxVideoDurationMs` | integer | 否 | 普通视频时长上限，单位毫秒，须为正整数；等于上限时可选 |
| `maxVideoResolution` | object | 否 | 普通视频分辨率上限。`maxWidth`、`maxHeight` 均为正整数（像素），按长边和短边比较，不区分横竖，等于上限时可选 |
| `imageConfig` | object | 否 | 限制静态图片和实况主图的导出尺寸；须同时传入正整数 `maxWidth`、`maxHeight`（像素） |
| `exportImageConfig` | object | 否 | Android 兼容名称，与 `imageConfig` 结构相同，不可同时传入 |
| `defaultSelectedList` | object[] | 否 | 重选时可直接传上次的 `tempFiles`。省略或传空数组表示不预选 |
| `animated` | boolean | 否 | 是否使用相册转场动画，默认 `true`；重选时可设为 `false` |

自定义预选项时，每项必填非空 `assetId`，可带回 `tempFilePath`、`liveVideoTempFilePath` 以复用缓存；实况素材可用 `livePhotoStatus: false` 重选为静态图。无权访问、已删除或不满足当前筛选条件的素材会跳过。

### 成功结果

成功时 `errMsg` 为 `chooseMedia:ok`，`tempFiles` 按用户最终选择顺序排列。每项的 `assetId` 用于当前账号和小工具会话内重选，`fileType` 是媒体类型。读取素材请用 `tempFilePath`（`xhsfile://tmp/` 临时路径），不要把 `assetId` 当作文件路径。

`width`、`height` 是宽高，`size` 是主文件字节数。实况照片的 `livePhotoStatus` 为 `true`，另有 `liveVideoTempFilePath` 指向动态视频，其大小不计入 `size`。普通照片和视频的 `livePhotoStatus` 为 `false`；关闭实况后按 `image` 返回。

### 示例：选择一张图片

下例复用[客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)中的 `getMiniToolForClient`。由用户点击选图按钮时调用；取消选择保留原图，其他失败提示重试。

```js
async function chooseOneImage() {
  const api = await getMiniToolForClient(9590, ["chooseMedia"]);
  if (!api) return { message: "请确认小红书版本为 9.59.0 或以上" };
  try {
    const { tempFiles } = await api.chooseMedia({
      mediaTypes: ["image"],
      minSelectCount: 1,
      maxSelectCount: 1,
      imageConfig: { maxWidth: 1536, maxHeight: 1536 }
    });
    return { filePath: tempFiles[0].tempFilePath };
  } catch (error) {
    if (Number(error && error.errCode) === 10102) return { cancelled: true };
    return { message: "选图失败，请重试", errCode: error && error.errCode };
  }
}
```

上述写法不传回调，返回 Promise。传入 `success`、`fail`、`complete` 中任一回调时，方法返回 `undefined`，请在回调中读取结果。

| 错误码 | 处理建议 |
| --- | --- |
| `10102` | 用户取消，保留原有内容 |
| `10001` | 检查参数、选择数量范围及图片尺寸配置 |
| `10002` | 当前环境不支持，保留其他选材入口 |
| `10003`、`10005` | 分别表示调用受限、预览受限 |
| `20001`、`20002` | 权限未获准，提示检查相册访问权限 |
| `50101`、`50201` | 分别表示文件读写失败、配额不足 |
| `90001` | 结果为空或素材未全部导入、导出成功，提示重新选择 |
