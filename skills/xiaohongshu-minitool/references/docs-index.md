# 文档导航（57 篇官方文档 → 该读哪篇）

`docs/official/` 是官方文档站的完整离线快照（57 篇 Markdown，抓取于 2027-01-02，目录修订号见 `docs/manifest.json`）。每篇原文带 `[网页原文]` 链接和章节号（如 `§3.4`），与官方站点一致。`docs/manifest.json` 记录每篇的 slug、标题、一句话摘要、正文修订号、所属专题 ID。

## 按任务选读

| 你要做的事 | 先读 | 再读 |
| --- | --- | --- |
| 从零做一个新小工具 | `getting-started` | `container-runtime`、`h5-rewrite`、`h5-zip` |
| 把现有网页/小程序改写成小工具 | `h5-rewrite` | `h5-compatibility`、`capability-resource-loading`、`unavailable-capabilities` |
| 写页面、布局、安全区 | `capability-rendering`、`fullscreen-experience` | `platform-api-window-info` |
| 兼容性、老机型、Chrome 61 | `capability-compatibility`、`h5-compatibility` | `performance-metrics` |
| 打包 ZIP、交付验收 | `h5-zip` | `performance-budget`、`performance-build` |
| 调首屏、Loading、启动分阶段 | `performance-startup` | `performance-metrics`、`performance-budget` |
| 图片/字体太大、静态资源外移 | `capability-resource-loading`、`capability-asset-optimization` | `performance-resources` |
| webpack/Vite/React/Vue/Pixi/Three | `performance-build`、`performance-frameworks` | `performance-budget` |
| 游戏、Canvas、WebGL | `webgl-boundaries`、`performance-games` | `performance-rendering`、`worker` 专题对应 `capability-worker` |
| 用 Worker | `capability-worker` | `webgl-boundaries` |
| 找某个平台 API | `platform-api-list` | 对应 `platform-api-*` 篇 + `platform-api-convention` + `platform-api-version` |
| 调任意平台 API | `platform-api-convention` | `platform-api-version` + 具体 API 篇 |
| 保存图片/视频/实况到相册 | `platform-api-save-media`、`platform-api-save-image` | `platform-api-version`、`platform-api-write-temp-file` |
| 图像创作：选材、抠图/肤色/姿态/人脸、多图批量保存 | `image-creation-faq`、`platform-api-choose-media`、`platform-api-image-processing` | `platform-api-save-media`、`platform-api-write-temp-file` |
| 好友榜、活动邀请（均 9.61+ 内测，需白名单） | `platform-api-friend-rank`、`platform-api-invite` | `platform-api-convention`、`platform-api-version` |
| 发笔记、发评论、分享 | `platform-api-post-note`、`platform-api-interaction`、`platform-api-share` | `platform-api-convention` |
| 本地缓存、存档、跨设备同步 | `platform-api-storage`、`platform-api-file-system`、`platform-api-cloud-storage` | `capability-storage` |
| 排行榜、计分 | `platform-api-leaderboard` | `platform-api-version` |
| 摄像头、麦克风、选图、音视频 | `capability-media` | `fullscreen-experience` |
| 振动、原生弹窗、陀螺仪 | `capability-interaction`、`platform-api-vibrate`、`platform-api-gyroscope` | `platform-api-version` |
| 定位 | `platform-api-location` | `unavailable-capabilities`（Web geolocation 已禁用） |
| 屏幕常亮、赞赏、关闭挽留 | `platform-api-keep-screen-on`、`platform-api-reward`、`platform-api-close-retention` | `platform-api-version` |
| AI 文本生成 | `platform-api-ai` | `notice-ai-text-model-retirement` |
| 关注作者 | `notice-follow-popup-retirement`、`platform-api-follow` | — |
| 报错排查、行为怪异 | `container-faq`、`unavailable-capabilities` | `capability-resource-loading` |
| 装 CLI、装 Skill、让别的 Agent 接手 | `agent-setup` | `docs/llms.txt`、`docs/skill.md` |

## 平台通知（有生效日期，务必核对）

| 通知 | 生效时间 | 影响 |
| --- | --- | --- |
| `notice-permission-check` | 2026-12-22 | 调用未在上传时勾选的权限（相机、麦克风、头像昵称等）会被拦截；已上线小工具同样适用 |
| `notice-ai-text-model-retirement` | 2026-12-07 | `deepseek-v4-flash` 下线，改用 `DeepSeek-V4.1-Flash-1017` |
| `notice-follow-popup-retirement` | 2026-11-30 | 关注弹窗接口下线，改用容器右上角「更多 → 关注」 |

## 目录层级（官方文档站章节号）

| 章节 | 内容 | 对应文件前缀 |
| --- | --- | --- |
| §1 | 运行环境、第三方 AI 工具开发指南 | `container-runtime` |
| §2 | 可用能力：页面渲染 §2.1、兼容基线 §2.2、媒体 §2.3、存储 §2.4、交互 §2.5、资源加载 §2.6、静态资源优化 §2.7、Worker §2.8 | `capability-*` |
| §3 | 平台 JS API：§3.1 调用约定 … §3.21 统一媒体保存 | `platform-api-*` |
| §4 | 不可用能力：禁用 Web API / 禁用行为 / 移动端不支持 | `unavailable-capabilities` |
| §5 | WebGL / 图形计算边界 + Android 图形稳定性自检 | `webgl-boundaries` |
| §6 | 常见问题 FAQ | `container-faq` |
| §7 | 离线 H5 性能优化：首屏、资源、构建、框架、DOM、游戏、指标 | `performance-*` |

## 引用规范（写交付说明时）

官方要求引用结论时附专题 `canonical_url` 与正文修订号。离线环境下的等价做法：

- 引用格式：`docs/official/<slug>.md#<章节号>` + 标题，例如「资源加载规则 §2.6（`capability-resource-loading`）」。
- 需要精确修订号时从 `docs/manifest.json` 的 `docs.<slug>.revision` 取；整站目录修订号取顶层 `catalog_revision`。
- 快照可能过期。若用户本机装了 `redminitool`，或本仓库能联网，先用 `scripts/check-docs.mjs` 校验（见 SKILL.md “文档时效”一节），再以线上为准。
