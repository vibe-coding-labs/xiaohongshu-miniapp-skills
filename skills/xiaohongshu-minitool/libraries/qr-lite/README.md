# qr-lite

离线二维码编码（版本 1~10、L/M/Q/H、UTF-8），已对拍 Python qrcode 逐模块一致

| 项 | 值 |
| --- | --- |
| 文件 | `qr-lite.js` |
| 全局名 | `window.QrLite` |
| 体积 | 16.8 KiB / gzip 5.8 KiB |
| 替代 | qrcode / qrcode-generator |
| 引入方式 | 经典脚本：`<script src="./qr-lite.js"></script>`（禁止内联脚本） |

完整 API 与用法见仓库里的 `references/library-catalog.md` §2；冒烟覆盖见 `scripts/test-templates.mjs`
（库的语法/禁用 API/全局名由 `scripts/regress.mjs` 第 6 项检查）。
