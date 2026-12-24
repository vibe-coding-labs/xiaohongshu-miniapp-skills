# Changelog

## xiaohongshu-minitool 0.1.0

- 初始版本：官方文档站整站离线快照（52 篇 Markdown + llms.txt / skill.md / topics.json + 引用图片）。
- 新增 references：platform-basics（离线速查与客户端版本门槛表）、docs-index（按任务选读）、workflow-from-scratch、workflow-rewrite、api-cookbook、zip-acceptance、constraints、doc-sync。
- 新增 scripts：`check-docs.mjs`（修订号比对与 `--sync` 重抓）、`lint-h5.mjs`（静态约束检查）、`pack.mjs`（ZIP 打包与结构/体积/完整性检查），仅依赖 Node 标准库。
- 新增 `templates/starter`：`index.html` + `app.js` 起步模板（安全区、版本守卫、相册保存、能力缺失降级）。
- 新增 CI（`.github/workflows/ci.yml`）：校验 Skill 格式、模板静态检查、模板打包检查、官方文档漂移告警；仓库根补 `README.md`、`skills.sh.json`、`.gitignore`。
