# 文档时效：如何使用离线快照与重新同步

`docs/official/` 是官方文档站的离线快照，**快照会过期**。这里定义“什么时候可以信离线、什么时候必须刷新”。

## 1. 优先级

1. **用户项目的创服口令**（上传页「第一步」里的完整口令）指定的官方 Skill / 规范，优先级最高；口令指定了版本就按指定版本。
2. **线上官方文档**（`https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/…`），有网络或装了 CLI 时以它为准。
3. **本仓库离线快照 `docs/official/`**：没有网络、没有 CLI 时的可用基线。
4. `references/platform-basics.md` 的压缩速查：只用于快速定位，不作最终依据。

## 2. 何时刷新

- 开始一个新的交付任务前，若本机能联网，跑一次 `scripts/check-docs.mjs`，对比 52 篇文档的修订号与 `docs/manifest.json`。
- 涉及 **2026-11 ～ 2027 的生效日期类规则**（权限校验、模型下线、接口下线、客户端版本门槛），必须刷新后再给结论。
- 用户明确说“按最新官方文档”“刚收到平台通知”时，必须刷新。

## 3. 刷新方式

### 方式 A：装了 MiniTool CLI（推荐，官方通道）

```sh
redminitool docs urls
redminitool docs topics --json
redminitool docs get h5.rewrite h5.zip --json      # 按专题 ID 读取，回执含正文修订号
```

### 方式 B：本仓库脚本，直接重抓整站

```sh
node scripts/check-docs.mjs                 # 只比对修订号，报告哪些过期
node scripts/check-docs.mjs --sync          # 重新下载全部文档、llms.txt、topics.json，重写 manifest
node scripts/check-docs.mjs --sync --prune  # 同时清理已从官方目录移除的旧文档
```

脚本会保留每篇的 `[网页原文]` 链接与章节号，并在 `docs/manifest.json` 中记录 `catalog_revision` 与逐篇 `revision`。

### 方式 C：只有网页读取能力

从 `docs/llms.txt` 或 `https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/topics.json` 找到 `markdown_url`，只读本次需要的章节，不整站下载。

## 4. 装官方 Skill（可选）

官方还有一套 Vercel Skills 仓库（`red-minitool/minitool-public-skill`），里面是 `minitool-cli`（CLI 与文档召回）、`minitool-h5-builder`（H5 开发/改写/ZIP）、`minitool-official-publish-bar`（官方发布底栏组件）。本仓库的 Skill 与它**互补**：

- 本仓库：一次性装好、离线可用、含整站文档快照和本地检查脚本，适合没有 Node 22 / 没有 Git 通道 / 网络不稳的环境。
- 官方 Skill：随官方更新、依赖 CLI，适合长期跟进官方变化。

两者同时安装时，以创服口令/官方 Skill 的业务规范为准，本仓库作为离线兜底与本地校验工具。安装命令：

```sh
npx skills add 'red-minitool/minitool-public-skill#main' --skill minitool-h5-builder --agent claude
```

## 5. 引用与降级

- 引用格式：`docs/official/<slug>.md` §章节号 + `docs/manifest.json` 中该篇 `revision`。
- 无法刷新时，在交付说明中明确写“基于 <日期> 快照”，并列出可能受影响的规则（版本门槛、通知类）。
- 文档静默失效（链接 404 / 章节被删）时，报告真实结果，不擅自用别的章节替代。
