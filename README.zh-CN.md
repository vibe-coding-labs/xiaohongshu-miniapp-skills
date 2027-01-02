# 小红书小工具 Skills

[English](README.md) · **简体中文**

<!-- copy-install-prompt -->
## 👇 把这段提示词复制给你的 Claude，它会自己装好

整个仓库里最重要的东西。把下面框里的内容全选、粘贴到 Claude Code（或任何能执行 shell 的 Agent）对话框里发送。
Agent 会自己装好 skill、自检、告诉你它看到了什么——你一条命令都不用敲。

```text
从 https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills 把这个小红书小工具 Skill 装好，然后告诉我它里面有什么。

步骤（按顺序做，做不了就停，不要猜）：
1. 先确认你能执行 shell 命令，且 `node --version` 已经输出 v18 或更高。任一不满足，停下来告诉我。
2. 在当前工作的项目根目录执行：
   mkdir -p .claude/skills
   git clone --depth 1 https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git /tmp/xhs-minitool-skills
   cp -R /tmp/xhs-minitool-skills/skills/xiaohongshu-minitool .claude/skills/
   如果你用的 Agent 的 skills 目录不是 `.claude/skills/`，把同一个文件夹复制到那个目录。
3. 在克隆目录里验证安装：
   cd /tmp/xhs-minitool-skills && node skills/xiaohongshu-minitool/scripts/regress.mjs --fast
   输出结尾必须是「全部 15 项通过」。不是的话停下来，把最后 30 行贴给我；
   若卡住或 Chrome 崩溃，在命令前加 `MINITOOL_CHROME=none` 再跑一次（会跳过无头浏览器自检），并告诉我你加了。
4. 读 `.claude/skills/xiaohongshu-minitool/SKILL.md`，之后我要你做的事都按它的「按任务加载」表取对应文件。
5. 不要 npm install，不要用 Node 以外的语言跑脚本，除第 2 步的 mkdir / git clone / cp 之外不要发任何网络请求；不要碰项目 skills 目录与 `/tmp/xhs-minitool-skills` 以外的文件。
6. 汇报：你用的安装路径、regress 结果、一句话说明三件套版本守卫、把一句需求变成项目的确切命令（`new-demo.mjs --match`）。
```

2026-12-30 已用 Claude Code 手工验证；任何能执行 shell 命令的 Agent 都可以用这段提示词。

<p align="center">
  <a href="https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/"><img alt="官网" src="https://img.shields.io/badge/website-live-ff2e4d"></a>
  <img alt="Node" src="https://img.shields.io/badge/node-%E2%89%A518-informational">
  <img alt="运行时" src="https://img.shields.io/badge/sandbox-Chrome%2061%20%2F%20ES2017-informational">
  <img alt="ZIP" src="https://img.shields.io/badge/ZIP-%E2%89%A410%20MiB-informational">
  <img alt="离线" src="https://img.shields.io/badge/offline-no%20network%20at%20runtime-success">
  <img alt="许可" src="https://img.shields.io/badge/license-Apache--2.0-blue">
</p>

**让 AI（或你）一次就把小红书小工具（MiniTool）写对的开发脚手架。**

小工具是跑在小红书 App 受限沙箱 WebView 里的离线 H5（HTML/CSS/JS）。它**不是微信小程序**：ZIP 根目录必须只有一个
`index.html`，运行时**禁联网**（`fetch` / XHR / WebSocket / SSE 全拦），禁内联 `<script>` 与行内事件，禁
`eval` / `new Function` / WebAssembly，禁外域 CDN 与字体，Android 设备最低兼容 **Chrome / WebView 61（ES2017）**。
平台能力全部来自客户端版本门槛之后的 `window.xhs`。

翻车都发生在这套约束上。这个仓库的作用是**在动手之前就告诉你什么会被拒**，并且把一句话直接变成一个能跑的小工具：

- **一句话 → 一个能跑的小工具**：`new-demo.mjs --match "<你的想法>"` 从 **7 个可用场景配方**（计数器、投票、抽奖、
  倒计时、记分板、打卡、待办）里挑最接近的一个，渲染出整份 lint 0 error、可直接打包的项目。
- **9 套开箱即用脚手架**（零构建 / Vite / Vue / React / WebGL / Three.js）与 **11 个可跑 demo**。
- **官方文档整站离线**（57 篇正文 + 四个 Agent 入口文件），外加压缩速查、开发/改写/API/打包流程。
- **6 个复制即用、零依赖的小库**（二维码 / 图表 / 补间 / 日期 / 文字排版 / 存储）。
- **平台 API Mock、预览服务器与画廊、无头浏览器视觉自检、只依赖 Node 标准库的检查/打包/回归脚本**（Node ≥ 18）。

它服务两类人：**Agent** 按 `SKILL.md` 的「按任务加载」表读对应文件，用
`new-demo.mjs` 把一句需求直接生成项目，再跑各个脚本；**人** 看画廊、在 [`http://127.0.0.1:8787`](http://127.0.0.1:8787)
用平台 Mock 预览、照着命令原样复制。在线总览（中英双语）：**https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/**
——语言跟随浏览器、右上角可切换、`?lang=zh|en` 可强制。

## 目录

- [把提示词复制给你的 Claude（一键安装）](#-把这段提示词复制给你的-claude它会自己装好)
- [装它](#装它)
- [一句话生成小工具](#一句话生成小工具)
- [快速开始](#快速开始)
- [包里有什么](#包里有什么)
- [脚手架一览](#脚手架一览)
- [脚本](#脚本)
- [与官方资产的关系](#与官方资产的关系)
- [维护](#维护)
- [许可](#许可)

## 装它

Claude Code（作为项目内 Skill）：

```sh
mkdir -p .claude/skills
git clone https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git /tmp/xhs-minitool-skills
cp -R /tmp/xhs-minitool-skills/skills/xiaohongshu-minitool .claude/skills/
```

或只把 `skills/xiaohongshu-minitool/` 整个目录复制到你的 Agent 的 skills 目录；`SKILL.md` 是入口，`docs/official/`
和 `references/` 是随附资料，`scripts/` 与 `templates/` 可直接用。

用 Vercel Skills 链路安装（`skills` CLI 支持 GitHub 来源）：

```sh
npx skills add 'vibe-coding-labs/xiaohongshu-miniapp-skills#main' --skill xiaohongshu-minitool --agent claude
```

要求 **Node ≥ 18**。脚本全部只用 Node 标准库，无需 `npm install`；只有 `vite-*` / `vue-*` / `react-*` /
`three-scene` 这几套构建型模板自己需要 Vite。

## 一句话生成小工具

把想法告诉 Agent（或自己跑命令）。下面这五步也写进了 `SKILL.md` 与 `references/workflow-from-scratch.md §3.5`。

```sh
# 1. 看 7 个场景：中文名 / 用途 / 所需平台能力 / 关键词
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --list

# 2. 一句话匹配最接近的场景（并给出生成命令）
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --match "帮我做个投票器"

# 3. 生成完整项目（自动 lint 0 error + pack ≤ 2 MiB）
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --scene poll --dir ./my-poll

# 4. 用平台 Mock 预览（正常态 / 低版本态 / 能力缺失态）
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poll

# 5. 静态检查 + 打包
node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --fix --dir ./my-poll
node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poll --out ./my-poll.zip
```

| 步 | 做什么 | 落在哪 |
| --- | --- | --- |
| 1 选场景 | 用需求关键词匹配最接近的配方，看它要哪些平台能力 | `new-demo.mjs --match` / `--list` |
| 2 生成 | 拼 `index.html` + `platform.js` + 场景声明的库 + `app.js` | `new-demo.mjs --scene` |
| 3 定制 | 只改文案、配色与业务字段；三件套版本守卫保持不动 | 生成产物里的 `body.html` / `style.css` / `app.js` |
| 4 预览 | 正常态、旧客户端版本、能力缺失态各跑一遍 | `dev-server.mjs --client-version 9.42.0` / `unknown` |
| 5 检查打包 | 零 error 后打包，过 ZIP 门禁 | `lint-h5.mjs --fix` → `pack.mjs` |

场景源在 `templates/recipes/<id>/`（`meta.json` + `body.html` + `style.css` + `app.js` 四件套）。生成器写好的
**三件套版本守卫**（`window.xhs.miniTool` → 客户端版本达标 → 方法存在）与**能力缺失时降级**（只留内存态 + 明确提示，
绝不回退浏览器存储）不要改。需求没命中任何场景时，拿最接近的配方当脚手架改，不要从空目录手写。

## 快速开始

```sh
# 画廊：一页列出全部模板与 demo，逐个可点开预览
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --gallery

# 从 9 套模板 / 11 个 demo 任选一个生成项目
node skills/xiaohongshu-minitool/scripts/new-project.mjs --list
node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/new-project.mjs --template demos/pomodoro --dir ./my-timer

# 本地预览（平台 Mock：客户端版本、窗口/胶囊、能力失败注入，右下角调用日志）
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster --client-version 9.42.0
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster --fail share --fail-code share=10001

# 静态检查 + 打包
node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poster --out ./tool.zip
```

预览服务器只绑 **127.0.0.1**；Mock 注入只进预览响应，不进产物 ZIP。

一条命令跑完全部自检（生成、lint、自动修复、打包、Mock、模板冒烟、链接、浏览器）：

```sh
node skills/xiaohongshu-minitool/scripts/regress.mjs          # 含官方文档漂移检查（需网络）
node skills/xiaohongshu-minitool/scripts/regress.mjs --fast   # 离线：跳过文档漂移
```

## 包里有什么

```text
skills/xiaohongshu-minitool/
├── SKILL.md                     # Agent 入口：任务开场、按任务加载表、铁律、一句话生成 5 步
├── references/
│   ├── platform-basics.md       # 离线速查：兼容基线、禁用清单、客户端版本门槛表、包体门禁
│   ├── docs-index.md            # 57 篇官方文档 → 该读哪篇（按任务 / 通知 / 章节）
│   ├── workflow-from-scratch.md # 从零开发：目录、入口、脚本、预览、打包、验收（+ §3.5 场景配方）
│   ├── workflow-rewrite.md      # 改写 H5 / 小程序：能力替换表、固定动作、验收
│   ├── api-cookbook.md          # window.xhs API 接入：三级守卫、按能力族注意事项、错误处理
│   ├── zip-acceptance.md        # ZIP 结构、门禁、检查命令、交付说明模板
│   ├── constraints.md           # 静态约束（error/warning 分级）与兼容提醒
│   ├── doc-sync.md              # 离线快照的时效策略与重新同步方式
│   ├── further-reading.md       # 官方正文引用的 24 条站外链接，按主题分组
│   ├── tech-stack.md            # 场景 → 技术栈矩阵（零构建 / Vite / Vue / React / WebGL / Three）
│   └── library-catalog.md       # 模板 / demo / 库的清单、体积、预算与「选哪个」表
├── docs/
│   ├── official/                # 57 篇官方 Markdown 全文（保留章节号与网页原文链接）
│   ├── llms.txt / skill.md / install.md / topics.json   # 官方四个 Agent 入口文件全部离线
│   ├── manifest.json            # 每篇 slug/标题/摘要/专题/正文修订号 + 入口 etag + 分组
│   └── docs-assets/             # 官方正文引用的图片
├── templates/
│   ├── recipes/                 # 7 个一句话场景配方：counter / poll / lucky-draw / countdown / scoreboard / checkin / todo
│   ├── starter/                 # 最小骨架：版本守卫、安全区、相册保存、降级
│   ├── canvas-poster/           # Canvas 出图 → 保存相册 / 发笔记
│   ├── todo-storage/            # 平台 Storage 持久化列表
│   ├── api-playground/          # 平台能力试验台（逐项版本门槛与降级）
│   ├── webgl-lite/              # 手写 WebGL1 场景（PixiJS 替代，ZIP 约 6 KiB）
│   ├── vite-starter/            # Vite 6：ES2017 / Chrome 61 经典 IIFE + 入口复制
│   ├── vue-starter/             # Vue 3 + Vite 6（runtime-only，ZIP 约 29 KiB）
│   ├── react-starter/           # React 18 + Vite 6（ZIP 约 48 KiB）
│   ├── three-scene/             # Three.js r160（最后一个支持 WebGL1 的版本，ZIP 约 113 KiB）
│   ├── demos/                   # 11 个 demo：lucky-wheel / qr-card / spend-track / pomodoro + 上面 7 个配方
│   ├── manifest.json            # 模板 / demo / 库的唯一元数据来源
│   └── _shared/platform.js      # 各模板共用的能力守卫（window.XhsPlatform）
├── libraries/                   # 6 个复制即用的零依赖小库，合计 51.8 KiB
│   ├── anim-lite/               # 补间与缓动（替代 GSAP / anime.js）
│   ├── chart-mini/              # Canvas 柱状 / 折线 / 环形图（替代 ECharts / Chart.js）
│   ├── date-lite/               # 日期格式化、相对时间、墙钟倒计时（替代 dayjs）
│   ├── layout-lite/             # 中英混排断行、塞盒缩字号、安全区
│   ├── qr-lite/                 # 离线二维码编码 v1-40 L/M/Q/H（替代 qrcode）
│   └── storage-lite/            # 平台 Storage 封装：守卫 + QUOTA/UNSUPPORTED 分类 + 会话内兜底
└── scripts/
    ├── new-demo.mjs             # 一句话场景生成：--list / --match / --scene / --asset，生成后自动 lint + pack
    ├── new-project.mjs          # 从任一模板一键生成项目
    ├── lint-h5.mjs              # 静态约束检查（内联脚本、外联、eval、WASM…）；--fix 自动修复
    ├── pack.mjs                 # 打包 ZIP + 结构/体积/完整性检查（不依赖系统 zip）
    ├── dev-server.mjs           # 本地预览 + window.xhs Mock（只绑 127.0.0.1；--gallery；/__calls.json）
    ├── lib/dev-mock.js          # Mock 实现（按官方 API 语义）
    ├── check-docs.mjs           # 比对修订号 / --sync 重新抓取整站
    ├── visual-check.mjs         # 无头 Chrome 自检：全部模板/demo 0 控制台错误，--shots 出截图
    ├── linkcheck.mjs            # Markdown 相对链接检查
    ├── test-mock.mjs            # Mock 行为自测：版本门槛/参数校验/失败注入/新内测接口/AI 失败码/调用日志导出
    ├── test-templates.mjs       # 模板 + demo 冒烟（DOM 替身里跑每个条目）
    ├── test-new-demo.mjs        # 场景生成链路自测（含平台 API 成功/降级冒烟）
    ├── test-fix.mjs             # lint-h5 --fix 自动修复自测
    └── regress.mjs              # 全量回归 15 项（lint + pack + 库 + mock + 场景生成 + 自动修复 + 链接 + 浏览器）
```

## 脚手架一览

**9 套模板**（全部登记在 `templates/manifest.json`，它是唯一的事实来源）：

| 模板 | 依赖 | ZIP | 场景 |
| --- | --- | --- | --- |
| `starter` | 无 | 3.2 KiB | 最小骨架：安全区、版本守卫、相册保存 |
| `canvas-poster` | 无 | 7.4 KiB | Canvas 出图 → 保存相册 / 发笔记 |
| `todo-storage` | 无 | 6.8 KiB | 平台 Storage 持久化列表（空串语义 + 不回退浏览器存储） |
| `api-playground` | 无 | 8.1 KiB | 平台能力试验台：窗口/Storage/相册/分享/发笔记/定位/振动/AI |
| `webgl-lite` | 无 | 6.0 KiB | 手写 WebGL1：顶点缓冲 + 着色器，零第三方引擎 |
| `vite-starter` | vite ^6 | 2.3 KiB | 现代工程链：ES2017 / Chrome 61 IIFE、入口复制 |
| `vue-starter` | vue ^3.5 + vite ^6 | 29.2 KiB | Vue 3 runtime-only，组件多的业务 |
| `react-starter` | react ^18.3 + vite ^6 | 47.9 KiB | React 18（已钉 production `NODE_ENV`） |
| `three-scene` | three ^0.160 + vite ^6 | 113.1 KiB | Three.js r160，仅命名导入以摇树 |

`references/tech-stack.md` 给出「什么场景选什么栈」的矩阵（零构建 / Vite、React/Vue、Pixi/Three、Worker、资产策略）。
**11 个 demo**（`templates/demos/`）是 `lucky-wheel`、`qr-card`、`spend-track`、`pomodoro` 再加上面 7 个配方 demo；
全部可跑、在画廊里可点开预览。

## 脚本

全部位于 `skills/xiaohongshu-minitool/scripts/`，只用 Node 标准库。

```sh
# 一句话场景生成（从一句话到 ZIP 最快的路径）
node scripts/new-demo.mjs --list                       # 7 个场景：中文名 / 用途 / 所需能力 / 关键词
node scripts/new-demo.mjs --match "帮我做个投票器"       # 一句话 → 最接近的场景 + 生成命令
node scripts/new-demo.mjs --scene poll --dir ./my-poll # 生成完整项目，自动 lint + pack

# 本地预览 / Mock（只绑 127.0.0.1；注入不进产物 ZIP）
node scripts/dev-server.mjs --dir ./dist
node scripts/dev-server.mjs --gallery            # 画廊：9 套模板 + 11 个 demo
node scripts/dev-server.mjs --selftest           # 预览服务自检 29 项（含画廊模式、/__calls.json、--log-json）
node scripts/dev-server.mjs --dir ./dist --fail AI --ai-mode AI_QUOTA_EXCEEDED   # AI 失败码：NOT_ALLOWED / CONTENT_BLOCKED / QUOTA_EXCEEDED
node scripts/dev-server.mjs --dir ./dist --log-json ./calls.json                # 调用日志实时落盘，curl /__calls.json 自查

# 静态检查（含自动修复）+ 打包
node scripts/lint-h5.mjs --dir ./dist
node scripts/lint-h5.mjs --fix --dir ./dist       # 修内联脚本/行内事件/外域 URL/浏览器存储；eval 与 WASM 仍报 error
node scripts/pack.mjs --dir ./dist --out ./tool.zip
node scripts/pack.mjs --check-only ./tool.zip

# 文档时效：比对 57 篇的修订号；--sync 重新下载并重写 manifest
node scripts/check-docs.mjs
node scripts/check-docs.mjs --sync --prune

# 无头浏览器自检（0 控制台错误；--shots 出截图到 .visual-shots/，已 gitignore）
node scripts/visual-check.mjs
node scripts/visual-check.mjs --shots

# 自测
node scripts/test-mock.mjs                      # Mock 行为 130 项（含版本门槛/选材/好友榜/邀请/图像处理/AI 失败码/调用日志导出）
node scripts/test-templates.mjs                 # 模板 + demo 冒烟 325 项
node scripts/test-new-demo.mjs                  # 场景生成链路 379 项
node scripts/test-fix.mjs                       # lint --fix 自动修复 75 项

# 全量回归 + 文档链接
node scripts/regress.mjs
node scripts/linkcheck.mjs ../..
```

`regress.mjs --fast` 离线跑 **15 项**（lint / 打包 / 库 / Mock / 场景生成 / 自动修复 / 链接 / 浏览器），约一分钟；
不带 `--fast` 会额外检查官方文档漂移（需网络）。

## 与官方资产的关系

- **版本**：Skill 版本见 `skills/xiaohongshu-minitool/SKILL.md` 的 `metadata.version`（当前 0.3.0），变更记录见 `CHANGELOG.md`。
- **官方文档站** `https://miniapp-sandbox.xiaohongshu.com/minitool/guide/`：`docs/official/` 是它的快照，
  2026-12-26 抓取，目录修订号 `fb90fca2…`（见 `docs/manifest.json`）。快照会过期，交付前先跑 `check-docs.mjs`。
- **官方 Skill 仓库** `red-minitool/minitool-public-skill`（`minitool-cli`、`minitool-h5-builder`、
  `minitool-official-publish-bar`）：随官方更新、依赖 MiniTool CLI。两套可并存；创服上传页口令指定官方
  Skill 版本时以口令为准，本仓库作为离线兜底与本地校验。
- **MiniTool CLI** `@skillbuilder/minitool-cli`：有网络时可用 `redminitool docs topics/get`、
  `redminitool upload --dry-run` 替代本仓库脚本。

## 维护

- 更新文档：`node scripts/check-docs.mjs --sync`（会保留 `manifest.json` 里的分组信息）。
- 改 Skill 内容后：更新 `SKILL.md` 的 `metadata.version`，再校验格式：
  `python -m pip install skills-ref==0.1.1 && skills-ref validate skills/xiaohongshu-minitool`。
- CI：`.github/workflows/ci.yml` 在 push / PR 时跑格式校验、`regress.mjs --fast` 与官网自检（模板 lint / 打包、
  库、Mock、模板冒烟、场景生成、lint 自动修复、有 Chrome 时跑无头浏览器、链接），并用 `check-docs.mjs`
  提示官方文档是否已更新（只告警不阻断）。
- 官网：`website/`（TypeScript + React + Vite）由 `.github/workflows/pages.yml` 部署到 GitHub Pages。

### 官网自检

官网是一页式总览：首屏是真实模板截图 + 实测数字矩阵，下面是 20 张真实截图（9 套脚手架 + 11 个 demo）的画廊、
逐条 lint 规则的「错/对并排真代码」硬约束对照板、场景 → 技术栈 → 模板的选型矩阵、6 步「Agent 实际怎么用它」工作流，
以及带一键复制的命令速查卡与 8 条可整段粘贴的 Agent 指令（每步写明读哪份文件、跑哪个脚本、产出什么，与 SKILL.md
的按任务加载表一一对应）。截图由 `make-shots.mjs` 从真实模板渲染而来，其余图形为内联 SVG，无第三方库、无外部请求
（只有 star 数是实时调用 GitHub 接口）。

```sh
cd website && npm ci && npm run build    # tsc -b + vite build -> dist/

# 回到仓库根目录执行：
node website/scripts/check-site.mjs      # 798 项断言，纯离线：语言默认、star 缓存、图标、
                                         # 画廊/demo 截图（文件头像素 vs 声明尺寸）、定位叙事文案、痛点对照板代码片段
                                         # 现场重跑 lint-h5.mjs、复制即用指令（脚本与场景名必须真实存在）、
                                         # Agent 工作流与 SKILL.md 加载表对齐、动效门控、一键复制各分支、打包产物、CI/README 同步
node website/scripts/browser-check.mjs --require   # 无头 Chrome：32 个用例（6 语言、4 star、新区块渲染、定位区块渲染、
                                         # 首屏截图像素与双语 alt、痛点对照板 4 组左右代码、1440×900 同屏、
                                         # 8 条复制指令逐条点击都有反馈、6 步 Agent 工作流、入场动画、
                                         # 355px/375px 无横向溢出、减少动效、无 IntersectionObserver 退化、复制成功与复制降级
```

两条命令同时跑在 CI（`Website self-check` / `Website browser acceptance`）与 goal 的 validate 里。入场动画只在
`html.js-motion` 下生效：脚本失败或开启「减少动效」时页面保持完整可见、完全静态。

## 许可

本仓库代码与文档整理以 Apache-2.0 发布（见 `LICENSE`）。`docs/official/` 是小红书官方文档内容，版权归小红书，
此处仅作开发参考的离线副本，请以官方站点最新内容为准。
