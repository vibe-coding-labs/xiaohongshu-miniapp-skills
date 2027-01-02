# 资源加载规则

了解脚本、样式、图片、字体、Worker 和文件类型的加载限制。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading)

## 2.6 资源加载规则

小工具页面不能直接访问外网，容器对页面**如何加载各类资源**有明确约束（对应浏览器
CSP 限制）。所有静态资源须完整放入上传包；入口及普通包内资源使用相对路径引用，外移资源放在包根 `assets/` 目录，从根页面可引用 `./assets/detail.webp` 或同源 `/assets/detail.webp`；
启用 [§2.7 静态资源优化策略](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-asset-optimization.md)时，由容器透明处理外移资源的取回。
另按类型额外允许 `data:` / `blob:` 等内存来源。

### 各类资源的加载方式

| 资源类型 | 允许的加载方式 | 不允许 |
| --- | --- | --- |
| 脚本 `<script>` | ✅ 引用包内脚本&#10;✅ `<script src="./app.js">`（同源外链） | 🔴 内联 `<script>...</script>`&#10;🔴 行内事件 `onclick="..."` 等、`javascript:` URI&#10;🔴 `eval()` / `new Function()`、WebAssembly&#10;🔴 外部域名脚本、`data:` / `blob:` 脚本 |
| Worker 入口脚本 | ✅ 客户端 9.53 及以上，可引用上传包内的 classic Worker 脚本，接入方式见 §2.8。 | 🔴 module Worker、外部域名、`data:` / `blob:` 和运行时生成的临时脚本 |
| 样式 `<style>` / `<link>` | ✅ 内联 `<style>`、`style="..."` 行内样式&#10;✅ 引用包内样式表 | 🔴 外部域名样式表 |
| 图片 `<img>` / CSS 背景图 | ✅ 包内图片&#10;✅ `<img src="./a.png">`&#10;✅ `data:` URI（base64 内嵌）&#10;✅ `blob:`（`createObjectURL` 内存对象，如选图预览） | 🔴 外部域名图片 |
| 音视频 `<video>` / `<audio>` | ✅ 已通过当前账号创服上传校验的包内媒体文件；参与静态资源优化的媒体见 [§2.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-asset-optimization.md) | 🔴 外部域名媒体、`data:` / `blob:` 媒体 |
| 字体 `@font-face` | ✅ 包内字体文件 | 🔴 外部域名字体 |
| `iframe` / `object` | 🔴 全部禁止 | — |

### 支持的文件类型

服务端默认基础后缀如下；创服上传校验以当前账号实际入口为准：

| 文件类型 | 原因 |
| --- | --- |
| `.html` | 小工具主体，必须有且只有一个入口文件 |
| `.css` | 样式文件，可内联，也可用包内样式表引用 |
| `.js` | 脚本文件，必须外置并通过包内路径引用，不允许内联脚本 |
| `.png` / `.jpg` / `.jpeg` / `.gif` / `.webp` / `.svg` | 图片资源；需要参与静态资源外移时，以独立文件放入 `assets/`，不要 base64 内联 |
| `.woff` / `.woff2` | 字体文件，本地字体场景 |
| `.json` | 静态数据文件，部分小工具需要读取本地配置数据 |

音视频等额外后缀能否随包上传，以当前账号创服入口校验为准。播放器或文件 API 能处理某种格式，不代表该后缀允许上传。

### 实践要点

- **脚本必须外置**：容器禁止内联脚本与行内事件处理器，请把 JS 写进包内 `.js` 文件用 `<script src>` 引入，事件绑定改用 `addEventListener`（不要用 `onclick=` 属性）。
- **样式可内联**：`<style>` 和 `style="..."` 都能用，无需外置。
- 选图预览用 `<img src>` 配 `data:` 或 `blob:` 均可显示（如 `FileReader.readAsDataURL` 或 `URL.createObjectURL`）。

> [!NOTE]
> 页面不能直连外部 CDN。请将资源**完整放入上传包**，入口和普通资源使用相对路径，外移资源从根页面使用 `./assets/` 或同源 `/assets/` 路径；
> 平台如何分发 `assets/` 资源，见下节。
