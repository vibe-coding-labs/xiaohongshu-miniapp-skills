# 静态资源优化

按加载需求组织 assets 目录，降低主包下载体积。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-asset-optimization)

## 2.7 静态资源优化策略

按加载需求选择参与优化的静态资源，将它们作为独立文件放进 `assets/` 目录，使用本地路径引用并完整打包上传，
即可在平台启用该策略的范围内享受**主包体积优化**，减少打开小工具时需要随主包下载的内容。
**不要求把所有资源都放进 `assets/`**：应综合首屏依赖、资源重要性、体积与实际加载表现，兼顾主包大小和首屏体验。
开发者按正常流程上传发布即可，无需额外接入。

> [!NOTE]
> **最低支持客户端 9.53.3**。适用范围以平台发布通知为准。
> 该策略仅对新发布生效，存量作品需重新发布后才能参与优化。
> 资源文件类型仍须符合 [§2.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading.md#section-2-6-资源加载规则)，页面仍不能直接访问外部服务或 CDN。

### 按这四步准备上传包

1. **先判断哪些资源适合参与优化，再决定存放位置。** 首屏强依赖、非常重要且体积小的资源，可以放在 `assets/` 之外随主包下发， 不参与这项优化，减少首屏等待资源取回的影响。 体积较大、非首屏或可延后加载的图片、字体等资源，可优先考虑放进包根目录的 `assets/`，并按需分子目录。 对首屏必需但体积较大的资源，也应结合实际加载表现权衡，不能仅凭体积或文件类型决定位置。 入口 HTML、入口 JS / CSS 仍放在该目录之外。
2. **参与优化的资源使用独立文件，不做 base64 内联。** 不把这些待优化的静态资源嵌进 HTML、CSS 或 JS；内联资源不参与这项优化。 选择随主包下发的资源可继续使用包内文件路径，无需为了不参与优化而改成内联。 运行时选图预览、Canvas 导出等场景仍可使用 §2.6 允许的 `data:` / `blob:`。
3. **按本地路径引用，不替换成网络地址。** 例如随主包下发的资源使用 `./critical/logo.svg`，根页面的参与优化资源使用 `./assets/detail.webp` 或同源 `/assets/detail.webp`（入口和普通资源保持相对路径）；CSS 中的相对路径按样式表所在位置填写。动态拼接路径（如 `image.src = "/assets/" + i + ".png"`）也可以，但必须确保对应文件实际进入最终上传包。
4. **完整打包，再按正常流程上传发布。** 上传 zip 中必须包含全部资源，不能自行删掉 `assets/`。

### 上传包与引用示例

上传包示例：假设 `logo.svg` 是首屏强依赖、重要且体积小的标识，选择随主包下发；
详情页大图 `detail.webp` 和非首屏装饰字体 `decoration.woff2` 选择参与优化。
`critical/` 只是示例中的自定义目录名，也可使用其他位于 `assets/` 之外的包内路径。

```text
小工具上传包根目录/
├── index.html
├── app.js
├── style.css
├── critical/
│   └── logo.svg
└── assets/
    ├── detail.webp
    └── fonts/
        └── decoration.woff2
```

```html
<!-- index.html -->
<link rel="stylesheet" href="./style.css">
<!-- 首屏关键小图标：随主包下发 -->
<img src="./critical/logo.svg" alt="标识">
<!-- 详情页大图的引用路径：参与优化 -->
<img src="/assets/detail.webp" alt="详情图">
<script src="./app.js"></script>
```

### 离线回退

**参与优化的资源不保证全部离线可用**。页面应为资源加载失败准备占位提示或重试入口，
不要依赖用户曾经打开过小工具就一定能再次离线加载全部资源。
