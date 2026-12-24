# H5 兼容与跨端适配

处理 Chrome 61、现代 CSS、触摸、滚动和安全区差异。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-compatibility)

## JavaScript

Android 最低按 Chrome / WebView 61 交付，源码可直接采用 ES2017（包括 `async` / `await`）。对象展开、可选链、空值合并、BigInt 字面量等较新语法用已有构建链转译；也要检查第三方依赖、经典 Worker 和分片产物。
转译处理语法。`ResizeObserver` 等较新 Web API 仍须检测并提供回退；例如容器尺寸监听可退回 `resize` 事件。直接交付静态文件时，按基线编写并按需局部增强。

## CSS 和跨端布局

| 功能 | 基线做法 | 增强或核验方式 |
| --- | --- | --- |
| Flex 间距 | 子项 `margin` | 实际测量 Flex 布局行为后启用 `gap`。`CSS.supports()` 只能判断语法，无法区分 Grid gap 和 Flex gap。 |
| 容器查询、`:has()` | 普通媒体查询、显式 class | 按能力启用局部增强。 |
| Subgrid、`@layer`、CSS Nesting、`@property` | 普通 Grid、Flex 和展开后的样式 | 核对构建链实际产物，核心样式在目标客户端可解析。 |
| `aspect-ratio`、动态视口单位 | 尺寸或比例占位，先用 `%` / `100vh` | 软键盘影响核心视口时测实际高度，保留基础高度回退。 |
| `min()`、`max()`、`clamp()`、逻辑属性 | 固定值、百分比或 `calc()`，先写物理方向属性 | 按媒体查询分档，再追加增强声明。 |
| 现代颜色、背景模糊、`overflow: clip` 与 `:focus-visible` | 基础颜色、可读实色背景、`overflow: hidden` 和 `:focus` | 先确保对比度、裁剪和键盘焦点可用，再按能力增强。 |
| 安全区 | 先给正常留白 | 配合 `viewport-fit=cover`，组合模拟器注入的 `--safe-area-inset-*` 与真机 `env()`；需要避让宿主按钮时查 [getWindowInfo](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-window-info.md)。 |
| 点击、拖拽、滚动 | 主要操作可触摸，滚动区域尺寸明确 | 优先 Pointer Events，按需回退触摸事件。在拖拽区域局部设置 `touch-action`，保留其他区域的滚动。 |

Autoprefixer 可补前缀。现代布局仍要设计基础样式和局部增强。交付时分别验证软键盘、长文本、触摸与滚动、顶部宿主按钮遮挡、媒体播放和授权取消后的核心流程。PC 浏览器用于初步冒烟，容器验收以创服模拟器及 Android、iOS 真机为准。
使用可滚动容器时明确高度和 `overflow-y: auto`，由宿主控制纵向回弹。监听软键盘造成的高度变化时先检测 `visualViewport`，并保留静态高度回退。

涉及平台访问条件时，先通过 [客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md) 获取并比较客户端版本，再检查方法和处理失败。
