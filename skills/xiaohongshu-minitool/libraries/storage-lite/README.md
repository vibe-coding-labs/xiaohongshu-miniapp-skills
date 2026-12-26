# storage-lite

平台 Storage 安全封装（三级守卫 + QUOTA/UNSUPPORTED 分类 + 会话内兜底）

| 项 | 值 |
| --- | --- |
| 文件 | `storage-lite.js` |
| 全局名 | `window.StorageLite` |
| 体积 | 5.8 KiB / gzip 2.1 KiB |
| 替代 | 无（平台专属，必须自己写守卫） |
| 引入方式 | 经典脚本：`<script src="./storage-lite.js"></script>`（禁止内联脚本） |

> 依赖：需要先加载 `templates/_shared/platform.js`（提供 `window.XhsPlatform`）。

完整 API 与用法见仓库里的 `references/library-catalog.md` §2；冒烟覆盖见 `scripts/test-templates.mjs`
（库的语法/禁用 API/全局名由 `scripts/regress.mjs` 第 6 项检查）。
