# 小红书小工具 Skills

[English](README.md) · **简体中文**

官网：https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/  （语言跟随浏览器：`zh` 环境默认简体中文，其余英文；右上角可切换、`?lang=zh|en` 可强制，并显示仓库实时 star 数）

**让 AI 一次就把小红书小工具（MiniTool）写对的开发脚手架。** 小工具是跑在小红书 App 受限沙箱 WebView 里的离线 H5（HTML/CSS/JS）：禁联网、禁内联脚本、Android 最低兼容 Chrome 61、ZIP 根目录必须只有一个 `index.html`。翻车都发生在这套约束上，所以这个仓库的作用是**在 Agent 动手之前就告诉它什么会被拒**：**官方文档整站离线快照 + 压缩速查 + 开发/改写/API/打包流程 + 9 套开箱即用脚手架（零依赖 / Vite / Vue / React / WebGL / Three.js）+ 11 个可跑 demo（含 7 个「一句话」场景配方）+ 6 个复制即用的小库（二维码 / 图表 / 补间 / 日期 / 文字排版 / 存储）+ 平台 API Mock、预览服务器与画廊 + 无头浏览器视觉自检 + 只依赖 Node 标准库的检查/回归脚本**。

它服务两类人：**Agent** 按 `SKILL.md` 的「按任务加载」表读对应文件，用 `new-demo.mjs --match/--scene` 把一句需求直接生成项目，再跑 `new-project.mjs`/`lint-h5.mjs`/`pack.mjs`；**人** 看画廊、在 `http://127.0.0.1:8787` 用平台 Mock 预览、照着命令原样复制。目标是在**没有网络、没有官方 CLI** 的情况下也能写出符合容器约束、能过上传预检的小工具。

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
│   ├── doc-sync.md              # 离线快照的时效策略与重新同步方式
│   └── further-reading.md       # 官方正文引用的 23 条站外链接，按主题分组
├── docs/
│   ├── official/                # 52 篇官方 Markdown 全文（保留章节号与网页原文链接）
│   ├── llms.txt / skill.md / install.md / topics.json   # 官方四个 Agent 入口文件全部离线
│   ├── manifest.json            # 每篇 slug/标题/摘要/专题/正文修订号 + 入口 etag + 分组
│   └── docs-assets/             # 官方正文引用的图片
├── templates/                   # 开箱即用脚手架（复制即项目）
│   ├── starter/                 # 最小骨架：版本守卫、安全区、相册保存、降级
│   ├── canvas-poster/           # Canvas 出图 → 保存相册 / 发笔记
│   ├── todo-storage/            # 平台 Storage 持久化列表
│   ├── api-playground/          # 平台能力试验台（逐项版本门槛与降级）
│   ├── vite-starter/            # Vite 6：ES2017 / Chrome 61 经典 IIFE + 入口复制
│   ├── webgl-lite/              # 手写 WebGL1 场景（PixiJS 替代，ZIP 约 6 KiB）
│   ├── vue-starter/             # Vue 3 + Vite 6（runtime-only，ZIP 约 29 KiB）
│   ├── react-starter/           # React 18 + Vite 6（ZIP 约 48 KiB）
│   ├── three-scene/             # Three.js r160（最后一个支持 WebGL1 的版本，ZIP 约 113 KiB）
│   ├── demos/                   # lucky-wheel / qr-card / spend-track / pomodoro
│   ├── manifest.json            # 模板 / demo / 库的唯一元数据来源
│   └── _shared/platform.js      # 各模板共用的能力守卫（window.XhsPlatform）
├── libraries/                   # 复制即用的零依赖小库（详见 references/library-catalog.md）
│   ├── qr-lite/  chart-mini/    # 二维码编码（L/M/Q/H，v1-40）/ Canvas 图表
│   ├── anim-lite/  date-lite/   # 补间与缓动 / 日期格式化与倒计时
│   └── layout-lite/ storage-lite/  # 中英混排断行 / 平台 Storage 封装
└── scripts/
    ├── check-docs.mjs           # 比对修订号 / --sync 重新抓取整站
    ├── lint-h5.mjs              # 静态约束检查（内联脚本、外联、eval、WASM、文件类型…）
    ├── pack.mjs                 # 打包 ZIP + 结构/体积/完整性检查（不依赖系统 zip）
    ├── dev-server.mjs           # 本地预览 + window.xhs Mock（只绑 127.0.0.1；--gallery 列出全部模板；/__calls.json 导出调用记录）
    ├── lib/dev-mock.js          # Mock 实现（按官方 API 语义）
    ├── new-project.mjs          # 从任一模板一键生成项目
    ├── test-mock.mjs            # Mock 行为自测（版本门槛/参数校验/失败注入/AI 失败码/调用日志导出）
    ├── test-templates.mjs       # 模板冒烟（DOM 替身里跑每个模板）
    ├── new-demo.mjs             # 一句话场景生成：--list / --match / 生成后自动 lint + pack
    ├── test-new-demo.mjs        # 场景生成链路自测（含平台 API 成功/降级冒烟）
    ├── test-fix.mjs             # lint-h5 --fix 自动修复自测
    ├── recipes/                 # 场景源四件套（meta.json / body.html / style.css / app.js）
    ├── linkcheck.mjs            # Markdown 相对链接检查
    ├── visual-check.mjs         # 无头 Chrome 自检：全部模板/demo 0 控制台错误，--shots 出截图
    └── regress.mjs              # 全量回归 15 项（lint + pack + 库 + mock + 模板 + 场景生成 + lint 自动修 + 链接 + 浏览器）
```

## 快速开始

```sh
# 一句话生成：按场景直接产出可用小工具（counter/poll/lucky-draw/countdown/scoreboard/checkin/todo）
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --list
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --match "帮我做个投票器"
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --scene poll --dir ./my-poll

# 从 9 套模板 / 11 个 demo 任选一个生成项目
node skills/xiaohongshu-minitool/scripts/new-project.mjs --list
node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/new-project.mjs --template demos/pomodoro --dir ./my-timer

# 画廊：一页列出全部模板与 demo，逐个可点开预览
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --gallery

# 本地预览（平台 Mock：客户端版本、窗口/胶囊、能力失败注入，右下角调用日志）
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster --client-version 9.42.0
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster --fail share --fail-code share=10001

# 静态检查 + 打包
node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poster --out ./tool.zip
```

脚本全部只用 Node 标准库（Node 18+ 即可），无需 npm install；四套构建型模板（vite/vue/react/three）各自要
`npm install`。`visual-check.mjs` 需要本机 Chrome/Chromium 无头二进制，找不到时自动跳过（退出码 0）。
模板/库/demo 的清单、实测体积与 2 MiB 首屏预算见 `references/library-catalog.md`。

一条命令跑完全部自检（生成、lint、打包、Mock、模板冒烟、链接）：

```sh
node skills/xiaohongshu-minitool/scripts/regress.mjs          # 含官方文档漂移检查（需网络）
node skills/xiaohongshu-minitool/scripts/regress.mjs --fast   # 离线：跳过文档漂移
```

## 脚手架一览

| 模板 | 依赖 | 场景 |
| --- | --- | --- |
| `starter` | 无 | 最小骨架：安全区、版本守卫、相册保存 |
| `canvas-poster` | 无 | Canvas 海报 → 保存相册 / 发笔记 |
| `todo-storage` | 无 | 平台 Storage 持久化列表（含空串语义与不回退规则） |
| `api-playground` | 无 | 平台能力试验台：窗口/Storage/相册/分享/发笔记/定位/振动/AI |
| `vite-starter` | vite 6 | 现代工程链：ES2017/Chrome 61 IIFE、CSS 降级、入口复制 |

`references/tech-stack.md` 给出「什么场景选什么栈」的矩阵（零构建 / Vite / webpack、React/Vue、Pixi/Three、Worker、资产策略）。

## 脚本

```sh
# 文档时效：比对 52 篇的修订号；--sync 重新下载并重写 manifest
node scripts/check-docs.mjs
node scripts/check-docs.mjs --sync --prune

# 本地预览 / Mock（只绑 127.0.0.1；注入不进产物 ZIP）
node scripts/dev-server.mjs --dir ./dist
node scripts/dev-server.mjs --selftest          # 预览服务自检

# 自测
node scripts/test-mock.mjs                      # Mock 行为 75 项（含 AI 失败码/空 choices/调用日志导出）
node scripts/test-templates.mjs                 # 全部模板 + demo 冒烟
node scripts/test-new-demo.mjs                  # 一句话场景生成链路（含平台 API 成功/降级）
node scripts/test-fix.mjs                       # lint-h5 --fix 自动修复
node scripts/dev-server.mjs --selftest          # 预览服务器自测 26 项（含画廊模式、/__calls.json、--log-json）
node scripts/dev-server.mjs --dir ./dist --fail AI --ai-mode AI_QUOTA_EXCEEDED   # AI 失败码：NOT_ALLOWED / CONTENT_BLOCKED / QUOTA_EXCEEDED
node scripts/dev-server.mjs --dir ./dist --log-json ./calls.json                # 调用日志实时落盘，curl /__calls.json 自查
node scripts/visual-check.mjs --shots           # 无头浏览器跑全部条目，0 控制台错误 + 截图

# 产物检查与打包
node scripts/lint-h5.mjs --dir ./dist
node scripts/pack.mjs --dir ./dist --out ./tool.zip
node scripts/pack.mjs --check-only ./tool.zip

# 全量回归 + 文档链接
node scripts/regress.mjs
node scripts/linkcheck.mjs ../..
```

## 与官方资产的关系

- **版本**：Skill 版本见 `skills/xiaohongshu-minitool/SKILL.md` 的 `metadata.version`（当前 0.2.0），变更记录见 `CHANGELOG.md`。
- **官方文档站** `https://miniapp-sandbox.xiaohongshu.com/minitool/guide/`：`docs/official/` 是它的快照，2026-12-27 抓取，目录修订号 `fb90fca2…`（见 `docs/manifest.json`）。快照会过期，交付前先跑 `check-docs.mjs`。
- **官方 Skill 仓库** `red-minitool/minitool-public-skill`（`minitool-cli`、`minitool-h5-builder`、`minitool-official-publish-bar`）：随官方更新、依赖 MiniTool CLI。两套可并存；创服上传页口令指定官方 Skill 版本时以口令为准，本仓库作为离线兜底与本地校验。
- **MiniTool CLI** `@skillbuilder/minitool-cli`：有网络时可用 `redminitool docs topics/get`、`redminitool upload --dry-run` 替代本仓库脚本。

## 维护

- 更新文档：`node scripts/check-docs.mjs --sync`（会保留 `manifest.json` 里的分组信息）。
- 改 Skill 内容后：更新 `SKILL.md` 的 `metadata.version`，再校验格式：`python -m pip install skills-ref==0.1.1 && skills-ref validate skills/xiaohongshu-minitool`。
- 官网：`website/`（TypeScript + React + Vite）由 `.github/workflows/pages.yml` 部署到 GitHub Pages。
- CI：`.github/workflows/ci.yml` 在 push / PR 时跑格式校验与 `regress.mjs --fast`（模板 lint / 打包、new-project 生成、Mock、模板冒烟、链接），并用 `check-docs.mjs` 提示官方文档是否已更新（只告警不阻断）。

### 官网自检

官网是一页式总览：hero 沙箱示意图、模板画廊（每套脚手架一张手绘 SVG 缩略图）、场景 → 技术栈 → 模板的选型矩阵、四步流程图，以及带一键复制的命令速查卡、7 条可整段粘贴的 Agent 指令，和一条 6 步「Agent 实际怎么用它」工作流（每步写明读哪份文件、跑哪个脚本、产出什么，与 SKILL.md 的按任务加载表一一对应）。全部图形为内联 SVG，无第三方库、无外部请求（只有 star 数是实时调用 GitHub 接口）。

```sh
cd website && npm ci && npm run build    # tsc -b + vite build -> dist/

# 回到仓库根目录执行：
node website/scripts/check-site.mjs      # 434 项断言，纯离线：语言默认、star 缓存、图标与缩略图、定位叙事文案、
                                         # 复制即用指令（脚本必须真实存在）、Agent 工作流与 SKILL.md 加载表对齐、
                                         # 动效门控、一键复制各分支、打包产物、CI/README 同步
node website/scripts/browser-check.mjs --require   # 无头 Chrome：6 条语言、4 条 star、新区块渲染、定位区块渲染、
                                         # 7 条复制指令逐条点击都有反馈、6 步 Agent 工作流、入场动画、
                                         # 375px 无横向溢出、减少动效、无 IntersectionObserver 退化、复制成功与复制降级
```

两条命令同时跑在 CI（`Website self-check` / `Website browser acceptance`）与 goal 的 validate 里。入场动画只在 `html.js-motion` 下生效：脚本失败或开启「减少动效」时页面保持完整可见、完全静态。

## 许可

本仓库代码与文档整理以 Apache-2.0 发布（见 `LICENSE`）。`docs/official/` 是小红书官方文档内容，版权归小红书，此处仅作开发参考的离线副本，请以官方站点最新内容为准。
