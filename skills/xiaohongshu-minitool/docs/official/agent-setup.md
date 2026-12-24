# Agent 安装与召回

安装并验证 CLI 和 Skill，按任务读取发布后的官方规范。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/agent-setup)

## 复制给 Agent

将当前站点的 [/install.md](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/install.md) 完整地址与下面的口令一起发给 Agent。

```prompt
阅读我提供的小工具官方安装文档。先识别操作系统、当前 Agent、Node.js 和 npm，再在当前项目安装或复用 MiniTool CLI，并验证实际 CLI 版本。按文档执行 redminitool setup，回显实际 Skill 版本、安装路径和检查结果。任何一步失败就报告实际错误。开始改写前，按任务读取官方专题。
```

创服上传页当次口令如指定制品或版本，执行该口令。通用 Agent 接入口令适用于开发项目的 CLI 和 Skill 配置。

## 安装与验证

执行 `node --version` 与 `npm --version`。CLI 和随包 `setup` 要求 Node.js 20+。需使用 Git 通道时，同时确认 Git 和 Node.js 22.20.0+。已可使用所需命令时复用当前 CLI。首次安装或升级时执行：

```sh
npm install --global @skillbuilder/minitool-cli@latest --registry=https://registry.npmjs.org/
redminitool --version
redminitool setup --help
```

创服口令明确指定 npm 版本时，把 `@latest` 换为该版本。当前 CLI 未提供 `setup` 时，报告已安装的版本和缺少的命令，等待可用版本后再下发。CLI 和 Skill 的安装结论分别报告。

在开发项目根目录执行，Codex 示例：

```sh
redminitool setup --client codex --mode skill --json
redminitool setup --client codex --mode skill --check --json
```

其他 Agent 可用 `--client claude`、`cursor`、`vscode`。用 `--mode skill` 只安装 Skill、`--mode both` 同时配置 MCP。验证 JSON 中的实际 Skill 版本与路径，确认该路径下的 `SKILL.md` 可读。

## 更新和召回

- **随包 Skill**：升级 CLI npm 包后在同一项目重跑 `setup`，再用 `--check` 校验。
- **Git Skill**：从开发者可访问的官方 Git 来源安装，后续沿用 `skills-lock.json`。使用 `redminitool skill check` / `update`，或在同一项目用 `npx skills check` / `update`。继续沿用原安装方式管理同名副本。
- **文档**：以站点已发布的内容为准。CLI 用 `docs topics` 和 `docs get`。联调或口令指定文档站时，用 `--docs-origin` 指定该站点的 origin。支持网页读取的 Agent 也可通过 [/llms.txt](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/llms.txt) 和 [/skill.md](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/skill.md) 发现和读取专题。把专题链接和实际正文修订号记录到任务中。
