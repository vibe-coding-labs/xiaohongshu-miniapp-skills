# 渲染与交互

定位长列表、动画重绘、布局和交互性能问题。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-rendering)

## 7.5 DOM 与 CSS 渲染

### 长列表与动画开销

- **长列表滚动卡顿。** 只渲染当前页或可见项，先读布局再批量写 DOM。 对比强制布局次数、滚动帧间隔和焦点保留。 [Chrome 团队 · 布局抖动](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)
- **动画频繁重绘。** 位移和透明变化优先用 `transform` 与 `opacity`。 为图片和占位预留尺寸，结合性能记录检查大面积滤镜与透明叠加。 [Chrome 团队 · 高性能 CSS 动画](https://web.dev/articles/animations-guide)
