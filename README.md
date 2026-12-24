# 小红书小工具 Skills

给 Agent 用的小红书小工具（MiniTool）开发知识库：**官方文档整站离线快照 + 压缩速查 + 开发/改写/API/打包流程 + 三个只依赖 Node 标准库的检查脚本**。目标是让任何 Agent（Claude Code、Cursor、Codex…）在**没有网络、没有官方 CLI** 的情况下，也能写出符合容器约束、能过上传预检的小工具。

## 这是什么

小红书小工具是运行在小红书 App 内受限沙箱容器里的离线 H5（HTML/CSS/JS），打包成 ZIP 上传、从 `index.html` 启动。它**不是微信小程序**：没有 WXML、自定义组件、`wx.*` API。容器禁止页面联网、内联脚本、动态执行与 WASM，Android 产物最低兼容 Chrome / WebView 61。

## 装它

Claude Code（作为项目内 Skill）：

```sh
mkdir -p .claude/skills
git clone https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git /tmp/xhs-minitool-skills
cp -R /tmp/xhs-minitool-skills/skills/xiaohongshu-minitool .claude/skills/
# 或者只保留 skill 目录所在位置，按你的 Agent 的 skill 目录约定放置
```

或只把 `skills/xiaohongshu-minitool/` 整个目录复制到你的 Agent 的 skills 目录；`SKILL.md` 是入口，`docs/official/` 和 `references/` 是随附资料，`scripts/` 与 `templates/` 可直接用。

用 Vercel Skills 链路安装（`skills` CLI 支持 GitHub 来源）：

```sh
npx skills add 'vibe-coding-labs/xiaohongshu-miniapp-skills#main' --skill xiaohongshu-minitool --agent claude
```

## 包里有什么

```text
skills/xiaohongshu-minitool/
├── SKILL.md                     # Agent 入口：任务开场、按任务加载表、铁律、三件事
├── references/
│   ├── platform-basics.md       # 离线速查：兼容基线、禁用清单、客户端版本门槛表、包体门禁
│   ├── docs-index.md            # 52 篇官方文档 → 该读哪篇（按任务 / 通知 / 章节）
│   ├── workflow-from-scratch.md # 从零开发：目录、入口、脚本、预览、打包、验收
│   ├── workflow-rewrite.md      # 改写 H5 / 小程序：能力替换表、固定动作、验收
│   ├── api-cookbook.md          # window.xhs API 接入：三级守卫、按能力族注意事项、错误处理
│   ├── zip-acceptance.md        # ZIP 结构、门禁、检查命令、交付说明模板
│   ├── constraints.md           # 静态约束（error/warning 分级）与兼容提醒
│   └── doc-sync.md              # 离线快照的时效策略与重新同步方式
├── docs/
│   ├── official/                # 52 篇官方 Markdown 全文（保留章节号与网页原文链接）
│   ├── llms.txt / skill.md / topics.json   # 官方 Agent 入口文件快照
│   ├── manifest.json            # 每篇 slug/标题/摘要/专题/正文修订号 + 分组
│   └── docs-assets/             # 官方正文引用的图片
├── templates/starter/           # 可直接跑通的 index.html + app.js
└── scripts/
    ├── check-docs.mjs           # 比对修订号 / --sync 重新抓取整站
    ├── lint-h5.mjs              # 静态约束检查（内联脚本、外联、eval、WASM、文件类型…）
    └── pack.mjs                 # 打包 ZIP + 结构/体积/完整性检查（不依赖系统 zip）
```

## 三个脚本

```sh
# 文档时效：比对 52 篇的修订号；--sync 重新下载并重写 manifest
node scripts/check-docs.mjs
node scripts/check-docs.mjs --sync --prune

# 产物静态检查：error 必须修，warning 按 references/constraints.md 判断
node scripts/lint-h5.mjs --dir ./dist
node scripts/lint-h5.mjs --dir ./dist --json --strict

# 打包 + 检查（等价于官方 upload --dry-run 的本地版：非空、≤10 MiB、解压 ≤30 MiB、≤2000 条、根目录唯一 index.html）
node scripts/pack.mjs --dir ./dist --out ./tool.zip
node scripts/pack.mjs --check-only ./tool.zip
```

全部只用 Node 标准库（Node 18+ 即可），无需 npm install。

## 与官方资产的关系

- **官方文档站** `https://miniapp-sandbox.xiaohongshu.com/minitool/guide/`：`docs/official/` 是它的快照，2026-12-25 抓取，目录修订号 `fb90fca2…`（见 `docs/manifest.json`）。快照会过期，交付前先跑 `check-docs.mjs`。
- **官方 Skill 仓库** `red-minitool/minitool-public-skill`（`minitool-cli`、`minitool-h5-builder`、`minitool-official-publish-bar`）：随官方更新、依赖 MiniTool CLI。两套可并存；创服上传页口令指定官方 Skill 版本时以口令为准，本仓库作为离线兜底与本地校验。
- **MiniTool CLI** `@skillbuilder/minitool-cli`：有网络时可用 `redminitool docs topics/get`、`redminitool upload --dry-run` 替代本仓库脚本。

## 维护

- 更新文档：`node scripts/check-docs.mjs --sync`（会保留 `manifest.json` 里的分组信息）。
- 改 Skill 内容后：更新 `SKILL.md` 的 `metadata.version`，再校验格式：`python -m pip install skills-ref==0.1.1 && skills-ref validate skills/xiaohongshu-minitool`。
- CI：`.github/workflows/ci.yml` 在 push / PR 时跑格式校验、模板静态检查、模板打包检查，并用 `check-docs.mjs` 提示官方文档是否已更新（只告警不阻断）。

## 许可

本仓库代码与文档整理以 Apache-2.0 发布（见 `LICENSE`）。`docs/official/` 是小红书官方文档内容，版权归小红书，此处仅作开发参考的离线副本，请以官方站点最新内容为准。
