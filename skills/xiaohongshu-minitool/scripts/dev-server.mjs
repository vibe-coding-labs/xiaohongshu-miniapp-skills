#!/usr/bin/env node
// 本地预览服务器：把产物目录当小工具容器跑起来，并注入 window.xhs / window.xhs.AI Mock。
//
// 用法：
//   node scripts/dev-server.mjs --dir ./dist                 # 默认 127.0.0.1:8787
//   node scripts/dev-server.mjs --dir ./dist --port 9000
//   node scripts/dev-server.mjs --dir ./dist --client-version 9.42.0   # 9.42 之前没有的 API 会消失
//   node scripts/dev-server.mjs --dir ./dist --client-version 9.55.0 --capsule
//   node scripts/dev-server.mjs --dir ./dist --fail saveImageToPhotosAlbum --fail share
//   node scripts/dev-server.mjs --dir ./dist --fail-code saveImageToPhotosAlbum=20001
//   node scripts/dev-server.mjs --dir ./dist --no-minitool      # 只有 launchOptions，没有 miniTool
//   node scripts/dev-server.mjs --dir ./dist --client-version none  # 完全不注入 window.xhs
//   node scripts/dev-server.mjs --dir ./dist --fail AI --ai-mode AI_QUOTA_EXCEEDED
//   node scripts/dev-server.mjs --dir ./dist --log-json ./calls.json   # 调用日志实时落盘
//   node scripts/dev-server.mjs --dir ./dist --choose-media-types image,image --choose-media-count 3
//   node scripts/dev-server.mjs --dir ./dist --invite-entry viaInvite=true,isNewUser=true --invite-daily-limit 2
//   node scripts/dev-server.mjs --dir ./dist --algorithms-ready body,pose --algorithms-busy body
//   node scripts/dev-server.mjs --selftest                  # 自检：起服务、抓页面、验证注入与隔离
//
// 调用日志：页面里的 Mock 把每次 window.xhs 调用记在 __MINITOOL_DEV_LOG__；
// 注入的采集脚本（calls-collector.js）每 1 秒把 __MINITOOL_DEV_EXPORT__() POST 回
// /__minitool_dev/calls，服务端整份落盘（--log-json 指定路径），所以
//   GET /__calls.json 读到的就是最近一次落盘的调用记录（api/args/outcome/errCode/at），
// 没开 --log-json 时日志只留在服务端内存里，进程退出即丢。
//
// 只监听 127.0.0.1（脚本拒绝 0.0.0.0 等对外地址），只用于本机预览。
// Mock 只存在于预览响应里，不会写进任何产物目录或 ZIP。

import { createServer } from 'node:http'
import { readFile, writeFile, mkdir, stat, readdir, access, rm } from 'node:fs/promises'
import { join, extname, resolve, normalize, sep, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const SKILL_DIR = resolve(HERE, '..')
const TEMPLATES_DIR = join(SKILL_DIR, 'templates')
const MOCK_PATH = join(HERE, 'lib', 'dev-mock.js')
const HOST = '127.0.0.1'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
}

// 逗号分隔列表参数："image,image" -> ["image","image"]
function splitList(text) {
  return String(text).split(',').map((item) => item.trim()).filter(Boolean)
}

function parseArgs(argv) {
  const opts = {
    dir: '.',
    port: 8787,
    clientVersion: 'current', // current = 9.62.0
    noMiniTool: false,
    fail: [],
    failCode: {},
    latencyMs: 0,
    panel: true,
    gallery: false,
    selftest: false,
    aiMode: null,
    logJson: null,
    // 9.56+ 内测接口替身（不传则用 dev-mock 默认值）
    chooseMediaCount: undefined,
    chooseMediaTypes: undefined,
    inviteEntry: undefined,
    inviteCount: undefined,
    newInviteCount: undefined,
    inviteStatus: undefined,
    inviteDailyLimit: undefined,
    algorithmsReady: undefined,
    algorithmsBusy: undefined
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = () => {
      const value = argv[i + 1]
      if (value === undefined) {
        console.error(`参数 ${arg} 缺少值`)
        process.exit(2)
      }
      i += 1
      return value
    }
    if (arg === '--dir') opts.dir = next()
    else if (arg === '--port') opts.port = Number(next())
    else if (arg === '--host') { next(); console.error('本脚本只允许监听 127.0.0.1，不提供 --host') ; process.exit(2) }
    else if (arg === '--client-version') opts.clientVersion = next()
    else if (arg === '--no-minitool') opts.noMiniTool = true
    else if (arg === '--fail') opts.fail.push(next())
    else if (arg === '--fail-code') {
      const pair = next()
      const eq = pair.indexOf('=')
      if (eq <= 0) { console.error('--fail-code 格式为 <api>=<errCode>'); process.exit(2) }
      opts.failCode[pair.slice(0, eq)] = Number(pair.slice(eq + 1))
    } else if (arg === '--ai-mode') {
      const mode = next()
      if (!/^(AI_NOT_ALLOWED|AI_QUOTA_EXCEEDED|AI_CONTENT_BLOCKED)$/.test(mode)) {
        console.error('--ai-mode 取值：AI_NOT_ALLOWED | AI_QUOTA_EXCEEDED | AI_CONTENT_BLOCKED')
        process.exit(2)
      }
      opts.aiMode = mode
      if (!opts.fail.includes('AI')) opts.fail.push('AI')
    } else if (arg === '--log-json') opts.logJson = resolve(next())
    else if (arg === '--latency') opts.latencyMs = Number(next())
    // 9.56+ 内测接口替身：选材返回数量/类型、邀请进入来源与上限、算法是否可用/是否被占用
    else if (arg === '--choose-media-count') opts.chooseMediaCount = Number(next())
    else if (arg === '--choose-media-types') opts.chooseMediaTypes = splitList(next())
    else if (arg === '--invite-count') opts.inviteCount = Number(next())
    else if (arg === '--new-invite-count') opts.newInviteCount = Number(next())
    else if (arg === '--invite-status') opts.inviteStatus = next()
    else if (arg === '--invite-daily-limit') opts.inviteDailyLimit = Number(next())
    else if (arg === '--invite-entry') {
      const entry = {}
      for (const pair of splitList(next())) {
        const eq = pair.indexOf('=')
        if (eq <= 0) { console.error('--invite-entry 格式为 key=value,...'); process.exit(2) }
        const raw = pair.slice(eq + 1)
        entry[pair.slice(0, eq)] = raw === 'true' ? true : raw === 'false' ? false : raw
      }
      opts.inviteEntry = entry
    } else if (arg === '--algorithms-ready') opts.algorithmsReady = splitList(next())
    else if (arg === '--algorithms-busy') opts.algorithmsBusy = splitList(next())
    else if (arg === '--no-panel') opts.panel = false
    else if (arg === '--gallery') opts.gallery = true
    else if (arg === '--selftest') opts.selftest = true
    else if (arg === '--help' || arg === '-h') {
      console.log('用法: node scripts/dev-server.mjs [--dir <产物目录> | --gallery] [--port 8787] [--client-version 9.55.0|current|unknown|none] [--fail api] [--fail-code api=code] [--ai-mode AI_NOT_ALLOWED|AI_QUOTA_EXCEEDED|AI_CONTENT_BLOCKED] [--log-json <路径>] [--no-minitool] [--latency ms] [--no-panel] [--selftest]')
      console.log('      内测接口替身：--choose-media-count n --choose-media-types image,video --invite-count n --new-invite-count n --invite-status success|cancelled|unknown --invite-daily-limit n --invite-entry viaInvite=true,isNewUser=true,activityId=001 --algorithms-ready body,pose --algorithms-busy body')
      console.log('      AI 失败：--fail AI --ai-mode AI_QUOTA_EXCEEDED；调用日志：GET /__calls.json')
      process.exit(0)
    } else {
      console.error(`未知参数: ${arg}`)
      process.exit(2)
    }
  }
  // 0 = 让系统分配空闲端口（selftest / 测试用），绑定后会在启动日志里打实际端口
  if (!Number.isFinite(opts.port) || opts.port < 0 || opts.port > 65535) {
    console.error('端口非法')
    process.exit(2)
  }
  if (!/^(current|unknown|none)$/.test(opts.clientVersion) && !/^\d+\.\d+\.\d+$/.test(opts.clientVersion)) {
    console.error('--client-version 取值：current | unknown | none | 9.42.0 形式')
    process.exit(2)
  }
  if (!Number.isFinite(opts.latencyMs) || opts.latencyMs < 0) {
    console.error('--latency 必须是非负数字')
    process.exit(2)
  }
  return opts
}

function safeJoin(root, urlPath) {
  let decoded
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0])
  } catch {
    return null
  }
  const target = normalize(join(root, decoded))
  if (target !== root && !target.startsWith(root + sep)) return null
  return target
}

const devConfig = (opts) => JSON.stringify({
  clientVersion: opts.clientVersion,
  noMiniTool: opts.noMiniTool,
  fail: opts.fail,
  failCode: opts.failCode,
  aiMode: opts.aiMode || undefined,
  aiEmptyChoices: opts.aiEmptyChoices === true,
  latencyMs: opts.latencyMs,
  panel: opts.panel,
  // 9.56+ 内测接口替身；undefined 会落成 JSON null，dev-mock 按「没配置」走默认值。
  chooseMediaCount: opts.chooseMediaCount,
  chooseMediaTypes: opts.chooseMediaTypes,
  inviteEntry: opts.inviteEntry,
  inviteCount: opts.inviteCount,
  newInviteCount: opts.newInviteCount,
  inviteStatus: opts.inviteStatus,
  inviteDailyLimit: opts.inviteDailyLimit,
  algorithmsReady: opts.algorithmsReady,
  algorithmsBusy: opts.algorithmsBusy
}).replace(/</g, '\\u003c')

function inject(html, opts) {
  // 配置必须先于 mock 落地，所以两行都插在 </head> 前（没有 head 时退回 </body> / 文档开头）。
  // 这一行内联脚本只存在于预览响应里，永远不会写进产物目录或 ZIP。
  const boot = '<script>window.__MINITOOL_DEV_CONFIG__ = ' + devConfig(opts) + ';</script>\n' +
    '<script src="/__minitool_dev/mock.js"></script>\n' +
    '<script src="/__minitool_dev/calls.js"></script>\n'
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, boot + '</head>')
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, boot + '</body>')
  return boot + html
}

// ---------- 画廊（--gallery）----------
// 一个页面列出 templates/ 与 templates/demos/ 的全部条目，逐个可点开预览。
// 构建型模板预览 dist/（还没构建就标明「先 npm run build」）。
// 页面零外链、零脚本：只用内联样式 + 相对链接，离线可用。

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

async function galleryEntries() {
  const manifest = JSON.parse(await readFile(join(TEMPLATES_DIR, 'manifest.json'), 'utf8'))
  const rows = []
  for (const t of [...manifest.templates, ...manifest.demos]) {
    const dir = join(TEMPLATES_DIR, t.group === 'demo' ? 'demos' : '', t.name)
    let previewDir = dir
    let note = ''
    if (t.kind === 'build') {
      previewDir = join(dir, 'dist')
      try {
        await access(join(previewDir, 'index.html'))
      } catch {
        note = '先在该目录执行 npm install && npm run build'
      }
    }
    rows.push({ ...t, dir: previewDir, ready: !note, note })
  }
  return rows
}

function renderGallery(entries, opts) {
  const groups = [
    { key: 'template', title: '模板 templates/' },
    { key: 'demo', title: '快速 demo templates/demos/' }
  ]
  const card = (e) => {
    // 未构建的构建型模板也给预览链接：点开由 503 页面说明要先 npm run build，
    // 这样干净 checkout（CI）下画廊仍是完整可点的清单。
    const link = `<a class="go" href="./preview/${encodeURIComponent(e.name)}/">预览 →</a>`
    const pending = e.ready ? '' : `<span class="pending">${escapeHtml(e.note)}</span>`
    const layers = (e.layers || []).map((l) => `<i>${escapeHtml(l)}</i>`).join('')
    return `<li class="card${e.ready ? '' : ' off'}">
      <h3>${escapeHtml(e.name)}</h3>
      <p>${escapeHtml(e.use || '')}</p>
      <p class="meta"><b>${e.kind === 'build' ? '构建型' : '零依赖'}</b> · ${escapeHtml(e.bundle || '')} · ${escapeHtml(e.deps || '')}</p>
      <p class="layers">${layers}</p>
      ${pending}
      ${link}
    </li>`
  }
  const sections = groups.map((g) => {
    const list = entries.filter((e) => e.group === g.key)
    return `<section><h2>${g.title} <small>${list.length}</small></h2><ul>${list.map(card).join('')}</ul></section>`
  }).join('')
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>小红书小工具模板画廊</title>
<style>
  :root{color-scheme:light dark}
  body{margin:0;padding:24px 16px 48px;font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;background:#faf7f5;color:#1d1b1a}
  @media (prefers-color-scheme:dark){body{background:#171412;color:#ece7e3}}
  main{max-width:1000px;margin:0 auto}
  h1{font-size:22px;margin:0 0 6px}
  .hint{opacity:.7;margin:0 0 24px;font-size:13px}
  section{margin-bottom:32px}
  h2{font-size:16px;margin:0 0 12px}
  h2 small{opacity:.6;font-weight:400}
  ul{list-style:none;margin:0;padding:0;display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
  .card{border:1px solid #e3dcd7;border-radius:12px;padding:14px;background:#fff;display:flex;flex-direction:column;gap:8px}
  @media (prefers-color-scheme:dark){.card{background:#221e1b;border-color:#3a332e}}
  .card h3{margin:0;font-size:15px}
  .card p{margin:0;font-size:13px;opacity:.85}
  .meta b{color:#ff2e4d}
  .layers i{display:inline-block;font-style:normal;font-size:11px;padding:1px 7px;margin:2px 4px 0 0;border-radius:999px;background:#ffe8ec;color:#c31836}
  @media (prefers-color-scheme:dark){.layers i{background:#3a1d22;color:#ff9aab}}
  .go{align-self:flex-start;margin-top:auto;font-size:13px;color:#fff;background:#ff2e4d;padding:6px 12px;border-radius:8px;text-decoration:none}
  .pending{font-size:12px;opacity:.6}
  .off{opacity:.6}
</style></head>
<body><main>
<h1>小红书小工具 · 模板画廊</h1>
<p class="hint">共 ${entries.length} 个条目，均带 window.xhs Mock（客户端版本 ${escapeHtml(opts.clientVersion)}）。构建型模板预览 dist/，改完源码先 npm run build。</p>
${sections}
</main></body></html>`
}

// 注入到预览页面的调用日志采集脚本（只存在于预览响应里）。
// dev-server 把 dev-mock.js 当静态源码下发、拿不到 Mock 闭包，所以由页面侧
// __MINITOOL_DEV_EXPORT__() 整形，这里只负责定时 POST 回 /__minitool_dev/calls。
const CALLS_COLLECTOR = [
  '(function () {',
  '  "use strict";',
  '  var last = "";',
  '  function push() {',
  '    if (typeof window.__MINITOOL_DEV_EXPORT__ !== "function") return;',
  '    var body = "";',
  '    try { body = window.__MINITOOL_DEV_EXPORT__(); } catch (e) { return; }',
  '    if (!body || body === last) return;',
  '    last = body;',
  '    try {',
  '      if (typeof fetch === "function") {',
  '        fetch("/__minitool_dev/calls", { method: "POST", headers: { "content-type": "application/json" }, body: body }).catch(function () {});',
  '      } else if (typeof XMLHttpRequest === "function") {',
  '        var xhr = new XMLHttpRequest();',
  '        xhr.open("POST", "/__minitool_dev/calls", true);',
  '        xhr.setRequestHeader("content-type", "application/json");',
  '        xhr.send(body);',
  '      }',
  '    } catch (e) { /* 忽略：上报失败不影响页面 */ }',
  '  }',
  '  window.addEventListener("minitool-mock-log", push);',
  '  if (typeof setInterval === "function") setInterval(push, 1000);',
  '})();'
].join('\n')

// 调用日志的服务端状态：--log-json 时整份落盘（每次覆盖写，进程退出后文件即最后一次
// 已上报的完整快照，不会只剩半截），不带 --log-json 时只留在内存。
async function makeCallStore(logJsonPath) {
  let state = { items: [], state: { clientVersion: null }, updatedAt: null }
  if (logJsonPath) {
    try {
      const text = await readFile(logJsonPath, 'utf8')
      const parsed = JSON.parse(text)
      if (Array.isArray(parsed.items)) state.items = parsed.items
      if (parsed.state) state.state = parsed.state
      state.updatedAt = parsed.updatedAt || null
    } catch {
      // 文件不存在 / 不是合法 JSON：从空开始，第一次上报时整份覆盖
    }
    await mkdir(dirname(logJsonPath), { recursive: true })
    // 启动时就把（读回来的或空的）快照写一份，保证文件先存在，
    // 崩溃/直接 SIGKILL 也留下最后一次完好的 JSON
    state.updatedAt = state.updatedAt || new Date().toISOString()
    await writeFile(logJsonPath, JSON.stringify(state, null, 2) + '\n').catch(() => {})
  }
  let writing = Promise.resolve()
  return {
    snapshot() { return state },
    accept(body) {
      let parsed
      try {
        parsed = JSON.parse(body)
      } catch {
        return { ok: false, reason: 'invalid-json' }
      }
      if (!parsed || !Array.isArray(parsed.items)) return { ok: false, reason: 'items-required' }
      state = {
        items: parsed.items,
        state: parsed.state && typeof parsed.state === 'object' ? parsed.state : { clientVersion: null },
        updatedAt: new Date().toISOString()
      }
      if (logJsonPath) {
        const text = JSON.stringify(state, null, 2) + '\n'
        // 串行写，避免两次上报同时落到同一文件造成半截内容
        writing = writing.then(() => writeFile(logJsonPath, text)).catch(() => {})
      }
      return { ok: true, count: state.items.length }
    },
    flush() { return writing }
  }
}

async function makeServer(opts, root) {
  const mockSource = await readFile(MOCK_PATH, 'utf8')
  const callStore = await makeCallStore(opts.logJson)
  const galleryEntriesCache = opts.gallery ? await galleryEntries() : null

  async function handle(req, res) {
    const urlPath = req.url || '/'
    if (galleryEntriesCache && urlPath.split('?')[0] === '/') {
      res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' })
      res.end(renderGallery(galleryEntriesCache, opts))
      return
    }
    if (urlPath === '/__minitool_dev/mock.js') {
      res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' })
      res.end(mockSource)
      return
    }
    if (urlPath === '/__minitool_dev/config') {
      res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' })
      res.end(devConfig(opts))
      return
    }
    if (urlPath === '/__minitool_dev/calls.js') {
      res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' })
      res.end(CALLS_COLLECTOR)
      return
    }
    // 上报入口：/__minitool_dev/calls（注入的采集脚本用）与 /__calls.json POST（Agent 手 curl 用）等价
    if ((urlPath === '/__minitool_dev/calls' || urlPath.split('?')[0] === '/__calls.json') && req.method === 'POST') {
      let body = ''
      await new Promise((resolvePromise, reject) => {
        req.setEncoding('utf8')
        req.on('data', (chunk) => { body += chunk })
        req.on('end', resolvePromise)
        req.on('error', reject)
      })
      const result = callStore.accept(body)
      // 回包前把这一次上报的落盘写完：GET /__calls.json 拿到 200 就意味着文件已是
      // 同一份快照，调用方立刻去读文件（或下一个进程启动时读回）不会读到半截内容。
      if (result.ok) await callStore.flush()
      res.writeHead(result.ok ? 200 : 400, { 'content-type': MIME['.json'], 'cache-control': 'no-store' })
      res.end(JSON.stringify(result))
      return
    }
    if (urlPath.split('?')[0] === '/__calls.json') {
      const snapshot = callStore.snapshot()
      res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' })
      res.end(JSON.stringify(snapshot))
      return
    }

    let serveRoot = root
    let servePath = urlPath
    if (galleryEntriesCache) {
      const m = /^\/preview\/([^/]+)(\/.*)?$/.exec(urlPath.split('?')[0])
      const entry = m && galleryEntriesCache.find((e) => encodeURIComponent(e.name) === m[1])
      if (!entry) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('404 画廊里没有这个条目：' + urlPath)
        return
      }
      if (!entry.ready) {
        res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('503 ' + entry.name + ' 还没构建：' + entry.note)
        return
      }
      serveRoot = entry.dir
      servePath = (m[2] || '/') + (urlPath.includes('?') ? urlPath.slice(urlPath.indexOf('?')) : '')
    }

    let target = safeJoin(serveRoot, servePath)
    if (!target) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('路径越界')
      return
    }
    try {
      const info = await stat(target)
      if (info.isDirectory()) target = join(target, 'index.html')
    } catch {
      // 交给下面的读文件分支给出 404
    }

    let body
    try {
      body = await readFile(target)
    } catch {
      // 目录式访问 /tool/ 时补 index.html
      try {
        body = await readFile(join(target, 'index.html'))
        target = join(target, 'index.html')
      } catch {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('404 未找到：' + urlPath)
        return
      }
    }

    const ext = extname(target).toLowerCase()
    if (ext === '.html') {
      res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' })
      res.end(inject(body.toString('utf8'), opts))
      return
    }
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': 'no-store'
    })
    res.end(body)
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error) => {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('500 ' + String(error && error.message))
    })
  })
  // 关闭时先把调用日志的落盘写完再放行，避免「close 返回了但文件还没写完」
  server.callStore = callStore
  return server
}

function listen(server, port) {
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject)
    server.listen(port, HOST, () => resolvePromise(server.address()))
  })
}

async function close(server) {
  // 写盘收尾：server.callStore 由 makeServer 挂上；先 flush 再真正 close，
  // 这样进程退出（含 selftest 里连开两台的场景）时文件已是最后一份完整快照。
  if (server && server.callStore) await server.callStore.flush().catch(() => {})
  return await new Promise((resolvePromise) => server.close(() => resolvePromise()))
}

async function selftest() {
  const root = resolve(HERE, '..', 'templates', 'starter')
  const failures = []
  const checks = []

  function check(name, condition, detail) {
    checks.push({ name, pass: !!condition, detail })
    if (!condition) failures.push(name + (detail ? ': ' + detail : ''))
  }

  const server = await makeServer(parseArgsFrom([]), root)
  const address = await listen(server, 0)
  const base = `http://${HOST}:${address.port}`

  try {
    const page = await (await fetch(base + '/')).text()
    check('页面被注入 mock', page.includes('/__minitool_dev/mock.js'))
    check('配置先于 mock', page.indexOf('__MINITOOL_DEV_CONFIG__') < page.indexOf('/__minitool_dev/mock.js'))
    check('注入只发生在响应里', page.includes('/__minitool_dev/config') === false && page.includes('__MINITOOL_DEV_CONFIG__'))
    const mock = await (await fetch(base + '/__minitool_dev/mock.js')).text()
    check('mock 源码可取', mock.includes('miniTool.saveImageToPhotosAlbum') || mock.includes('saveImageToPhotosAlbum'))
    check('页面注入调用日志采集脚本', page.includes('/__minitool_dev/calls.js'))
    const collector = await (await fetch(base + '/__minitool_dev/calls.js')).text()
    check('采集脚本 POST 回 /__minitool_dev/calls', collector.includes('__MINITOOL_DEV_EXPORT__') && collector.includes('/__minitool_dev/calls'))
    const calls = await (await fetch(base + '/__calls.json')).json()
    check('GET /__calls.json 返回 {items, state}', Array.isArray(calls.items) && !!calls.state, JSON.stringify(calls).slice(0, 60))
    const badReport = await fetch(base + '/__minitool_dev/calls', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'not-json' })
    check('上报非法 JSON 回 400', badReport.status === 400, 'status=' + badReport.status)
    const okReport = await (await fetch(base + '/__calls.json', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items: [{ api: 'getWindowInfo', outcome: 'ok', errCode: null, at: '2026-01-01T00:00:00.000Z', args: '{}' }], state: { clientVersion: 9570 } })
    })).json()
    check('POST /__calls.json 写入并回 {ok, count}', okReport.ok === true && okReport.count === 1, JSON.stringify(okReport))
    const reread = await (await fetch(base + '/__calls.json')).json()
    check('回读能看到刚上报的调用', reread.items.length === 1 && reread.items[0].api === 'getWindowInfo')
    check('mock 不落在产物目录', !(await readdir(root)).some((n) => n.includes('mock')))

    // 越界访问应 403 或 404
    const escape = await fetch(base + '/../package.json')
    check('路径越界被拒', escape.status === 403 || escape.status === 404, 'status=' + escape.status)

    // 监听地址
    check('只监听 127.0.0.1', server.address().address === HOST, server.address().address)

    // ---------- 画廊模式 ----------
    const gallery = await makeServer({ ...parseArgsFrom([]), gallery: true }, resolve(HERE, '..', 'templates'))
    const gAddr = await listen(gallery, 0)
    const gBase = `http://${HOST}:${gAddr.port}`
    try {
      const home = await (await fetch(gBase + '/')).text()
      const entries = await galleryEntries()
      check('画廊首页列出全部条目',
        entries.every((e) => home.includes('/preview/' + encodeURIComponent(e.name) + '/')),
        'entries=' + entries.length)
      check('画廊首页零外部链接', !/(src|href)="(https?:)?\/\//.test(home))
      check('画廊首页讲清构建型要先 build', /npm run build/.test(home))
      const ready = entries.find((e) => e.ready && e.group === 'demo')
      const page = await fetch(gBase + '/preview/' + encodeURIComponent(ready.name) + '/')
      check('画廊预览带 Mock', page.status === 200 && (await page.text()).includes('/__minitool_dev/mock.js'), 'status=' + page.status)
      const asset = await fetch(gBase + '/preview/' + encodeURIComponent(ready.name) + '/app.js')
      check('画廊预览能取到静态资源', asset.status === 200 && /javascript/.test(asset.headers.get('content-type') || ''), 'status=' + asset.status)
      const missing = await fetch(gBase + '/preview/__nope__/')
      check('画廊未知条目 404', missing.status === 404, 'status=' + missing.status)
      const escape = await fetch(gBase + '/preview/' + encodeURIComponent(ready.name) + '/../../scripts/regress.mjs')
      check('画廊内路径越界被拒', escape.status === 403 || escape.status === 404, 'status=' + escape.status)
    } finally {
      await close(gallery)
    }
  } finally {
    await close(server)
  }

  // 用不同配置起第二次，验证注入内容随参数变化
  const tmpLog = join(tmpdir(), 'minitool-selftest-' + process.pid + '.json')
  const server2 = await makeServer(parseArgsFrom(['--fail', 'saveImageToPhotosAlbum', '--fail-code', 'saveImageToPhotosAlbum=20001', '--client-version', '9.42.0', '--ai-mode', 'AI_QUOTA_EXCEEDED', '--log-json', tmpLog, '--choose-media-count', '3', '--choose-media-types', 'image,video', '--invite-entry', 'viaInvite=true,isNewUser=true,activityId=001', '--invite-daily-limit', '2', '--algorithms-busy', 'body']), root)
  const address2 = await listen(server2, 0)
  const base2 = `http://${HOST}:${address2.port}`
  try {
    const cfg = await (await fetch(base2 + '/__minitool_dev/config')).json()
    check('--fail 进入配置', cfg.fail.includes('saveImageToPhotosAlbum'))
    check('--fail-code 进入配置', cfg.failCode.saveImageToPhotosAlbum === 20001)
    check('--client-version 进入配置', cfg.clientVersion === '9.42.0')
    check('--ai-mode 进入配置并自动注入 fail AI', cfg.aiMode === 'AI_QUOTA_EXCEEDED' && cfg.fail.includes('AI'), JSON.stringify(cfg.fail))
    // 内测接口替身参数：数量是数字、类型是数组、邀请入口把 "true" 转成布尔、上限是数字
    check('内测替身参数进入配置', cfg.chooseMediaCount === 3 && Array.isArray(cfg.chooseMediaTypes) && cfg.chooseMediaTypes.join(',') === 'image,video', JSON.stringify(cfg.chooseMediaTypes))
    check('--invite-entry 解析成布尔对象', cfg.inviteEntry && cfg.inviteEntry.viaInvite === true && cfg.inviteEntry.isNewUser === true && cfg.inviteEntry.activityId === '001', JSON.stringify(cfg.inviteEntry))
    check('--invite-daily-limit / --algorithms-busy 进入配置', cfg.inviteDailyLimit === 2 && cfg.algorithmsBusy.join(',') === 'body')
    check('--log-json 启动即生成文件', await stat(tmpLog).then(() => true, () => false))
    const logFile = JSON.parse(await readFile(tmpLog, 'utf8'))
    check('--log-json 初始结构合法', Array.isArray(logFile.items) && logFile.items.length === 0)
    await rm(tmpLog, { force: true })
  } finally {
    await close(server2)
  }

  const passed = checks.filter((c) => c.pass).length
  for (const c of checks) console.log((c.pass ? 'PASS ' : 'FAIL ') + c.name + (c.detail ? ' (' + c.detail + ')' : ''))
  console.log(`${passed}/${checks.length} 通过`)
  if (failures.length) {
    console.error('失败：' + failures.join('; '))
    process.exit(1)
  }
}

function parseArgsFrom(list) {
  // 复用 parseArgs 的参数解析但跳过 process.exit：selftest 只传合法参数
  const saved = process.argv
  process.argv = ['node', 'dev-server.mjs', ...list]
  try {
    return parseArgs(list)
  } finally {
    process.argv = saved
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const root = resolve(opts.dir)
  if (!opts.gallery) {
    let isDir = true
    try {
      isDir = (await stat(root)).isDirectory()
    } catch {
      isDir = false
    }
    if (!isDir) {
      console.error(`--dir 不存在或不是目录：${root}`)
      process.exit(2)
    }
  }

  if (opts.selftest) {
    await selftest()
    return
  }

  if (!opts.gallery) {
    const indexHtml = join(root, 'index.html')
    try {
      await stat(indexHtml)
    } catch {
      console.error(`警告：${root} 下没有 index.html，页面可能 404`)
    }
  }

  const server = await makeServer(opts, root)
  let address
  try {
    address = await listen(server, opts.port)
  } catch (error) {
    console.error(`监听 ${HOST}:${opts.port} 失败：${error.message}`)
    process.exit(1)
  }

  const url = `http://${HOST}:${address.port}/`
  console.log(opts.gallery ? `模板画廊：${url}` : `小工具本地预览：${url}`)
  console.log(opts.gallery ? `  条目目录：${TEMPLATES_DIR}` : `  产物目录：${root}`)
  console.log(`  客户端版本：${opts.clientVersion}${opts.fail.length ? ' · 失败注入：' + opts.fail.join(',') : ''}`)
  console.log('  注意：Mock 只在本次预览的响应里；Ctrl+C 退出。')

  const shutdown = async () => {
    await close(server)
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

// 作为库被 visual-check.mjs 导入时不要自动起服务
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}

export { makeServer, listen, close, galleryEntries, HOST }
