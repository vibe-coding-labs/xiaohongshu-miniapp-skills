# 官方资料之外：外链清单与「为什么读」

官方文档正文里引用了 24 个站外链接。本文把它们按主题登记下来，说明每一篇**为什么值得读**、读哪一节、以及在小工具场景下要注意的差异。`scripts/check-docs.mjs --links` 会拿这份清单反查 `docs/official/*.md`：正文里出现、但这里没登记的链接会被报出来（反之亦然）。

> 其中有一个不是「读物」而是**平台下发的资源包**：`image-creation-faq` 正文两次给出的 `fe-video-qc.xhscdn.com/fe-platform-file/<hash>` 是官方图像创作 Skill 的 ZIP 直链，给 Agent 下载后再读包内的 `SKILL.md` 与 `references/*.md`。它登记在第 1 节末尾，因为同属「官方入口」，但不该按技术文章去读。

> 站内链接不在这里：`docs/official/*.md` 之间互指的 `miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/<slug>` 由 `docs/official/<slug>.md` 本地快照承接；四个 Agent 入口（`install.md` / `skill.md` / `llms.txt` / `docs/topics.json`）另有本地快照，见 `docs/` 与 `docs/manifest.json` 的 `entries`。

## 1. 官方站外入口（必须知道的账号与工具）

| 链接 | 为什么读 | 对应官方文档 |
| --- | --- | --- |
| [小红书创作服务平台 · Builder Hub → 小工具](https://creator.xiaohongshu.com/new/red-app) | 上传 ZIP、勾选权限、查看审核与发布状态的唯一入口。开发前先确认账号能进入「小工具」页；权限没勾选，线上调用会被拦截（见 `notice-permission-check`） | `container-runtime` §1 |
| [npm registry](https://registry.npmjs.org/) | 安装 `@skillbuilder/minitool-cli` 时必须显式 `--registry=https://registry.npmjs.org/`，否则国内默认镜像可能拿不到最新版本 | `agent-setup` / `install.md` |
| [小红书 · 图像创作 Skill 资源包（ZIP 直链）](https://fe-video-qc.xhscdn.com/fe-platform-file/104101b8329an41efk406cjaj7oo000000000031crhr28) | 不是文章，是平台下发的**资源包**：`image-creation-faq` 的「复制给 Agent」口令让 AI 下载并解压它，读包内 `minitool-image-creation/SKILL.md`、`references/platform.md`、`references/composition.md`，用来排查选图、草稿保存、图片/视频导出的线上问题。链接里是内容哈希，官方换包后地址会变；下载失败就向用户要完整 ZIP，不要把 Skill 文件打进小工具代码包 | `image-creation-faq` |

## 2. 启动与首屏（performance-startup 的三条外链）

| 链接 | 为什么读 | 对应官方文档 |
| --- | --- | --- |
| [Chrome 团队 · 关键渲染路径](https://web.dev/learn/performance/understanding-the-critical-path) | 解释首屏为什么被阻塞、如何压缩关键路径。小工具的首屏目标（2 MiB、暖启动 1 s 量级）就是按这套模型定的 | `performance-startup` §2 |
| [WHATWG · 脚本执行顺序](https://html.spec.whatwg.org/multipage/scripting.html) | 弄清 `defer` / `async` / 模块脚本的执行时机。容器只允许外置脚本且要求 ES2017 IIFE，理解这一节才能正确安排「旁路脚本」与主脚本 | `performance-startup` §2 |
| [Chrome 团队 · 拆分长任务](https://web.dev/articles/optimize-long-tasks) | 单帧超过 50 ms 的可交互延迟来源；小工具首屏解析、大 JSON 反序列化、Canvas 初始化都要按长任务来切 | `performance-startup` §2 |

## 3. 资源与构建（performance-build / performance-resources）

| 链接 | 为什么读 | 对应官方文档 |
| --- | --- | --- |
| [webpack · 代码分片](https://webpack.js.org/guides/code-splitting/) | 决定哪些代码进首屏包、哪些做延迟加载；但小工具**不能联网按需取 chunk**，只能预置并在运行时 `import()` 本地文件 | `performance-build` §7.3 |
| [webpack · target](https://webpack.js.org/configuration/target/) | 编译目标必须对齐 Chrome 61 / ES2017。默认 target 会注入更现代的运行时助手，导致老 WebView 直接白屏 | `performance-build` §7.3 |
| [webpack · 资源模块](https://webpack.js.org/guides/asset-modules/) | 图片、字体、JSON 如何被内联或落地成文件。小工具只收 `.png .jpg .gif .webp .svg .woff .woff2 .json`，且路径必须相对 | `performance-build` §7.3 |
| [Vite 6 · Build Options](https://v6.vite.dev/config/build-options) | `target`、`assetsInlineLimit`、`cssCodeSplit`、`rollupOptions.output.format` 的正确写法；Vite 默认 ESM 与 `modulepreload` 在 Chrome 61 上不可用，必须显式降级 | `performance-build` §7.3 |
| [阿里云 OSS · 受控素材上传（预签名 URL）](https://www.alibabacloud.com/help/en/oss/user-guide/upload-files-using-presigned-urls) | 官方在「素材外移」场景里举的例子：重素材放 OSS，运行时通过平台侧受控的签名 URL 获取。**小工具页面自身不能发请求**，必须走平台提供的下载/文件接口 | `performance-resources` §7.4 |

## 4. 框架与引擎（performance-frameworks）

| 链接 | 为什么读 | 对应官方文档 |
| --- | --- | --- |
| [React · hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot) | 想「首屏静态 HTML + 客户端接管」时的正确姿势；挂载点清空会造成首屏白闪与输入丢失，正好是官方警告的那类问题 | `performance-frameworks` §7.5 |
| [Vue · 性能指南](https://vuejs.org/guide/best-practices/performance.html) | 构建期模板编译、按需导入、大列表虚拟化。Vue 3 运行时体积与响应式开销在低端机上是主要成本 | `performance-frameworks` §7.5 |
| [PixiJS 8 · 性能实践](https://pixijs.com/8.x/guides/concepts/performance-tips) | 图集与批处理、滤镜范围、混合状态切换、动态文字更新。2D 游戏/海报类工具的性能上限几乎全在这里 | `performance-frameworks` §7.5 |
| [Three.js · WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) | **r163 起仅支持 WebGL 2**，而容器对 WebGL 的支持要按 `webgl-boundaries` 分档判断；锁版本前先用这一页确认渲染器、材质、加载器与扩展要求 | `performance-frameworks` §7.5 |

## 5. WebGL 与图形（webgl-boundaries / performance-games）

| 链接 | 为什么读 | 对应官方文档 |
| --- | --- | --- |
| [MDN · WebGL 最佳实践](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) | 纹理与显存预算的总纲；小工具里显存是硬约束，超了就掉帧或直接黑屏 | `performance-resources` §7.4 |
| [MDN · 批处理绘制](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#batch_draw_calls) | 减少 draw call 的具体手段（合批、图集、实例化），对应官方「帧循环」要求 | `performance-games` §7.6 |
| [MDN · 绘制到更小的后备缓冲区](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#consider_rendering_to_a_smaller_back_buffer) | 按 DPR 上限渲染再放大，是低端机最有效的单点优化 | `performance-games` §7.6 |
| [Khronos · ANGLE_instanced_arrays](https://registry.khronos.org/webgl/extensions/ANGLE_instanced_arrays/) | WebGL 1 上做实例化的唯一通路；用它之前必须运行时探测扩展是否可用 | `performance-games` §7.6 |
| [Khronos · KHR_parallel_shader_compile](https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile/) | 异步编译着色器，避免启动卡顿；同样需要探测 | `performance-games` §7.6 |
| [Khronos · EXT_disjoint_timer_query_webgl2](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) | 只用于诊断的 GPU 计时；生产中禁止同步回读（会造成管线停顿） | `performance-games` §7.6 |

## 6. 渲染与性能指标（performance-rendering / performance-metrics）

| 链接 | 为什么读 | 对应官方文档 |
| --- | --- | --- |
| [Chrome 团队 · 布局抖动](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing) | 长列表滚动卡顿的典型原因：读写交替触发强制重排。小工具里列表页几乎都会踩 | `performance-rendering` §7.7 |
| [Chrome 团队 · 高性能 CSS 动画](https://web.dev/articles/animations-guide) | 只用 `transform` / `opacity` 做动画，预留图片尺寸，避免大面积滤镜与透明叠加 | `performance-rendering` §7.7 |
| [W3C · Paint Timing](https://www.w3.org/TR/paint-timing/) | 首屏绘制指标（FP/FCP）的定义，官方指标表直接引用 | `performance-metrics` §7.8 |
| [W3C · User Timing](https://www.w3.org/TR/user-timing/) | 自定义打点（`performance.mark` / `measure`）的规范，用来量首屏分段与关键交互耗时 | `performance-metrics` §7.8 |
| [Chrome 团队 · Web Vitals](https://web.dev/articles/vitals) | LCP/INP/CLS 的口径；容器内没有网络请求，LCP 主要由本地资源解码决定 | `performance-metrics` §7.8 |

## 读法建议

1. **先读官方对应章节**（上表第三列的 slug + 章节号），外链只作为机制解释与实现细节补充。
2. 外链都是**通用 Web 技术**，不含小红书平台规则；平台规则一律以 `docs/official/` 为准。
3. 外链内容会随时间变化（Three.js 版本、web.dev 迁移、Vite 文档版本号）。需要精确行为时以官方文档里的写法为准，外链只作参考。
4. 离线开发时不必打开这些链接：本文件已把「哪一条在哪种场景下有用」写清楚，需要细节再查。
