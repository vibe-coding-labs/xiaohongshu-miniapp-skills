# 从零开发流程

目标：交付一个能在创服模拟器和真机跑起来的小工具 ZIP。每一步都有验收动作，不要跳步。

## 0. 先确认三件事

1. **目标客户端与最低版本**：默认 Android 10+ / iOS 18.4+，Android 内核按 Chrome 61。用到平台 API 时逐项核对 `references/platform-basics.md` 的版本门槛速查表。
2. **是否需要「AI 对话」能力**（AI 文本生成等）：AI 文本生成已全量开放，但发布时必须在「高级能力」勾选「AI 对话」；第三方 Agent 无法勾选时改在创作者平台上传。先读 `docs/official/platform-api-ai.md` 确认。
3. **交付形态**：只要源码目录，还是要 ZIP？要 ZIP 才需要做打包验收。

## 1. 搭目录

单页小工具的最小结构（`templates/starter/` 是可直接复制跑通的起点）：

```text
my-minitool/
├── index.html      # 唯一入口，必须在 ZIP 根
├── app.js          # 外置经典脚本，defer 加载
├── style.css       # 样式，可内联也可外置
└── assets/         # 图片/字体等，按需；可参与平台静态资源优化
```

用 webpack / Vite / 框架时，源码目录另建（如 `src/`），构建输出目录才是打包对象。不要因为“要做小工具”就重写项目骨架。

## 2. 写入口 `index.html`

硬约束：

- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`，配合 `--safe-area-inset-*` / `env()` 处理安全区。
- JS 执行前就能看到标题、用途、加载提示（静态首屏）。
- 脚本只允许外置：`<script defer src="./app.js"></script>`。禁止内联脚本、`onclick=`、`<base>`、根绝对路径 `/xxx`、外域 URL。
- 不引用任何 CDN / 外部字体 / 外部图片。

起点模板见 `templates/starter/index.html`。

## 3. 写脚本 `app.js`

- ES2017 语法；需要可选链等新语法时由构建链转译。
- 事件用 `addEventListener`，不要行内事件。
- 平台能力统一走一个判空/版本守卫，例如：

```js
async function getMiniTool(minimumClientVersion, methodNames) {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool) return null;                       // 普通浏览器预览：能力不可用
  const buildVersion = await readBuildVersion(...); // 见 docs/official/platform-api-version.md
  if (!isClientVersionAtLeast(buildVersion, minimumClientVersion)) return null;
  if (!methodNames.every((n) => typeof miniTool[n] === "function")) return null;
  return miniTool;
}
```

- 能力不可用时**降级**：停用入口、给出提示、只在内存里保留未保存内容；不要伪造成功，也不要回退浏览器存储。
- 每个平台调用都要处理 `fail` / reject 的 `errCode`。

## 3.5 一句话场景：先看有没有现成配方（先查再用）

高频小工具（计数器、投票、抽奖、倒计时、记分板、打卡、待办）已经有踩过坑的配方，
**不要从零手写**：先按需求匹配场景，再在生成的骨架里改文案与逻辑。

```sh
node scripts/new-demo.mjs --list                      # 7 个场景：中文名 / 用途 / 平台能力 / 关键词
node scripts/new-demo.mjs --match "做个投票器"          # 一句话需求 → 最接近的场景 + 生成命令
node scripts/new-demo.mjs --scene poll --dir ./my-poll  # 生成完整项目（自动 lint + pack）
```

- 命中场景：按 `--match` 输出的建议把 `--dir` 换成你要的目录名，生成后只改场景里的文案、配色和题面字段。
- 没命中：拿最接近的场景当脚手架（三件套守卫、Storage 命名空间、降级提示都已写好），
  对照 `templates/recipes/<id>/` 四件套（`meta.json` / `body.html` / `style.css` / `app.js`）看每个字段的作用，
  或从 `templates/starter/` 起手按下面的流程写。
- 生成的 `app.js` 已经做了「平台不可用 → 只留内存态 + 明确提示」，改逻辑时不要把它删掉改回去。

## 4. 本地预览

普通浏览器可做初步冒烟（此时 `window.xhs` 为 `undefined`，所有平台能力应优雅降级，不报错）。

装了 `redminitool` 时用本地模拟器：

```sh
redminitool dev --dir ./dist
```

模拟器只用于排查，容器验收以创服模拟器 + Android/iOS 真机为准。

## 5. 打包 ZIP

```sh
test -f ./dist/index.html && test ! -e ./tool.zip && \
  (cd ./dist && zip -r ../tool.zip . -x '.DS_Store' '*/.DS_Store')
```

或直接跑本仓库脚本（同时做结构/体积/完整性检查）：

```sh
node scripts/pack.mjs --dir ./dist --out ./tool.zip
```

打包前用 `scripts/lint-h5.mjs --dir ./dist` 扫一遍静态约束（内联脚本、行内事件、外域 URL、`eval`、WASM、绝对路径、禁用文件类型等）。

## 6. 验收

`references/zip-acceptance.md` 有完整清单。最低要求：

- ZIP 非空、≤ 10 MiB、解压 ≤ 30 MiB、≤ 2000 条；性能目标 ≤ 2 MiB。
- 根目录只有一个 `index.html`；所有引用文件存在且大小写一致。
- 静态首屏、JS 启动、断网/初始化失败降级、核心交互都手动走一遍。
- 同一 ZIP 在创服模拟器、Android、iOS 真机各验一次；Canvas/WebGL 作品加做 Android 图形稳定性自检（`docs/official/webgl-boundaries.md`）。

## 7. 交付说明里写清

- 实际使用的 Skill 版本（本仓库 `skills/xiaohongshu-minitool/SKILL.md` 的 `metadata.version`）。
- 引用过的官方文档 slug + 修订号（取自 `docs/manifest.json`）。
- 已验证范围（模拟器哪些项、真机哪些机型/系统/App 版本）和未验证项。
- ZIP 路径、字节数、条目数、校验结果。
