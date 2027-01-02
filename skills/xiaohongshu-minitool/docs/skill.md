---
name: minitool-docs
description: 按任务召回小红书小工具官方文档。适用于离线 H5 开发、平台 JS API、资源、Worker、WebGL 和性能验收。
---

# 小工具文档召回

已安装 CLI 时运行 `redminitool docs topics` 与 `redminitool docs get <专题 ID> --json`。只有网页读取工具时，从 [文档索引](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/llms.txt) 或 [专题目录](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/topics.json) 读取所需的 `markdown_url`。首次接入见 [安装说明](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/install.md)。

| 任务 | 建议读取的专题 |
| --- | --- |
| 新建或迁移离线 H5 | `h5.rewrite`、`h5.compat`、`resource-rules`、`restrictions` |
| 交付 ZIP 或优化首屏 | `h5.zip`、`perf.startup`，按需加读 `perf.build`、`asset-hosting` 或 `perf.budget` |
| 接入平台 JS API | `api.call`、`api.client-version` 与对应 API，未知名称时先读 `api.index` |
| 制作拼图、海报、音乐相册、实况照片或视频，排查选图卡顿、草稿保存失败、导出无声、实况变静图或无法发笔记等问题 | `image-creation` |
| 从相册选择图片、视频或实况照片，读取临时素材路径 | `api.choose-media` |
| 人物抠图、肤色识别、人脸或宠物关键点等图像处理（内测） | `api.image-processing`、`api.client-version` |
| 保存图片、视频或 Live Photo 到相册 | `api.save-media`、`api.client-version` |
| 核对模型和关注功能调整 | AI 模型下线与替换读 `api.ai-text`，关注状态查询及关注弹窗接口变更读 `api.follow-author`，权限校验升级读 `permissions` |
| 游戏、Worker 或 WebGL | `perf.graphics`，按需加读 `worker`、`perf.metrics` |
| 全屏笔记 | `fullscreen-note`、`api.window`，需要分享时加读 `api.share` |

按目标客户端和最低版本核对能力。一次批量读取当前任务需要的专题，同一任务内复用已读取的正文和 ETag，新任务重新验证。引用结论时附专题的 `canonical_url` 和实际正文修订号，注明未核验的客户端、权限或版本条件。

创服上传页口令指定 Skill 版本时，按口令使用对应制品。平台工具调用遵循实际账号授权、客户端支持和审核状态。
