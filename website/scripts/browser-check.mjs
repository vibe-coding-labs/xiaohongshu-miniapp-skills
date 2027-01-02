// 官网真实浏览器验收：起一个本地静态服务，用无头 Chrome 分别模拟「中文环境」「英文环境」
// 「中文环境 + ?lang=en」「手选中文后回到英文环境」，断言首屏 <html lang> / <title>、
// 右上角 GitHub 链接与 star 徽标真的出现在 DOM 里。
//
// 这是 check-site.mjs 的补充（vm 断言在内联脚本层），这里验证的是端到端渲染：
// 先用 --virtual-time-budget 等 React 渲染完成，再 dump DOM。
// 与 skills/xiaohongshu-minitool/scripts/visual-check.mjs 的 Chrome 查找逻辑保持一致；
// 没有浏览器时退出码 0（--require 时退出码 1），便于本机/CI 两边共用。

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { existsSync, readFileSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const DIST = join(ROOT, 'dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg'
}

const candidates = [
  process.env.MINITOOL_CHROME,
  '/home/cc11001100/.cache/puppeteer/chrome/linux-141.0.7390.54/chrome-linux64/chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
]

function findChrome() {
  if (process.env.MINITOOL_CHROME === 'none') return null
  for (const bin of candidates) {
    if (bin && existsSync(bin)) return bin
  }
  return null
}

/** Pages 部署在 /<repo>/ 下，所以静态服务把 dist 挂到该前缀，和线上路径一致。 */
const BASE = '/xiaohongshu-miniapp-skills/'

function serve() {
  return new Promise((done) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1')
      let path = url.pathname
      if (!path.startsWith(BASE)) {
        res.writeHead(404).end('not found')
        return
      }
      path = path.slice(BASE.length - 1) // 保留开头 '/'
      if (path === '/' || path === '') path = '/index.html'
      const file = normalize(join(DIST, path))
      if (!file.startsWith(DIST) || !existsSync(file)) {
        res.writeHead(404).end('not found')
        return
      }
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' })
      res.end(readFileSync(file))
    })
    server.listen(0, '127.0.0.1', () => done(server))
  })
}

function startChrome(bin) {
  const profile = mkdtempSync(join(tmpdir(), 'site-check-'))
  const child = spawn(
    bin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      'about:blank'
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  )
  return new Promise((done, fail) => {
    let err = ''
    child.stderr.on('data', (chunk) => {
      err += chunk
      const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(err)
      if (m) done({ child, profile, port: Number(m[1]) })
    })
    child.on('exit', (code) => fail(new Error('Chrome 提前退出 code=' + code + ': ' + err.slice(-300))))
    setTimeout(() => fail(new Error('Chrome 30 秒内未就绪')), 30000)
  })
}

/** 连接浏览器级 WebSocket：sessionId 必须放 envelope 顶层（放 params 里会报 method not found）。 */
async function connect(port) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const page = list.find((t) => t.type === 'page') || list[0]
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((done, fail) => {
    ws.onopen = done
    ws.onerror = () => fail(new Error('WebSocket 连接失败'))
  })
  let id = 0
  const pending = new Map()
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { done, fail } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? fail(new Error(msg.error.message)) : done(msg.result)
    }
  }
  const send = (method, params, sessionId) =>
    new Promise((done, fail) => {
      id += 1
      pending.set(id, { done, fail })
      ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }))
    })
  return { ws, send }
}

async function evaluate(send, sessionId, expression) {
  const res = await send(
    'Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true },
    sessionId
  )
  if (res.exceptionDetails) {
    const d = res.exceptionDetails
    const detail = (d.exception && (d.exception.description || d.exception.value)) || d.text
    throw new Error(process.env.BC_DEBUG ? `${detail}\n--- expr ---\n${expression.slice(0, 600)}` : detail)
  }
  return res.result.value
}

/** 轮询到表达式返回真值，或超时。页面加载是异步的，固定 sleep 会在慢机器上偶发失败。 */
async function waitFor(send, sessionId, expression, timeoutMs = 6000, stepMs = 120) {
  const deadline = Date.now() + timeoutMs
  let last = null
  while (Date.now() < deadline) {
    try {
      last = await evaluate(send, sessionId, expression)
    } catch {
      last = null
    }
    if (last) return last
    await new Promise((r) => setTimeout(r, stepMs))
  }
  return last
}

const CASE_TOTAL = 32

const tests = [
  {
    name: '中文环境 → 简体中文',
    lang: 'zh-CN',
    query: '',
    expectLang: 'zh-CN',
    expectTitle: '小红书小工具 Skills',
    expectSwitch: 'English'
  },
  {
    name: '英文环境 → English',
    lang: 'en-US',
    query: '',
    expectLang: 'en',
    expectTitle: 'Xiaohongshu MiniTool Skills',
    expectSwitch: '简体中文'
  },
  {
    name: '法语环境 → English',
    lang: 'fr-FR',
    query: '',
    expectLang: 'en',
    expectTitle: 'Xiaohongshu MiniTool Skills',
    expectSwitch: '简体中文'
  },
  {
    name: '中文环境 + ?lang=en → English',
    lang: 'zh-CN',
    query: '?lang=en',
    expectLang: 'en',
    expectTitle: 'Xiaohongshu MiniTool Skills',
    expectSwitch: '简体中文'
  },
  {
    name: '英文环境 + 手选中文 → 简体中文',
    lang: 'en-US',
    query: '',
    stored: 'zh',
    expectLang: 'zh-CN',
    expectTitle: '小红书小工具 Skills',
    expectSwitch: 'English'
  },
  {
    name: '英文环境 + ?lang=zh → 简体中文',
    lang: 'en-US',
    query: '?lang=zh',
    expectLang: 'zh-CN',
    expectTitle: '小红书小工具 Skills',
    expectSwitch: 'English'
  }
]

const probe = `(() => {
  const header = document.querySelector('header.site-header')
  const gh = header && header.querySelector('a.gh-link')
  const nav = header && header.querySelector('nav.site-nav')
  return {
    lang: document.documentElement.lang,
    title: document.title,
    rendered: Boolean(document.querySelector('main#top')),
    ghHref: gh ? gh.getAttribute('href') : null,
    ghLast: Boolean(nav && gh && nav.children[nav.children.length - 1] === gh),
    ghAria: gh ? (gh.getAttribute('aria-label') || '') : '',
    switchText: header && header.querySelector('button.lang-switch') ? header.querySelector('button.lang-switch').textContent.trim() : null
  }
})()`

async function main() {
  const bin = findChrome()
  if (!bin) {
    const msg = '未找到 Chrome，跳过浏览器验收' + (process.argv.includes('--require') ? '（--require 要求必须跑）' : '')
    console.log((process.argv.includes('--require') ? '✗ ' : '⚠ ') + msg)
    process.exit(process.argv.includes('--require') ? 1 : 0)
  }
  if (!existsSync(join(DIST, 'index.html'))) {
    console.log('✗ dist/index.html 不存在，先 npm run build')
    process.exit(1)
  }

  const server = await serve()
  const origin = `http://127.0.0.1:${server.address().port}`
  const chrome = await startChrome(bin)
  let failures = 0
  // 用例计数在 try 外声明，收尾汇总要用
  let visualCases = 0
  let starCases = 0
  const { ws, send } = await connect(chrome.port)

  try {
    // 语言环境用例也逐条换新页面：不关掉的旧页面会持续跑动画、吃 CPU，把后面的用例拖慢。
    let lastLangTargetId = null

    for (const t of tests) {
      if (lastLangTargetId) {
        await send('Target.closeTarget', { targetId: lastLangTargetId }).catch(() => {})
        lastLangTargetId = null
      }
      const target = await send('Target.createTarget', { url: 'about:blank' })
      lastLangTargetId = target.targetId
      const attached = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
      const sid = attached.sessionId
      await send('Page.enable', {}, sid)
      await send('Runtime.enable', {}, sid)
      await send('Emulation.setLocaleOverride', { locale: t.lang }, sid).catch(() => {})
      await send('Emulation.setAcceptLanguageOverride', { acceptLanguage: t.lang }, sid).catch(() => {})
      // 用 headless 的「按语言首次启动」太慢，这里直接改写 navigator.languages；
      // 同一个 user-data-dir 下多个 target 共享 localStorage，所以每条用例先显式重置语言键。
      await send(
        'Page.addScriptToEvaluateOnNewDocument',
        {
          source:
            `Object.defineProperty(navigator,'languages',{configurable:true,get(){return ['${t.lang}']}});` +
            `Object.defineProperty(navigator,'language',{configurable:true,get(){return '${t.lang}'}});`
        },
        sid
      )
      const url = origin + BASE + t.query
      await send('Page.navigate', { url }, sid)
      await new Promise((r) => setTimeout(r, 400))
      // 首屏脚本执行时 document 还没绑定 origin（localStorage 会抛），所以先加载一次，
      // 再在同源页面里写入/清除手选语言，reload 后重新走一遍首屏脚本 —— 与用户上次选择的真实路径一致。
      const seed = t.stored
        ? `localStorage.setItem('xhs-minitool-lang','${t.stored}')`
        : `localStorage.removeItem('xhs-minitool-lang')`
      await evaluate(send, sid, `(() => { ${seed}; return localStorage.getItem('xhs-minitool-lang') })()`)
      await send('Page.reload', {}, sid)
      await waitFor(send, sid, `Boolean(document.querySelector('main#top'))`)
      const view = await evaluate(send, sid, probe)
      const before = failures
      const fail = (why) => {
        failures += 1
        console.log(`  ✗ ${t.name}：${why}`)
      }
      if (!view.rendered) {
        fail('React 没有渲染出 <main id="top">')
        continue
      }
      if (view.lang !== t.expectLang) fail(`html lang=${view.lang}，期望 ${t.expectLang}`)
      if (view.title !== t.expectTitle) fail(`title=${view.title}，期望 ${t.expectTitle}`)
      if (view.switchText !== t.expectSwitch) fail(`切换按钮文案=${view.switchText}，期望 ${t.expectSwitch}`)
      if (view.ghHref !== 'https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills') {
        fail('右上角缺少 GitHub 仓库链接或地址不对：' + view.ghHref)
      }
      if (!view.ghLast) fail('GitHub 链接不在导航最右侧')
      if (!/[Gg]itHub|仓库|repository/.test(view.ghAria)) fail('GitHub 链接缺少可读 aria-label')
      if (failures === before) console.log(`  ✓ ${t.name}（lang=${view.lang}，title=${view.title}）`)
    }

    // ---- star 徽标：数字、断网回退、首次失败不显示错误 ----
    // 把对 api.github.com 的 fetch 打成失败，等价于离线/限流/超时，比 Network 断网更精准
    // （断网会把本地静态服务也断掉，页面本身加载不了）。
    const blockFetch =
      `(function(){var f=window.fetch;window.fetch=function(u,o){` +
      `if(String(u).indexOf('api.github.com')>=0)return Promise.reject(new TypeError('Failed to fetch'));` +
      `return f.apply(this,arguments)}})();`

    const starProbe = `(() => {
      const el = document.querySelector('a.gh-link .star-count')
      const body = document.body ? document.body.innerText : ''
      return {
        has: Boolean(el),
        text: el ? el.textContent.trim() : null,
        hidden: el ? el.getAttribute('aria-hidden') === 'true' : null,
        title: el ? el.getAttribute('title') : null,
        leakedError: /failed to fetch|rate limit|api rate|network error/i.test(body)
      }
    })()`

    // 缓存键与 TTL 跟 src/stars.js 一致；这里故意写死，避免浏览器脚本 import 模块。
    const CACHE_KEY = 'xhs-minitool-stars'
    const cases = [
      {
        name: '缓存命中：刷新即显示上次的 star 数（断网也不丢）',
        lang: 'en-US',
        cache: { count: 1234, at: 'now' },
        blocked: true,
        expectText: '1.2k',
        expectHidden: false
      },
      {
        name: '缓存过期 + 请求失败：仍然沿用上次的值',
        lang: 'zh-CN',
        cache: { count: 4321, at: 'stale' },
        blocked: true,
        expectText: '4.3k',
        expectHidden: false
      },
      {
        name: '首次就失败且没有缓存：不显示数字、不显示报错',
        lang: 'zh-CN',
        cache: null,
        blocked: true,
        expectText: '',
        expectHidden: true
      },
      {
        name: '联网成功：显示真实 star 数',
        lang: 'en-US',
        cache: null,
        blocked: false,
        expectText: null, // 只断言「有数字且格式像 star」，具体数值随仓库变化
        expectHidden: false,
        // 公共 CI runner 与本机出口 IP 都可能被 GitHub 匿名 REST 限流（实测本机就回 403），
        // 这种失败与被测代码无关：只告警不判失败。以「成功并且拿到数字」为通过，
        // 拿不到时输出实际原因，别让人误以为缓存逻辑坏了。
        optional: true
      }
    ]

    starCases = cases.length
    for (const c of cases) {
      const target = await send('Target.createTarget', { url: 'about:blank' })
      const attached = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
      const sid = attached.sessionId
      await send('Page.enable', {}, sid)
      await send(
        'Page.addScriptToEvaluateOnNewDocument',
        {
          source:
            `Object.defineProperty(navigator,'languages',{configurable:true,get(){return ['${c.lang}']}});` +
            (c.blocked ? blockFetch : '')
        },
        sid
      )
      await send('Page.navigate', { url: origin + BASE }, sid)
      await new Promise((r) => setTimeout(r, 400))
      if (c.cache) {
        const at =
          c.cache.at === 'now' ? 'Date.now()' : 'Date.now() - 5 * 60 * 60 * 1000' // 5 小时前 = 过期
        await evaluate(
          send,
          sid,
          `(() => { localStorage.setItem('${CACHE_KEY}', JSON.stringify({ count: ${c.cache.count}, at: ${at} })); })()`
        )
      } else {
        await evaluate(send, sid, `(() => { localStorage.removeItem('${CACHE_KEY}'); })()`)
      }
      await send('Page.reload', {}, sid)
      // 断网用例等固定时间即可（结果在本地同步得出）；联网用例改为轮询，
      // 避免 GitHub REST 偶发慢于固定等待时间导致的假失败。
      let view
      if (c.blocked) {
        // 断网时结果在本地同步得出，但 React 渲染仍是异步的：等徽标元素出现即可。
        await waitFor(send, sid, `Boolean(document.querySelector('a.gh-link .star-count'))`)
        await new Promise((r) => setTimeout(r, 150))
        view = await evaluate(send, sid, starProbe)
      } else {
        const deadline = Date.now() + 10000
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 300))
          view = await evaluate(send, sid, starProbe)
          if (view.text && !view.hidden) break
        }
      }
      const before = failures
      const fail = async (why) => {
        if (c.optional) {
          // 把页面侧的真实症状一起打出来：是 403 限流、超时，还是渲染没跑。
          const api = await evaluate(send, sid, `fetch('https://api.github.com/repos/vibe-coding-labs/xiaohongshu-miniapp-skills', { cache: 'no-store' }).then((r) => r.status + ' rate=' + (r.headers.get('x-ratelimit-remaining') || '?')).catch((e) => 'fetch error: ' + e.message)`)
          console.log(`  ⚠ ${c.name}：${why}（GitHub REST 返回 ${api}；限流/网络问题不计失败）`)
          return
        }
        failures += 1
        console.log(`  ✗ ${c.name}：${why}`)
      }
      if (!view.has) await fail('右上角缺少 star 徽标元素（.star-count）')
      if (c.expectText !== null) {
        if (view.text !== c.expectText) await fail(`star 文本="${view.text}"，期望 "${c.expectText}"`)
      } else if (!/^\d+(\.\d+)?[km]?$/.test(view.text || '')) {
        await fail('联网成功后 star 文本不是数字：' + view.text)
      }
      if (view.hidden !== c.expectHidden) await fail(`aria-hidden=${view.hidden}，期望 ${c.expectHidden}`)
      if (view.leakedError && c.blocked) await fail('请求失败的原因泄漏到了页面正文')
      if (failures === before) console.log(`  ✓ ${c.name}（star="${view.text}"）`)
    }

    // ---- 视觉与动效：新内容块、入场动画、响应式、减少动效 ----
    const visualProbe = `(() => {
      const root = document.documentElement
      const reveals = Array.from(document.querySelectorAll('[data-reveal]'))
      const inCount = reveals.filter((el) => el.classList.contains('in')).length

      const heroVisible = () => {
        const first = reveals[0]
        if (!first) return null
        const style = getComputedStyle(first)
        return Number(style.opacity)
      }
      return {
        motion: root.classList.contains('js-motion'),
        revealCount: reveals.length,
        inCount,
        heroOpacity: heroVisible(),
        gallery: document.querySelectorAll('.gallery .card').length,
        // 画廊卡片改用真实截图（.card-thumb 里的 <img>），旧的手绘 svg.thumb 已下线。
        galleryShots: Array.from(document.querySelectorAll('.gallery .card .card-thumb img')).map((el) => ({
          name: el.getAttribute('data-shot') || '',
          w: el.getAttribute('width'),
          h: el.getAttribute('height'),
          alt: el.getAttribute('alt') || '',
          loaded: el.complete && el.naturalWidth > 0,
          natural: [el.naturalWidth, el.naturalHeight]
        })),
        // 11 个 demo 的截图带：每张都要真的加载出来，且带 figcaption 标签。
        demoShots: Array.from(document.querySelectorAll('.demo-strip .demo-shot')).map((el) => {
          const img = el.querySelector('img')
          return {
            name: img ? (img.getAttribute('data-shot') || '') : '',
            alt: img ? (img.getAttribute('alt') || '') : '',
            caption: (el.querySelector('figcaption') || {}).textContent || '',
            loaded: Boolean(img) && img.complete && img.naturalWidth > 0,
            natural: img ? [img.naturalWidth, img.naturalHeight] : [0, 0]
          }
        }),
        thumbs: document.querySelectorAll('.gallery .card svg.thumb').length,
        facts: document.querySelectorAll('.facts .fact').length,
        sandbox: Boolean(document.querySelector('.sandbox .sandbox-screen')),
        // 首屏真实截图：img 必须真的加载成功（naturalWidth > 0），不是占位框。
        heroShots: Array.from(document.querySelectorAll('.hero-shot img')).map((el) => ({
          name: el.getAttribute('data-shot') || '',
          src: el.getAttribute('src') || '',
          w: el.getAttribute('width'),
          h: el.getAttribute('height'),
          alt: el.getAttribute('alt') || '',
          loaded: el.complete && el.naturalWidth > 0,
          natural: [el.naturalWidth, el.naturalHeight],
          rendered: [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)]
        })),
        heroShotCaption: Array.from(document.querySelectorAll('.hero-shot figcaption')).map((el) => el.textContent.trim()),
        heroShotLabel: (document.querySelector('.hero-shot-label') || {}).textContent || '',
        // 截图像素本身要有内容：把主图缩绘到一张小 canvas，算灰度标准差，
        // 纯色/空白占位图的方差接近 0，真实界面截图远大于 8。
        heroShotPixels: (() => {
          const img = document.querySelector('.hero-shot-main img')
          if (!img || !img.complete || !img.naturalWidth) return null
          try {
            const c = document.createElement('canvas')
            c.width = 48
            c.height = 72
            const ctx = c.getContext('2d')
            ctx.drawImage(img, 0, 0, c.width, c.height)
            const data = ctx.getImageData(0, 0, c.width, c.height).data
            const lum = []
            for (let i = 0; i < data.length; i += 4) lum.push(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])
            const mean = lum.reduce((a, b) => a + b, 0) / lum.length
            const variance = lum.reduce((a, b) => a + (b - mean) * (b - mean), 0) / lum.length
            return { mean: Math.round(mean * 10) / 10, stddev: Math.round(Math.sqrt(variance) * 10) / 10, samples: lum.length }
          } catch (err) {
            return { error: String(err && err.message) }
          }
        })(),
        // 痛点对照板：每组左右两块代码、✕/✓ 标记、规则名与代码文本都要真的在 DOM 里。
        painCodes: Array.from(document.querySelectorAll('.pains .pain-code')).map((el) => {
          const bad = el.querySelector('.is-bad')
          const good = el.querySelector('.is-good')
          const pre = (node) => (node && node.querySelector('pre code') ? node.querySelector('pre code').textContent : '')
          return {
            rule: el.getAttribute('data-rule') || '',
            hasBad: Boolean(bad),
            hasGood: Boolean(good),
            badMark: bad && bad.querySelector('.pain-code-mark') ? bad.querySelector('.pain-code-mark').textContent.trim() : '',
            goodMark: good && good.querySelector('.pain-code-mark') ? good.querySelector('.pain-code-mark').textContent.trim() : '',
            ruleText: good && good.querySelector('.pain-code-rule code') ? good.querySelector('.pain-code-rule code').textContent.trim() : '',
            badText: pre(bad),
            goodText: pre(good),
            cols: el.getBoundingClientRect().width > 600 ? getComputedStyle(el).gridTemplateColumns : '1fr',
            badLines: pre(bad).split('\\n').length,
            goodLines: pre(good).split('\\n').length
          }
        }),
        heroFold: (() => {
          const h1 = document.querySelector('.hero h1')
          const shot = document.querySelector('.hero-shot')
          const viewportW = window.innerWidth
          return {
            h1Top: h1 ? Math.round(h1.getBoundingClientRect().top) : -1,
            h1Bottom: h1 ? Math.round(h1.getBoundingClientRect().bottom) : -1,
            shotTop: shot ? Math.round(shot.getBoundingClientRect().top) : -1,
            shotBottom: shot ? Math.round(shot.getBoundingClientRect().bottom) : -1,
            viewportW,
            viewportH: window.innerHeight
          }
        })(),
        heroMetricValues: Array.from(document.querySelectorAll('.hero-metric-value')).map((el) => el.textContent.trim()),
        heroMetricLabels: Array.from(document.querySelectorAll('.hero-metric-label')).map((el) => el.textContent.trim()),
        sectionIcons: document.querySelectorAll('.section-title .section-icon svg').length,
        matrixRows: document.querySelectorAll('.matrix .matrix-row').length,
        matrixIcons: document.querySelectorAll('.matrix .matrix-row .matrix-icon svg').length,
        flowSteps: document.querySelectorAll('.flow .flow-step').length,
        cmdCards: document.querySelectorAll('.cmd-card').length,
        copyButtons: document.querySelectorAll('.copy-btn').length,
        // 只数真的有复制目标文本的 code：空串的 code[data-copy] 复制没有意义，不算数。
        copyCodes: Array.from(document.querySelectorAll('code[data-copy]')).filter((el) => el.textContent.trim().length > 0).length,
        matrixGoal: (document.querySelector('.matrix-row .matrix-goal') || {}).textContent || '',
        flowTitle: (document.querySelector('.flow-step .flow-title') || {}).textContent || '',
        cmdTitle: (document.querySelector('.cmd-card h3') || {}).textContent || '',
        copyLabel: (document.querySelector('.cmd-card .copy-text') || {}).textContent || '',
        heroTitle: (document.querySelector('.hero h1') || {}).textContent || '',
        heroKicker: (document.querySelector('.hero .kicker') || {}).textContent || '',
        // 首屏信息层：访客第一眼就要看懂这是什么、解决什么，光有口号不够。
        heroDef: (document.querySelector('.hero-def') || {}).textContent || '',
        heroProblems: Array.from(document.querySelectorAll('.hero-problems li'))
          .map((el) => el.textContent.trim()),
        heroProblemsLabel: (document.querySelector('.hero-problems-label') || {}).textContent || '',
        heroProblemsCta: (document.querySelector('.hero-problems-cta') || {}).textContent || '',
        heroProblemsHref: (document.querySelector('.hero-problems-cta') || {}).getAttribute
          ? document.querySelector('.hero-problems-cta').getAttribute('href')
          : null,
        heroQuote: ['h1', '.hero-def', '.hero-problems', '.hero-actions'].map((sel) => {
          const el = document.querySelector('.hero ' + sel) || document.querySelector(sel)
          return el ? Math.round(el.getBoundingClientRect().top + scrollY) : -1
        }),
        painsTop: (() => { const el = document.getElementById('pains'); return el ? Math.round(el.getBoundingClientRect().top + scrollY) : -1 })(),
        painsIdTarget: Boolean(document.getElementById('pains')),
        installAi: Boolean(document.querySelector('.install-ai')),
        installTitle: (document.querySelector('.install-ai h2') || {}).textContent || '',
        installKicker: (document.querySelector('.install-ai .install-ai-kicker') || {}).textContent || '',
        installPre: (document.querySelector('.install-ai pre[data-install-prompt]') || {}).textContent || '',
        installCopyBtn: document.querySelectorAll('.install-ai .copy-btn').length,
        painRows: document.querySelectorAll('.pains .pain').length,
        painIcons: document.querySelectorAll('.pains .pain .pain-problem svg').length,
        painHead: Array.from(document.querySelectorAll('.pains-head > span')).map((el) => el.textContent.trim()),
        painFirst: [
          (document.querySelector('.pain .pain-problem span:last-child') || {}).textContent || '',
          (document.querySelector('.pain .pain-answer span:last-child') || {}).textContent || ''
        ],
        audCards: document.querySelectorAll('.audience .aud-card').length,
        audFirst: (document.querySelector('.aud-card h3') || {}).textContent || '',
        recipeCards: document.querySelectorAll('.recipes .recipe').length,
        recipeCopies: document.querySelectorAll('.recipes .recipe .copy-btn').length,
        recipeCodes: document.querySelectorAll('.recipes .recipe code[data-copy]').length,
        recipeWhere: Array.from(document.querySelectorAll('.recipe-where')).map((el) => el.textContent.trim()),
        recipeNeeds: Array.from(document.querySelectorAll('.recipe-meta dt')).map((el) => el.textContent.trim()),
        recipeFirstTitle: (document.querySelector('.recipe h3') || {}).textContent || '',
        recipeFirstCode: (document.querySelector('.recipe code[data-copy]') || {}).textContent || '',
        recipeLead: (document.querySelector('.recipes-lead') || {}).textContent || '',
        wfSteps: document.querySelectorAll('.wf .wf-step').length,
        wfFiles: document.querySelectorAll('.wf .wf-file').length,
        wfRunCodes: document.querySelectorAll('.wf .wf-run code[data-copy]').length,
        wfCopyBtns: document.querySelectorAll('.wf .wf-run .copy-btn').length,
        wfFirstTitle: (document.querySelector('.wf-step h3') || {}).textContent || '',
        wfFirstRead: (document.querySelector('.wf-step .wf-file') || {}).textContent || '',
        wfLabels: Array.from(document.querySelectorAll('.wf-meta dt')).map((el) => el.textContent.trim()),
        statValues: Array.from(document.querySelectorAll('.stat-value')).map((el) => el.textContent.trim()),
        overflow: root.scrollWidth - window.innerWidth,
        bodyVisible: Boolean(document.querySelector('main#top')) && document.body.innerText.length > 400,
        keyframes: Array.from(document.styleSheets).some((sheet) => {
          try {
            return Array.from(sheet.cssRules).some((r) => r.type === 7)
          } catch { return false }
        })
      }
    })()`

    // 每个用例都开新页面；不关掉的旧页面会继续跑入场动画与数字滚动（还有常驻的
    // pulse 动画），十几个累积下来把无头浏览器 CPU 吃满，后面用例的 IntersectionObserver
    // 回调就来不及触发（实测入场动画用例从 44/44 掉到 13/44）。所以换页前先关上一页。
    let lastPageTargetId = null

    async function openPage({ lang = 'en-US', query = '', reduced = false, width = 0, height = 900, wait = 700, noClipboard = false } = {}) {
      if (lastPageTargetId) {
        await send('Target.closeTarget', { targetId: lastPageTargetId }).catch(() => {})
        lastPageTargetId = null
      }
      const target = await send('Target.createTarget', { url: 'about:blank' })
      lastPageTargetId = target.targetId
      await send('Target.activateTarget', { targetId: target.targetId }).catch(() => {})
      const attached = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
      const pageSid = attached.sessionId
      await send('Page.enable', {}, pageSid)
      await send('Runtime.enable', {}, pageSid)
      // 无头浏览器里新开的 target 默认可能是 hidden 的：页面 hidden 时浏览器不产生渲染帧，
      // IntersectionObserver 的回调也就不触发（入场动画整体失效）。显式抬到前台。
      await send('Page.bringToFront', {}, pageSid).catch(() => {})
      if (width) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }, pageSid)
      }
      if (reduced) {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
        }, pageSid)
      }
      await send(
        'Page.addScriptToEvaluateOnNewDocument',
        { source: `Object.defineProperty(navigator,'languages',{configurable:true,get(){return ['${lang}']}})` },
        pageSid
      )
      if (noClipboard) {
        await send(
          'Page.addScriptToEvaluateOnNewDocument',
          { source: `Object.defineProperty(navigator,'clipboard',{configurable:true,get(){return undefined}});` },
          pageSid
        )
      }
      await send('Page.navigate', { url: origin + BASE + query }, pageSid)
      // 等 React 真正渲染出 <main>，再叠加调用方要求的额外等待（动效/数字滚动需要时间）。
      await waitFor(send, pageSid, `Boolean(document.querySelector('main#top'))`)
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      return pageSid
    }

    // 只有需要看入场动画的用例才慢速滚过整页（40+ 个区块，每段要留出
    // IntersectionObserver 回调时间）；其它用例不滚动，否则整套验收会拖到 3 分钟，
    // 超过 goal validate 的 120s 上限。
    const visualCase = async (name, opts, assert) => {
      visualCases += 1
      const __t0 = Date.now()
      const pageSid = await openPage({ wait: 0, ...opts })
      if (opts.slowReveal) {
        // 步进滚动由 Node 侧驱动：每次 scrollTo 都是一次外部 evaluate，每次 evaluate 都会
        // 让无头浏览器产出一帧，IntersectionObserver 与 CSS 过渡才跟着推进。纯页面内
        // setTimeout 循环在无头环境里会被节流，时不时就漏掉几段（实测 44 个里只进 13~34 个）。
        // 一次 evaluate 同时读「已入场数」与「还在等入场、但已经落进视口的元素数」：
        // 后者比前者更严格——它要求坐标系已经稳定（滚动真的生效了），不会在滚动未生效时
        // 误判为「已经没事可等」而提前前进。
        const scan = () =>
          evaluate(
            send,
            pageSid,
            `(() => {
              const els = Array.from(document.querySelectorAll('[data-reveal]'))
              const inCount = els.filter((el) => el.classList.contains('in')).length
              const vh = window.innerHeight
              const waiting = els.filter((el) => {
                if (el.classList.contains('in')) return false
                const r = el.getBoundingClientRect()
                return r.bottom > -40 && r.top < vh - 40
              }).length
              return inCount * 1000 + waiting
            })()`
          )
        const maxY = await evaluate(send, pageSid, `(() => Math.max(0, document.body.scrollHeight - window.innerHeight))()`)
        const step = Math.max(120, Math.round((await evaluate(send, pageSid, `(() => window.innerHeight)()`)) * 0.4))
        await evaluate(send, pageSid, `(() => { window.scrollTo(0, 0); })()`)
        await new Promise((r) => setTimeout(r, 150))
        let y = 0
        for (;;) {
          await evaluate(send, pageSid, `(() => { window.scrollTo(0, ${y}); })()`)
          // 每段等到 scan 值稳定（连续 3 次轮询）再前进，给 IO 回调留时间。scan 同时看
          // 「已入场数」和「视口内还没入场的元素数」，后者能在坐标还没稳定（滚动未生效）
          // 时阻止提前前进。
          let prev = await scan()
          let quiet = 0
          for (let i = 0; i < 12 && quiet < 3; i += 1) {
            await new Promise((r) => setTimeout(r, 120))
            const now = await scan()
            if (now === prev) quiet += 1
            else {
              prev = now
              quiet = 0
            }
          }
          if (y >= maxY) break
          y = Math.min(maxY, y + step)
        }
        // 滚回顶部：首屏元素要在这里被重新观察一次，再等它标上 .in、过渡跑到 opacity 1。
        await evaluate(send, pageSid, `(() => { window.scrollTo(0, 0); })()`)
        await waitFor(
          send,
          pageSid,
          `(() => { const first = document.querySelectorAll('[data-reveal]')[0]; return Boolean(first && first.classList.contains('in')) })()`,
          3000,
          80
        )
        await waitFor(
          send,
          pageSid,
          `(() => { const first = document.querySelectorAll('[data-reveal]')[0]; return Boolean(first) && Number(getComputedStyle(first).opacity) >= 0.999 })()`,
          5000,
          100
        )
      }
      const view = await evaluate(send, pageSid, visualProbe)
      const before = failures
      const fail = (why) => {
        failures += 1
        console.log(`  ✗ ${name}：${why}`)
      }
      assert(view, fail)
      if (failures === before) console.log(`  ✓ ${name}`)
      if (process.env.BC_TIMING) console.log(`    [timing] ${name}: ${((Date.now() - __t0) / 1000).toFixed(1)}s`)
      return view
    }

    await visualCase('新内容块全部渲染（画廊 10 张真实截图卡、11 张 demo 截图、信息条 4 项、首屏真实截图、8 个分区图标）',
      { lang: 'en-US', query: '?lang=en' }, (view, fail) => {
      if (view.gallery !== 10) fail(`画廊卡片 ${view.gallery} 张，期望 10`)
      // 手绘缩略图已下线：画廊卡必须全部换成 <img> 真实截图，一张不剩。
      if (view.thumbs !== 0) fail(`画廊里还残留 ${view.thumbs} 张手绘 svg.thumb，应为 0`)
      if (view.galleryShots.length !== view.gallery) fail(`画廊真实截图 ${view.galleryShots.length} 张，期望与卡片数一致（${view.gallery}）`)
      const blankGallery = view.galleryShots.filter((s) => !s.loaded)
      if (blankGallery.length) fail(`有 ${blankGallery.length} 张画廊截图没加载出来（naturalWidth=0）：${blankGallery.map((s) => s.name).join(', ')}`)
      const badGalleryAlt = view.galleryShots.filter((s) => s.alt.length < 40)
      if (badGalleryAlt.length) fail(`有 ${badGalleryAlt.length} 张画廊截图 alt 过短：${badGalleryAlt.map((s) => s.name).join(', ')}`)
      const badGallerySize = view.galleryShots.filter((s) => !(Number(s.w) > 0 && Number(s.h) > 0) || String(s.natural[0]) !== String(s.w) || String(s.natural[1]) !== String(s.h))
      if (badGallerySize.length) fail(`画廊截图声明宽高与真实像素不符或缺尺寸：${badGallerySize.map((s) => s.name).join(', ')}`)
      if (view.demoShots.length !== 11) fail(`demo 截图带 ${view.demoShots.length} 张，期望 11`)
      const blankDemos = view.demoShots.filter((s) => !s.loaded)
      if (blankDemos.length) fail(`有 ${blankDemos.length} 张 demo 截图没加载出来：${blankDemos.map((s) => s.name).join(', ')}`)
      const noDemoCaption = view.demoShots.filter((s) => !s.caption.trim() || s.alt.length < 8)
      if (noDemoCaption.length) fail(`有 ${noDemoCaption.length} 张 demo 截图缺双语标签/alt：${noDemoCaption.map((s) => s.name).join(', ')}`)
      if (view.facts !== 4) fail(`信息条 ${view.facts} 项，期望 4`)
      // 首屏右侧现在是真实模板截图（webp + <img>），旧的手绘沙箱示意图必须彻底退场。
      if (view.sandbox) fail('旧的手绘沙箱示意图 .sandbox-screen 仍然在页面上')
      if (view.heroShots.length < 3) fail(`首屏截图 ${view.heroShots.length} 张，期望 3`)
      const blank = view.heroShots.filter((s) => !s.loaded)
      if (blank.length) fail(`有 ${blank.length} 张首屏截图没加载出来（naturalWidth=0）：${blank.map((s) => s.name).join(', ')}`)
      const noSize = view.heroShots.filter((s) => !(Number(s.w) > 0 && Number(s.h) > 0))
      if (noSize.length) fail(`有 ${noSize.length} 张首屏截图缺少 width/height：${noSize.map((s) => s.name).join(', ')}`)
      const badAlt = view.heroShots.filter((s) => s.alt.length < 30)
      if (badAlt.length) fail(`有 ${badAlt.length} 张首屏截图 alt 过短：${badAlt.map((s) => s.name).join(', ')}`)
      // 声明尺寸必须等于文件真实像素，否则浏览器会按错误比例预留空间、加载时页面跳动。
      const mismatch = view.heroShots.filter((s) => String(s.natural[0]) !== String(s.w) || String(s.natural[1]) !== String(s.h))
      if (mismatch.length) fail(`首屏截图声明宽高与真实像素不符：${mismatch.map((s) => `${s.name} ${s.w}x${s.h} vs ${s.natural.join('x')}`).join('；')}`)
      // 裁切后的渲染高度必须够看出内容（不能被压成一条细线）。
      const squished = view.heroShots.filter((s) => s.rendered[1] < 100)
      if (squished.length) fail(`首屏截图渲染高度过小：${squished.map((s) => `${s.name}=${s.rendered[1]}px`).join('，')}`)
      if (view.heroMetricValues.length < 6) fail(`首屏数字矩阵 ${view.heroMetricValues.length} 格，期望 ≥ 6`)
      if (view.heroShotCaption.length < 3) fail(`首屏截图标注 ${view.heroShotCaption.length} 条，期望 3`)
      if (!view.heroShotLabel.trim()) fail('首屏截图区缺少「真实截图」说明')
      if (view.sectionIcons < 5) fail(`分区图标 ${view.sectionIcons} 个，期望 ≥ 5`)
      if (!view.bodyVisible) fail('页面正文没有渲染出来')
    })

    // 1440×900 笔记本首屏：h1 与右侧真实截图必须同屏（访客不用滚动就能同时看到「说什么」和「长什么样」）。
    await visualCase('1440×900 同屏：h1 与首屏真实截图都在第一屏内', { lang: 'en-US', query: '?lang=en', width: 1440, height: 900 }, (view, fail) => {
      const f = view.heroFold
      if (f.viewportW < 1400) fail(`视口宽 ${f.viewportW}px，期望 1440`)
      if (!(f.h1Top >= 0) || !(f.h1Bottom > f.h1Top)) fail('首屏 h1 没有渲染出来')
      if (!(f.shotTop >= 0)) fail('首屏真实截图区块没有渲染出来')
      if (f.shotBottom > f.viewportH) fail(`首屏截图底部 ${f.shotBottom}px 超过第一屏 ${f.viewportH}px`)
      if (f.h1Bottom > f.viewportH) fail(`h1 底部 ${f.h1Bottom}px 超过第一屏`)
      // 左右并排：h1 在左栏，截图在右栏（不是上下堆叠）。
      if (!(f.shotTop < f.h1Bottom + 200)) fail(`截图顶部 ${f.shotTop}px 与 h1 底部 ${f.h1Bottom}px 错位过大，首屏可能已被堆叠`)
    })

    // 首屏截图不是「贴了张图」：像素本身必须有内容（灰度标准差 > 8），alt 必须按语言切换。
    for (const [lang, query, isZh] of [['en-US', '?lang=en', false], ['zh-CN', '?lang=zh', true]]) {
      await visualCase(`首屏截图真实（${isZh ? '中文' : '英文'}）：主图加载出像素、有明暗层次、alt 为当语言`, { lang, query }, (view, fail) => {
        if (view.heroShots.length < 3) fail(`首屏截图 ${view.heroShots.length} 张，期望 3`)
        const blank = view.heroShots.filter((s) => !s.loaded || !(s.natural[0] > 0))
        if (blank.length) fail(`有 ${blank.length} 张首屏截图没加载出像素（naturalWidth=0）：${blank.map((s) => s.name).join(', ')}`)
        const px = view.heroShotPixels
        if (!px || px.error) fail(`主图像素取样失败：${px ? px.error : 'canvas 不可用'}`)
        else if (!(px.stddev > 8)) fail(`主图像素标准差 ${px.stddev}，≤ 8 说明是纯色/空白占位图（mean=${px.mean}）`)
        const badAlt = view.heroShots.filter((s) => (isZh ? !/[\u4e00-\u9fa5]/.test(s.alt) : !/[A-Za-z]{4}/.test(s.alt)))
        if (badAlt.length) fail(`有 ${badAlt.length} 张首屏截图 alt 不是当前语言：${badAlt.map((s) => s.alt.slice(0, 40)).join(' | ')}`)
        if (isZh && view.heroShots.some((s) => /^[A-Za-z ,.:;()]+$/.test(s.alt))) fail('中文下首屏 alt 仍是纯英文')
        if (!isZh && view.heroShots.some((s) => /[\u4e00-\u9fa5]/.test(s.alt))) fail('英文下首屏 alt 混进了中文')
      })
    }

    // 硬约束对照板：4 组左右并排的真代码，左边是会被 lint 拦下的写法，右边是能过的写法。
    await visualCase('痛点对照板：4 组左右真代码、左 ✕ 右 ✓、标注 lint 规则名', { lang: 'en-US', query: '?lang=en', width: 1280 }, (view, fail) => {
      if (view.painCodes.length !== 4) fail(`痛点代码对照 ${view.painCodes.length} 组，期望 4`)
      const badMarks = view.painCodes.filter((p) => !p.hasBad || p.badMark !== '✕')
      if (badMarks.length) fail(`有 ${badMarks.length} 组左侧缺 ✕ 标记：${badMarks.map((p) => p.rule || '(无规则名)').join(', ')}`)
      const goodMarks = view.painCodes.filter((p) => !p.hasGood || p.goodMark !== '✓')
      if (goodMarks.length) fail(`有 ${goodMarks.length} 组右侧缺 ✓ 标记：${goodMarks.map((p) => p.rule || '(无规则名)').join(', ')}`)
      const noRule = view.painCodes.filter((p) => !p.rule || p.ruleText !== p.rule)
      if (noRule.length) fail(`有 ${noRule.length} 组没标出 lint 规则名（data-rule 与 Rule 标签不一致）`)
      // 代码文本必须是真实违规写法，而不是「示例代码」四个字。
      const noReal = view.painCodes.filter((p) => !/(fetch|eval|localStorage|\/assets\/|user\?\.)/.test(p.badText))
      if (noReal.length) fail(`有 ${noReal.length} 组左侧代码不含真实违规写法（fetch/eval/localStorage/根绝对路径/可选链）：${noReal.map((p) => p.badText.slice(0, 40)).join(' | ')}`)
      const tiny = view.painCodes.filter((p) => p.badLines < 3 || p.badLines > 6 || p.goodLines < 3 || p.goodLines > 6)
      if (tiny.length) fail(`有 ${tiny.length} 组代码行数不在 3~6 行：${tiny.map((p) => `${p.rule}=${p.badLines}/${p.goodLines}`).join(', ')}`)
      if (view.painCodes.some((p) => p.badText.trim() === p.goodText.trim())) fail('有对照组左右代码一模一样')
      // 宽屏下必须是左右两列（不是上下堆叠）。
      const notTwoCol = view.painCodes.filter((p) => p.cols.split(' ').length !== 2)
      if (notTwoCol.length) fail(`宽屏下有 ${notTwoCol.length} 组不是左右两列：${notTwoCol.map((p) => p.cols).join(' | ')}`)
      if (view.overflow > 0) fail(`桌面宽度下横向溢出 ${view.overflow}px（代码块撑破了页面）`)
    })

    await visualCase('痛点对照板（中文）：规则名保持英文原文，代码注释中文化', { lang: 'zh-CN', query: '?lang=zh' }, (view, fail) => {
      if (view.painCodes.length !== 4) fail(`中文下痛点代码对照 ${view.painCodes.length} 组，期望 4`)
      const noRule = view.painCodes.filter((p) => !p.ruleText)
      if (noRule.length) fail('中文下有些对照组没标 lint 规则名')
      const notZhComment = view.painCodes.filter((p) => !/[\u4e00-\u9fa5]/.test(p.badText.split('\n')[0]))
      if (notZhComment.length) fail(`有 ${notZhComment.length} 组左侧首行注释不是中文：${notZhComment.map((p) => p.badText.split('\n')[0].slice(0, 30)).join(' | ')}`)
      // 规则名与关键字不翻译：fetch / localStorage 这类标识符必须保持原文。
      if (!view.painCodes.some((p) => /fetch/.test(p.badText))) fail('中文下 fetch 违规写法被翻译或丢失')
      if (!view.painCodes.some((p) => p.ruleText === 'browser-storage')) fail('中文下规则名被翻译成中文')
    })


    await visualCase('新增三个可视化区块：选型矩阵 9 行、流程 4 步、命令卡 3 张带复制按钮', {}, (view, fail) => {
      if (view.matrixRows !== 9) fail(`选型矩阵 ${view.matrixRows} 行，期望 9`)
      if (view.matrixIcons !== 9) fail(`选型矩阵图标 ${view.matrixIcons} 个，期望每个场景一份`)
      if (view.flowSteps !== 4) fail(`流程步骤 ${view.flowSteps} 步，期望 4`)
      if (view.cmdCards !== 3) fail(`命令速查卡 ${view.cmdCards} 张，期望 3`)
      if (view.copyButtons !== 16) fail(`复制按钮 ${view.copyButtons} 个，期望 16（安装提示词 1 + 3 张命令卡 + 8 条指令 + 4 步工作流）`)
      // 流程 4 + 命令卡 3 + 指令 7 + 工作流 4 都能作为复制目标。
      if (view.copyCodes !== 19) fail(`可复制命令 ${view.copyCodes} 条，期望 19（4 流程 + 3 命令卡 + 8 指令 + 4 工作流）`)
      if (view.sectionIcons < 8) fail(`分区图标 ${view.sectionIcons} 个，期望 ≥ 8（新区块各带一个）`)
      if (!view.bodyVisible) fail('页面正文没有渲染出来')
    })

    // 首屏安装提示词：用户在 README 里最看重的那一段，官网首页也要一模一样地给出来，
    // 并且双击复制就能把他的 Claude 变成「自己会装 skill 的安装员」。
    await visualCase('首屏安装提示词：区块在 hero 与指标之间、文案含安装步骤、有且仅有一个复制按钮', { lang: 'en-US', query: '?lang=en' }, (view, fail) => {
      if (!view.installAi) fail('首屏缺少 .install-ai 安装提示词区块')
      if (!/installs itself|\.install\.ai/.test(view.installTitle + '|' + view.installKicker)) {
        fail(`安装区块标题不对："${view.installTitle}" / "${view.installKicker}"`)
      }
      const prompt = view.installPre || ''
      if (prompt.length < 300) fail(`安装提示词只有 ${prompt.length} 字符，期望 ≥ 300`)
      for (const must of [
        'https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills',
        'cp -R',
        'skills/xiaohongshu-minitool',
        'regress.mjs --fast',
        'SKILL.md',
        'v18'
      ]) {
        if (!prompt.includes(must)) fail(`安装提示词缺少「${must}」`)
      }
      if (view.installCopyBtn !== 1) fail(`安装区块复制按钮 ${view.installCopyBtn} 个，期望 1`)
    })

    // 首屏信息层：访客第一眼必须看懂「这是什么产品 + 它解决什么问题」，不能只有一句口号。
    await visualCase('首屏信息层（英文）：一句话定义 + 恰好 4 条具体问题 + CTA 指向对策分区', { lang: 'en-US', query: '?lang=en' }, (view, fail) => {
      const def = view.heroDef || ''
      if (def.length < 80) fail(`首屏定义句只有 ${def.length} 字符，期望 ≥ 80（要讲清是什么产品）`)
      if (!/MiniTool/.test(def) || !/WebView|sandbox/i.test(def)) fail(`定义句没讲清是沙箱 WebView 里的小工具="${def.slice(0, 80)}"`)
      if (!/not a WeChat Mini Program/.test(def)) fail('定义句没有说明「不是微信小程序」')
      if (view.heroProblems.length !== 4) fail(`首屏问题 ${view.heroProblems.length} 条，期望 4`)
      const joined = view.heroProblems.join(' ')
      for (const must of ['ES2017', 'Chrome 61', 'fetch', 'window.xhs', 'index.html', '10 MiB', 'official docs']) {
        if (!joined.includes(must)) fail(`四条问题里缺少「${must}」`)
      }
      const tooShort = view.heroProblems.filter((p) => p.length < 30)
      if (tooShort.length) fail(`有 ${tooShort.length} 条问题短到读不懂："${tooShort[0]}"`)
      if (!view.heroProblemsLabel.trim()) fail('问题列表没有小标题')
      if (!view.heroProblemsHref || view.heroProblemsHref !== '#pains') fail(`问题列表 CTA 没有指向 #pains（href=${view.heroProblemsHref}）`)
      if (!view.painsIdTarget) fail('页面上没有 id="pains" 的对策分区，CTA 会跳到空处')
      // DOM 顺序：h1 → 定义 → 4 条问题 → 按钮，且都在对策分区之前。
      const [h1, defTop, probs, actions] = view.heroQuote
      if (!(h1 > 0 && defTop > h1 && probs > defTop && actions > probs)) {
        fail(`首屏顺序不对 h1=${h1} def=${defTop} problems=${probs} actions=${actions}`)
      }
      if (!(h1 > 0 && probs < view.painsTop)) fail(`首屏问题列表必须在对策分区之前（${probs} vs ${view.painsTop}）`)
    })

    await visualCase('首屏信息层（中文）：定义与四条问题全部中文，命令/标识符保持原文', { lang: 'zh-CN', query: '?lang=zh' }, (view, fail) => {
      const def = view.heroDef || ''
      if (def.length < 40) fail(`中文定义句只有 ${def.length} 字符，期望 ≥ 40`)
      if (!/[\u4e00-\u9fa5]/.test(def)) fail('中文定义句里没有中文')
      if (!/沙箱|WebView/i.test(def)) fail('中文定义句没讲清沙箱 WebView')
      if (!/不是微信小程序/.test(def)) fail('中文定义句没有说明「不是微信小程序」')
      if (view.heroProblems.length !== 4) fail(`中文首屏问题 ${view.heroProblems.length} 条，期望 4`)
      const joined = view.heroProblems.join(' ')
      for (const must of ['Chrome 61', 'window.xhs', 'index.html', '10 MiB', '官方文档']) {
        if (!joined.includes(must)) fail(`中文四条问题里缺少「${must}」`)
      }
      const notChinese = view.heroProblems.filter((p) => !/[\u4e00-\u9fa5]/.test(p))
      if (notChinese.length) fail(`有 ${notChinese.length} 条问题没有翻译："${notChinese[0]}"`)
      if (!/[\u4e00-\u9fa5]/.test(view.heroProblemsLabel)) fail('中文问题小标题没有中文')
      if (!/[\u4e00-\u9fa5]/.test(view.heroProblemsCta)) fail('中文 CTA 没有中文')
      if (view.heroProblemsHref !== '#pains') fail('中文 CTA 没有指向 #pains')
    })

    // 中文侧同一区块：标题与提示词都要是中文，但命令本身保持英文原文（复制出去要能直接跑）。
    await visualCase('首屏安装提示词（中文）：标题与正文中文化、命令保持英文原文', { lang: 'zh-CN', query: '?lang=zh' }, (view, fail) => {
      if (!view.installAi) fail('中文首屏缺少 .install-ai 安装提示词区块')
      if (!/[\u4e00-\u9fa5]/.test(view.installTitle)) fail(`中文安装标题没有中文="${view.installTitle}"`)
      const prompt = view.installPre || ''
      if (prompt.length < 300) fail(`中文安装提示词只有 ${prompt.length} 字符，期望 ≥ 300`)
      for (const must of [
        'https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills',
        'cp -R',
        'skills/xiaohongshu-minitool',
        'regress.mjs --fast',
        'SKILL.md',
        'v18'
      ]) {
        if (!prompt.includes(must)) fail(`中文安装提示词缺少「${must}」`)
      }
      if (!/[\u4e00-\u9fa5]/.test(prompt)) fail('中文安装提示词没有中文说明，只有命令')
    })

    // 切到中文：三个新区块的标题与文案必须跟着切换（不是把英文照搬）。
    await visualCase('切换中文后新区块文案同步切换', { lang: 'zh-CN', query: '?lang=zh' }, (view, fail) => {
      if (view.matrixRows !== 9 || view.flowSteps !== 4 || view.cmdCards !== 3) fail('中文下新区块数量不对')
      if (!/[\u4e00-\u9fa5]/.test(view.matrixGoal)) fail(`矩阵首列没有中文="${view.matrixGoal}"`)
      if (!/[\u4e00-\u9fa5]/.test(view.flowTitle)) fail(`流程首步没有中文="${view.flowTitle}"`)
      if (!/安装 Skill|安装/.test(view.cmdTitle)) fail(`命令卡首张中文标题="${view.cmdTitle}"`)
      if (!/复制/.test(view.copyLabel)) fail(`复制按钮中文="${view.copyLabel}"`)
      // 中文下英文不该残留成主文案（技术栈名如 Canvas / Vite 允许保留）。
      if (/^Install the skill$/.test(view.cmdTitle)) fail('命令卡标题仍显示英文原文')
    })

    await visualCase('定位叙事区块渲染：痛点 4 条带图标、给谁用 2 张卡、hero 标题是定位而非旧口号', { lang: 'en-US', query: '?lang=en' }, (view, fail) => {
      if (view.painRows !== 4) fail(`痛点 ${view.painRows} 条，期望 4`)
      if (view.painIcons !== 4) fail(`痛点图标 ${view.painIcons} 个，期望每条一个`)
      if (view.painHead.length !== 2) fail(`痛点表头 ${view.painHead.length} 列，期望问题/对策两列`)
      if (!view.painFirst[0] || !view.painFirst[1]) fail('首个痛点缺少问题或对策文本')
      if (view.audCards !== 2) fail(`给谁用 ${view.audCards} 张卡，期望 2`)
      if (!/scaffolding|starter kit|MiniTool/i.test(view.heroTitle + view.heroKicker)) {
        fail(`hero 标题没有定位表述="${view.heroKicker} / ${view.heroTitle}"`)
      }
      // 分区图标随页面增长（原 6 个 → 现在 11 个分区）。
      if (view.sectionIcons < 10) fail(`分区图标 ${view.sectionIcons} 个，期望 ≥ 10`)
      if (view.overflow > 0) fail(`桌面宽度下横向溢出 ${view.overflow}px`)
    })

    await visualCase('切换中文后定位区块文案同步切换', { lang: 'zh-CN', query: '?lang=zh' }, (view, fail) => {
      if (!/脚手架/.test(view.heroTitle + view.heroKicker)) fail(`中文 hero 没有「脚手架」="${view.heroKicker} / ${view.heroTitle}"`)
      if (view.painRows !== 4 || view.audCards !== 2) fail('中文下定位区块数量不对')
      if (!/[\u4e00-\u9fa5]/.test(view.painHead.join(''))) fail(`痛点表头没有中文="${view.painHead.join('|')}"`)
      if (!/[\u4e00-\u9fa5]/.test(view.painFirst[0])) fail(`首个痛点问题没有中文="${view.painFirst[0]}"`)
      if (!/[\u4e00-\u9fa5]/.test(view.painFirst[1])) fail(`首个痛点对策没有中文="${view.painFirst[1]}"`)
      if (!/Agent/.test(view.audFirst) && !/[\u4e00-\u9fa5]/.test(view.audFirst)) fail(`首个使用者卡标题="${view.audFirst}"`)
    })

    await visualCase('指令面板渲染：8 条指令、每条都有位置/前置条件/预期结果与复制按钮', { lang: 'en-US', query: '?lang=en' }, (view, fail) => {
      if (view.recipeCards !== 8) fail(`指令 ${view.recipeCards} 条，期望 8`)
      if (view.recipeCopies !== 8) fail(`复制按钮 ${view.recipeCopies} 个，期望每条一个`)
      if (view.recipeCodes !== 8) fail(`可复制原文 ${view.recipeCodes} 条，期望每条一段`)
      if (view.recipeWhere.length !== 8) fail(`执行位置标签 ${view.recipeWhere.length} 个，期望每条一个`)
      if (!view.recipeWhere.includes('Terminal') || !view.recipeWhere.includes('Agent prompt')) {
        fail(`位置标签缺少终端或 Agent：${view.recipeWhere.join('|')}`)
      }
      // Needs / You should see 各 8 个（两条 dt 一条指令）。
      if (view.recipeNeeds.length !== 16) fail(`元信息标签 ${view.recipeNeeds.length} 个，期望 16（每条 2 个）`)
      if (!/npx skills add/.test(view.recipeFirstCode)) fail(`首条指令不是安装命令="${view.recipeFirstCode.slice(0, 40)}"`)
      if (view.recipeLead.trim().length < 40) fail(`面板缺少引导说明="${view.recipeLead}"`)
      if (view.copyCodes !== 19) fail(`可复制块 ${view.copyCodes} 条，期望 19（4 流程 + 3 命令卡 + 8 指令 + 4 工作流）`)
      if (view.overflow > 0) fail(`桌面宽度下横向溢出 ${view.overflow}px`)
    })

    await visualCase('Agent 工作流渲染：6 步、每步标注读的文件与产出、4 步带可复制命令', { lang: 'en-US', query: '?lang=en' }, (view, fail) => {
      if (view.wfSteps !== 6) fail(`工作流 ${view.wfSteps} 步，期望 6`)
      if (view.wfFiles < 8) fail(`引用文件数 ${view.wfFiles}，期望 ≥ 8`)
      if (view.wfRunCodes !== 4) fail(`可复制命令 ${view.wfRunCodes} 条，期望 4`)
      if (view.wfCopyBtns !== 4) fail(`命令复制按钮 ${view.wfCopyBtns} 个，期望每步一个`)
      if (view.wfLabels.length !== 16) fail(`元信息标签 ${view.wfLabels.length} 个，期望 16（6 步 × 读/产出 + 4 步加跑）`)
      if (!/references\//.test(view.wfFirstRead)) fail(`首步读的文件不是 references/ 下的="${view.wfFirstRead}"`)
      if (!/[A-Za-z]/.test(view.wfFirstTitle)) fail('首步标题缺失')
      if (view.overflow > 0) fail(`桌面宽度下横向溢出 ${view.overflow}px`)
    })

    await visualCase('切换中文后工作流说明同步切换', { lang: 'zh-CN', query: '?lang=zh' }, (view, fail) => {
      if (view.wfSteps !== 6) fail(`中文下工作流 ${view.wfSteps} 步，期望 6`)
      if (!/读|跑|产出/.test(view.wfLabels.join('')) ) fail(`中文标签缺失：${view.wfLabels.join('|')}`)
      if (!/[\u4e00-\u9fa5]/.test(view.wfFirstTitle)) fail(`中文下首步标题没有翻译="${view.wfFirstTitle}"`)
      // 文件名不翻译。
      if (!/references\//.test(view.wfFirstRead)) fail('中文下文件名被翻译了')
    })

    // 逐条点一遍复制按钮：每一条都必须给出可见反馈（成功或降级选中），不能点了没反应。
    {
      const pageSid = await openPage({ lang: 'en-US', query: '?lang=en', wait: 900 })
      await send('Browser.grantPermissions',
        { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {})
      const count = await evaluate(send, pageSid, `document.querySelectorAll('.recipes .recipe .copy-btn').length`)
      const before = failures
      for (let i = 0; i < Number(count); i += 1) {
        await evaluate(send, pageSid, `(() => {
          const btns = document.querySelectorAll('.recipes .recipe .copy-btn')
          btns[${i}].scrollIntoView({ block: 'center' })
          btns[${i}].click()
          return true
        })()`)
        const settled = await waitFor(send, pageSid,
          `(() => {
            const b = document.querySelectorAll('.recipes .recipe .copy-btn')[${i}]
            return b && (b.className.includes('is-ok') || b.className.includes('is-select') || b.className.includes('is-fail'))
          })()`, 4000)
        if (!settled) {
          failures += 1
          console.log(`  ✗ 逐条复制：第 ${i + 1} 条点击后没有进入任何反馈状态`)
        }
        // 等提示自动收起，避免上一次的 toast 干扰下一次断言。
        await new Promise((r) => setTimeout(r, 1700))
      }
      if (failures === before) console.log(`  ✓ 逐条复制：${count} 条指令点击后都有可见反馈`)
    }

    await visualCase('切换中文后指令面板说明同步切换', { lang: 'zh-CN', query: '?lang=zh' }, (view, fail) => {
      if (view.recipeCards !== 8) fail(`中文下指令 ${view.recipeCards} 条，期望 8`)
      if (!view.recipeWhere.includes('终端') || !view.recipeWhere.includes('Agent 对话框')) {
        fail(`中文位置标签不对：${view.recipeWhere.join('|')}`)
      }
      if (!view.recipeNeeds.some((t) => /前置条件/.test(t))) fail('中文下缺少「前置条件」标签')
      if (!view.recipeNeeds.some((t) => /预期结果/.test(t))) fail('中文下缺少「预期结果」标签')
      if (!/[\u4e00-\u9fa5]/.test(view.recipeFirstTitle)) fail(`首条指令标题没有中文="${view.recipeFirstTitle}"`)
      if (!/[\u4e00-\u9fa5]/.test(view.recipeLead)) fail('中文下引导说明没有翻译')
      // 命令本身不翻译：安装命令必须仍是英文原文。
      if (!/npx skills add/.test(view.recipeFirstCode)) fail('中文下安装命令被翻译了')
    })

    await visualCase('入场动画生效：js-motion 挂载、滚过的元素带 .in、指标数字滚到终值', { slowReveal: true }, (view, fail) => {
      if (!view.motion) fail('html 上没有 js-motion 类（动效门控未开启）')
      if (view.revealCount < 10) fail(`data-reveal 元素只有 ${view.revealCount} 个，期望 ≥ 10`)
      if (view.inCount < Math.ceil(view.revealCount * 0.85)) {
        fail(`进入视口后只有 ${view.inCount}/${view.revealCount} 个元素加了 .in`)
      }
      if (view.heroOpacity !== 1) fail(`首屏入场元素 opacity=${view.heroOpacity}，期望 1`)
      if (view.statValues[0] !== '57') fail(`第一个指标显示 "${view.statValues[0]}"，期望滚到 57`)
      if (view.statValues[4] !== '30+') fail(`带后缀指标显示 "${view.statValues[4]}"，期望 30+`)
      if (!view.keyframes) fail('样式表里没有 @keyframes 规则')
    })

    await visualCase('375px 窄屏无横向溢出，内容完整', { width: 375 }, (view, fail) => {
      if (view.overflow > 0) fail(`横向溢出 ${view.overflow}px`)
      if (!view.bodyVisible) fail('窄屏下正文没渲染')
      if (view.gallery !== 10 || view.facts !== 4) fail('窄屏下新内容块缺失')
      if (view.matrixRows !== 9 || view.flowSteps !== 4 || view.cmdCards !== 3) fail('窄屏下新区块缺失')
      if (view.painRows !== 4 || view.audCards !== 2) fail('窄屏下定位区块缺失')
      if (view.recipeCards !== 8 || view.wfSteps !== 6) fail('窄屏下工作流或指令面板缺失')
    })

    // 更窄的 355px（小屏安卓的常见逻辑宽度）：比 375px 用例更严，同时看代码块在单列下不撑破页面。
    await visualCase('355px 窄屏无横向溢出：首屏截图、画廊、痛点代码块都收进单列', { width: 355 }, (view, fail) => {
      if (view.overflow > 0) fail(`横向溢出 ${view.overflow}px`)
      if (!view.bodyVisible) fail('355px 下正文没渲染')
      if (view.gallery !== 10 || view.galleryShots.length !== view.gallery) fail('355px 下画廊截图缺失')
      const blankGallery = view.galleryShots.filter((s) => !s.loaded)
      if (blankGallery.length) fail(`355px 下有 ${blankGallery.length} 张画廊截图没加载出来`)
      if (view.painCodes.length !== 4) fail(`355px 下痛点代码对照 ${view.painCodes.length} 组，期望 4`)
      // 单列堆叠时每组只剩一列，代码块自身横向滚动而不是把页面撑宽。
      const twoCol = view.painCodes.filter((p) => p.cols.split(' ').length !== 1)
      if (twoCol.length) fail(`355px 下有 ${twoCol.length} 组代码对照仍是两列（会挤爆窄屏）`)
      if (view.heroShots.length < 3) fail('355px 下首屏截图缺失')
      const blankHero = view.heroShots.filter((s) => !s.loaded)
      if (blankHero.length) fail(`355px 下有 ${blankHero.length} 张首屏截图没加载出来`)
    })


    await visualCase('减少动效：不挂 js-motion、入场元素直接可见、内容完整', { reduced: true }, (view, fail) => {
      if (view.motion) fail('prefers-reduced-motion 下仍然挂了 js-motion')
      if (view.heroOpacity !== 1) fail(`减少动效时首屏元素 opacity=${view.heroOpacity}，期望 1`)
      if (!view.bodyVisible) fail('减少动效时正文没渲染')
      if (view.gallery !== 10) fail('减少动效时画廊缺失')
      if (view.matrixRows !== 9 || view.flowSteps !== 4 || view.cmdCards !== 3) fail('减少动效时新区块缺失')
    })

    // ---- 一键复制：真点按钮看反馈 ----
    const copyProbe = `(() => {
      const btn = document.querySelector('.cmd-card .copy-btn')
      return {
        has: Boolean(btn),
        label: btn ? (btn.getAttribute('aria-label') || '') : null,
        labelText: btn ? btn.querySelector('.copy-text').textContent.trim() : null
      }
    })()`

    const copyAfter = `(() => {
      const btn = document.querySelector('.cmd-card .copy-btn')
      const toast = document.querySelector('.copy-toast')
      const sel = getSelection()
      return {
        btnClass: btn ? btn.className : null,
        toast: toast ? toast.textContent.trim() : null,
        toastStatus: toast ? toast.getAttribute('role') : null,
        btnLabel: btn ? (btn.getAttribute('aria-label') || '') : null,
        selected: sel ? sel.toString() : ''
      }
    })()`

    // 剪贴板可用（http://127.0.0.1 视为安全上下文）：点击后应有明确反馈——
    // 正常是「已复制」，环境不给权限时至少降级为「已选中」，绝不允许点了没反应。
    {
      const pageSid = await openPage({ wait: 900 })
      // 无头 Chrome 默认不授予剪贴板权限，writeText 会一直挂到超时降级。
      // 显式授权后才能真正走通「写入成功」这条路（失败也不影响页面行为，只是会降级）。
      await send(
        'Browser.grantPermissions',
        { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }
      ).catch(() => {})
      const before = await evaluate(send, pageSid, copyProbe)
      if (!before.has) {
        failures += 1
        console.log('  ✗ 一键复制（剪贴板可用）：命令卡里没有复制按钮')
      } else {
        await send('Emulation.setFocusEmulationEnabled', { enabled: true }, pageSid).catch(() => {})
        await evaluate(send, pageSid, `(() => {
          const btn = document.querySelector('.cmd-card .copy-btn')
          btn.scrollIntoView({ block: 'center' })
          return true
        })()`)
        await new Promise((r) => setTimeout(r, 250))
        await evaluate(send, pageSid, `(() => { document.querySelector('.cmd-card .copy-btn').click(); })()`)
        // 剪贴板被拒时最多要等 CLIPBOARD_TIMEOUT_MS（900ms）才降级，所以轮询到 3s，
        // 而不是固定等一个可能早于超时的时长。
        let after = { btnClass: 'copy-btn', toast: null, toastStatus: null }
        const deadline = Date.now() + 3000
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 150))
          after = await evaluate(send, pageSid, copyAfter)
          if (/is-(ok|select)/.test(after.btnClass || '')) break
        }
        const ok = /is-(ok|select)/.test(after.btnClass || '') && after.toast
        if (!ok) {
          failures += 1
          console.log(`  ✗ 一键复制（剪贴板可用）：按钮状态="${after.btnClass}"，提示="${after.toast}"（没有可见反馈）`)
        } else if (after.toastStatus !== 'status') {
          failures += 1
          console.log('  ✗ 一键复制（剪贴板可用）：提示缺少 role=status（读屏软件听不到）')
        } else if (/is-select/.test(after.btnClass)) {
          console.log(`  ✓ 一键复制（剪贴板可用）：环境未授权剪贴板，已降级为选中并提示「${after.toast}」`)
        } else {
          console.log(`  ✓ 一键复制（剪贴板可用）：按钮进入成功态，提示「${after.toast}」`)
        }
      }
    }

    // 首屏安装提示词的那一个复制按钮：真点一下，必须有可见反馈（已复制 / 已选中都算）。
    {
      const pageSid = await openPage({ wait: 900 })
      await send(
        'Browser.grantPermissions',
        { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }
      ).catch(() => {})
      const probe = `(() => {
        const wrap = document.querySelector('.install-ai .copy-wrap')
        const btn = wrap ? wrap.querySelector('.copy-btn') : null
        const toast = wrap ? wrap.querySelector('.copy-toast') : null
        return { has: Boolean(btn), cls: btn ? btn.className : null, toast: toast ? toast.textContent.trim() : null, role: toast ? toast.getAttribute('role') : null }
      })()`
      const before = await evaluate(send, pageSid, probe)
      const beforeFailures = failures
      const fail = (why) => {
        failures += 1
        console.log(`  ✗ 首屏安装提示词复制：${why}`)
      }
      if (!before.has) {
        fail('安装区块里没有复制按钮')
      } else {
        await send('Emulation.setFocusEmulationEnabled', { enabled: true }, pageSid).catch(() => {})
        await evaluate(send, pageSid, `(() => {
          const btn = document.querySelector('.install-ai .copy-btn')
          btn.scrollIntoView({ block: 'center' })
          return true
        })()`)
        await new Promise((r) => setTimeout(r, 250))
        await evaluate(send, pageSid, `(() => { document.querySelector('.install-ai .copy-btn').click(); })()`)
        let after = { cls: before.cls, toast: null }
        const deadline = Date.now() + 3000
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 150))
          after = await evaluate(send, pageSid, probe)
          if (/is-(ok|select)/.test(after.cls || '')) break
        }
        if (!/is-(ok|select)/.test(after.cls || '') || !after.toast) {
          fail(`按钮状态="${after.cls}"，提示="${after.toast}"（点了没有反馈）`)
        } else if (after.role !== 'status') {
          fail('提示缺少 role=status（读屏软件听不到）')
        }
        if (failures === beforeFailures) console.log(`  ✓ 首屏安装提示词复制：点击后进入反馈态（${after.toast}）`)
      }
    }

    // 剪贴板不可用：必须降级成选中同一段命令，并提示用户自己按 ⌘/Ctrl+C。
    {
      // 直接把 navigator.clipboard 抹掉再加载（openPage 的 noClipboard），不用 reload 绕一圈。
      const pageSid = await openPage({ wait: 0, noClipboard: true })
      await waitFor(send, pageSid, `Boolean(document.querySelector('.cmd-card .copy-btn'))`)
      const before = await evaluate(send, pageSid, copyProbe)
      const beforeFailures = failures
      const fail = (why) => {
        failures += 1
        console.log(`  ✗ 一键复制降级（剪贴板不可用）：${why}`)
      }
      if (!before.has) fail('命令卡里没有复制按钮')
      else {
        await evaluate(send, pageSid, `(() => {
          const btn = document.querySelector('.cmd-card .copy-btn')
          btn.scrollIntoView({ block: 'center' })
          return true
        })()`)
        await new Promise((r) => setTimeout(r, 250))
        await evaluate(send, pageSid, `(() => { document.querySelector('.cmd-card .copy-btn').click(); })()`)
        await new Promise((r) => setTimeout(r, 300))
        const after = await evaluate(send, pageSid, copyAfter)
        if (!/is-select/.test(after.btnClass || '')) fail(`点击后按钮状态="${after.btnClass}"，期望含 is-select`)
        if (!/⌘\/Ctrl\+C|^Selected|已选中/.test(after.toast || '')) fail(`降级提示="${after.toast}"，应告诉用户按 ⌘/Ctrl+C`)
        // 选中的文本必须正是那段命令，不是别的元素。
        if (!after.selected || !after.selected.startsWith('cp -R')) {
          fail('没有选中对应命令文本：' + JSON.stringify(after.selected))
        }
        if (failures === beforeFailures) console.log(`  ✓ 一键复制降级（剪贴板不可用）：选中命令并提示「${after.toast}」`)
      }
    }

    // IntersectionObserver 不存在（老浏览器 / 受限环境）：入场元素必须直接显示，不能停在隐藏态。
    {
      const pageSid = await openPage({ wait: 0 })
      // openPage 已经导航过；这里重新注册「删掉 IO」的脚本再 reload，确保首屏执行时它就不存在。
      await send(
        'Page.addScriptToEvaluateOnNewDocument',
        { source: `delete window.IntersectionObserver;` },
        pageSid
      )
      await send('Page.reload', {}, pageSid)
      await waitFor(send, pageSid, `Boolean(document.querySelector('main#top'))`)
      await new Promise((r) => setTimeout(r, 900))
      const view = await evaluate(send, pageSid, visualProbe)
      const before = failures
      const fail = (why) => {
        failures += 1
        console.log(`  ✗ 无 IntersectionObserver 时退化显示：${why}`)
      }
      if (!view.motion) fail('js-motion 没挂上（门控本身不应依赖 IO）')
      // 过渡还在收尾时 opacity 可能是 0.9999…，按容差判断而不是严格 === 1。
      if (!(view.heroOpacity >= 0.99)) fail(`首屏元素 opacity=${view.heroOpacity}，期望 1（应直接显示）`)
      if (view.inCount !== view.revealCount) fail(`只有 ${view.inCount}/${view.revealCount} 个元素显示`)
      if (!view.bodyVisible) fail('正文没渲染')
      if (failures === before) console.log('  ✓ 无 IntersectionObserver 时退化显示')
    }
  } finally {
    try {
      ws.close()
    } catch {
      /* ignore */
    }
    try {
      chrome.child.kill('SIGKILL')
      await once(chrome.child, 'exit').catch(() => {})
    } catch {
      /* ignore */
    }
    // Chrome 被杀后还会异步写 profile（CI 上是 ENOTEMPTY）；清理失败不影响验收结论。
    await new Promise((r) => setTimeout(r, 200))
    try {
      rmSync(chrome.profile, { recursive: true, force: true })
    } catch {
      console.log('  ⚠ 临时 profile 未清干净（不影响结论）：' + chrome.profile)
    }
    server.close()
  }

  // 用例计数：CI 注释与 README 标注的数字由 scripts/check-site.mjs 与这里保持一致。
  const ranTotal = tests.length + starCases + visualCases
  console.log(`  用例统计：语言 ${tests.length} / star ${starCases} / visual ${visualCases}（合计 ${ranTotal}）`)
  // CASE_TOTAL 是写进 ci.yml 注释与 check-site 断言里的总数；运行时再校一次，
  // 新增用例忘了改常量会直接在这里判失败，而不是让注释悄悄漂移。
  if (ranTotal !== CASE_TOTAL) {
    failures += 1
    console.log(`  ✗ 用例总数 ${ranTotal} 与 CASE_TOTAL=${CASE_TOTAL} 不一致（新增/删除用例后要同步常量、ci.yml 注释与 README）`)
  }
  console.log(failures ? `✗ ${failures} 项失败` : '✓ 浏览器验收全部通过')
  process.exit(failures ? 1 : 0)
}

main().catch((error) => {
  console.error('✗ 浏览器验收异常：' + error.message)
  process.exit(1)
})
