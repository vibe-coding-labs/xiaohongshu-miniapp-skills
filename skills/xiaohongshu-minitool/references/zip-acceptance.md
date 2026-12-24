# ZIP 结构与交付验收

原始规则见 `docs/official/h5-zip.md`、`docs/official/performance-budget.md`。

## 1. 结构

```text
tool.zip
├── index.html                  # 唯一入口，在 ZIP 根目录（不能是 dist/index.html）
├── app.js                      # 主包入口（经典脚本，外置）
├── style.css
├── chunks/editor.[hash].js     # 用户触发后按需加载的分片（可选）
├── critical/logo.svg           # 首屏必需、体积小的资源，随主包下发
└── assets/detail.webp          # 可参与平台静态资源优化（≥ 9.53.3）
```

- 包内允许的类型：`.html .css .js .png .jpg .jpeg .gif .webp .svg .woff .woff2 .json`。
- 排除源码、`.map`、`node_modules/`、`.git/`、构建配置、测试脚本、Skill 文档。
- HTML 只引用包内经典脚本、用相对路径；去掉 `<base>`、根绝对路径与外域引用。
- 动态拼接路径（如 `"/assets/" + i + ".png"`）可以，但要确保对应文件都在 ZIP 里。

## 2. 门禁

| 项 | 上限/目标 |
| --- | --- |
| ZIP 体积 | 预检 ≤ 10 MiB；性能目标 ≤ 2 MiB |
| 解压总量 | ≤ 30 MiB |
| 条目数 | ≤ 2000 |
| 单文件 html/css/js/json | > 2 MiB 要核查；文本合计 > 5 MiB 要核查 |
| 单条 base64 | 解码 > 100 KiB 拆成独立文件；> 1 MiB 必须拆 |

## 3. 检查命令

```sh
# 一键：结构 + 体积 + 完整性 + 禁止项
node scripts/pack.mjs --dir ./dist --out ./tool.zip          # 打包并检查
node scripts/pack.mjs --check-only ./tool.zip                  # 只检查已有 ZIP

# 等价的手工检查
wc -c ./tool.zip
unzip -l ./tool.zip
unzip -t ./tool.zip
unzip -Z1 ./tool.zip | head            # 入口是否唯一、有无绝对路径/.. /重复
unzip -Z -l ./tool.zip | grep -i '^l'  # 符号链接
```

装了 CLI 时优先用官方预检：

```sh
redminitool upload --file ./tool.zip --type pkg --dry-run --json
```

## 4. 运行验收（同一 ZIP）

- 静态首屏：禁掉入口脚本仍能看到用途/标题/加载提示。
- JS 启动：加载态 → 核心可操作；失败有重试。
- 断网：因为所有资源在包内，断网不应影响已打包资源；验证平台能力不可用时的降级。
- 核心交互：用改写/开发前记录的同一输入回放一遍。
- 容器：创服模拟器 → Android 真机 → iOS 真机。Canvas/WebGL 作品必须做 Android 图形稳定性自检（冷启动、首个操作、暂停、切后台 10s 返回、重复进出、上下文丢失恢复，见 `docs/official/webgl-boundaries.md`）。

## 5. 交付说明模板

```text
小工具：<名称>
Skill 版本：<SKILL.md metadata.version>
产物：tool.zip（<bytes> 字节，<n> 条目，unzip -t 通过）
引用文档：<slug> §<章节>（修订 <revision>）、…
已验证：模拟器 <项>；Android <机型/系统/App版本> <项>；iOS <…> <项>
未验证/风险：<…>
```
