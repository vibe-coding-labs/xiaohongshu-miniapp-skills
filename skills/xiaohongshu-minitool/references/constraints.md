# 静态约束与兼容检查

上线前用来兜住最容易出事的容器规则。细节与例外见 `docs/official/capability-resource-loading.md`、`docs/official/unavailable-capabilities.md`、`docs/official/capability-compatibility.md`。

## 错误级（会被容器拦截，必须改）

| 检查 | 原因 |
| --- | --- |
| HTML 内联 `<script>…</script>`（除 `<script type="application/ld+json">` / `<script type="application/json">` 这类数据块） | 容器禁止内联脚本 |
| 行内事件 `onclick=` 等 `on*` 属性 | 禁止行内事件处理器 |
| `javascript:` URI | 禁止 |
| `eval()` / `new Function()` / `WebAssembly` | 禁止动态执行 |
| 外域脚本/样式/图片/字体引用（`http(s)://`、`//xxx`） | 页面不能联网，资源必须装包 |
| `fetch` / `XMLHttpRequest` / `WebSocket` / `EventSource` / `navigator.sendBeacon` | 网络请求全禁 |
| `<iframe>` / `<object>` / `<embed>` | 全部禁止 |
| `<base href>` | 破坏相对路径，禁止 |
| 根绝对路径引用（`src="/app.js"`、`href="/x.css"`） | 只能包内相对路径 |
| 包内出现非白名单文件类型（如 `.pem`、`.exe`、`.zip`、`.map`、`.ts`） | 只允许白名单类型 |
| ZIP 根无 `index.html` 或存在多个 `.html` 顶层入口 | 入口必须唯一且在根 |

## 警告级（不拦截但会踩坑）

| 检查 | 建议 |
| --- | --- |
| `ResizeObserver` / `IntersectionObserver` 直接使用未检测 | 加 `in window` 检测并回退 `resize` 事件 |
| flex `gap` / `:has()` / `clamp()` / 容器查询 / 逻辑属性 | 保留基础写法，作为增强 |
| 可选链 `?.` / 空值合并 `??` / `BigInt` / `??=` 等 ES2020+ 语法 | 由构建链转译到 ES2017；静态文件直出时避免 |
| `localStorage` / `sessionStorage` / `indexedDB` / `document.cookie` | 正常业务改用容器 Storage；仅在明确低版本时走兼容路径 |
| `navigator.clipboard` / `execCommand` / `Fullscreen API` / `Wake Lock` | 均禁用，换平台 API 或改交互 |
| `a[download]` / Blob 下载 | 改用相册保存 API |
| `window.open` | 禁止 |
| 内联 base64 图片过大（> 100 KiB 解码后） | 拆成独立包内文件 |
| 入口脚本或分片 > 300 KiB | 评估拆分/削减依赖 |
| 单文件 > 2 MiB、文本合计 > 5 MiB | 评估解析成本，按 `performance-budget` 处理 |

## 兼容基线提醒

- 目标内核 Chrome / WebView 61：`async/await` 可用（ES2017），对象展开/可选链/`Array.prototype.flat` 等需要转译或 polyfill。
- 触摸与滚动：主要操作必须可触摸；滚动容器需明确高度；拖拽区域局部设 `touch-action`。
- 安全区：`viewport-fit=cover` + `--safe-area-inset-*` + `env()`；顶部按钮避让用 `getWindowInfo` 实测，不硬编码。
- 软键盘：监听 `visualViewport` 前先检测，保留静态高度回退。

这些静态检查覆盖不到运行时行为。`scripts/lint-h5.mjs` 跑完仍要在模拟器/真机验证交互、授权取消、后台切换等场景。
