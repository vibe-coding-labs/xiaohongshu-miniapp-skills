# Changelog

## xiaohongshu-minitool 0.4.0

官方文档快照刷新到 57 篇，把写死的篇数接回 manifest 单一事实来源。

- 文档同步：`check-docs.mjs --sync --prune` 重抓官方文档站，新增 5 篇——`image-creation-faq`（图像创作 Skill 资源包与 FAQ，正文含平台下发的 ZIP 直链）、`platform-api-choose-media`（3.24 `chooseMedia` 选材，9.59+）、`platform-api-image-processing`（3.23 图像处理内测，9.56+）、`platform-api-friend-rank`（3.16.1 好友榜内测，9.61+）、`platform-api-invite`（3.22 活动邀请内测，9.61+）；另有约 30 篇正文修订号变化。`docs/manifest.json` 记录 `fetched_at: 2027-01-02`，`docs/official/` 现 57 篇。
- 外链登记：`references/further-reading.md` 补登 `image-creation-faq` 里的 `fe-video-qc.xhscdn.com` 资源包直链（并说明它是资源包而非读物），`check-docs.mjs --links` 恢复 24/24 全登记。
- 计数去漂移：`SKILL.md`、`references/docs-index.md`、`references/doc-sync.md`、`README.md`、`README.zh-CN.md`、官网 `stats` 指标卡、`browser-check.mjs` 的指标终值断言统一改成 57 / 2027-01-02。
- 防回归：`website/scripts/check-site.mjs` 新增「官方文档篇数自洽」组——以 `docs/manifest.json` 的 `docs` 键数为唯一期望值，比对磁盘文件数、官网指标卡、`docs-index.md` 标题与抓取日期、`SKILL.md`、两份 README 正文与目录树注释，任一处漂移当场失败。
- 内测接口接入本地 Mock：`scripts/lib/dev-mock.js` 新增 `chooseMedia`（9.59）、`prepareAlgorithm`/`runAlgorithm`/`releaseAlgorithm`（9.56）、`setImRankData`/`getImRankList`（9.61）、`shareWithInvite`/`getShareEntryResult`/`getMyInviteStats`（9.61），按官方文档做必填校验与错误码（10102 取消、90001 未全部导入、15503 达当日上限、17001 未准备、17004 路径无效、17002/17003 并发与不可用）；`current` 版本从 9.57 提到 9.62（官方文档里最高门槛是 `postNote` 的 `mentionAuthor` 9620），本地预览才能看到这些接口。`dev-server.mjs` 相应新增 `--choose-media-count`/`--choose-media-types`/`--invite-entry`/`--invite-daily-limit`/`--algorithms-ready`/`--algorithms-busy` 等替身开关。
- 文档：`references/platform-basics.md` 版本门槛速查表补 9.56 / 9.59 / 9.61 / 9.62 四行；`references/api-cookbook.md` 新增 §4「新接口调用示例」（选材、图像处理准备→运行→释放、好友榜、活动邀请）并在能力族表补四条注意事项；`SKILL.md` 增补内测接口替身支持表。`test-mock.mjs` 从 75 条扩到 130 条断言（覆盖新接口的成功与失败路径），`dev-server.mjs --selftest` 从 26 项扩到 29 项。

## xiaohongshu-minitool 0.3.0

预设脚手架、常用小库、快速 demo 与内建调试/自检方案。

- 框架级模板：`templates/vue-starter`（Vue 3 + Vite 6，runtime-only，ZIP 29.2 KiB）、`templates/react-starter`（React 18 + Vite 6，ZIP 47.9 KiB）。库模式下 Vite 默认不压缩、也不替换 `process.env.NODE_ENV`，两套都在 `vite.config.mjs` 显式 `minify: 'esbuild'` + `define` 钉死 production（React 由 478 KiB 降至 147.9 KiB）；`regress.mjs` 第 6b 项静态断言这两项必须存在。
- 引擎模板：`templates/three-scene`（Three.js r160，最后一个支持 WebGL1 的版本，ZIP 113.1 KiB，产物 grep `fetch(` / `new Function(` 均为 0）、`templates/webgl-lite`（手写 WebGL1 + `drawArrays`，ZIP 6.0 KiB，无 WebGL 时降级 Canvas2D）。**移除 PixiJS**：pixi 7/8 产物含 3×`new Function` + 16×`fetch`，官方静态预检会拦。
- 小库：新增 `libraries/` 6 个零依赖可复制库（`qr-lite` 16.8 KiB、`chart-mini` 9.5、`layout-lite` 9.0、`storage-lite` 5.8、`anim-lite` 5.7、`date-lite` 5.0 KiB，gzip 合计约 19 KiB），每个目录带 README（全局名/体积/用法/引入方式）。`qr-lite` 与 Python `qrcode` 做 10 组（v1–v10 × L/M/Q/H × ASCII/中文/URL/长文本）逐模块比对全部 IDENTICAL。
- 快速 demo：`templates/demos/` 4 个开箱即跑 demo（`lucky-wheel` 抽奖轮盘、`qr-card` 二维码名片、`spend-track` 记账 + 柱状图、`pomodoro` 番茄钟），4 种客户端版本 × 冒烟，ZIP 9.9~15.4 KiB。
- 元数据与索引：`templates/manifest.json` 成为模板/库/demo 唯一事实来源（new-project、regress、test-templates 全读它）；新增 `references/library-catalog.md`（全部条目 + 实测体积 + 2 MiB 首屏预算 + 选型表）。
- 展示与调试：`dev-server.mjs --gallery` 一页列出全部 9 模板 + 4 demo，逐个走 `/preview/<名字>/` 复用 Mock 注入；新增 `scripts/visual-check.mjs` 无头 Chrome 自检（零依赖、自带 CDP 客户端、`--shots` 截图、无浏览器自动 skip、`--require` 供 CI 强校验）。
- 回归：`regress.mjs` 从 9 项扩到 13 项（新增 `libraries`、`build-templates`、`dev-server` 自测、`visual-check`）；`test-templates.mjs` 从 88 项扩到 209 项。CI 在 ubuntu-latest 上会真跑无头浏览器。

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
