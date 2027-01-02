export type Lang = 'en' | 'zh'

export interface Scaffold {
  name: string
  dep: string
  use: { en: string; zh: string }
  tag: { en: string; zh: string }
  /** 对应 website/public/shots/<名字>.webp，由 website/scripts/make-shots.mjs 从真实模板渲染。 */
  thumb: string
  /** 截图文件头的真实像素（390×844 @2x），写进 img width/height 防止加载时跳动。 */
  w: number
  h: number
  /** 卡片上的一句话说明（双语），悬停与读屏都读它。 */
  alt: { en: string; zh: string }
  /** ZIP 实测体积（来自 templates/manifest.json），卡片右下角展示。 */
  size: string
  /** zero = 零依赖直接跑；build = 需要 npm 构建。 */
  kind: 'zero' | 'build'
}

export interface Script {
  name: string
  what: { en: string; zh: string }
  icon: string
}

export interface Feature {
  icon: string
  title: { en: string; zh: string }
  body: { en: string; zh: string }
}

export interface Rule {
  text: { en: string; zh: string }
  icon: string
}

export interface Stat {
  value: string
  label: { en: string; zh: string }
  icon: string
}

/** 选型矩阵：要做什么 → 用哪套栈 → 对应模板。数据取自 references/tech-stack.md。 */
export interface MatrixRow {
  goal: { en: string; zh: string }
  pick: { en: string; zh: string }
  template: string
  icon: string
}

/** 从生成到上传的流程步骤。 */
export interface FlowStep {
  n: string
  title: { en: string; zh: string }
  cmd: string
  icon: string
}

/** 一键复制的命令卡。 */
export interface Command {
  icon: string
  title: { en: string; zh: string }
  code: string
  note: { en: string; zh: string }
}

/**
 * 复制即用的指令条目。
 *
 * 与命令卡的区别：命令卡是「速查」，这里是「能整段粘贴执行」的成套指令——
 * 每条都写清执行位置（终端 / Agent 对话框）与前置条件，命令本身不依赖页面上下文。
 * code 按语言分开：终端命令中英相同，Agent prompt 则各自写成该语言自然表达。
 */
export interface Recipe {
  id: string
  icon: string
  title: { en: string; zh: string }
  /** terminal = 粘到 shell；agent = 粘到 Agent 的对话框。 */
  where: 'terminal' | 'agent'
  requires: { en: string; zh: string }
  /** 复制后真正粘贴的内容：可直接执行，或可直接发给 Agent。 */
  code: { en: string; zh: string }
  /** 执行后应该看到什么，用来判断这步有没有成功。 */
  result: { en: string; zh: string }
}

export const WEBSITE = 'https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/'
export const REPO = 'https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills'
export const DOCS = 'https://miniapp-sandbox.xiaohongshu.com/minitool/guide/'

export const hero = {
  en: {
    kicker: 'Agent Skill · Xiaohongshu MiniTool starter kit',
    title: 'Get MiniTool right the first time.',
    // 定义句只讲「这是什么」，不堆数字：数字在下面的 stats 与 pains 分区里各说各的。
    define:
      'A MiniTool is an offline H5 app (HTML, CSS, JS) that runs inside the Xiaohongshu app’s sandboxed WebView — not a WeChat Mini Program. You ship a ZIP with exactly one index.html at its root, it runs with no network at all, and on Android it has to survive Chrome 61.',
    problemsLabel: 'What this repo fixes',
    // 四条 = 首屏「解决什么问题」，与下面 pains 分区的 problem 侧一一对应，answer 侧在那边展开。
    problems: [
      'Agents assume a normal browser: ES2020 syntax, fetch, inline scripts, eval and CDN fonts — Chrome 61 / ES2017 rejects every one of them.',
      'window.xhs hides capabilities behind client-version gates and returns failure objects, not catchable exceptions.',
      'A ZIP that opens locally still fails upload: one index.html at root, relative paths only, 10 MiB and 2000 entries.',
      'The agent has never read the official docs, so it guesses — with WeChat mini-program habits baked in.'
    ],
    problemsCta: 'See what each one turns into',
    shotLabel: 'Real screenshot · rendered from the template',
    metricsLabel: 'Measured from templates/manifest.json',
    startLabel: 'Install the skill',
    viewLabel: 'View on GitHub',
    terminal: [
      'npx skills add \'vibe-coding-labs/xiaohongshu-miniapp-skills#main\' --skill xiaohongshu-minitool --agent claude',
      'node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster',
      'node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster',
      'node skills/xiaohongshu-minitool/scripts/lint-h5.mjs ./my-poster && node skills/xiaohongshu-minitool/scripts/pack.mjs ./my-poster',
      '# http://127.0.0.1:8787  ·  platform mock + call log'
    ]
  },
  zh: {
    kicker: 'Agent Skill · 小红书小工具开发脚手架',
    title: '小红书小工具，一次就写对。',
    define:
      '小工具是跑在小红书 App 受限沙箱 WebView 里的离线 H5（HTML、CSS、JS），不是微信小程序：上传的 ZIP 根目录只有一个 index.html，运行时不能联网，Android 上还必须扛住 Chrome 61。',
    problemsLabel: '这个仓库解决什么',
    problems: [
      'Agent 把它当普通浏览器：ES2020 语法、fetch、内联脚本、eval、CDN 字体——Chrome 61 / ES2017 上一个都不认。',
      'window.xhs 的能力藏在客户端版本门槛之后，失败时返回对象而不是能被 try/catch 的异常。',
      '本地能打开的 ZIP 一样传不上去：根目录唯一 index.html、只用相对路径、10 MiB / 2000 条目。',
      'Agent 没读过官方文档只能靠猜，一猜就把微信小程序的习惯写进去。'
    ],
    problemsCta: '看每一条怎么被解决',
    shotLabel: '真实截图 · 由模板渲染生成',
    metricsLabel: '数据取自 templates/manifest.json 实测值',
    startLabel: '装进你的 Claude',
    viewLabel: '在 GitHub 查看',
    terminal: [
      'npx skills add \'vibe-coding-labs/xiaohongshu-miniapp-skills#main\' --skill xiaohongshu-minitool --agent claude',
      'node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster',
      'node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster',
      'node skills/xiaohongshu-minitool/scripts/lint-h5.mjs ./my-poster && node skills/xiaohongshu-minitool/scripts/pack.mjs ./my-poster',
      '# http://127.0.0.1:8787  ·  平台 Mock + 调用日志'
    ]
  }
}

/**
 * 首屏真实截图：不是手绘示意，是 make-shots.mjs 把模板在无头 Chrome 里真的跑起来截的图。
 *
 * w / h 是 webp 文件头的真实像素（390×844 视口 @2x），check-site 会重新解析文件核对，
 * 写错就等于给出会跳动的布局，所以这里不允许手填近似值。
 */
export interface HeroShot {
  /** templates/manifest.json 里的条目名，截图文件名 = name + '.webp'。 */
  name: string
  w: number
  h: number
  /** 双语 alt：描述截图里**真实可见**的界面，不是「一张截图」。 */
  alt: { en: string; zh: string }
  /** 卡片底部标注：来源模板 + manifest 实测 ZIP 体积。 */
  caption: { en: string; zh: string }
}

export const heroShots: HeroShot[] = [
  {
    name: 'lucky-wheel',
    w: 780,
    h: 1300,
    alt: {
      en: 'Real screenshot of the lucky-wheel demo: an eight-slice canvas wheel with candidate input, start and save buttons',
      zh: '抽奖轮盘 demo 的真实截图：Canvas 画的八色转盘，下面是候选输入框与「开始抽」「保存结果」按钮'
    },
    caption: { en: 'demo · lucky-wheel · Canvas 2D + Storage', zh: 'demo · 抽奖轮盘 · Canvas 2D + Storage' }
  },
  {
    name: 'canvas-poster',
    w: 780,
    h: 2800,
    alt: {
      en: 'Real screenshot of the canvas-poster template: a poster drawn on canvas, then save-to-album and post-note buttons',
      zh: '海报生成器模板的真实截图：Canvas 画出的海报本体，下面是「保存到相册」与「发笔记」按钮'
    },
    caption: { en: 'template · canvas-poster · ZIP 7.4 KiB', zh: '模板 · 海报生成器 · ZIP 7.4 KiB' }
  },
  {
    name: 'spend-track',
    w: 780,
    h: 1248,
    alt: {
      en: 'Real screenshot of the spend-track demo: today’s expense rows, category bars and a midnight reset',
      zh: '记账 demo 的真实截图：今日支出条目、分类柱状图与日切重置'
    },
    caption: { en: 'demo · spend-track · Storage + chart', zh: 'demo · 今日记账 · Storage + 图表' }
  }
]

/**
 * 首屏数字矩阵：全部取自 templates/manifest.json 的实测值（ZIP 字段），不是宣传口径。
 * check-site 会重新算一遍再比对，改数字必须同时改 manifest。
 */
export interface HeroMetric {
  value: string
  label: { en: string; zh: string }
}

export const heroMetrics: HeroMetric[] = [
  { value: '9', label: { en: 'ready-to-run scaffolds', zh: '套开箱即用脚手架' } },
  { value: '11', label: { en: 'runnable demos', zh: '个可跑 demo' } },
  { value: '6', label: { en: 'copy-in libraries', zh: '个即拷即用小库' } },
  { value: '2.3 KiB', label: { en: 'smallest ZIP · vite-starter', zh: '最小 ZIP · vite-starter' } },
  { value: '113 KiB', label: { en: 'largest ZIP · three-scene', zh: '最大 ZIP · three-scene' } },
  { value: '323 KiB', label: { en: 'all 20 projects, ZIPs combined', zh: '20 个项目 ZIP 合计' } }
]

/** 「解决什么问题」：Agent 做 MiniTool 时最容易翻车的四件事，以及本仓库给出的对策。 */
export interface PainCode {
  /** 片段所在文件：.js 写进包内脚本，.html 直接就是入口，check-site 按后缀摆进临时目录再 lint。 */
  file: string
  /** 同一段代码的中英版本：语句相同，注释按语言换。 */
  code: { en: string; zh: string }
  /** 让片段能独立跑起来的陪跑文件（同目录小脚本、占位图片等），不展示给读者。 */
  extra?: Array<{ file: string; code: string }>
}

export interface Pain {
  icon: string
  problem: { en: string; zh: string }
  answer: { en: string; zh: string }
  /** lint-h5.mjs 的规则名：左侧 bad 代码会被这条规则当场拦下（check-site 真跑 lint 复核）。 */
  rule: string
  /** 会翻车的写法：贴进沙箱就是一条 lint error / warning。 */
  bad: PainCode
  /** 同一件事在沙箱里的正确写法：lint 0 error 0 warning。 */
  good: PainCode
}

export const pains: Pain[] = [
  {
    icon: 'wifiOff',
    problem: {
      en: 'It is a sandbox, not a browser: Chrome 61 / ES2017, no networking, no inline scripts, no eval or WASM.',
      zh: '它是沙箱，不是普通浏览器：Chrome 61 / ES2017、禁联网、禁内联脚本、禁 eval 与 WASM。'
    },
    answer: {
      en: 'lint-h5.mjs flags every modern-syntax or network call with file and line before you upload.',
      zh: 'lint-h5.mjs 在上传前逐条给出违规文件与行号，现代语法与联网调用一个不漏。'
    },
    rule: 'fetch',
    bad: {
      file: 'app.js',
      code: {
        en: "// Just fetch the data locally, right?\nasync function loadNotes() {\n  const res = await fetch('./notes.json')\n  return res.json()\n}\nloadNotes()",
        zh: "// 本地读个数据，联网最省事\nasync function loadNotes() {\n  const res = await fetch('./notes.json')\n  return res.json()\n}\nloadNotes()"
      }
    },
    good: {
      file: 'app.js',
      code: {
        en: "// The container gives Storage: read it back as a JSON string\nfunction loadNotes(miniTool) {\n  const res = miniTool.getStorage({ key: 'notes' })\n  return res && res.data ? JSON.parse(res.data) : []\n}",
        zh: "// 容器给了 Storage：读回来就是 JSON 字符串\nfunction loadNotes(miniTool) {\n  const res = miniTool.getStorage({ key: 'notes' })\n  return res && res.data ? JSON.parse(res.data) : []\n}"
      }
    }
  },
  {
    icon: 'scanLayers',
    problem: {
      en: 'window.xhs has version gates and failure objects, not exceptions you can catch.',
      zh: 'window.xhs 有版本门槛和失败语义，不是随手 try/catch 就能兜住的异常。'
    },
    answer: {
      en: 'references/api-cookbook.md plus a mock that follows official semantics: version gates, Promise and callback forms, pure failure results.',
      zh: 'references/api-cookbook.md，加上按官方语义实现的 Mock：版本门槛、Promise 与回调双形态、纯对象失败结果。'
    },
    rule: 'browser-storage',
    bad: {
      file: 'storage.js',
      code: {
        en: "// Version unknown? Guess low and fall back to the browser store\nfunction savePrefs(prefs) {\n  localStorage.setItem('prefs', JSON.stringify(prefs))\n}\nsavePrefs({ theme: 'dark' })",
        zh: "// 版本拿不到？猜个低版本，退回浏览器存储\nfunction savePrefs(prefs) {\n  localStorage.setItem('prefs', JSON.stringify(prefs))\n}\nsavePrefs({ theme: 'dark' })"
      }
    },
    good: {
      file: 'storage.js',
      code: {
        en: "// Unknown version counts as unavailable: platform Storage only\nfunction savePrefs(miniTool, prefs) {\n  if (!miniTool || typeof miniTool.setStorage !== 'function') return false\n  miniTool.setStorage({ key: 'prefs', data: JSON.stringify(prefs) })\n  return true\n}",
        zh: "// 版本未知一律当不可用：只走平台 Storage\nfunction savePrefs(miniTool, prefs) {\n  if (!miniTool || typeof miniTool.setStorage !== 'function') return false\n  miniTool.setStorage({ key: 'prefs', data: JSON.stringify(prefs) })\n  return true\n}"
      }
    }
  },
  {
    icon: 'archive',
    problem: {
      en: 'A ZIP that opens fine locally can still be rejected: one index.html at the root, relative paths only, 10 MiB / 2000 entries.',
      zh: '本地能打开的 ZIP 也可能被拒：根目录唯一 index.html、只用相对路径、10 MiB / 2000 条目。'
    },
    answer: {
      en: 'pack.mjs builds and checks the archive without system zip; regress.mjs runs all fifteen checks in one command.',
      zh: 'pack.mjs 不依赖系统 zip 就完成打包与门禁；regress.mjs 一条命令跑完 15 项检查。'
    },
    rule: 'root-absolute-path',
    bad: {
      file: 'index.html',
      code: {
        en: "<!-- Previews fine locally, still rejected after upload -->\n<img src=\"/assets/logo.png\" alt=\"logo\">\n<script src=\"/js/app.js\"></script>\n<button id=\"save\">save to album</button>",
        zh: "<!-- 本地预览好好的，上传后照样被拒 -->\n<img src=\"/assets/logo.png\" alt=\"logo\">\n<script src=\"/js/app.js\"></script>\n<button id=\"save\">保存到相册</button>"
      }
    },
    good: {
      file: 'index.html',
      code: {
        en: "<img src=\"./assets/logo.png\" alt=\"logo\">\n<script src=\"./js/app.js\"></script>\n<button id=\"save\">save to album</button>",
        zh: "<img src=\"./assets/logo.png\" alt=\"logo\">\n<script src=\"./js/app.js\"></script>\n<button id=\"save\">保存到相册</button>"
      },
      extra: [
        { file: 'js/app.js', code: "document.getElementById('save').addEventListener('click', function () {\n  window.xhs.miniTool.saveImageToPhotosAlbum({ filePath: './out.png' })\n});" },
        { file: 'assets/logo.png', code: '' }
      ]
    }
  },
  {
    icon: 'bookOpen',
    problem: {
      en: 'An agent has not read the official docs — it guesses, and the guess bakes in WeChat mini-program habits.',
      zh: 'Agent 没读过官方文档，只能靠猜；一猜就带上微信小程序的习惯，写出来全是错的。'
    },
    answer: {
      en: 'docs/official/ is the whole guide site offline, with a task-routing table in SKILL.md so the agent reads only what the task needs.',
      zh: 'docs/official/ 是整站离线快照，SKILL.md 里按任务分诊，Agent 只读当前任务需要的那几篇。'
    },
    rule: 'modern-syntax',
    bad: {
      file: 'app.js',
      code: {
        en: "// Optional chaining and nullish coalescing, as the model likes it\nfunction greet(user) {\n  const name = user?.nickname ?? 'Anonymous'\n  document.title = 'Hello, ' + name\n}\ngreet(window.currentUser)",
        zh: "// 顺手就上了可选链与空值合并\nfunction greet(user) {\n  const name = user?.nickname ?? '匿名用户'\n  document.title = '你好，' + name\n}\ngreet(window.currentUser)"
      }
    },
    good: {
      file: 'app.js',
      code: {
        en: "// Chrome 61: ES2017 only, no optional chaining\nfunction greet(user) {\n  const name = (user && user.nickname) || 'Anonymous'\n  document.title = 'Hello, ' + name\n}\ngreet(window.currentUser)",
        zh: "// Chrome 61 只认 ES2017，没有可选链\nfunction greet(user) {\n  const name = (user && user.nickname) || '匿名用户'\n  document.title = '你好，' + name\n}\ngreet(window.currentUser)"
      }
    }
  }
]

/** 两类使用者：Agent 直接读文件跑脚本，人类直接复用例会与页面。 */
export const audience = [
  {
    icon: 'sparkle',
    who: { en: 'For agents', zh: '给 Agent' },
    body: {
      en: 'Point the skill at your agent and it reads SKILL.md first, loads only the references the task needs, then runs new-project / lint / pack itself. Every command below is meant to be pasted into the agent, not just copied by hand.',
      zh: '把 skill 装进 Agent，它会先读 SKILL.md，按任务只加载需要的 references，然后自己跑 new-project / lint / pack。下面每条指令都是让你整段粘进 Agent 对话框的，不只是给你手抄。'
    }
  },
  {
    icon: 'eye',
    who: { en: 'For humans', zh: '给人' },
    body: {
      en: 'Browse the gallery, copy a scaffold, preview it with the platform mock on 127.0.0.1, and read the same lint output the upload page would give you. The matrix tells you which stack to pick before you write a line.',
      zh: '看画廊挑一套脚手架，用 127.0.0.1 上的平台 Mock 预览，拿到的 lint 输出就是上传页会告诉你的那些问题。选型矩阵让你在写第一行代码之前就知道该用哪套栈。'
    }
  }
] as const

export const stats = [
  { value: '57', icon: 'doc', label: { en: 'official docs, offline', zh: '篇官方文档离线快照' } },
  { value: '9', icon: 'blocks', label: { en: 'ready-to-use scaffolds', zh: '套开箱即用脚手架' } },
  { value: '11', icon: 'play', label: { en: 'runnable demos', zh: '个可跑 demo' } },
  { value: '6', icon: 'puzzle', label: { en: 'copy-in libraries', zh: '个即拷即用小库' } },
  { value: '30+', icon: 'plug', label: { en: 'mocked platform APIs', zh: '个平台 API 已 Mock' } },
  { value: '15', icon: 'gauge', label: { en: 'regression checks, one command', zh: '项回归检查一条命令' } }
] as Stat[]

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
    title: { en: 'Nine scaffolds, copy and go', zh: '9 套脚手架，复制即用' },
    body: {
      en: 'Minimal starter, Canvas poster, Storage list, capability lab, Vue 3, React 18, hand-written WebGL1, Three.js r160, plus a zero-framework Vite chain — all already compliant, all measured.',
      zh: '最小骨架、Canvas 海报、Storage 列表、能力试验台、Vue 3、React 18、手写 WebGL1、Three.js r160，再加零框架 Vite 工程链——全部已满足容器约束，体积均有实测。'
    }
  },
  {
    icon: 'terminal',
    title: { en: 'Local preview with a real mock', zh: '带真实语义的本地预览' },
    body: {
      en: 'A window.xhs mock that follows official semantics (version gates, Promise + callback forms, pure failure objects, failure injection), a --gallery page listing every template, and a headless-Chrome check that fails on any console error.',
      zh: '按官方语义实现的 window.xhs Mock（版本门槛、Promise 与回调双形态、纯对象失败结果、失败注入），--gallery 一页列出全部模板，无头 Chrome 自检任一条控制台报错即判失败。'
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
      en: 'library-catalog.md maps every template, demo and library to measured sizes and the 2 MiB first-paint budget; tech-stack.md gives the scenario-to-stack matrix (zero-build, Vue, React, WebGL, Three, Worker, assets).',
      zh: 'library-catalog.md 给出每套模板/demo/库的实测体积与 2 MiB 首屏预算；tech-stack.md 给出场景到技术栈的矩阵（零构建、Vue、React、WebGL、Three、Worker、资产策略）。'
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

/**
 * 模板画廊：每张卡一张**真实渲染截图**（make-shots.mjs 在无头 Chrome 里跑模板截的 webp），
 * 不再是手绘示意图。w/h 取自截图文件头，写进 img width/height 防止加载时跳动。
 */
export const scaffolds: Scaffold[] = [
  { name: 'starter', dep: 'none', thumb: 'starter', w: 780, h: 2208, size: '3.2 KiB', kind: 'zero', tag: { en: 'zero-dep', zh: '零依赖' }, use: { en: 'Minimal skeleton: version guard, safe area, album save', zh: '最小骨架：版本守卫、安全区、相册保存' }, alt: { en: 'Real screenshot: the starter skeleton with a guarded first screen and a save-to-album button', zh: '真实截图：starter 骨架的首屏，版本守卫与「保存相册」按钮' } },
  { name: 'canvas-poster', dep: 'none', thumb: 'canvas-poster', w: 780, h: 2800, size: '7.4 KiB', kind: 'zero', tag: { en: 'canvas', zh: 'Canvas' }, use: { en: 'Canvas poster to album / post note', zh: 'Canvas 海报 → 保存相册 / 发笔记' }, alt: { en: 'Real screenshot: a Canvas-drawn poster filling the page, ready to save to the album', zh: '真实截图：Canvas 画出来的海报铺满页面，可直接保存相册' } },
  { name: 'todo-storage', dep: 'none', thumb: 'todo-storage', w: 780, h: 2474, size: '6.8 KiB', kind: 'zero', tag: { en: 'storage', zh: 'Storage' }, use: { en: 'Platform Storage list with correct empty-string semantics', zh: '平台 Storage 列表，空串语义与不回退规则' }, alt: { en: 'Real screenshot: a task list persisted through platform Storage', zh: '真实截图：走平台 Storage 持久化的待办列表' } },
  { name: 'api-playground', dep: 'none', thumb: 'api-playground', w: 780, h: 2800, size: '8.1 KiB', kind: 'zero', tag: { en: 'debug', zh: '调试' }, use: { en: 'Capability lab: 8 APIs with version gate and fallback', zh: '能力试验台：8 项 API 的版本门槛与降级' }, alt: { en: 'Real screenshot: the capability lab listing eight platform APIs with their version gates', zh: '真实截图：能力试验台逐项列出 8 个平台 API 与版本门槛' } },
  { name: 'webgl-lite', dep: 'none', thumb: 'webgl-lite', w: 780, h: 2800, size: '6.0 KiB', kind: 'zero', tag: { en: 'webgl', zh: 'WebGL' }, use: { en: 'Hand-written WebGL1 scene (PixiJS replacement), ZIP 6 KiB', zh: '手写 WebGL1 场景（替代 PixiJS），ZIP 6 KiB' }, alt: { en: 'Real screenshot: a hand-written WebGL1 scene rendering shapes without any engine', zh: '真实截图：手写 WebGL1 场景，不依赖任何引擎也能跑' } },
  { name: 'vite-starter', dep: 'vite 6', thumb: 'vite-starter', w: 780, h: 1688, size: '2.3 KiB', kind: 'build', tag: { en: 'build', zh: '构建' }, use: { en: 'ES2017 / Chrome 61 IIFE, CSS down-leveling, entry copy', zh: 'ES2017 / Chrome 61 IIFE、CSS 降级、入口复制' }, alt: { en: 'Real screenshot: the Vite 6 starter built down to an ES2017 IIFE bundle', zh: '真实截图：Vite 6 脚手架降级成 ES2017 IIFE 后的页面' } },
  { name: 'vue-starter', dep: 'vue 3', thumb: 'vue-starter', w: 780, h: 2462, size: '29.2 KiB', kind: 'build', tag: { en: 'framework', zh: '框架' }, use: { en: 'Vue 3 single-file components, runtime-only, ZIP 29 KiB', zh: 'Vue 3 单文件组件、runtime-only，ZIP 29 KiB' }, alt: { en: 'Real screenshot: a Vue 3 single-file component running runtime-only', zh: '真实截图：Vue 3 单文件组件在 runtime-only 模式下运行' } },
  { name: 'react-starter', dep: 'react 18', thumb: 'react-starter', w: 780, h: 2462, size: '47.9 KiB', kind: 'build', tag: { en: 'framework', zh: '框架' }, use: { en: 'React 18 + JSX, production NODE_ENV, ZIP 48 KiB', zh: 'React 18 + JSX，production NODE_ENV，ZIP 48 KiB' }, alt: { en: 'Real screenshot: a React 18 JSX page built with production NODE_ENV', zh: '真实截图：React 18 + JSX 页面，production NODE_ENV 打包' } },
  { name: 'three-scene', dep: 'three r160', thumb: 'three-scene', w: 780, h: 1632, size: '113 KiB', kind: 'build', tag: { en: '3d', zh: '3D' }, use: { en: '3D scene on WebGL1, ZIP 113 KiB', zh: 'WebGL1 上的 3D 场景，ZIP 113 KiB' }, alt: { en: 'Real screenshot: a Three.js r160 3D scene rendered on WebGL1', zh: '真实截图：Three.js r160 在 WebGL1 上渲染的 3D 场景' } },
  { name: 'demos/', dep: 'none', thumb: 'lucky-wheel', w: 780, h: 1300, size: '11 demos', kind: 'zero', tag: { en: 'demo', zh: 'demo' }, use: { en: 'lucky-wheel, qr-card, spend-track, pomodoro + 7 one-line recipe demos (counter, poll, lucky-draw, countdown, scoreboard, checkin, todo)', zh: '抽奖轮盘、二维码名片、记账、番茄钟 + 7 个「一句话」场景 demo（计数器、投票、抽奖转盘、倒计时、记分板、打卡、待办）' }, alt: { en: 'Real screenshot of the lucky-wheel demo, the showcase for all eleven runnable demos', zh: '抽奖轮盘 demo 的真实截图，作为 11 个可跑 demo 的门面' } }
]

/**
 * 11 个可跑 demo 的截图条：画廊最后一张卡下面是「全部 demo 都有真机截图」的证据带。
 * 名字一律取 manifest 的 demo 名，路径 = public/shots/<name>.webp，w/h 与文件头一致。
 */
export interface DemoShot { name: string; w: number; h: number; label: { en: string; zh: string } }

export const demoShots: DemoShot[] = [
  { name: 'lucky-wheel', w: 780, h: 1300, label: { en: 'lucky wheel', zh: '抽奖轮盘' } },
  { name: 'qr-card', w: 780, h: 1538, label: { en: 'QR card', zh: '二维码名片' } },
  { name: 'spend-track', w: 780, h: 1248, label: { en: 'spend tracker', zh: '今日记账' } },
  { name: 'pomodoro', w: 780, h: 1120, label: { en: 'pomodoro', zh: '番茄钟' } },
  { name: 'counter', w: 780, h: 1120, label: { en: 'counter', zh: '计数器' } },
  { name: 'poll', w: 780, h: 1120, label: { en: 'poll', zh: '投票' } },
  { name: 'lucky-draw', w: 780, h: 1318, label: { en: 'lucky draw', zh: '抽奖' } },
  { name: 'countdown', w: 780, h: 1120, label: { en: 'countdown', zh: '倒计时' } },
  { name: 'scoreboard', w: 780, h: 1120, label: { en: 'scoreboard', zh: '记分板' } },
  { name: 'checkin', w: 780, h: 1120, label: { en: 'daily check-in', zh: '每日打卡' } },
  { name: 'todo', w: 780, h: 1120, label: { en: 'todo', zh: '待办' } }
]

export const scripts: Script[] = [
  { name: 'new-project.mjs', icon: 'plus', what: { en: 'Generate a project from any template', zh: '从任一模板生成项目' } },
  { name: 'dev-server.mjs', icon: 'server', what: { en: 'Preview + platform mock, --gallery lists all templates', zh: '预览 + 平台 Mock，--gallery 列出全部模板' } },
  { name: 'visual-check.mjs', icon: 'eye', what: { en: 'Headless-Chrome check, zero console errors, --shots', zh: '无头 Chrome 自检，0 控制台错误，--shots 出截图' } },
  { name: 'lint-h5.mjs', icon: 'clipboardCheck', what: { en: 'Static constraint linter', zh: '静态约束检查' } },
  { name: 'pack.mjs', icon: 'archive', what: { en: 'ZIP build + structure/size gates', zh: 'ZIP 打包 + 结构/体积门禁' } },
  { name: 'check-docs.mjs', icon: 'sync', what: { en: 'Doc revision compare / --sync', zh: '文档修订号比对 / --sync' } },
  { name: 'test-mock.mjs', icon: 'beaker', what: { en: 'Mock behavior + AI error codes + call log, 75 assertions', zh: 'Mock 行为 + AI 失败码 + 调用日志，75 项断言' } },
  { name: 'test-templates.mjs', icon: 'cpu', what: { en: 'Template smoke, DOM stub', zh: '模板冒烟，DOM 替身' } },
  { name: 'regress.mjs', icon: 'cycle', what: { en: 'All 15 checks in one command', zh: '一条命令跑完 15 项检查' } }
]

export const rules: Rule[] = [
  { icon: 'wifiOff', text: { en: 'No networking: fetch, XHR, WebSocket, SSE are blocked.', zh: '不能联网：fetch、XHR、WebSocket、SSE 全部禁用。' } },
  { icon: 'fileCode', text: { en: 'Scripts must be external files inside the package.', zh: '脚本必须外置为包内文件，禁止内联与行内事件。' } },
  { icon: 'ban', text: { en: 'No eval, new Function, or WebAssembly.', zh: '禁止 eval、new Function、WebAssembly。' } },
  { icon: 'folder', text: { en: 'One index.html at the ZIP root; relative paths only.', zh: 'ZIP 根目录唯一 index.html；只用相对路径。' } },
  { icon: 'scanLayers', text: { en: 'Check window.xhs, client version, then method existence.', zh: '按 SDK → 客户端版本 → 方法存在三级判空。' } },
  { icon: 'dbOff', text: { en: 'Never fall back to localStorage / IndexedDB / cookies.', zh: '版本未知或调用失败时不回退浏览器存储。' } }
]

export const matrix: MatrixRow[] = [
  { icon: 'fileCode', goal: { en: 'Static page / form / light interaction', zh: '静态信息页 / 表单 / 轻交互' }, pick: { en: 'Plain HTML + CSS + ES2017, no build', zh: '原生 HTML + CSS + ES2017，零构建' }, template: 'starter' },
  { icon: 'image', goal: { en: 'Posters, cards, score sheets', zh: '出图 / 海报 / 卡片 / 成绩单' }, pick: { en: 'Canvas 2D', zh: 'Canvas 2D' }, template: 'canvas-poster' },
  { icon: 'db', goal: { en: 'Lists, check-ins, records', zh: '列表、打卡、记录类' }, pick: { en: 'Platform Storage + native DOM', zh: '平台 Storage + 原生 DOM' }, template: 'todo-storage' },
  { icon: 'loader', goal: { en: 'Device smoke test of APIs', zh: '平台能力真机摸底' }, pick: { en: 'Capability lab, call one by one', zh: '试验台逐项调用' }, template: 'api-playground' },
  { icon: 'layout', goal: { en: 'Mid/large SPA, many modules', zh: '中大型 SPA、多模块' }, pick: { en: 'Vite 6 → ES2017 IIFE', zh: 'Vite 6 → ES2017 IIFE' }, template: 'vite-starter' },
  { icon: 'component', goal: { en: 'Component work needing a framework', zh: '组件开发、需要框架' }, pick: { en: 'Vue 3 runtime-only', zh: 'Vue 3 runtime-only' }, template: 'vue-starter' },
  { icon: 'atom', goal: { en: 'Heavier React project', zh: '更重度的 React 项目' }, pick: { en: 'React 18 + production define', zh: 'React 18 + production define' }, template: 'react-starter' },
  { icon: 'sparkle', goal: { en: '2D games, particles, shaders', zh: '2D 游戏 / 粒子 / 着色器' }, pick: { en: 'Hand-written WebGL1', zh: '手写 WebGL1' }, template: 'webgl-lite' },
  { icon: 'box', goal: { en: '3D scenes and models', zh: '3D 场景 / 模型' }, pick: { en: 'Three.js r160 (last WebGL1)', zh: 'Three.js r160（最后支持 WebGL1）' }, template: 'three-scene' }
]

export const flow: FlowStep[] = [
  { n: '01', icon: 'plus', title: { en: 'Scaffold', zh: '生成项目' }, cmd: 'node scripts/new-project.mjs --template canvas-poster --dir ./my-poster' },
  { n: '02', icon: 'server', title: { en: 'Preview with mock', zh: '带 Mock 预览' }, cmd: 'node scripts/dev-server.mjs --dir ./my-poster --gallery' },
  { n: '03', icon: 'clipboardCheck', title: { en: 'Lint constraints', zh: '静态约束检查' }, cmd: 'node scripts/lint-h5.mjs ./my-poster' },
  { n: '04', icon: 'archive', title: { en: 'Pack + volume gates', zh: '打包 + 体积门禁' }, cmd: 'node scripts/pack.mjs ./my-poster' }
]

export const commands: Command[] = [
  {
    icon: 'download',
    title: { en: 'Install the skill', zh: '安装 Skill' },
    code: 'cp -R xiaohongshu-miniapp-skills/skills/xiaohongshu-minitool .claude/skills/',
    note: { en: 'Agents pick it up on the next turn.', zh: 'Agent 下一轮即可读到。' }
  },
  {
    icon: 'play',
    title: { en: 'Run one command regression', zh: '一条命令全量回归' },
    code: 'node skills/xiaohongshu-minitool/scripts/regress.mjs --fast',
    note: { en: '15 checks: lint, pack, mock, templates, demos, docs.', zh: '15 项：lint、打包、Mock、模板、场景 demo、文档。' }
  },
  {
    icon: 'eye',
    title: { en: 'List templates in a browser', zh: '浏览器里浏览全部模板' },
    code: 'node skills/xiaohongshu-minitool/scripts/dev-server.mjs --gallery',
    note: { en: 'Gallery page + platform mock on 127.0.0.1.', zh: '画廊页 + 平台 Mock，只绑 127.0.0.1。' }
  }
]

/**
 * Agent 一键复制指令面板：8 条覆盖「装上 → 读懂 → 一句话生成 → 生成 → 预览 → 检查打包 → 上传预检 → 场景化改写」。
 * 全部命令都在仓库根目录执行（安装那条除外，它把 skill 复制进 .claude/skills/）。
 */
export const recipes: Recipe[] = [
  {
    id: 'install',
    icon: 'download',
    title: { en: 'Install the skill', zh: '安装 Skill' },
    where: 'terminal',
    requires: { en: 'Node 22+ · runs in your project root', zh: 'Node 22+ · 在项目根目录执行' },
    code: {
      en: "npx skills add 'vibe-coding-labs/xiaohongshu-miniapp-skills#main' --skill xiaohongshu-minitool --agent claude",
      zh: "npx skills add 'vibe-coding-labs/xiaohongshu-miniapp-skills#main' --skill xiaohongshu-minitool --agent claude"
    },
    result: {
      en: 'The skill lands in your agent skill directory; the next turn can read SKILL.md.',
      zh: 'Skill 装进 Agent 的技能目录，下一轮对话就能读到 SKILL.md。'
    }
  },
  {
    id: 'brief',
    icon: 'bookOpen',
    title: { en: 'Make the agent read the knowledge base first', zh: '先让 Agent 读知识库' },
    where: 'agent',
    requires: { en: 'Skill installed · start a new agent turn', zh: '已装好 Skill · 开一轮新的对话' },
    code: {
      en:
        'Use the xiaohongshu-minitool skill. Before writing any code, read SKILL.md, then load references/platform-basics.md and the references listed in the "按任务加载" table for my task. My task: build a canvas poster tool that saves to the photo album. Tell me which files you will read and which scaffolds fit before you start.',
      zh:
        '用 xiaohongshu-minitool 这个 skill。写任何代码之前先读 SKILL.md，再按它的「按任务加载」表，读 references/platform-basics.md 和这次任务对应的那几篇。我的任务：做一个 Canvas 海报工具，能保存到相册。先说清你打算读哪些文件、用哪套脚手架，再动手。'
    },
    result: {
      en: 'The agent answers with a file list + scaffold choice, not code it invented.',
      zh: 'Agent 先回一份「要读的文件 + 选的脚手架」清单，而不是凭空开写。'
    }
  },
  {
    id: 'recipe',
    icon: 'sparkle',
    title: { en: 'One sentence → a working tool', zh: '一句话 → 一个能跑的小工具' },
    where: 'agent',
    requires: { en: 'Skill installed · say what the tool should do', zh: '已装好 Skill · 直接说工具要做什么' },
    code: {
      en:
        'Use the xiaohongshu-minitool skill to build a daily check-in tool for a workout habit: tap once a day, show the current streak and a 14-day history, persist locally on the platform. First run node skills/xiaohongshu-minitool/scripts/new-demo.mjs --match "每日打卡" to pick the closest recipe, then generate it with --scene checkin --dir ./my-checkin, and change only copy, colors and the streak rules. Finish with lint --fix and pack, and tell me which window.xhs APIs and version gates the generated code relies on.',
      zh:
        '用 xiaohongshu-minitool 这个 skill 做一个健身习惯的每日打卡小工具：每天点一次，显示连续天数与最近 14 天记录，本地持久化。先跑 node skills/xiaohongshu-minitool/scripts/new-demo.mjs --match "每日打卡" 匹配最接近的场景，再用 --scene checkin --dir ./my-checkin 生成，只改文案、配色和连续天数规则。最后跑 lint --fix 和 pack，并告诉我生成的代码依赖哪些 window.xhs API 与版本门槛。'
    },
    result: {
      en: 'A generated project directory, its lint/pack output, and the API version list — not a hand-written empty skeleton.',
      zh: '拿到生成好的项目目录、lint/pack 输出与 API 版本清单，而不是手写的空骨架。'
    }
  },
  {
    id: 'scaffold',
    icon: 'plus',
    title: { en: 'Generate a compliant project', zh: '生成一个合规项目' },
    where: 'terminal',
    requires: { en: 'Repo root · Node 22+', zh: '仓库根目录 · Node 22+' },
    code: {
      en: 'node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster',
      zh: 'node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster'
    },
    result: {
      en: 'my-poster/ appears and is linted immediately; --list shows all nine templates.',
      zh: '生成 my-poster/ 并当场 lint 一遍；加 --list 可看全部 9 套模板。'
    }
  },
  {
    id: 'preview',
    icon: 'server',
    title: { en: 'Preview against the platform mock', zh: '用平台 Mock 预览' },
    where: 'terminal',
    requires: { en: 'Project generated · port 8787 free', zh: '项目已生成 · 8787 端口空闲' },
    code: {
      en: 'node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster',
      zh: 'node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster'
    },
    result: {
      en: 'Serves on http://127.0.0.1:8787 with a window.xhs mock and a call log.',
      zh: '起在 http://127.0.0.1:8787，带 window.xhs 平台 Mock 与调用日志。'
    }
  },
  {
    id: 'check',
    icon: 'clipboardCheck',
    title: { en: 'Lint every constraint before packing', zh: '打包前把约束全查一遍' },
    where: 'terminal',
    requires: { en: 'Project generated · one line, two steps', zh: '项目已生成 · 一行跑两步' },
    code: {
      en:
        'node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --dir ./my-poster && node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poster --out ./my-poster.zip',
      zh:
        'node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --dir ./my-poster && node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poster --out ./my-poster.zip'
    },
    result: {
      en: 'Lint reports file:line for banned patterns; pack enforces the 10 MiB / 2000-entry ZIP gates.',
      zh: 'lint 把禁用写法报到文件:行号；pack 校验 10 MiB / 2000 条目等 ZIP 门禁。'
    }
  },
  {
    id: 'upload',
    icon: 'archive',
    title: { en: 'Pre-flight the ZIP like the uploader does', zh: '按上传方口径预检 ZIP' },
    where: 'terminal',
    requires: { en: 'my-poster.zip built · network for the CLI (optional)', zh: '已打出 my-poster.zip · 用 CLI 时需要联网（可选）' },
    code: {
      en: 'node skills/xiaohongshu-minitool/scripts/pack.mjs --check-only ./my-poster.zip',
      zh: 'node skills/xiaohongshu-minitool/scripts/pack.mjs --check-only ./my-poster.zip'
    },
    result: {
      en: 'Structure/size/integrity re-checked offline. If the official CLI is installed: redminitool upload --file ./my-poster.zip --type pkg --dry-run --json.',
      zh: '离线复查结构/体积/完整性。装了官方 CLI 可再跑 redminitool upload --file ./my-poster.zip --type pkg --dry-run --json。'
    }
  },
  {
    id: 'scenario',
    icon: 'sparkle',
    title: { en: 'Scenario prompt: rewrite an existing page', zh: '场景化 prompt：改写已有页面' },
    where: 'agent',
    requires: { en: 'Skill installed · paste your page path', zh: '已装好 Skill · 把页面路径换成你的' },
    code: {
      en:
        'Use the xiaohongshu-minitool skill to turn ./old-page into a Xiaohongshu MiniTool. Read references/workflow-rewrite.md and references/platform-basics.md first, replace every blocked capability (fetch/WebSocket, inline scripts, eval, WASM) with a sandbox-safe equivalent, list the window.xhs version gates per API you touch, then lint and pack it and report the ZIP gate results.',
      zh:
        '用 xiaohongshu-minitool 这个 skill 把 ./old-page 改写成小红书小工具。先读 references/workflow-rewrite.md 和 references/platform-basics.md，把被禁的能力（fetch/WebSocket、内联脚本、eval、WASM）逐项换成沙箱内可用的写法，逐个列出用到的 window.xhs API 的版本门槛，最后跑 lint 和 pack，把 ZIP 门禁结果报给我。'
    },
    result: {
      en: 'A rewrite plan + changed files + lint/pack output, not a partial diff without checks.',
      zh: '拿到改写清单、改动后的文件与 lint/pack 输出，而不是没跑检查的半成品。'
    }
  }
]

/**
 * Agent 工作流：Agent 实际怎么用这个脚手架——分诊、读哪几份文件、跑哪个脚本、产出什么。
 * read 里的路径都来自 SKILL.md「按任务加载」表；cmd 都是可直接执行的脚本命令。
 */
export interface WorkflowStep {
  n: string
  icon: string
  title: { en: string; zh: string }
  what: { en: string; zh: string }
  read: string[]
  cmd?: string
  produce: { en: string; zh: string }
}

export const workflow: WorkflowStep[] = [
  {
    n: '01',
    icon: 'compass',
    title: { en: 'Triage the task', zh: '分诊任务' },
    what: {
      en: 'Decide which of the five task types this is (greenfield, rewrite, platform API, package, debug) — the answer picks which files get loaded next.',
      zh: '先判断属于哪类任务（从零开发、改写、接平台 API、打包、排查报错），由它决定后面加载哪几份文件。'
    },
    read: ['references/docs-index.md'],
    produce: {
      en: 'A one-line task type plus the file list it implies, stated before any code.',
      zh: '一句话的任务类型，以及它对应的文件清单——在写任何代码之前先说清。'
    }
  },
  {
    n: '02',
    icon: 'bookOpen',
    title: { en: 'Load the baseline, not the whole site', zh: '读速查，而不是整站' },
    what: {
      en: 'Read platform-basics.md first; it already holds the Chrome 61 baseline, the banned list, the version-gate table and the size gates. Only go deeper into docs/official/ when a specific API is involved.',
      zh: '先读 platform-basics.md：Chrome 61 基线、禁用清单、版本门槛表、包体门禁都在里面。只有具体用到某个 API 时才深入 docs/official/ 对应篇。'
    },
    read: ['references/platform-basics.md', 'references/api-cookbook.md'],
    produce: {
      en: 'The concrete constraints for this task: the version gates and the failure semantics it must handle.',
      zh: '这次任务的具体约束：要核对哪些版本门槛、要处理哪些失败语义。'
    }
  },
  {
    n: '03',
    icon: 'plus',
    title: { en: 'Scaffold instead of hand-rolling', zh: '生成脚手架而不是从零写' },
    what: {
      en: 'Pick a template offline (nine scaffolds) and generate it; the template already satisfies the sandbox rules, so the agent edits rather than invents.',
      zh: '从 9 套脚手架里挑一套生成项目；模板本身已满足沙箱约束，Agent 是在改而不是在凭空造。'
    },
    read: ['references/workflow-from-scratch.md'],
    cmd: 'node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster',
    produce: {
      en: 'A project directory that lints clean on creation.',
      zh: '一个生成即通过 lint 的项目目录。'
    }
  },
  {
    n: '04',
    icon: 'server',
    title: { en: 'Preview against the platform mock', zh: '用平台 Mock 预览' },
    what: {
      en: 'Run the preview server so window.xhs calls, version gates and failure paths can be exercised without the App.',
      zh: '起预览服务器，在没有 App 的情况下也能试 window.xhs 调用、版本门槛与失败路径。'
    },
    read: ['references/api-cookbook.md'],
    cmd: 'node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster',
    produce: {
      en: 'A page on 127.0.0.1:8787 with a call log showing which APIs were hit.',
      zh: '127.0.0.1:8787 上的页面，附带调用日志，能看到哪些 API 被调用过。'
    }
  },
  {
    n: '05',
    icon: 'clipboardCheck',
    title: { en: 'Lint and pack before claiming done', zh: '先检查打包再声称完成' },
    what: {
      en: 'Lint every constraint (file:line for each violation), then pack the ZIP and let the volume gates run. Neither step needs a browser or the App.',
      zh: '逐条查静态约束（每处违规报文件:行号），再打包 ZIP 并跑体积门禁。两步都不需要浏览器或 App。'
    },
    read: ['references/constraints.md', 'references/zip-acceptance.md'],
    cmd: 'node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --dir ./my-poster && node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poster --out ./my-poster.zip',
    produce: {
      en: 'A clean lint report and a ZIP that passes the 10 MiB / 2000-entry / single-index.html gates.',
      zh: '一份无报错的 lint 结果，以及通过 10 MiB / 2000 条目 / 根目录唯一 index.html 门禁的 ZIP。'
    }
  },
  {
    n: '06',
    icon: 'archive',
    title: { en: 'Re-check the artifact and write the handoff', zh: '复查产物并写交付说明' },
    what: {
      en: 'Re-check the built ZIP itself (structure, size, integrity), then state what was verified on which device and what was not verified.',
      zh: '对已打好的 ZIP 本身复查（结构、体积、完整性），并写明哪些项在什么设备上验证过、哪些没验证。'
    },
    read: ['references/zip-acceptance.md'],
    cmd: 'node skills/xiaohongshu-minitool/scripts/pack.mjs --check-only ./my-poster.zip',
    produce: {
      en: 'A pass/fail on the artifact plus the delivery note template filled in.',
      zh: '产物本身的通过/不通过结论，以及填好的交付说明模板。'
    }
  }
]

/**
 * 首屏安装提示词：整段粘给 Claude（或任何能跑 shell 的 Agent），它自己 clone、复制进 .claude/skills/、
 * 跑 regress --fast 自检再汇报。文案与仓库 README 顶部区块保持一致（check-site 会比对关键要素）。
 */
export const installPrompt = {
  // 与两份 README 顶部「复制给你的 Claude」代码块逐字一致（check-site 会逐行比对），
  // 用户在文档里复制到的和页面上复制到的是同一段提示词。
  // 区块标题与 README 顶部的二级标题逐字一致：用户先看文档再进官网，措辞不能漂。
  kicker: { en: 'The most important thing in this repo', zh: '整个仓库里最重要的东西' },
  copyLabel: { en: 'Copy the prompt', zh: '复制提示词' },
  body: {
    en: [
      'Install the Xiaohongshu MiniTool Skill from https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills, then tell me what is in it.',
      '',
      'Steps (do them in order, and stop instead of guessing):',
      '1. Confirm you can run shell commands and that `node --version` already prints v18 or higher. If either is false, stop and tell me.',
      '2. From the project where you are working, run:',
      '   mkdir -p .claude/skills',
      '   git clone --depth 1 https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git /tmp/xhs-minitool-skills',
      '   cp -R /tmp/xhs-minitool-skills/skills/xiaohongshu-minitool .claude/skills/',
      '   If your own agent uses a different skills directory, copy the same folder there instead of `.claude/skills/`.',
      '3. Verify the install from the clone:',
      '   cd /tmp/xhs-minitool-skills && node skills/xiaohongshu-minitool/scripts/regress.mjs --fast',
      '   It must end with "全部 15 项通过". If it does not, stop and show me the last 30 lines.',
      '   If it hangs or Chrome crashes, run it once more with `MINITOOL_CHROME=none` in front (skips the browser-only check) and say that you did.',
      '4. Read `.claude/skills/xiaohongshu-minitool/SKILL.md` and follow its "load by task" table for what I ask next.',
      '5. Do not npm install, do not run scripts from languages other than Node, and make no network requests beyond the two git clone/mkdir/cp steps above. Never touch files outside the project\'s skills directory and `/tmp/xhs-minitool-skills`.',
      '6. Reply with: the install path you used, the regress result, the three-part version guard in one sentence, and the exact command that turns a one-sentence idea into a project (`new-demo.mjs --match`).'
    ].join('\n'),
    zh: [
      '从 https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills 把这个小红书小工具 Skill 装好，然后告诉我它里面有什么。',
      '',
      '步骤（按顺序做，做不了就停，不要猜）：',
      '1. 先确认你能执行 shell 命令，且 `node --version` 已经输出 v18 或更高。任一不满足，停下来告诉我。',
      '2. 在当前工作的项目根目录执行：',
      '   mkdir -p .claude/skills',
      '   git clone --depth 1 https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git /tmp/xhs-minitool-skills',
      '   cp -R /tmp/xhs-minitool-skills/skills/xiaohongshu-minitool .claude/skills/',
      '   如果你用的 Agent 的 skills 目录不是 `.claude/skills/`，把同一个文件夹复制到那个目录。',
      '3. 在克隆目录里验证安装：',
      '   cd /tmp/xhs-minitool-skills && node skills/xiaohongshu-minitool/scripts/regress.mjs --fast',
      '   输出结尾必须是「全部 15 项通过」。不是的话停下来，把最后 30 行贴给我；',
      '   若卡住或 Chrome 崩溃，在命令前加 `MINITOOL_CHROME=none` 再跑一次（会跳过无头浏览器自检），并告诉我你加了。',
      '4. 读 `.claude/skills/xiaohongshu-minitool/SKILL.md`，之后我要你做的事都按它的「按任务加载」表取对应文件。',
      '5. 不要 npm install，不要用 Node 以外的语言跑脚本，除第 2 步的 mkdir / git clone / cp 之外不要发任何网络请求；不要碰项目 skills 目录与 `/tmp/xhs-minitool-skills` 以外的文件。',
      '6. 汇报：你用的安装路径、regress 结果、一句话说明三件套版本守卫、把一句需求变成项目的确切命令（`new-demo.mjs --match`）。'
    ].join('\n')
  }
} as const

/** 底部信息条：版本 / 基线 / 许可。 */
export const facts = [
  { icon: 'tag', k: { en: 'Skill version', zh: 'Skill 版本' }, v: 'v0.3.0' },
  { icon: 'cpu', k: { en: 'Container baseline', zh: '容器基线' }, v: 'Chrome 61 / ES2017' },
  { icon: 'shield', k: { en: 'Package size', zh: '包体上限' }, v: '≤ 10 MiB' },
  { icon: 'bookOpen', k: { en: 'License', zh: '许可' }, v: 'Apache-2.0' }
] as const

export const captions = {
  workflow: { en: 'How an agent actually uses this', zh: 'Agent 实际怎么用它' },
  workflowHead: {
    readLabel: { en: 'Reads', zh: '读' },
    runLabel: { en: 'Runs', zh: '跑' },
    produceLabel: { en: 'Produces', zh: '产出' }
  },
  recipes: { en: 'Commands to copy, paste, run', zh: '复制即用的指令' },
  install: { en: 'Copy this prompt into your Claude — it installs itself', zh: '把这段提示词复制给你的 Claude，它会自己装好' },
  recipesLead: {
    en: 'Seven instructions that work standalone. Each says where to paste it and what you should see; nothing depends on another block on this page.',
    zh: '七条各自独立可用的指令。每条都写着粘到哪里、执行后该看到什么，不依赖本页其他内容。'
  },
  whereTerminal: { en: 'Terminal', zh: '终端' },
  whereAgent: { en: 'Agent prompt', zh: 'Agent 对话框' },
  needsLabel: { en: 'Needs', zh: '前置条件' },
  expectLabel: { en: 'You should see', zh: '预期结果' },
  pains: { en: 'Why this exists', zh: '为什么需要它' },
  painsHead: {
    problem: { en: 'What goes wrong without it', zh: '没有它会怎样' },
    answer: { en: 'What this repo gives you', zh: '这里给什么' }
  },
  painCode: {
    bad: { en: 'Lint rejects this', zh: '会被 lint 拦下' },
    good: { en: 'Lint passes this', zh: '这样写能过' },
    rule: { en: 'Rule', zh: '规则' },
    lead: {
      en: 'Each pair below is real code, not paraphrase: left is what an agent writes by habit, right is the same job done inside the sandbox — and every pair is pushed through lint-h5.mjs on every CI run, so the ✕ and ✓ are lint verdicts, not opinions.',
      zh: '下面每组都是真代码，不是转述：左边是 Agent 按习惯会写出来的版本，右边是同一件事在沙箱里的正确写法；每一组都在 CI 里过一遍 lint-h5.mjs，所以 ✕ 和 ✓ 是检查结论，不是我们的口气。'
    }
  },
  audience: { en: 'Who it is for', zh: '给谁用' },
  features: { en: 'What you get', zh: '核心能力' },
  scaffolds: { en: 'Scaffolds', zh: '脚手架' },
  galleryLead: {
    en: 'Every card below is a real screenshot: make-shots.mjs boots the template in headless Chrome and captures the actual page — nothing here is a mock-up.',
    zh: '下面每张卡片都是真实截图：make-shots.mjs 在无头 Chrome 里把模板跑起来再截屏，没有一张是画出来的示意图。'
  },
  demoStrip: { en: 'Eleven demos, all screenshot-verified', zh: '11 个 demo，全都截过真机图' },
  rules: { en: 'Hard rules the linter enforces', zh: '静态检查强制的硬规则' },
  scripts: { en: 'Toolchain', zh: '工具链' },
  matrix: { en: 'Pick a stack for what you build', zh: '按场景选技术栈' },
  matrixHead: {
    goal: { en: 'You are building', zh: '你要做的' },
    pick: { en: 'Reach for', zh: '就该用' },
    template: { en: 'Template', zh: '模板' }
  },
  flow: { en: 'From idea to upload', zh: '从想法到上传' },
  commands: { en: 'Commands you will actually run', zh: '真正会用到的命令' },
  copy: { en: 'Copy', zh: '复制' },
  regress: { en: 'One command, fifteen checks', zh: '一条命令，15 项检查' },
  regressOutput: [
    '✓ 1. skill-format      frontmatter valid, skills-ref validate: Valid',
    '✓ 2. docs-snapshot     4 entries + 23 external links registered',
    '✓ 3. docs-links        76 Markdown scanned, all links resolve',
    '✓ 4. lint-templates    9 templates + demos, 0 error',
    '✓ 5. pack-templates    ZIP 2.3 – 15.4 KiB, gates pass',
    '✓ 6. libraries         6 libraries, 51.8 KiB, lint + globals OK',
    '✓ 6b. build-templates  minify + production define, three pinned WebGL1',
    '✓ 7. mock-behavior     75/75',
    '✓ 7b. dev-server       26/26 (gallery mode 7)',
    '✓ 8. template-smoke    325/325',
    '✓ 9. new-project       20 generated (9 templates + 11 demos)',
    '✓ 10. visual-check     20 entries, 0 console errors',
    '✓ 11. docs-drift       snapshot matches live revisions'
  ],
  footerNote: {
    en: 'docs/official/ is Xiaohongshu official documentation, bundled as an offline reference. Always defer to the official site.',
    zh: 'docs/official/ 是小红书官方文档，此处仅作离线参考，请以官方站点为准。'
  },
  langSwitch: { zh: '简体中文', en: 'English' }
} as const

export type Captions = typeof captions
