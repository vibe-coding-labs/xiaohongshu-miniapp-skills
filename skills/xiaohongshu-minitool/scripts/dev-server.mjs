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
//   node scripts/dev-server.mjs --selftest                  # 自检：起服务、抓页面、验证注入与隔离
//
// 只监听 127.0.0.1（脚本拒绝 0.0.0.0 等对外地址），只用于本机预览。
// Mock 只存在于预览响应里，不会写进任何产物目录或 ZIP。

import { createServer } from 'node:http'
import { readFile, stat, readdir } from 'node:fs/promises'
import { join, extname, resolve, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))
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

function parseArgs(argv) {
  const opts = {
    dir: '.',
    port: 8787,
    clientVersion: 'current', // current = 9.57.0
    noMiniTool: false,
    fail: [],
    failCode: {},
    latencyMs: 0,
    panel: true,
    selftest: false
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
    } else if (arg === '--latency') opts.latencyMs = Number(next())
    else if (arg === '--no-panel') opts.panel = false
    else if (arg === '--selftest') opts.selftest = true
    else if (arg === '--help' || arg === '-h') {
      console.log('用法: node scripts/dev-server.mjs --dir <产物目录> [--port 8787] [--client-version 9.55.0|current|unknown|none] [--fail api] [--fail-code api=code] [--no-minitool] [--latency ms] [--no-panel] [--selftest]')
      process.exit(0)
    } else {
      console.error(`未知参数: ${arg}`)
      process.exit(2)
    }
  }
  if (!Number.isFinite(opts.port) || opts.port < 1 || opts.port > 65535) {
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
  latencyMs: opts.latencyMs,
  panel: opts.panel
}).replace(/</g, '\\u003c')

function inject(html, opts) {
  // 配置必须先于 mock 落地，所以两行都插在 </head> 前（没有 head 时退回 </body> / 文档开头）。
  // 这一行内联脚本只存在于预览响应里，永远不会写进产物目录或 ZIP。
  const boot = '<script>window.__MINITOOL_DEV_CONFIG__ = ' + devConfig(opts) + ';</script>\n' +
    '<script src="/__minitool_dev/mock.js"></script>\n'
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, boot + '</head>')
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, boot + '</body>')
  return boot + html
}

async function makeServer(opts, root) {
  const mockSource = await readFile(MOCK_PATH, 'utf8')

  async function handle(req, res) {
    const urlPath = req.url || '/'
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

    let target = safeJoin(root, urlPath)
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
  return server
}

function listen(server, port) {
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject)
    server.listen(port, HOST, () => resolvePromise(server.address()))
  })
}

function close(server) {
  return new Promise((resolvePromise) => server.close(() => resolvePromise()))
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
    check('mock 不落在产物目录', !(await readdir(root)).some((n) => n.includes('mock')))

    // 越界访问应 403 或 404
    const escape = await fetch(base + '/../package.json')
    check('路径越界被拒', escape.status === 403 || escape.status === 404, 'status=' + escape.status)

    // 监听地址
    check('只监听 127.0.0.1', server.address().address === HOST, server.address().address)
  } finally {
    await close(server)
  }

  // 用不同配置起第二次，验证注入内容随参数变化
  const server2 = await makeServer(parseArgsFrom(['--fail', 'saveImageToPhotosAlbum', '--fail-code', 'saveImageToPhotosAlbum=20001', '--client-version', '9.42.0']), root)
  const address2 = await listen(server2, 0)
  const base2 = `http://${HOST}:${address2.port}`
  try {
    const cfg = await (await fetch(base2 + '/__minitool_dev/config')).json()
    check('--fail 进入配置', cfg.fail.includes('saveImageToPhotosAlbum'))
    check('--fail-code 进入配置', cfg.failCode.saveImageToPhotosAlbum === 20001)
    check('--client-version 进入配置', cfg.clientVersion === '9.42.0')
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
  try {
    const info = await stat(root)
    if (!info.isDirectory()) throw new Error('不是目录')
  } catch (error) {
    console.error(`--dir 不存在或不是目录：${root}`)
    process.exit(2)
  }

  if (opts.selftest) {
    await selftest()
    return
  }

  const indexHtml = join(root, 'index.html')
  try {
    await stat(indexHtml)
  } catch {
    console.error(`警告：${root} 下没有 index.html，页面可能 404`)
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
  console.log(`小工具本地预览：${url}`)
  console.log(`  产物目录：${root}`)
  console.log(`  客户端版本：${opts.clientVersion}${opts.fail.length ? ' · 失败注入：' + opts.fail.join(',') : ''}`)
  console.log('  注意：Mock 只在本次预览的响应里；Ctrl+C 退出。')

  const shutdown = async () => {
    await close(server)
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
