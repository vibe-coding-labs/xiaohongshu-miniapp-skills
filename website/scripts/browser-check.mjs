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
  '.json': 'application/json'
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
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text)
  return res.result.value
}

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
  const { ws, send } = await connect(chrome.port)

  try {
    for (const t of tests) {
      const target = await send('Target.createTarget', { url: 'about:blank' })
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
      await new Promise((r) => setTimeout(r, 500))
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
        // 公共 CI runner 共享出口 IP，匿名 GitHub REST 限额可能已经耗尽，
        // 这种失败与被测代码无关，CI 上只告警不判失败。
        optional: Boolean(process.env.CI)
      }
    ]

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
        await new Promise((r) => setTimeout(r, 900))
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
      const fail = (why) => {
        if (c.optional) {
          console.log(`  ⚠ ${c.name}：${why}（CI 公共出口可能被限流，不计失败）`)
          return
        }
        failures += 1
        console.log(`  ✗ ${c.name}：${why}`)
      }
      if (!view.has) fail('右上角缺少 star 徽标元素（.star-count）')
      if (c.expectText !== null) {
        if (view.text !== c.expectText) fail(`star 文本="${view.text}"，期望 "${c.expectText}"`)
      } else if (!/^\d+(\.\d+)?[km]?$/.test(view.text || '')) {
        fail('联网成功后 star 文本不是数字：' + view.text)
      }
      if (view.hidden !== c.expectHidden) fail(`aria-hidden=${view.hidden}，期望 ${c.expectHidden}`)
      if (view.leakedError && c.blocked) fail('请求失败的原因泄漏到了页面正文')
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
        thumbs: document.querySelectorAll('.gallery .card svg.thumb').length,
        facts: document.querySelectorAll('.facts .fact').length,
        sandbox: Boolean(document.querySelector('.sandbox .sandbox-screen')),
        sectionIcons: document.querySelectorAll('.section-title .section-icon svg').length,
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

    async function openPage({ lang = 'en-US', query = '', reduced = false, width = 0, wait = 700 } = {}) {
      const target = await send('Target.createTarget', { url: 'about:blank' })
      const attached = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
      const pageSid = attached.sessionId
      await send('Page.enable', {}, pageSid)
      await send('Runtime.enable', {}, pageSid)
      if (width) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 }, pageSid)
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
      await send('Page.navigate', { url: origin + BASE + query }, pageSid)
      await new Promise((r) => setTimeout(r, wait))
      return pageSid
    }

    const visualCase = async (name, opts, assert) => {
      const pageSid = await openPage(opts)
      // 滚动到中部，让指标卡/画廊进入视口，触发入场与数字滚动。
      await evaluate(send, pageSid, `(() => { window.scrollTo(0, document.body.scrollHeight * 0.45); })()`)
      await new Promise((r) => setTimeout(r, 1400))
      await evaluate(send, pageSid, `(() => { window.scrollTo(0, 0); })()`)
      await new Promise((r) => setTimeout(r, 300))
      const view = await evaluate(send, pageSid, visualProbe)
      const before = failures
      const fail = (why) => {
        failures += 1
        console.log(`  ✗ ${name}：${why}`)
      }
      assert(view, fail)
      if (failures === before) console.log(`  ✓ ${name}`)
      return view
    }

    await visualCase('新内容块全部渲染（画廊 10 张缩略图、信息条 4 项、沙箱示意图、6 个分区图标）', {}, (view, fail) => {
      if (view.gallery !== 10) fail(`画廊卡片 ${view.gallery} 张，期望 10`)
      if (view.thumbs !== 10) fail(`缩略图 ${view.thumbs} 张，期望 10`)
      if (view.facts !== 4) fail(`信息条 ${view.facts} 项，期望 4`)
      if (!view.sandbox) fail('缺少沙箱示意图')
      if (view.sectionIcons < 5) fail(`分区图标 ${view.sectionIcons} 个，期望 ≥ 5`)
      if (!view.bodyVisible) fail('页面正文没有渲染出来')
    })

    await visualCase('入场动画生效：js-motion 挂载、滚过的元素带 .in、指标数字滚到终值', {}, (view, fail) => {
      if (!view.motion) fail('html 上没有 js-motion 类（动效门控未开启）')
      if (view.revealCount < 10) fail(`data-reveal 元素只有 ${view.revealCount} 个，期望 ≥ 10`)
      if (view.inCount < 8) fail(`进入视口后只有 ${view.inCount}/${view.revealCount} 个元素加了 .in`)
      if (view.heroOpacity !== 1) fail(`首屏入场元素 opacity=${view.heroOpacity}，期望 1`)
      if (view.statValues[0] !== '52') fail(`第一个指标显示 "${view.statValues[0]}"，期望滚到 52`)
      if (view.statValues[4] !== '30+') fail(`带后缀指标显示 "${view.statValues[4]}"，期望 30+`)
      if (!view.keyframes) fail('样式表里没有 @keyframes 规则')
    })

    await visualCase('375px 窄屏无横向溢出，内容完整', { width: 375 }, (view, fail) => {
      if (view.overflow > 0) fail(`横向溢出 ${view.overflow}px`)
      if (!view.bodyVisible) fail('窄屏下正文没渲染')
      if (view.gallery !== 10 || view.facts !== 4) fail('窄屏下新内容块缺失')
    })

    await visualCase('减少动效：不挂 js-motion、入场元素直接可见、内容完整', { reduced: true }, (view, fail) => {
      if (view.motion) fail('prefers-reduced-motion 下仍然挂了 js-motion')
      if (view.heroOpacity !== 1) fail(`减少动效时首屏元素 opacity=${view.heroOpacity}，期望 1`)
      if (!view.bodyVisible) fail('减少动效时正文没渲染')
      if (view.gallery !== 10) fail('减少动效时画廊缺失')
    })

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
      await new Promise((r) => setTimeout(r, 900))
      const view = await evaluate(send, pageSid, visualProbe)
      const before = failures
      const fail = (why) => {
        failures += 1
        console.log(`  ✗ 无 IntersectionObserver 时退化显示：${why}`)
      }
      if (!view.motion) fail('js-motion 没挂上（门控本身不应依赖 IO）')
      if (view.heroOpacity !== 1) fail(`首屏元素 opacity=${view.heroOpacity}，期望 1（应直接显示）`)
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

  console.log(failures ? `✗ ${failures} 项失败` : '✓ 浏览器验收全部通过')
  process.exit(failures ? 1 : 0)
}

main().catch((error) => {
  console.error('✗ 浏览器验收异常：' + error.message)
  process.exit(1)
})
