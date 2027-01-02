# 全仓体检：「都比较完善了」这句判断是否成立

日期：2027-01-03 ｜ 对应 goal `1github-6b3910` T6 ｜ 目标 HEAD：`a2abf23`

## 结论先说

**成立，可以交付。** 三条验收命令全绿，14 个维度的资产都在且在 CI 里被断言覆盖；
剩下的缺口都是「环境限制」或「可选增强」，没有一件是本仓库能靠继续改代码解决的。

## 1. 验证证据（本机真实输出）

| 命令 | 结果 | 关键数字 |
| --- | --- | --- |
| `node skills/xiaohongshu-minitool/scripts/regress.mjs`（全量，未加 `--fast`） | 全部 15 项通过 | mock 130/130、dev-server 29/29、template-smoke 325/325、new-demo 379/379、lint-fix 75/75、visual-check 20/20 无控制台错误、docs-drift 与线上修订号一致 |
| `node website/scripts/check-site.mjs` | ✓ 通过 | 798 项断言通过，0 项失败 |
| `node website/scripts/browser-check.mjs --require` | ✓ 全部通过 | 32 个用例（6 语言 + 4 star + 22 视觉），✗ 0、⚠ 0 |
| `gh run list`（HEAD `a2abf23`） | success | `validate` 53323632692（3m28s）、`Deploy website to GitHub Pages` 53323632776（32s） |

本机两处环境差异（**不影响结论**）：regress 第 1 项因未安装 `skills-ref` 走「跳过官方校验」分支；
本机缓存 Chrome 已损坏，regress / browser-check 用 `MINITOOL_CHROME=<playwright headless_shell>` 跑；
CI 的 ubuntu-latest 自带 Chrome，`--require` 语义不变。

## 2. 逐项体检

| 维度 | 现状 | 证据 | 结论 |
| --- | --- | --- | --- |
| 技能主体 | `SKILL.md` v0.4.0（223 行），三件套守卫、按任务加载表 15 行（`SKILL.md:29-43`）、本地预览段、铁律段 | `skills/xiaohongshu-minitool/SKILL.md`；check-site 断言表内引用的资料全部存在 | 完善 |
| 离线文档 | 57 篇官方快照 + 4 个入口文件（llms.txt / skill.md / topics.json / install.md） | `docs/manifest.json` `docs` 57 键、`fetched_at 2027-01-02`；check-docs `--links` 24/24 登记 | 完善 |
| 脚手架模板 | 8 套：starter / canvas-poster / todo-storage / api-playground / webgl-lite / vue-starter / react-starter / three-scene（另有 `vite-starter` 与 `_shared`） | `ls skills/xiaohongshu-minitool/templates/` 列 13 项；regress 4/5/6b 全过；pack 后 ZIP 3.2~113.1 KiB 全在 10 MiB 门禁内 | 完善 |
| Demo | 11 个（`templates/demos/`）+ 7 个 recipes（`templates/recipes/`） | `ls skills/xiaohongshu-minitool/templates/demos \| wc -l` → 11，`…/recipes \| wc -l` → 7；regress 8. template-smoke 325/325、9b. new-demo 379/379 | 完善 |
| 小库 | 6 个零依赖库（qr-lite / chart-mini / layout-lite / storage-lite / anim-lite / date-lite） | regress 6. libraries：语法 + lint + 全局名全过，合计 51.8 KiB | 完善 |
| Mock | 9.62 基准下覆盖 40+ API，新增 9 个内测接口 | regress 7. mock-behavior 130/130 | 完善 |
| 预览服务 | `dev-server.mjs` 画廊 + `/__calls.json` 落盘 + `--selftest` | regress 7b. dev-server 29/29（含画廊 7 项） | 完善 |
| 官网 | React 18 + TS + Vite 6，双语、真实截图画廊、工作流、复制面板 | check-site 798/0、browser-check 32/32 | 完善 |
| CI / Pages | `ci.yml` validate（regress + docs + site + browser）+ Pages 部署 | `gh run list` 两个 run 均 success | 完善 |
| README 双语 | 347 / 335 行，命令表、目录树、计数 | check-site「README 事实一致性」组 | 完善 |
| CHANGELOG | 0.4.0 段覆盖本轮全部改动 | 根 `CHANGELOG.md` | 完善 |
| 许可证 / 分发 | Apache-2.0 + `skills.sh.json`（`{"paths":["./skills"]}`） | 根目录 | 完善 |
| 计数自洽 | README / ci.yml 注释 / CASE_TOTAL 三方被断言锁死 | check-site 计数自洽组三条断言 | 本轮刚补齐 |
| 文档路由 | 五个新专题在 SKILL.md 与 docs-index 双向可达 | check-site「SKILL.md 按任务加载表指向 X + docs-index 收录 X」 | 本轮刚补齐 |

## 3. 还差的（按优先级）

### P0 — 无
没有会让用户拿不到可用产物、或让 CI 变红的问题。

### P1 — 建议做，但不阻塞交付

1. **本机 Chrome 缓存损坏**：`puppeteer` 的 Chrome 141 起不来，regress / browser-check 只能靠
   `MINITOOL_CHROME` 指到 playwright 的 headless_shell。影响仅限本机，CI 不受影响。
   修法：`npx puppeteer browsers install chrome` 重装缓存；不修也不影响任何产物。
2. **`skills-ref` 未安装**：regress 第 1 项只做 frontmatter 自检，跳过官方 skills-ref 校验。
   修法：`npm i -g @anthropic/skills-ref`（或按官方文档装）；CI 的 `agentskills validate` 步骤已覆盖。
3. **`docs/` 根目录索引缺失**：仓库根原本没有 `docs/` 目录（长期文档放在
   `skills/xiaohongshu-minitool/docs/`），本次体检报告是 `docs/` 下第一个文件，已同时补
   `docs/README.md` 索引。后续长期文档按 `docs/<类别>/` 归位。

### P2 — 明确不做（写清理由）

1. **内测接口的线上真伪验证**：图像处理 / 好友榜 / 活动邀请是白名单内测，本机没有具备权限的
   小红书客户端与白名单账号，只能在 Mock 层把官方文档的参数与错误码对齐。**要验证线上行为，
   只能由有白名单的人真机跑一个小工具**——这一步超出本仓库能力。
2. **`webgl-boundaries` 之类的图形稳定性自检**：官方要求 Android 真机自检，本机无 Android 设备。
   `three-scene` 与 `webgl-lite` 已在无头浏览器里过 visual-check（0 控制台错误），但真机 GPU
   差异无法覆盖。
3. **给 `docs/` 补更多长期文档**：本轮所有变更都能从 `CHANGELOG.md` + `SKILL.md` +
   `references/*` 自解释，再写一份长篇设计文档只会制造第二事实来源。
4. **引入 PixiJS**：0.3.0 已实测 pixi 7/8 产物带 3×`new Function` + 16×`fetch`，会被官方静态预检
   拦下，明确不做（理由已写进 CHANGELOG 与 SKILL.md）。

## 4. 复核方法

```bash
# 三条主命令（本机需要 MINITOOL_CHROME 指向可用的 headless Chrome）
node skills/xiaohongshu-minitool/scripts/regress.mjs
node website/scripts/check-site.mjs
node website/scripts/browser-check.mjs --require

# 计数三方自洽（任一处漂移即失败）
node website/scripts/check-site.mjs | tail -1
grep -n "项断言" .github/workflows/ci.yml
grep -n "CASE_TOTAL = " website/scripts/browser-check.mjs

# 远端状态
gh run list --limit 2
git log --oneline origin/main..HEAD   # 应为空
```
