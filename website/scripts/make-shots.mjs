#!/usr/bin/env node
// 官网截图生成器：把 templates/manifest.json 里的每个模板 / demo 在无头 Chrome 里真的跑起来，
// 按手机视口截一张 webp 存进 website/public/shots/，官网首屏与画廊直接引用这些真实产物。
//
// 为什么不用手绘 SVG 占位图：访客来这个页面最想知道「这东西做出来长什么样」，
// 一张假的灰条示意图回答不了。这里截出来的就是 Agent 跑 new-project.mjs 之后真正拿到的东西。
//
// 用法：
//   node website/scripts/make-shots.mjs                 # 全部条目（模板 + demo）
//   node website/scripts/make-shots.mjs --only=lucky-wheel,canvas-poster
//   node website/scripts/make-shots.mjs --check         # 只核对现有截图与清单是否一一对应（不渲染）
//   MINITOOL_CHROME=... 指定浏览器；MINITOOL_CHROME=none 时跳过（退出码 0，--require 时退出码 1）
//
// 约束：全程只连本地 127.0.0.1 dev-server（平台 Mock 随响应注入），不请求任何外网资源。

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeServer, listen, close, galleryEntries, HOST } from '../../skills/xiaohongshu-minitool/scripts/dev-server.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const SHOTS_DIR = join(ROOT, 'public', 'shots')
const MANIFEST = resolve(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'templates', 'manifest.json')

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  console.log('用法: node website/scripts/make-shots.mjs [--only=a,b] [--check] [--require]')
  process.exit(0)
}
const checkOnly = args.includes('--check')
const requireBrowser = args.includes('--require')
const onlyArg = args.find((a) => a.startsWith('--only='))
const only = onlyArg ? onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean) : []

/** 单张 webp 的上限：官网首屏 + 画廊一共 20 张，总预算控制在 1.2 MB 内。 */
const SHOT_MAX_BYTES = 45 * 1024
/** 截图视口：与线上画廊卡片一致，390×844 是最常见的小红书手机宽度。 */
const DEVICE = { width: 390, height: 844, mobile: true }

const CANDIDATES = [
  process.env.MINITOOL_CHROME,
  '/home/cc11001100/.cache/puppeteer/chrome/linux-141.0.7390.54/chrome-linux64/chrome',
  '/home/cc11001100/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean)

function findChrome() {
  if (process.env.MINITOOL_CHROME === 'none') return null
  for (const p of CANDIDATES) if (existsSync(p)) return p
  return null
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 极简 CDP 客户端：只够用（send + on），不引第三方依赖。 */
function cdpConnect(wsUrl) {
  return new Promise((done, fail) => {
    const ws = new WebSocket(wsUrl)
    let id = 0
    const pending = new Map()
    const listeners = new Map()
    ws.addEventListener('open', () =>
      done({
        send(method, params = {}, sessionId = null) {
          const n = ++id
          return new Promise((r, j) => {
            pending.set(n, { r, j })
            const msg = { id: n, method, params }
            if (sessionId) msg.sessionId = sessionId
            ws.send(JSON.stringify(msg))
          })
        },
        on(method, fn) {
          if (!listeners.has(method)) listeners.set(method, [])
          listeners.get(method).push(fn)
        },
        close: () => ws.close()
      })
    )
    ws.addEventListener('error', () => fail(new Error('CDP WebSocket 连接失败')))
    ws.addEventListener('message', (ev) => {
      let msg
      try {
        msg = JSON.parse(ev.data)
      } catch {
        return
      }
      if (msg.id && pending.has(msg.id)) {
        const { r, j } = pending.get(msg.id)
        pending.delete(msg.id)
        msg.error ? j(new Error(msg.error.message || 'CDP 错误')) : r(msg.result)
        return
      }
      if (msg.method) for (const fn of listeners.get(msg.method) || []) fn(msg.params, msg)
    })
  })
}

function startChrome(bin, profile) {
  return new Promise((done, fail) => {
    const child = spawn(
      bin,
      [
        '--headless=new',
        '--remote-debugging-port=0',
        '--user-data-dir=' + profile,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        // 远程机器没有 GPU 时用 SwiftShader 软件渲染，WebGL 模板才截得出画面
        '--enable-unsafe-swiftshader',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-sync',
        '--disable-component-update',
        '--disable-default-apps',
        '--disable-features=Translate,OptimizationHints,MediaRouter',
        `--window-size=${DEVICE.width},${DEVICE.height}`,
        'about:blank'
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    )
    let err = ''
    const timer = setTimeout(() => fail(new Error('Chrome 30 秒内没有给出 DevTools 地址')), 30000)
    child.stderr.on('data', (buf) => {
      err += String(buf)
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(err)
      if (m) {
        clearTimeout(timer)
        done({ child, wsUrl: m[1], profile })
      }
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      fail(new Error('Chrome 提前退出（code=' + code + '）：' + err.slice(-300)))
    })
  })
}

async function stopChrome(launched) {
  if (!launched) return
  if (launched.child && launched.child.exitCode === null) {
    await new Promise((r) => {
      launched.child.once('exit', r)
      launched.child.kill('SIGTERM')
      setTimeout(() => {
        try {
          launched.child.kill('SIGKILL')
        } catch {
          /* 已退出 */
        }
        r()
      }, 2500)
    })
  }
  await rm(launched.profile, { recursive: true, force: true }).catch(() => {})
}

/**
 * 内容高度：短页面不裁成大片空白，长页面按手机一屏截（卡片本身就是竖屏观感）。
 *
 * 关键坑：小红书模板普遍用 `flex + main{overflow-y:auto}` 布局——页面自身 scrollHeight 恒等于
 * 视口高，真正没画出来的内容藏在**内部滚动容器**里（例如 canvas-poster 的海报从顶部被裁掉）。
 * 所以这里找出「滚得最多的那个元素」，按需把设备视口拉高再截，而不是傻裁 844px。
 */
async function captureHeight(send) {
  const probe = `(() => {
    const vh = document.documentElement.clientHeight
    let extra = 0
    for (const el of document.querySelectorAll('body *')) {
      if (el.scrollHeight > el.clientHeight + 8) {
        const oy = getComputedStyle(el).overflowY
        if (oy === 'auto' || oy === 'scroll') extra = Math.max(extra, el.scrollHeight - el.clientHeight)
      }
    }
    const doc = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)
    // 真实内容底边：跳过「撑满整屏的外壳」（html/body/flex 主容器）和 fixed 元素，
    // 取剩下所有元素的最低边；否则 html/body 撑满整屏的模板会永远等于视口高，
    // 把手机一屏下方的纯色空白原样截进图片。
    let bottom = 0
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect()
      if (r.height <= 0 || r.width <= 0) continue
      if (r.height >= vh - 8) continue
      if (getComputedStyle(el).position === 'fixed') continue
      bottom = Math.max(bottom, r.bottom + window.scrollY)
    }
    return { extra, doc, vh, bottom: Math.round(bottom) }
  })()`
  const first = await send('Runtime.evaluate', { expression: probe, returnByValue: true }).catch(() => null)
  const seen = (first && first.result && first.result.value) || { extra: 0, doc: DEVICE.height, vh: DEVICE.height, bottom: 0 }
  const content = Math.max(seen.doc + seen.extra, seen.bottom)
  const wanted = Math.min(1400, Math.max(DEVICE.height, content))
  if (wanted > DEVICE.height + 24) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: DEVICE.width,
      height: wanted,
      deviceScaleFactor: 2,
      mobile: DEVICE.mobile
    })
    await send('Runtime.evaluate', {
      expression: 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))',
      awaitPromise: true,
      returnByValue: true
    }).catch(() => {})
    await sleep(250)
  }
  // 截图高度以真实内容底边为准：html/body 撑满整屏的模板里 doc 恒等于视口，
  // 用它裁就会把手机一屏下方的空白原样截下来。
  const second = await send('Runtime.evaluate', { expression: probe, returnByValue: true }).catch(() => null)
  const now = (second && second.result && second.result.value) || seen
  const real = now.bottom > 0 ? now.bottom : Math.max(now.doc + now.extra, 560)
  return { height: Math.round(Math.min(now.vh, Math.max(560, real + 16))), stretched: wanted }
}

/** 打开一个条目页面，等它真的画出东西，再截一张 webp。 */
async function shoot(browser, url, file) {
  const target = await browser.send('Target.createTarget', { url: 'about:blank' })
  const attached = await browser.send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
  const sid = attached.sessionId
  const send = (method, params = {}) => browser.send(method, params, sid)

  const errors = []
  browser.on('Runtime.exceptionThrown', (p, env) => {
    if (!env || env.sessionId !== sid) return
    const d = p.exceptionDetails || {}
    const text = (d.exception && (d.exception.description || d.exception.value)) || d.text || '未捕获异常'
    errors.push(String(text).split('\n')[0])
  })
  browser.on('Runtime.consoleAPICalled', (p, env) => {
    if (!env || env.sessionId !== sid) return
    if (p.type !== 'error') return
    const text = (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ')
    if (!/favicon/i.test(text)) errors.push('console.error: ' + text)
  })

  await send('Page.enable')
  await send('Runtime.enable')

  // 记录每一次真实请求的响应码：404 页面（dev-server 的「未找到」）截出来是一张白底图，
  // 不判失败就会把白图当成功写进仓库。只认 127.0.0.1 的请求，外域一律记一笔（红线：零外部网络）。
  const responses = []
  const external = []
  browser.on('Page.responseReceived', (p, env) => {
    if (!env || env.sessionId !== sid) return
    const r = p.response || {}
    let host = ''
    try {
      host = new URL(r.url).hostname
    } catch {
      host = ''
    }
    if (host && host !== '127.0.0.1' && host !== 'localhost' && host !== '[::1]') external.push(r.url)
    responses.push({ url: r.url, status: r.status })
  })

  await send('Page.bringToFront').catch(() => {})
  await send('Emulation.setDeviceMetricsOverride', {
    width: DEVICE.width,
    height: DEVICE.height,
    deviceScaleFactor: 2,
    mobile: DEVICE.mobile
  })
  await send('Page.navigate', { url })

  const deadline = Date.now() + 10000
  while (Date.now() < deadline) {
    const st = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }).catch(() => null)
    if (st && st.result && st.result.value === 'complete') break
    await sleep(150)
  }

  // 页面本身必须是 200 且不是 dev-server 的「未找到」兜底页，否则截出来就是一张白图。
  const pageResponse = responses.find((r) => r.url.startsWith(url.split('?')[0].replace(/\/$/, '')) && /\/preview\//.test(r.url))
  if (pageResponse && pageResponse.status !== 200) {
    await send('Target.closeTarget', { targetId: target.targetId }).catch(() => {})
    return { ok: false, why: `页面返回 ${pageResponse.status}（${url}）` }
  }
  const docText = await send('Runtime.evaluate', {
    expression: 'document.body ? document.body.innerText.slice(0, 200) : ""',
    returnByValue: true
  }).catch(() => null)
  const text = (docText && docText.result && docText.result.value) || ''
  if (/未找到：|Cannot GET|404 Not Found/.test(text)) {
    await send('Target.closeTarget', { targetId: target.targetId }).catch(() => {})
    return { ok: false, why: `页面是 404 兜底页（${text.trim().slice(0, 60)}）` }
  }
  // 两帧 + 一段时间：Canvas 绘制、动画首帧、平台 Mock 的异步回调都要落定
  await send('Runtime.evaluate', {
    expression: 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))',
    awaitPromise: true,
    returnByValue: true
  }).catch(() => {})
  await sleep(450)

  // 内部滚动容器里的内容要先撑开视口才画得出来，否则截到的是「只渲染了半屏」的画面。
  const { height: clipHeight } = await captureHeight(send)

  const shootArgs = {
    format: 'webp',
    quality: 82,
    clip: { x: 0, y: 0, width: DEVICE.width, height: clipHeight, scale: 1 },
    captureBeyondViewport: true
  }
  let img = await send('Page.captureScreenshot', shootArgs).catch((error) => ({ error }))
  let bytes = img && img.data ? Buffer.from(img.data, 'base64') : null
  // 首屏高度撑到 1400px 时个别模板会超 45 KB：先用更低的 quality 再压一次，压不下来才算失败。
  if (bytes && bytes.byteLength > SHOT_MAX_BYTES) {
    const retry = await send('Page.captureScreenshot', { ...shootArgs, quality: 62 }).catch((error) => ({ error }))
    if (retry && retry.data) {
      bytes = Buffer.from(retry.data, 'base64')
      img = retry
    }
  }
  await send('Target.closeTarget', { targetId: target.targetId }).catch(() => {})

  if (!bytes || !img || !img.data) return { ok: false, why: '截图失败：' + (img && img.error && img.error.message) }
  await writeFile(file, bytes)
  return { ok: true, bytes: bytes.byteLength, errors, clipHeight, external }
}

/** 不渲染，只核对现有截图：清单里的每一项都必须有一张能读出来的 webp。 */
async function checkShots() {
  const manifest = JSON.parse(await readFile(MANIFEST, 'utf8'))
  const wanted = [...manifest.templates, ...manifest.demos].map((t) => t.name)
  const problems = []
  for (const name of wanted) {
    const file = join(SHOTS_DIR, name + '.webp')
    if (!existsSync(file)) {
      problems.push(`缺截图：${name}.webp`)
      continue
    }
    const info = await stat(file)
    if (info.size > SHOT_MAX_BYTES) problems.push(`截图过大：${name}.webp ${Math.round(info.size / 1024)} KB > 45 KB`)
  }
  for (const problem of problems) console.log('  ✗ ' + problem)
  console.log(problems.length ? `✗ ${problems.length} 项不满足` : `✓ ${wanted.length} 张截图齐全且不超过 45 KB`)
  process.exit(problems.length ? 1 : 0)
}

async function main() {
  if (checkOnly) return checkShots()

  const chrome = findChrome()
  if (!chrome) {
    console.log('未找到 Chrome/Chromium（可设 MINITOOL_CHROME 指定路径）；截图生成跳过')
    process.exit(requireBrowser ? 1 : 0)
  }

  let entries = await galleryEntries()
  if (only.length) entries = entries.filter((e) => only.includes(e.name))
  const skipped = entries.filter((e) => !e.ready)
  entries = entries.filter((e) => e.ready)

  await mkdir(SHOTS_DIR, { recursive: true })

  // gallery: true 才启用 /preview/<name>/ 路由（dev-server 用它当「按条目服务文件」的开关）；
  // 我们只访问 preview，首页画廊不截，显式传 panel: false 免得 Mock 面板浮在截图上方。
  const opts = { clientVersion: 'current', noMiniTool: false, fail: [], failCode: {}, latencyMs: 0, panel: false, gallery: true }
  const server = await makeServer(opts, resolve(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'templates'))
  const addr = await listen(server, 0)
  const base = `http://${HOST}:${addr.port}`

  const profile = join(tmpdir(), 'minitool-shots-' + Date.now())
  let launched = null
  let browser = null
  const failures = []
  const rows = []

  try {
    launched = await startChrome(chrome, profile)
    browser = await cdpConnect(launched.wsUrl)

    for (const entry of entries) {
      const url = `${base}/preview/${encodeURIComponent(entry.name)}/`
      const file = join(SHOTS_DIR, entry.name + '.webp')
      const result = await shoot(browser, url, file)
      if (!result.ok) {
        failures.push(`${entry.name}：${result.why}`)
        continue
      }
      rows.push({ name: entry.name, kb: Math.round(result.bytes / 1024), height: result.clipHeight, errors: result.errors })
      if (result.bytes > SHOT_MAX_BYTES) failures.push(`${entry.name}：${rows.at(-1).kb} KB 超过 45 KB 上限`)
      if (result.errors.length) failures.push(`${entry.name}：控制台报错 ${result.errors[0]}`)
      if (result.external && result.external.length) failures.push(`${entry.name}：请求了外域 ${result.external[0]}`)
    }
  } finally {
    if (browser) browser.close()
    await stopChrome(launched)
    await close(server)
  }

  for (const row of rows) {
    console.log(`  ✓ ${row.name.padEnd(15)} ${String(row.kb).padStart(3)} KB  ${row.height}px`)
  }
  for (const entry of skipped) console.log(`  ! ${entry.name} 跳过：${entry.note}`)
  for (const failure of failures) console.log('  ✗ ' + failure)

  const total = rows.reduce((n, r) => n + r.kb, 0)
  console.log(failures.length ? `✗ ${failures.length} 项失败` : `✓ ${rows.length} 张截图生成完毕，合计 ${total} KB`)
  process.exit(failures.length ? 1 : 0)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error('截图生成失败：' + error.message)
    process.exit(1)
  })
}

export { SHOTS_DIR, DEVICE, SHOT_MAX_BYTES }
