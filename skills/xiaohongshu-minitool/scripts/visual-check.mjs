#!/usr/bin/env node
// 视觉/运行时自检：用无头 Chrome 真浏览器加载每个模板与 demo，抓控制台错误与未捕获异常。
//
// 用法：
//   node scripts/visual-check.mjs                 # 全部条目；没有 Chrome 时自动跳过（退出码 0）
//   node scripts/visual-check.mjs --only pomodoro,webgl-lite
//   node scripts/visual-check.mjs --shots         # 同时把截图存到 .visual-shots/
//   node scripts/visual-check.mjs --json          # 机器可读结果
//   node scripts/visual-check.mjs --require       # 没有 Chrome 视为失败（CI 用）
//
// 原理：脚本自己起一个 127.0.0.1 dev-server（带 Mock），再用 Chrome DevTools Protocol
// （本机 Node 22 自带 WebSocket，不依赖 puppeteer）打开每个条目页面，监听
// Runtime.exceptionThrown / Runtime.consoleAPICalled / Log.entryAdded，
// 等页面 load + 2 帧后收集错误。零外网、不碰真实用户数据。
//
// 退出码：0 全部通过（或跳过）；1 有条目报错；2 用法错误。

import { spawn } from 'node:child_process'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { makeServer, listen, close, galleryEntries, HOST } from './dev-server.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = resolve(HERE, '..')
const TEMPLATES_DIR = join(SKILL_DIR, 'templates')
// 截图与临时 profile 都放在仓库内 .visual-check/（已 gitignore 覆盖不了就建在 tmpdir）
const TMP = join(tmpdir(), 'minitool-visual-check')

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  console.log('用法: node scripts/visual-check.mjs [--only a,b] [--shots] [--json] [--require]')
  process.exit(0)
}
const jsonMode = args.includes('--json')
const shots = args.includes('--shots')
const requireBrowser = args.includes('--require')
const onlyArg = args.find((a) => a.startsWith('--only=')) || (args.indexOf('--only') >= 0 ? '--only=' + args[args.indexOf('--only') + 1] : '')
const only = onlyArg ? onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean) : []

// ---------- 找浏览器 ----------
const CANDIDATES = [
  process.env.MINITOOL_CHROME,
  '/home/cc11001100/.cache/puppeteer/chrome/linux-141.0.7390.54/chrome-linux64/chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean)

async function findChrome() {
  // MINITOOL_CHROME=none 显式禁用（CI 里不想装浏览器时用），也让 skip 分支可被测试
  if (process.env.MINITOOL_CHROME === 'none') return null
  for (const p of CANDIDATES) if (existsSync(p)) return p
  // 兜底：$PATH 里找
  for (const bin of ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'chrome']) {
    const found = await new Promise((res) => {
      const c = spawn('sh', ['-c', 'command -v ' + bin], { stdio: ['ignore', 'pipe', 'ignore'] })
      let out = ''
      c.stdout.on('data', (d) => (out += d))
      c.on('close', () => res(out.trim() || null))
      c.on('error', () => res(null))
    })
    if (found) return found
  }
  return null
}

// ---------- 极简 CDP 客户端 ----------
function cdpConnect(wsUrl) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(wsUrl)
    let id = 0
    const pending = new Map()
    const listeners = new Map()
    ws.addEventListener('open', () => res({ ws, send, on, close: () => ws.close() }))
    ws.addEventListener('error', (e) => rej(new Error('WebSocket 连接失败：' + (e.message || 'unknown'))))
    ws.addEventListener('message', (ev) => {
      let msg
      try {
        msg = JSON.parse(ev.data)
      } catch {
        return
      }
      if (msg.id && pending.has(msg.id)) {
        const { resolve: r, reject: j } = pending.get(msg.id)
        pending.delete(msg.id)
        if (msg.error) j(new Error(msg.error.message || 'CDP 错误'))
        else r(msg.result)
      } else if (msg.method) {
        for (const fn of listeners.get(msg.method) || []) fn(msg.params, msg)
      }
    })
    ws.addEventListener('close', () => {
      for (const { reject: j } of pending.values()) j(new Error('CDP 连接已关闭'))
      pending.clear()
    })
    function send(method, params = {}, sessionId = null) {
      const n = ++id
      return new Promise((r, j) => {
        pending.set(n, { resolve: r, reject: j })
        const msg = { id: n, method, params }
        // CDP 的 sessionId 是消息 envelope 的顶层字段，不能塞进 params
        if (sessionId) msg.sessionId = sessionId
        ws.send(JSON.stringify(msg))
      })
    }
    function on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, [])
      listeners.get(method).push(fn)
    }
  })
}

function startChrome(bin) {
  return new Promise((res, rej) => {
    const profile = join(TMP, 'profile-' + Date.now())
    const child = spawn(bin, [
      '--headless=new',
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      // 无数显的 CI/远程机器上，用 SwiftShader 软件渲染拿到 WebGL1（模板会自己判可用性）
      '--enable-unsafe-swiftshader',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
      '--disable-component-update',
      '--disable-default-apps',
      '--disable-features=Translate,OptimizationHints,MediaRouter',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--window-size=390,844',
      'about:blank'
    ], { stdio: ['ignore', 'pipe', 'pipe'] })
    let err = ''
    const timer = setTimeout(() => rej(new Error('Chrome 30 秒内没有给出 DevTools 地址')), 30000)
    const onData = (buf) => {
      err += String(buf)
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(err)
      if (m) {
        clearTimeout(timer)
        res({ child, wsUrl: m[1], profile })
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('exit', (code) => {
      clearTimeout(timer)
      rej(new Error('Chrome 提前退出（code=' + code + '）：' + err.slice(-400)))
    })
  })
}

async function stopChrome(child, profile) {
  if (!child || child.exitCode !== null) return
  await new Promise((r) => {
    child.once('exit', r)
    child.kill('SIGTERM')
    setTimeout(() => {
      try { child.kill('SIGKILL') } catch {}
      r()
    }, 3000)
  })
  await rm(profile, { recursive: true, force: true }).catch(() => {})
}

// ---------- 页面检查 ----------
const IGNORABLE = [
  // Mock 面板和预览注入本身产生的噪声，不代表模板有问题
  /favicon/i,
  /Failed to load resource: the server responded with a status of 404.*favicon/i,
  /Autofocus processing was blocked/i,
  /net::ERR_CONNECTION_REFUSED.*(chrome|devtools)/i
]

function isIgnorable(text) {
  return IGNORABLE.some((re) => re.test(text))
}

async function checkPage(browser, url, label, viewport, shotPath) {
  const target = await browser.send('Target.createTarget', { url: 'about:blank' })
  const attached = await browser.send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
  const sessionId = attached.sessionId
  // 会话级 send：把 sessionId 塞进参数
  const ssend = (method, params = {}) => browser.send(method, params, sessionId)

  const errors = []
  const warnings = []
  let loaded = false
  // flatten 模式下事件 envelope 带 sessionId，只收本页面的事件
  const filtered = (method, fn) => browser.on(method, (p, env) => {
    if (!env || env.sessionId !== sessionId) return
    fn(p)
  })

  filtered('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails || {}
    const text = (d.exception && (d.exception.description || d.exception.value)) || d.text || '未捕获异常'
    errors.push(String(text).split('\n')[0])
  })
  filtered('Runtime.consoleAPICalled', (p) => {
    if (p.type !== 'error' && p.type !== 'assert') return
    const text = (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ')
    if (!isIgnorable(text)) errors.push('console.' + p.type + ': ' + text)
  })
  filtered('Log.entryAdded', (p) => {
    const e = p.entry || {}
    const text = (e.text || '') + ' ' + (e.url || '')
    if (e.level === 'error' && !isIgnorable(text)) errors.push('log: ' + (e.text || '') + (e.url ? ' @ ' + e.url.replace(/^.+?\/\/[^/]+/, '') : ''))
    if (e.level === 'warning') warnings.push(e.text)
  })

  await ssend('Runtime.enable')
  await ssend('Log.enable')
  await ssend('Page.enable')
  await ssend('Emulation.setDeviceMetricsOverride', { width: viewport.w, height: viewport.h, deviceScaleFactor: 1, mobile: true })
  await ssend('Page.navigate', { url })

  // 等 load：轮询 readyState，最多 8 秒
  const deadline = Date.now() + 8000
  while (Date.now() < deadline) {
    const st = await ssend('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }).catch(() => null)
    if (st && st.result && st.result.value === 'complete') { loaded = true; break }
    await sleep(150)
  }
  // 给 rAF/定时器两帧
  await ssend('Runtime.evaluate', { expression: 'new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(r)))', awaitPromise: true, returnByValue: true }).catch(() => {})
  await sleep(400)

  let shot = null
  if (shotPath) {
    const img = await ssend('Page.captureScreenshot', { format: 'png' }).catch(() => null)
    if (img && img.data) {
      await writeFile(shotPath, Buffer.from(img.data, 'base64'))
      shot = shotPath
    }
  }

  await ssend('Target.closeTarget', { targetId: target.targetId }).catch(() => {})
  return { label, loaded, errors, warnings, shot }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- 主流程 ----------
async function main() {
  const chrome = await findChrome()
  if (!chrome) {
    const msg = '未找到 Chrome/Chromium（可设 MINITOOL_CHROME 指定路径）；visual-check 跳过'
    console.log(requireBrowser ? '✗ ' + msg : '! ' + msg)
    process.exit(requireBrowser ? 1 : 0)
  }

  let entries
  try {
    entries = await galleryEntries()
  } catch (error) {
    console.error('读取模板清单失败：' + error.message)
    process.exit(1)
  }
  if (only.length) entries = entries.filter((e) => only.includes(e.name))

  const server = await makeServer({ clientVersion: 'current', noMiniTool: false, fail: [], failCode: {}, latencyMs: 0, panel: true, gallery: true }, resolve(TEMPLATES_DIR))
  const addr = await listen(server, 0)
  const base = `http://${HOST}:${addr.port}`

  await mkdir(TMP, { recursive: true })
  let chromeProc = null
  const results = []
  let fatal = null

  try {
    const launched = await startChrome(chrome)
    chromeProc = launched.child
    const browser = await cdpConnect(launched.wsUrl)

    if (shots) await mkdir(join(SKILL_DIR, '.visual-shots'), { recursive: true })

    for (const e of entries) {
      if (!e.ready) {
        results.push({ label: e.name, loaded: false, errors: [], warnings: [], skipped: e.note })
        continue
      }
      const url = `${base}/preview/${encodeURIComponent(e.name)}/`
      const shotPath = shots ? join(SKILL_DIR, '.visual-shots', e.name + '.png') : null
      const viewport = e.group === 'demo' ? { w: 390, h: 844 } : { w: 390, h: 844 }
      const r = await checkPage(browser, url, e.name, viewport, shotPath)
      results.push(r)
    }

    await browser.close()
  } catch (error) {
    fatal = error
  } finally {
    await stopChrome(chromeProc, TMP)
    await close(server)
    await rm(TMP, { recursive: true, force: true }).catch(() => {})
  }

  if (fatal) {
    console.error('visual-check 无法运行：' + fatal.message)
    process.exit(1)
  }

  const failed = results.filter((r) => !r.skipped && (!r.loaded || r.errors.length))
  if (jsonMode) {
    console.log(JSON.stringify({ ok: failed.length === 0, results }, null, 2))
  } else {
    console.log('模板视觉/运行时自检（无头 Chrome）\n')
    for (const r of results) {
      if (r.skipped) {
        console.log(`  ! ${r.label}  跳过：${r.skipped}`)
        continue
      }
      const mark = r.loaded && !r.errors.length ? '✓' : '✗'
      console.log(`  ${mark} ${r.label}${r.loaded ? '' : '  （页面未加载完成）'}${r.errors.length ? `  错误 ${r.errors.length} 条` : ''}${r.shot ? '  → ' + r.shot.replace(SKILL_DIR + '/', '') : ''}`)
      for (const err of r.errors.slice(0, 5)) console.log('      ! ' + err)
    }
    console.log('')
    if (failed.length) {
      console.error(`失败 ${failed.length} 个：${failed.map((r) => r.label).join(', ')}`)
      process.exit(1)
    }
    console.log(`全部 ${results.length - results.filter((r) => r.skipped).length} 个条目加载 0 控制台错误。`)
  }
  process.exit(failed.length ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
