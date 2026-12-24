# 媒体与文件

了解摄像头、麦克风、文件选择和音视频播放能力。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-media)

## 2.3 媒体与文件

### 文件选择、录制和播放

| 能力 | 用法 | 说明 |
| --- | --- | --- |
| 摄像头 | `getUserMedia({ video })` | 需用户在系统弹窗中授权 |
| 麦克风 | `getUserMedia({ audio })` | 需用户在系统弹窗中授权 |
| 选择图片 / 拍照 | `<input type="file">` | 系统选择器接管，**仅支持选择图片和视频**（无论 accept 如何设置） |
| 音视频播放 | `<video>` / `<audio>` | 支持内联播放 |
