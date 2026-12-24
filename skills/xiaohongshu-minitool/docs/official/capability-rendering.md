# 页面与渲染

了解 HTML、CSS、脚本、Canvas、WebGL 和文本选择等页面能力。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-rendering)

## 2.1 页面与渲染

### HTML、脚本与绘制能力

| 能力 | 说明 |
| --- | --- |
| HTML / CSS / JS | 可使用兼容目标内且容器允许的能力；语法转译、API 检测与 CSS 增强须分别处理，详见 [§2.2](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-compatibility.md) |
| 内联样式 | `<style>` 与 `style=""` 均可用 |
| 页面内脚本 | 页面自带的脚本可正常执行 |
| Canvas 2D | `canvas.getContext('2d')`，完整支持 |
| WebGL | `getContext('webgl' / 'webgl2')`，纯渲染可用（能力边界见 §5） |
| 文本选择 | 不限制 |
