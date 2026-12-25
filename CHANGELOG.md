# Changelog

## xiaohongshu-minitool 0.2.0

开箱即用脚手架与本地工具链。

- 脚手架：新增 `templates/canvas-poster`（Canvas 出图 → 保存相册 / 发笔记）、`templates/todo-storage`（平台 Storage 持久化）、`templates/api-playground`（能力试验台）、`templates/vite-starter`（Vite 6 工程链，ES2017 / Chrome 61 经典 IIFE），以及共用能力守卫 `templates/_shared/platform.js`。
- 一键生成：`scripts/new-project.mjs --list` / `--template <名字> --dir <目录> [--name]`，复制模板、替换标题与包名、改写 vite-starter 的脚本路径，并对零依赖模板生成后立刻 lint。
- 本地预览：`scripts/dev-server.mjs` + `scripts/lib/dev-mock.js`，按官方语义 Mock `window.xhs`（版本门槛、Promise/回调双形态、Storage / 文件 / 云存储 / 排行榜 / 定位 / 陀螺仪 / AI），支持 `--client-version`、`--no-minitool`、`--fail` 注入；只绑 `127.0.0.1`，Mock 只注入预览响应、不进产物。
- 自测与回归：`scripts/test-mock.mjs`（Mock 行为 50 项）、`scripts/test-templates.mjs`（模板冒烟 88 项）、`scripts/linkcheck.mjs`（Markdown 相对链接）、`scripts/regress.mjs`（一条命令跑完 9 项全量回归）。
- 文档：新增 `references/tech-stack.md`（场景 → 推荐/避免/落地模板/官方文档矩阵、框架何时值得、零构建 vs Vite vs webpack、资产策略）；`SKILL.md` 增加脚手架与本地预览两段；`lint-h5.mjs` / `pack.mjs` 跳过模板中的 README / CHANGELOG / .gitignore 等开发态文件。
- CI：改为跑 `regress.mjs --fast`（lint、打包、初始化、Mock、模板冒烟、链接），文档漂移单独告警。

## xiaohongshu-minitool 0.1.0

- 初始版本：官方文档站整站离线快照（52 篇 Markdown + llms.txt / skill.md / topics.json + 引用图片）。
- 新增 references：platform-basics（离线速查与客户端版本门槛表）、docs-index（按任务选读）、workflow-from-scratch、workflow-rewrite、api-cookbook、zip-acceptance、constraints、doc-sync。
- 新增 scripts：`check-docs.mjs`（修订号比对与 `--sync` 重抓）、`lint-h5.mjs`（静态约束检查）、`pack.mjs`（ZIP 打包与结构/体积/完整性检查），仅依赖 Node 标准库。
- 新增 `templates/starter`：`index.html` + `app.js` 起步模板（安全区、版本守卫、相册保存、能力缺失降级）。
- 新增 CI（`.github/workflows/ci.yml`）：校验 Skill 格式、模板静态检查、模板打包检查、官方文档漂移告警；仓库根补 `README.md`、`skills.sh.json`、`.gitignore`。
