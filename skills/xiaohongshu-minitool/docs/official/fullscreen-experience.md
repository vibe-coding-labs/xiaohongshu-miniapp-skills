# 全屏笔记体验

设计笔记预览和进入后的核心操作，处理宿主按钮、安全区及分享限制。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/fullscreen-experience)

## 预览与首屏操作

全屏笔记预览先展示工具的用途和代表性内容，进入后让主要操作直接可达。照片工具可以展示有标注的示例效果和「选择照片」入口；长内容保持自然滚动。9:15 可作为观察尺寸，最终按实际容器和内容布局。

## 宿主按钮与安全区

预览热区、进出动画和准入授权由宿主管理。H5 负责工具内容、业务交互和视觉连续性。标题或操作贴近顶部时，按客户端版本用 [getWindowInfo](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-window-info.md) 获取容器尺寸、安全区和可见宿主按钮，调整留白与操作位置。

## 媒体、权限与分享

需要相机、录音或分享时，按 [媒体能力](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-media.md) 和 [分享](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-share.md) 的适用场景、权限与失败路径实现。在真机观察预览能否说明用途、进入前后主体是否连贯、主要操作是否被遮挡。
