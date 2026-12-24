# 启动与首屏

优化首屏结构、分阶段启动、加载状态与失败回退。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-startup)

## 7.1 首屏与分阶段启动

### 静态首屏与脚本调度

WebView 从 `index.html` 解析内容。把标题、用途和可预先确定的结构直接写进入口，使用少量关键 CSS
和系统字体。明确哪些资源必须等、哪些功能可以晚些初始化。经典外置脚本可用
`defer` 避免阻塞 HTML 解析，但其执行仍会占用主线程，重任务应分批并让出主线程。

### 案例：拼图小游戏先显示规则，再开放第一关

初始 HTML 显示规则、状态文案和棋盘占位。入口脚本先绑定交互，再分批准备第一关，真正可操作时更新状态。
启动失败保留规则并给出重试，后续关卡按需加载。进度未知时显示具体阶段，只有总量可计算时才显示百分比。
延迟或禁用入口脚本检查静态首屏，正常运行时再录屏验证首次内容和首关可玩。

### 首屏实现示例

```html
<h1>拼图练习</h1>
<p>移动拼块，完成第一张图。</p>
<div id="board" aria-busy="true"></div>
<p id="status" role="status">正在准备第一关…</p>
<script defer src="./bootstrap.js"></script>
```

[Chrome 团队 · 关键渲染路径](https://web.dev/learn/performance/understanding-the-critical-path) ·
[WHATWG · 脚本执行顺序](https://html.spec.whatwg.org/multipage/scripting.html) ·
[Chrome 团队 · 拆分长任务](https://web.dev/articles/optimize-long-tasks)
