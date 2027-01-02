# ZIP 打包与验收

核对入口、文件路径、包体上限和上传前校验。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-zip)

## 包结构和引用

- ZIP 中仅有根目录的一个 `index.html`，其余静态文件可分目录。入口保留 viewport 和 JS 执行前可见的内容，从实际输出目录压缩其内容。
- 按 [资源加载规则](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading.md) 核对文件白名单。HTML 只引用包内经典脚本，使用包内相对路径；排除内联脚本、行内事件、`<base>`、外域引用，以及源码、source map、构建配置、依赖目录和版本控制文件。入口及普通资源禁止根绝对路径；参与外移的资源按专题从根页面引用 `./assets/` 或同源 `/assets/` 路径。
- 核对 HTML、CSS、脚本和延迟分片引用均存在、大小写一致。使用 `assets/` 外移时仍随 ZIP 上传，见 [平台托管条件](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-asset-optimization.md)。

```sh
test -f ./dist/index.html && test ! -e ./tool.zip && (
  cd ./dist && zip -r ../tool.zip . -x '.DS_Store' '*/.DS_Store'
)
```

## 交付验收

有 CLI 时执行 `redminitool upload --file ./tool.zip --type pkg --dry-run --json`，校验结构、完整性和体积并回显摘要。

| 检查层级 | 说明 |
| --- | --- |
| CLI 本地预检 | ZIP 非空且最多 10 MiB、解压最多 30 MiB、最多 2,000 个条目；单位按实际文件字节计算 |
| 创服上传门禁 | 按当前账号实际创服入口校验文件类型、包结构和体积；额外后缀须经实际入口确认，CLI 预检通过不代表创服上传一定通过 |
| 性能建议 | 不是上传门禁，具体目标和警告值见 [性能预算](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-budget.md) |

没有 CLI 时，先用 `wc -c` 与 `unzip -l` 检查压缩包、解压量和条目数，再用 `unzip -t` 检查完整性。用 `unzip -Z1` 查入口、重复条目、绝对路径及 `..` 路径段，用 `unzip -Z -l` 排查符号链接。

同一产物先验证静态首屏、JS 启动、断网或初始化失败时的降级和核心交互，再用创服模拟器及 Android、iOS 真机验收。记录 ZIP 路径、大小、校验结果，以及哪些环境还需验证。

作品使用 Canvas 或 WebGL 时，同一 ZIP 提交前请在 Android 真机完成[图形稳定性自检](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/webgl-boundaries.md#section-android-小工具图形稳定性自检-canvas-2d-webgl)。
