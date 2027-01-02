# 性能预算与降级

区分上传门禁、资源预算和真机指标，设计 WebGL 降级路径。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-budget)

## 包体和解析成本

| 检查项 | 阈值和处理 |
| --- | --- |
| 最终 ZIP | CLI 本地预检最多 10 MiB，性能目标建议不超过 2 MiB；创服上传以实际门禁为准。 |
| `.html` / `.css` / `.js` / `.json` | 单文件超过 2 MiB 或解压文本合计超过 5 MiB 时，检查解析与内存开销。 |
| 单条 Base64 | 按解码后的字节数计算，超过 100 KiB 优先用独立包内资源，超过 1 MiB 须拆分。 |

长列表使用分页或虚拟滚动。静态数据优先裁掉非必要字段，索引在构建期生成，非首屏工作分批。图片按实际尺寸压缩，音视频按需创建并释放，结合 [资源加载规则](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading.md) 核对允许的来源和文件类型。

## WebGL 初始预算

| 指标 | 默认档 | 低档 |
| --- | --- | --- |
| DPR 与像素 | DPR ≤ 1.5、约 200 万像素 | DPR 1、约 100 万像素 |
| 单张纹理边长 / 纹理显存 | 2048 / 64 MiB | 1024 / 32 MiB |
| 每帧 draw call / 三角形 | 100 / 100k | 50 / 50k |
| 帧率目标 | 30 FPS 有持续交互性 | 24–30 FPS |

从低或中档开始，结合帧耗时降 DPR、粒子和特效。页面隐藏时停动画，恢复时重置时间差。处理 `webglcontextlost`，最低档仍不可交互时回退到 Canvas 2D、静态图或 DOM。以上是设计预算，帧率和内存结论以实际设备数据为准。

交付时将 [静态预检](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-zip.md) 与 [真机实测](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-metrics.md) 分别记录。用旧版 Skill 随包审计脚本时，按其说明选择 Node 或 Python；静态审计可验证包体和文件大小，Base64、渲染策略及降级仍需核对代码。
