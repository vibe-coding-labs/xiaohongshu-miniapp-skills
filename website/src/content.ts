export type Lang = 'en' | 'zh'

export interface Scaffold {
  name: string
  dep: string
  use: { en: string; zh: string }
  tag: { en: string; zh: string }
}

export interface Script {
  name: string
  what: { en: string; zh: string }
}

export interface Feature {
  icon: string
  title: { en: string; zh: string }
  body: { en: string; zh: string }
}

export interface Rule {
  text: { en: string; zh: string }
}

export const WEBSITE = 'https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/'
export const REPO = 'https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills'
export const DOCS = 'https://miniapp-sandbox.xiaohongshu.com/minitool/guide/'

export const hero = {
  en: {
    kicker: 'Agent Skill · Xiaohongshu MiniTool',
    title: 'Build MiniTool apps that survive the sandbox.',
    sub:
      'An offline, agent-ready knowledge base for Xiaohongshu MiniTool: full official doc snapshot, five scaffolds, a platform API mock you can preview locally, and lint / pack / regression guardrails that run on plain Node.',
    startLabel: 'Get started',
    viewLabel: 'View on GitHub',
    terminal: [
      'git clone https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git',
      'cp -R xiaohongshu-miniapp-skills/skills/xiaohongshu-minitool .claude/skills/',
      'node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster',
      'node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster',
      '# http://127.0.0.1:8787  ·  platform mock + call log',
    ]
  },
  zh: {
    kicker: 'Agent Skill · 小红书小工具',
    title: '做能在沙箱里跑住的小工具。',
    sub:
      '面向 Agent 的离线知识库：官方文档整站快照、5 套开箱即用脚手架、可在本地预览的平台 API Mock，以及只依赖 Node 的静态检查、打包与全量回归。',
    startLabel: '开始使用',
    viewLabel: '在 GitHub 查看',
    terminal: [
      'git clone https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git',
      'cp -R xiaohongshu-miniapp-skills/skills/xiaohongshu-minitool .claude/skills/',
      'node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster',
      'node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster',
      '# http://127.0.0.1:8787  ·  平台 Mock + 调用日志',
    ]
  }
}

export const stats = [
  { value: '52', label: { en: 'official docs, offline', zh: '篇官方文档离线快照' } },
  { value: '5', label: { en: 'ready-to-use scaffolds', zh: '套开箱即用脚手架' } },
  { value: '30+', label: { en: 'mocked platform APIs', zh: '个平台 API 已 Mock' } },
  { value: '9', label: { en: 'regression checks, one command', zh: '项回归检查一条命令' } }
]

export const features: Feature[] = [
  {
    icon: 'shield',
    title: { en: 'Sandbox rules baked in', zh: '沙箱规则内置' },
    body: {
      en: 'Chrome 61 / ES2017, no networking, no inline scripts, no eval or WASM. The linter flags every violation with file and line before you upload.',
      zh: 'Chrome 61 / ES2017、禁联网、禁内联脚本、禁 eval 与 WASM。上传前静态检查逐条给出文件与行号。'
    }
  },
  {
    icon: 'package',
    title: { en: 'Five scaffolds, copy and go', zh: '5 套脚手架，复制即用' },
    body: {
      en: 'From a minimal starter to Canvas posters, Storage lists, a capability lab, and a Vite 6 engineering chain — all already compliant.',
      zh: '从最小骨架到 Canvas 海报、Storage 列表、能力试验台与 Vite 6 工程链，全部已满足容器约束。'
    }
  },
  {
    icon: 'terminal',
    title: { en: 'Local preview with a real mock', zh: '带真实语义的本地预览' },
    body: {
      en: 'A window.xhs mock that follows official semantics: version gates, Promise + callback forms, pure failure objects, and failure injection for every API.',
      zh: '按官方语义实现的 window.xhs Mock：版本门槛、Promise 与回调双形态、纯对象失败结果，并可对任意能力注入失败。'
    }
  },
  {
    icon: 'check',
    title: { en: 'Guardrails before upload', zh: '上传前的门禁' },
    body: {
      en: 'ZIP structure, unique root index.html, 10 MiB / 30 MiB / 2000-entry limits, allowed file types — pack checks it without system zip.',
      zh: 'ZIP 结构、根目录唯一 index.html、10 MiB / 30 MiB / 2000 条目门禁、允许的文件类型，打包脚本不依赖系统 zip。'
    }
  },
  {
    icon: 'compass',
    title: { en: 'Stack guidance, not guesswork', zh: '选型有依据' },
    body: {
      en: 'A scenario-to-stack matrix: zero-build vs Vite vs webpack, when React or Vue pays off, Canvas 2D vs Pixi vs Three, Worker, and asset strategy.',
      zh: '场景到技术栈的矩阵：零构建 vs Vite vs webpack、React/Vue 何时值得、Canvas 2D vs Pixi vs Three、Worker 与资产策略。'
    }
  },
  {
    icon: 'refresh',
    title: { en: 'Docs that stay current', zh: '文档保持时效' },
    body: {
      en: 'Revision numbers are tracked per doc; one --sync re-downloads the whole site, and the regression warns when official docs move.',
      zh: '逐篇记录正文修订号；--sync 一次重抓整站，回归脚本在官方文档变更时告警。'
    }
  }
]

export const scaffolds: Scaffold[] = [
  { name: 'starter', dep: 'none', use: { en: 'Minimal skeleton: version guard, safe area, album save', zh: '最小骨架：版本守卫、安全区、相册保存' }, tag: { en: 'zero-dep', zh: '零依赖' } },
  { name: 'canvas-poster', dep: 'none', use: { en: 'Canvas poster to album / post note', zh: 'Canvas 海报 → 保存相册 / 发笔记' }, tag: { en: 'canvas', zh: 'Canvas' } },
  { name: 'todo-storage', dep: 'none', use: { en: 'Platform Storage list with correct empty-string semantics', zh: '平台 Storage 列表，空串语义与不回退规则' }, tag: { en: 'storage', zh: 'Storage' } },
  { name: 'api-playground', dep: 'none', use: { en: 'Capability lab: 8 APIs with version gate and fallback', zh: '能力试验台：8 项 API 的版本门槛与降级' }, tag: { en: 'debug', zh: '调试' } },
  { name: 'vite-starter', dep: 'vite 6', use: { en: 'ES2017 / Chrome 61 IIFE, CSS down-leveling, entry copy', zh: 'ES2017 / Chrome 61 IIFE、CSS 降级、入口复制' }, tag: { en: 'build', zh: '构建' } }
]

export const scripts: Script[] = [
  { name: 'new-project.mjs', what: { en: 'Generate a project from any template', zh: '从任一模板生成项目' } },
  { name: 'dev-server.mjs', what: { en: 'Preview + platform mock, binds 127.0.0.1 only', zh: '预览 + 平台 Mock，只绑 127.0.0.1' } },
  { name: 'lint-h5.mjs', what: { en: 'Static constraint linter', zh: '静态约束检查' } },
  { name: 'pack.mjs', what: { en: 'ZIP build + structure/size gates', zh: 'ZIP 打包 + 结构/体积门禁' } },
  { name: 'check-docs.mjs', what: { en: 'Doc revision compare / --sync', zh: '文档修订号比对 / --sync' } },
  { name: 'test-mock.mjs', what: { en: 'Mock behavior, 50 assertions', zh: 'Mock 行为 50 项断言' } },
  { name: 'test-templates.mjs', what: { en: 'Template smoke, DOM stub', zh: '模板冒烟，DOM 替身' } },
  { name: 'regress.mjs', what: { en: 'All 9 checks in one command', zh: '一条命令跑完 9 项检查' } }
]

export const rules: Rule[] = [
  { text: { en: 'No networking: fetch, XHR, WebSocket, SSE are blocked.', zh: '不能联网：fetch、XHR、WebSocket、SSE 全部禁用。' } },
  { text: { en: 'Scripts must be external files inside the package.', zh: '脚本必须外置为包内文件，禁止内联与行内事件。' } },
  { text: { en: 'No eval, new Function, or WebAssembly.', zh: '禁止 eval、new Function、WebAssembly。' } },
  { text: { en: 'One index.html at the ZIP root; relative paths only.', zh: 'ZIP 根目录唯一 index.html；只用相对路径。' } },
  { text: { en: 'Check window.xhs, client version, then method existence.', zh: '按 SDK → 客户端版本 → 方法存在三级判空。' } },
  { text: { en: 'Never fall back to localStorage / IndexedDB / cookies.', zh: '版本未知或调用失败时不回退浏览器存储。' } }
]

export const captions = {
  features: { en: 'What you get', zh: '核心能力' },
  scaffolds: { en: 'Scaffolds', zh: '脚手架' },
  rules: { en: 'Hard rules the linter enforces', zh: '静态检查强制的硬规则' },
  scripts: { en: 'Toolchain', zh: '工具链' },
  regress: { en: 'One command, nine checks', zh: '一条命令，9 项检查' },
  regressOutput: [
    '✓ 1. skill-format      frontmatter valid, skills-ref validate: Valid',
    '✓ 2. docs-links        67 Markdown scanned, all links resolve',
    '✓ 3. lint-templates    4 templates, 0 error',
    '✓ 4. pack-templates    ZIP 3.2 KiB / 7.4 KiB / 6.8 KiB / 8.1 KiB, gates pass',
    '✓ 5. build-templates   vite-starter config syntax OK',
    '✓ 6. new-project       5 templates generated',
    '✓ 7. mock-behavior     50/50',
    '✓ 8. template-smoke    88/88',
    '✓ 9. docs-drift        snapshot matches live revisions'
  ],
  footerNote: {
    en: 'docs/official/ is Xiaohongshu official documentation, bundled as an offline reference. Always defer to the official site.',
    zh: 'docs/official/ 是小红书官方文档，此处仅作离线参考，请以官方站点为准。'
  },
  langSwitch: { zh: '简体中文', en: 'English' }
} as const

export type Captions = typeof captions
