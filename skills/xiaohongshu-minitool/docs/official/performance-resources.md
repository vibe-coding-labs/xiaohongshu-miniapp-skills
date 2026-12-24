# 资源与包体

控制主包、静态资源、平台托管与 OSS 素材成本。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-resources)

## 7.2 资源体积、平台托管与 OSS

### 案例：首屏标识随主包，详情大图按需取回

将小型关键标识放在 `critical/`，将可延后的详情图独立放入 `assets/`，
用户打开详情时再加载。完整 ZIP 同时包含两类文件。符合条件时由平台透明分发，页面始终引用包内路径。
对比原方案与外移方案的主包耗时（可观测时）、核心就绪、详情首次打开和弱网回退。
[§2.7 平台策略、适用版本及示例](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-asset-optimization.md#section-2-7-静态资源优化策略)

### 案例：大型游戏美术源文件用 OSS 管理

设计原件可放在团队授权的 OSS。构建环境下载锁定版本并校验哈希，按显示尺寸转码，只把所需的白名单素材装进 ZIP。
首关离线必需素材随主包，后续关卡图片可参与平台优化。小工具运行时继续使用包内路径，
OSS 管理和平台外移都遵循 [§2.6 资源加载规则](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading.md#section-2-6-资源加载规则)。

分别检查上传 ZIP、解压后的文本和首屏解码成本。以 RGBA8 为例，2048 × 2048 的单份像素数据约占
16 MiB，实际还可能有额外拷贝或 GPU 资源。先裁尺寸、去重，再评估压缩和分发。
[MDN · 纹理与显存预算](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) ·
[阿里云 OSS · 受控素材上传](https://www.alibabacloud.com/help/en/oss/user-guide/upload-files-using-presigned-urls)
