# postNote 发布笔记

从小工具发起发布笔记流程，新支持通过 mentionAuthor 自动带入作者署名。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-post-note)

## 3.3 postNote — 发布笔记

唤起 App 笔记发布页，并带入小工具产出的内容与媒体。用户在发布页可继续编辑或取消。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `title` | string | 否 | 标题，最长 20 字 |
| `content` | string | 否 | 正文，最长 1000 字 |
| `mentionAuthor` | string | 否 | 自动带入小工具作者署名，支持 `template1` / `template2` / `template3`，详见下方示例（客户端 iOS / Android 9.62+） |
| `pageType` | string | 否 | 页面类型：`video_publish` / `photo_publish` / `slides_edit`（客户端 9.43+） |
| `mediaInfo` | object | **是** | 媒体信息，按 `pageType` 选择下列资源组合，见下表 |
| `mediaInfo.image_resources` | `{ url }[]` | 否 | 图片，1–18 张；`url` 为 base64 或本地路径 |
| `mediaInfo.video_resources` | `{ video_url, cover_url? }` | 否 | 单个视频，`cover_url` 为可选封面 |
| `mediaInfo.live_photo_resources` | `{ url, video_url }[]` | 否 | 实况照片，1–18 组；`url` 为封面，`video_url` 为视频（客户端 9.43+） |

### pageType 与媒体组合

客户端 9.43+ 支持设置 `pageType`；双端兼容时按目标页面准备对应素材。

| pageType | 素材组合 |
| --- | --- |
| `photo_publish` | 仅图片或实况照片（`image_resources` / `live_photo_resources`） |
| `video_publish` | `video_resources`，单个独立视频，封面可选 |
| `slides_edit` | 双端兼容示例使用 2–18 项素材，可由图片、实况照片（Live Photo）及独立视频组成；静图、每组实况照片和独立视频各计一项 |

Live Photo 的封面和视频须配对；双端兼容示例中不要只传一组实况照片。未指定 `pageType` 时按客户端原发布流程处理。

### mentionAuthor

`mentionAuthor` 是新增的可选顶层参数，与 `content` 同级。传入指定模板后，客户端会在发布页正文末尾换行追加署名，并自动 @ 当前小工具作者。无需传入作者昵称、用户 ID 或自行拼接文案；正文为空或未传时，直接带入署名。

| 参数值 | 默认文案 | 署名示例 |
| --- | --- | --- |
| `template1` | 感谢小工具作者 | 感谢小工具作者@Miro |
| `template2` | 小工具来自 | 小工具来自@Miro |
| `template3` | 小工具作者： | 小工具作者：@Miro |

```js
await xhs.miniTool.postNote({
  content: "记录今天的晚霞",
  mentionAuthor: "template2",
  mediaInfo: {
    image_resources: [{ url: imagePath }]
  }
})
```

假设小工具作者昵称为 Miro，使用默认文案时，发布页正文示例：

```text
记录今天的晚霞
小工具来自@Miro
```

其中 `@Miro` 为可识别的用户标签，而非普通文本。实际署名文案以客户端为准。

- 图文、视频、实况等发布方式使用同一顶层参数，原有媒体参数与回调保持不变。
- 未传或传入无效枚举值时，沿用原有发布逻辑，不因该字段报错。
- 有效模板仅追加一次署名；作者本人发布、缺少登录账号或作者资料不完整时，不追加署名。保留原有话题。
- 需要客户端 iOS / Android 9.62+（版本判断值 `9620`，见 [客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)）；低于该版本时省略 `mentionAuthor`，其余发布流程保持不变。

### 图文、视频与实况示例

以下素材路径均为当前小工具生成、已确认有效的引用。

```js
// 图文笔记
await window.xhs.miniTool.postNote({
  title: "我的作品",
  content: "用小工具生成的",
  pageType: "photo_publish",
  mediaInfo: {
    image_resources: [{ url: imagePath }],
  },
});

// 视频笔记
await window.xhs.miniTool.postNote({
  pageType: "video_publish",
  mediaInfo: {
    video_resources: { video_url: videoPath, cover_url: coverPath },
  },
});

// 实况笔记（客户端 9.43+）
await window.xhs.miniTool.postNote({
  pageType: "slides_edit",
  mediaInfo: {
    live_photo_resources: [
      { url: coverPath1, video_url: videoPath1 },
      { url: coverPath2, video_url: videoPath2 },
    ],
  },
});
```

> 成功回调只代表**已发起打开编辑器的请求**，用户还可能编辑或取消，不代表编辑器一定显示、用户已点击发布或笔记已通过审核。不要据此标记作品已发布。

### 失败处理

区分媒体组合、字段或大小非法等参数/超限失败与文件暂存失败。前者修正输入，后者核对媒体句柄有效性及暂存结果；不要套用相册单文件额度来判断发布笔记的媒体上限；素材过大时先按发布入口要求压缩。
