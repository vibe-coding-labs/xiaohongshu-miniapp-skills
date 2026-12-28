# 预设模板 / 库 / 快速 demo 总索引

本文件是 Skill 内置资产的**人读索引**；机器可读的单一事实来源是
`templates/manifest.json`（`new-project.mjs`、`regress.mjs`、`test-templates.mjs`
都读它，新增资产只需在 manifest 登记一条 + 在此表补一行）。

选型顺序建议：**先零依赖模板 → 再手写 WebGL → 最后才上框架**。容器的硬约束
（Chrome 61 / 无网络 / 禁 `new Function`）决定了「体积最小、依赖最少」的方案
在真机与审核上最稳。

---

## 1. 模板（`templates/`）

| 名称 | 类型 | 依赖 | 体积（ZIP / 解压） | 适用场景 |
| --- | --- | --- | --- | --- |
| `starter` | 零构建 | 无 | 3.2 / 7.0 KiB | 最小骨架：版本守卫、安全区、相册保存降级 |
| `canvas-poster` | 零构建 | 无 | 7.4 / 19.0 KiB | Canvas 出图 → 保存相册 / 发笔记 |
| `todo-storage` | 零构建 | 无 | 6.8 / 18.1 KiB | 平台 Storage 持久化列表（含 9.46 以下的降级） |
| `api-playground` | 零构建 | 无 | 8.1 / 22.5 KiB | 平台能力逐项试验（版本门槛 / 失败码 / 降级） |
| `webgl-lite` | 零构建 | 无 | 6.0 / 13.7 KiB | 手写 WebGL1：顶点缓冲 + 着色器，**零第三方引擎** |
| `vite-starter` | 构建 | vite ^6 | 2.3 / 4.0 KiB | Vite 6 工程链：ES2017 / Chrome 61 经典 IIFE |
| `vue-starter` | 构建 | vue ^3.5 + vite ^6 | app.js 72.1 KiB / ZIP 29.2 KiB | Vue 3 runtime-only，含版本卡片 + 相册保存 |
| `react-starter` | 构建 | react ^18.3 + vite ^6 | app.js 147.9 KiB / ZIP 47.9 KiB | React 18，production NODE_ENV + esbuild 压缩 |
| `three-scene` | 构建 | three ^0.160 + vite ^6 | app.js 459.4 KiB / ZIP 113.1 KiB | Three.js r160（**最后支持 WebGL1 的版本**） |

### 构建期体积与预算（本仓库实测，2026-12-27）

| 模板 | app.js | gzip | ZIP | 占 2 MiB 首屏预算 |
| --- | --- | --- | --- | --- |
| `vite-starter` | 2.78 KiB | 1.28 KiB | 2.3 KiB | ≈ 0.1% |
| `vue-starter` | 72.05 KiB | 28.73 KiB | 29.2 KiB | ≈ 1.4% |
| `react-starter` | 147.90 KiB | 48.04 KiB | 47.9 KiB | ≈ 2.3% |
| `three-scene` | 459.42 KiB | 115.57 KiB | 113.1 KiB | ≈ 5.4% |

三条经验（都踩过坑）：

1. **库模式默认不压缩**。Vite 的 `build.lib` 假定产物还会被下游打包，`minify` 默认关闭；
   小工具的 ZIP 就是最终产物，必须显式 `minify: 'esbuild'`，否则体积大 3~4 倍。
2. **库模式不替换 `process.env.NODE_ENV`**。React 会把 development + production 两份实现
   都打进来（实测 478 KiB → 加 `define` 后 147.9 KiB，降 69%）；Vue 同理（108.9 → 72.1 KiB）。
   两个框架模板都已在 `vite.config.mjs` 里钉死 `'process.env.NODE_ENV': JSON.stringify('production')`。
3. **不要用 PixiJS**。Pixi 7 产物含 `new Function`（着色器模板拼装）与 `fetch`
   （TextureLoader 即便不调用也在包里），官方预检明确禁止 `new Function`，静态扫描会拦。
   需要 2D 引擎级能力但又不想要 Three 的体积时，用 `webgl-lite` 手写（6 KiB）。

## 2. 库（`libraries/`，可直接复制到项目里）

全部为**经典脚本 IIFE**（`<script src>` 引入，挂到 `window`），零依赖、无网络、
无 `eval`/`new Function`，已通过 `lint-h5.mjs`。

| 库 | 全局名 | 体积 | gzip | 主要 API | 替代 |
| --- | --- | --- | --- | --- | --- |
| `anim-lite` | `Anim` | 5.7 KiB | 2.2 KiB | `tween` / `loop` / `sequence` / `easing` | GSAP、anime.js |
| `chart-mini` | `ChartMini` | 9.5 KiB | 3.3 KiB | `bar` / `line` / `donut` / `formatNumber` / `niceMax` | ECharts、Chart.js |
| `date-lite` | `DateLite` | 5.0 KiB | 2.2 KiB | `format` / `fromNow` / `countdown` / `startOfDay` / `dayDiff` | dayjs、date-fns |
| `layout-lite` | `Layout` | 9.0 KiB | 3.6 KiB | `wrapText` / `fitText` / `measureAndDraw` / `grid` / `columns` | text-wrap 类库、Masonry |
| `qr-lite` | `QrLite` | 16.8 KiB | 5.8 KiB | `encode` / `draw` / `toSvg` / `utf8Bytes` / `dataCapacity` | qrcode、qrcode-generator |
| `storage-lite` | `StorageLite` | 5.8 KiB | 2.1 KiB | `available` / `set` / `get` / `remove` / `clear` / `info` | （无，平台专属封装） |

全部 6 个库合计 **51.8 KiB**，任意一个均可单独复制使用；`storage-lite` 需要先加载
`templates/_shared/platform.js`（提供 `window.XhsPlatform` 的三级守卫）。

### 用法速查

```js
// anim-lite
Anim.tween({ from: 0, to: 1, duration: 400, easing: 'easeOutCubic',
             onUpdate: v => bar.style.width = v * 100 + '%' });
var loop = Anim.loop(dt => { draw(dt); });   // loop.cancel()

// chart-mini（ctx 需先设置 canvas 尺寸）
ChartMini.bar(ctx, { data: [12, 30, 8], labels: ['A','B','C'], width: 640, height: 300 });

// date-lite
DateLite.format(new Date(), 'YYYY-MM-DD HH:mm:ss');   // 2026-12-27 09:30:00
DateLite.format(new Date(), 'MM月DD日 E');            // 12月27日 周六
DateLite.fromNow(Date.now() - 3600e3);                // 1 小时前
DateLite.countdown(90e3, tick => label.textContent = tick.text, () => done());

// layout-lite
ctx.font = '16px sans-serif';
Layout.wrapText(ctx, '一段很长的中英文混排文案…', 300);     // → 行数组
Layout.fitText(ctx, '标题', 240, 2, { fontSize: 32 });     // → { fontSize, lines }
Layout.grid({ count: 9, width: 375, columns: 3, gap: 8 }); // → 格子坐标

// qr-lite
var qr = QrLite.encode('https://example.com', { ecLevel: 'M' });  // 版本 1~10 / UTF-8
QrLite.draw(canvas, qr, { scale: 6, margin: 4 });                 // 可 zbar 解码
var svg = QrLite.toSvg(qr, { scale: 8 });                         // 字符串

// storage-lite（必须先加载 platform.js）
StorageLite.get('todos', []).then(r => r.ok ? render(r.value) : toast(r.message));
StorageLite.set('todos', list).then(r => {
  // r.ok === false 时 r.code: UNSUPPORTED / QUOTA / SERIALIZE / UNKNOWN
  // r.persisted === false 表示只在本次会话内保留，不要显示「已保存」
});
```

`qr-lite` 的正确性已对拍验证：10 个用例（v1~v10、L/M/Q/H、ASCII/UTF-8、URL/长文本）
与 Python `qrcode` 库逐模块比对**全部 IDENTICAL**，并由 zbar 全量解码通过。

## 3. 快速 demo（`templates/demos/`）

每个 demo 都是独立小工具：根目录唯一 `index.html`，可直接 `new-project` 复制、
`dev-server` 预览、`pack` 打包上传。全部进 `test-templates.mjs` 冒烟（current / 9.42 / 9.41 / none 四种客户端版本组合）。

| demo | 体积（ZIP / 解压） | 组合的库 | 演示点 |
| --- | --- | --- | --- |
| `lucky-wheel` | 13.0 / 31.0 KiB | anim-lite + storage-lite + date-lite | 抽奖轮盘：Canvas 画盘、缓动旋转、Storage 记录抽奖历史 |
| `qr-card` | 15.4 / 38.8 KiB | qr-lite + layout-lite | 二维码名片：编码 / 纠错等级 / 超容量报错 / 相册保存 / SVG 导出 |
| `spend-track` | 14.2 / 36.1 KiB | storage-lite + date-lite + chart-mini | 今日记账：分类柱状图、日切开新账本、非法输入拒绝 |
| `pomodoro` | 9.9 / 23.5 KiB | date-lite + anim-lite | 番茄钟：进度环、墙钟倒计时（切后台不乱）、预设时长 |

### 3.1 一句话场景生成（`new-demo.mjs`）

`templates/demos/` 里以下 7 个 demo 不是手写的，而是由 `scripts/new-demo.mjs --asset` 从
`templates/recipes/<id>/`（`meta.json` + `body.html` + `style.css` + `app.js`）渲染出来的：

```bash
node scripts/new-demo.mjs --list                             # 看全部场景：中文名 / 用途 / 所需能力
node scripts/new-demo.mjs --match "做个投票器"                # 一句话需求 → 最接近的场景
node scripts/new-demo.mjs --scene poll --dir ./my-poll        # 生成完整小工具（自动 lint + pack）
node scripts/new-demo.mjs --scene poll --dir templates/demos/poll --asset --force  # 重渲染 demo 资产
```

生成器自动补：三件套版本守卫、平台 Storage 持久化、能力缺失时降级（绝不回退浏览器存储）、
安全区与 viewport、状态说明位；生成完自动跑 `lint-h5`（0 error）与 `pack`（ZIP ≤ 2 MiB）。

| 场景 | 体积（ZIP / 解压） | 组合的库 | 演示点 |
| --- | --- | --- | --- |
| `counter` | 5.0 / 12.0 KiB | 无 | 计数器：点一下加一，数字存平台 Storage，低版本明确「仅本次会话」 |
| `poll` | 5.3 / 13.6 KiB | 无 | 投票器：三个选项点选投票，票数实时汇总并持久化 |
| `lucky-draw` | 10.8 / 27.0 KiB | anim-lite + storage-lite | 抽奖转盘：Canvas 画盘、缓动旋转、候选与最近结果入库 |
| `countdown` | 8.2 / 20.8 KiB | date-lite | 倒计时：墙钟计时切后台不乱，结束震动 + 常亮提醒 |
| `scoreboard` | 4.9 / 12.6 KiB | 无 | 记分板：双方加减分、比分入库、一键重开 |
| `checkin` | 7.6 / 18.3 KiB | date-lite | 打卡：一天一次、连续天数与历史入库 |
| `todo` | 5.3 / 13.0 KiB | 无 | 待办清单：输入、勾选完成、清单入库 |

## 4. 用哪个？

| 想做的东西 | 选它 |
| --- | --- |
| 图文海报、分享卡片、排行榜截图 | `canvas-poster` + `chart-mini` + `layout-lite` |
| 清单 / 打卡 / 记账 | `todo-storage` 或 `demos/spend-track` + `storage-lite` |
| 小游戏、粒子、动画背景 | `webgl-lite`（轻）或 `three-scene`（3D） |
| 表单式业务、组件多 | `vue-starter`（体积小一半）或 `react-starter` |
| 需要看平台每个 API 的真实返回 | `api-playground` |
| 扫码分享、名片、口令 | `demos/qr-card` + `qr-lite` |
| 倒计时 / 抽奖 / 随机 | `demos/pomodoro`、`demos/lucky-wheel`、`new-demo --scene countdown|lucky-draw` |
| 计数器 / 投票 / 记分 / 打卡 / 待办 | `new-demo --match "<一句话需求>"` 自动选场景并生成 |

## 5. 自检命令

```bash
node scripts/new-project.mjs --list                      # 列全部模板 / demo / 库（含体积）
node scripts/test-templates.mjs                          # 模板 + demo 冒烟
node scripts/test-new-demo.mjs                           # 一句话场景生成链路（含平台 API 成功/降级冒烟）
node scripts/test-fix.mjs                                # lint --fix 自动修复（可修规则 + unfixable 说明 + 幂等）
node scripts/regress.mjs --fast                          # 全量回归 15 项（含 libraries、dev-server、visual-check）
node scripts/dev-server.mjs --gallery                    # 画廊：9 模板 + 11 demo 一页看全
node scripts/visual-check.mjs --shots                    # 无头 Chrome 真跑一遍，0 控制台错误 + 截图
node scripts/dev-server.mjs --dir templates/demos/qr-card # 本地预览（127.0.0.1:8787）
```
