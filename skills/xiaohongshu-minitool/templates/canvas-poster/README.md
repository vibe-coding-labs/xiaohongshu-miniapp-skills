# canvas-poster — Canvas 海报生成器

零依赖、零构建，直接就是可上传的小工具包（根目录只有 `index.html`）。

## 适用场景

- 文字海报 / 金句卡 / 打卡图 / 成绩单
- 任何「Canvas 画图 → 保存相册 / 发笔记 / 分享」的流程

## 能跑通什么

| 能力 | 最低客户端 | 文件里的位置 |
| --- | --- | --- |
| `saveImageToPhotosAlbum` | 9.42（`9420`） | `poster.js` → `saveToAlbum()` |
| `writeTempFile` → `postNote` | 9.42 | `poster.js` → `postNote()` |
| 窗口信息 / 安全区 | 9.49（`9490`） | `platform.js` → `applySafeArea()` |

版本不够或方法缺失时：按钮提示「当前版本暂不支持…」，不会回退浏览器存储、不会假装保存成功。

## 本地预览（带 Mock）

```sh
# 在 skill 目录下
node scripts/dev-server.mjs --dir templates/canvas-poster
# 打开 http://127.0.0.1:8787/
# 低版本预览：--client-version 9.41.0     保存按钮应提示不支持
# 失败注入：  --fail saveImageToPhotosAlbum --fail-code saveImageToPhotosAlbum=20001
```

## 改配置

| 想改什么 | 动哪里 |
| --- | --- |
| 标题默认值 / 长度上限 | `poster.js` 顶部 `state.title`、`index.html` 的 `maxlength` |
| 配色 | `poster.js` 的 `STYLES` 三个对象 |
| 尺寸比例 | `poster.js` 的 `RATIOS`；同时检查 `index.html` 的 canvas 默认宽高 |
| 版式结构（加 logo、二维码、多行副标题） | `drawPoster()` |
| 发布文案 | `postNote()` 里的 `content` / `pageType` |

## 注意事项

- **海报不要太大**：`toDataURL` 出来的 base64 直接传平台，单条超过 100 KiB 建议先 `writeTempFile` 换路径（模板已经这么做了）。Canvas 宽高按实际展示尺寸设，不要盲目 2 倍/3 倍。
- **保存必须由点击同步触发**：不要 `setTimeout` 后再调用相册保存，容易失去用户手势。
- **emoji / 特殊字体**：容器里没有网络字体，用系统字体；emoji 在不同机型字形不同，重要文字避免依赖 emoji。
- `platform.js` 与 `templates/_shared/platform.js` 是同一份，改守卫逻辑请改共享层再复制。

## 打包

```sh
node scripts/lint-h5.mjs --dir templates/canvas-poster
node scripts/pack.mjs --dir templates/canvas-poster --out ./poster.zip
```
