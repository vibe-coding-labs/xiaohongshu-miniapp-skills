# 媒体与文件

了解摄像头、麦克风、文件选择和音视频播放能力。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-media)

## 2.3 媒体与文件

### 文件选择、录制和播放

| 能力 | 用法 | 说明 |
| --- | --- | --- |
| 摄像头 | `getUserMedia({ video })` | 需用户在系统弹窗中授权 |
| 麦克风 | `getUserMedia({ audio })` | 需用户在系统弹窗中授权 |
| 选择图片 / 拍照 | `<input type="file">` | 系统选择器接管；图片、视频的筛选及多选按端上实际支持，`accept` 与 `multiple` 不是双端一致的保证 |
| 相册选材 | [`chooseMedia`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-choose-media.md) | iOS / Android 9.59.0+ 可选图片、视频或实况照片，返回临时文件路径 |
| 音视频播放 | `<video>` / `<audio>` | 支持内联播放 |

### 能播放、能录制、能保存

- 以上能力分别判断：`video` 或 `audio` 能播放某种格式，不代表录制器能生成它，也不代表相册一定能写入。
- 录制前检查目标 MIME（例如 `MediaRecorder.isTypeSupported(mimeType)`，先确认方法存在），再短录分别验证实际音轨、视频轨、入册与回放；不要仅凭扩展名或 MIME 声明确认录制成功。
- 保存前检查媒体引用、大小和[相册单文件额度](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-save-media.md)，逐项判断回执。首次保存可能有授权提示，但无需预先打开主 App 的发布相册。
- 目标格式无法生成时保留图片或海报路径，并向用户说明可用的导出方式，不虚报视频已生成。

### 网页选材

iOS 与 Android 的网页文件选择器对 `accept` 和 `multiple` 的处理可能不同。选择器只面向图片和视频；分别在目标客户端验证筛选与多选，读取 `input.files` 核对实际类型和数量。取消时保留上次素材。需要指定选材数量、媒体类型或选择实况照片时，使用公开接口 [chooseMedia](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-choose-media.md)（小红书 iOS / Android 9.59.0+），不套用内部选材的配额。
