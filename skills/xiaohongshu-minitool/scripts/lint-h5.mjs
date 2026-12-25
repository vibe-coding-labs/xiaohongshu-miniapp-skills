#!/usr/bin/env node
// 静态检查小工具产物目录是否符合容器约束。
// 用法：node scripts/lint-h5.mjs --dir ./dist [--json] [--strict]
// 退出码：0 通过（可能有 warning）；1 有 error；--strict 时 warning 也算失败；2 用法错误。
//
// 只做静态文本检查，覆盖不到运行时行为；lint 通过不代表容器/真机验收通过。

import { readFile, readdir, stat } from 'node:fs/promises'
import { join, relative, extname, resolve } from 'node:path'

const args = process.argv.slice(2)
const jsonMode = args.includes('--json')
const strict = args.includes('--strict')
const dirFlag = args.indexOf('--dir')
if (dirFlag < 0 || !args[dirFlag + 1]) {
  console.error('用法: node scripts/lint-h5.mjs --dir <产物目录> [--json] [--strict]')
  process.exit(2)
}
const ROOT = resolve(args[dirFlag + 1])

const ALLOWED_EXT = new Set(['.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.woff', '.woff2', '.json'])
const TEXT_EXT = new Set(['.html', '.css', '.js', '.json', '.svg'])

const findings = []
function add(level, rule, file, line, message) {
  findings.push({ level, rule, file, line, message })
}

// 开发态文档：与 pack.mjs 保持一致，不参与上传包，也不参与约束检查
const DEV_DOCS = new Set(['README.md', 'readme.md', 'CHANGELOG.md', '.gitignore', '.npmrc'])

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (DEV_DOCS.has(entry.name) || entry.name.startsWith('.github')) continue
    if (entry.isDirectory()) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue
      out.push(...await walk(full))
    } else if (entry.isFile()) {
      out.push(full)
    } else {
      add('error', 'non-regular-file', relative(ROOT, full), 0, '产物目录中有非普通文件（符号链接等），不能打包')
    }
  }
  return out
}

function lineAt(text, index) {
  let line = 1
  for (let i = 0; i < index && i < text.length; i += 1) if (text.charCodeAt(i) === 10) line += 1
  return line
}

function checkHtml(file, text) {
  // 内联脚本（允许 application/json、application/ld+json 数据块）
  const inlineScript = /<script(?![^>]*\btype\s*=\s*["']?(?:application\/json|application\/ld\+json)["']?)([^>]*)>([\s\S]*?)<\/script>/gi
  for (const m of text.matchAll(inlineScript)) {
    const hasSrc = /\bsrc\s*=/.test(m[1])
    const body = m[2].trim()
    if (!hasSrc && body.length > 0) {
      add('error', 'inline-script', file, lineAt(text, m.index), '禁止内联 <script>，请外置为包内 .js 并用 <script src> 引入')
    } else if (hasSrc && body.length > 0) {
      add('error', 'script-src-with-body', file, lineAt(text, m.index), '带 src 的 script 内不应再有脚本正文')
    }
  }

  // 行内事件
  const tagRe = /<[a-zA-Z][^>]*>/g
  for (const m of text.matchAll(tagRe)) {
    if (/\son[a-z]+\s*=\s*["']?/i.test(m[0]) && !/<\/?script/i.test(m[0])) {
      const attr = m[0].match(/\son([a-z]+)\s*=\s*["']?/i)[1]
      add('error', 'inline-event-handler', file, lineAt(text, m.index), `禁止行内事件 on${attr}=，请用 addEventListener`)
    }
  }

  // javascript: URI
  for (const m of text.matchAll(/javascript\s*:/gi)) {
    add('error', 'javascript-uri', file, lineAt(text, m.index), '禁止 javascript: URI')
  }

  // iframe / object / embed / base
  for (const pattern of ['iframe', 'object', 'embed', 'base']) {
    const re = new RegExp(`<${pattern}\\b`, 'gi')
    for (const m of text.matchAll(re)) {
      add('error', `forbidden-element-${pattern}`, file, lineAt(text, m.index), `禁止使用 <${pattern}>`)
    }
  }

  // 外部 URL / 根绝对路径（href/src 等属性内）
  const attrUrlRe = /(?:src|href|action|poster|data|srcset)\s*=\s*["']([^"']+)["']/gi
  for (const m of text.matchAll(attrUrlRe)) {
    const value = m[1].trim()
    if (/^(?:https?|ftp):\/\//i.test(value)) {
      add('error', 'external-url', file, lineAt(text, m.index), `外域资源引用被禁止（页面不能联网）：${value.slice(0, 120)}`)
    } else if (/^\/\//.test(value) && !/^\/\/(localhost|127\.0\.0\.1)/.test(value)) {
      add('error', 'protocol-relative-url', file, lineAt(text, m.index), `协议相对外域引用被禁止：${value.slice(0, 120)}`)
    } else if (value.startsWith('/') && !value.startsWith('//')) {
      add('error', 'root-absolute-path', file, lineAt(text, m.index), `禁止根绝对路径（应使用 ./ 相对路径）：${value.slice(0, 120)}`)
    }
    if (value.includes('\\')) {
      add('warning', 'backslash-path', file, lineAt(text, m.index), `路径含反斜杠，容器可能不识别：${value.slice(0, 120)}`)
    }
  }

  // CSS url() 外域
  for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
    const value = m[1].trim()
    if (/^(?:(?:https?|ftp):\/\/|\/\/)/i.test(value) && !/^\/\/(localhost|127\.0\.0\.1)/i.test(value)) {
      add('error', 'external-url-in-css', file, lineAt(text, m.index), `CSS 中禁止外域资源：${value.slice(0, 120)}`)
    }
    if (value.startsWith('/') && !value.startsWith('//')) {
      add('error', 'root-absolute-path-in-css', file, lineAt(text, m.index), `CSS 中禁止根绝对路径：${value.slice(0, 120)}`)
    }
  }

  // viewport
  if (!/<meta[^>]+name\s*=\s*["']viewport["']/i.test(text)) {
    add('warning', 'missing-viewport', file, 1, '缺少 viewport meta，移动端布局会异常')
  }
}

function checkJson(file, text) {
  try {
    JSON.parse(text)
  } catch (error) {
    add('error', 'invalid-json', file, 1, `JSON 解析失败：${error.message}`)
  }
}

const CODE_SIGNALS = [
  { re: /\beval\s*\(/g, rule: 'eval', message: '禁止 eval()' },
  { re: /\bnew\s+Function\s*\(/g, rule: 'new-function', message: '禁止 new Function()' },
  { re: /\bWebAssembly\b|\bwasm\b/gi, rule: 'wasm', message: '禁止 WebAssembly（容器不支持 WASM）' },
  { re: /\bfetch\s*\(/g, rule: 'fetch', message: '禁止 fetch()（页面不能联网）' },
  { re: /\bnew\s+XMLHttpRequest\b|\bXMLHttpRequest\s*\(/g, rule: 'xhr', message: '禁止 XMLHttpRequest（页面不能联网）' },
  { re: /\bnew\s+WebSocket\b/g, rule: 'websocket', message: '禁止 WebSocket' },
  { re: /\bnew\s+EventSource\b/g, rule: 'sse', message: '禁止 EventSource / SSE' },
  { re: /\bnavigator\s*\.\s*sendBeacon\b/g, rule: 'send-beacon', message: '禁止 sendBeacon' },
  { re: /\bnavigator\s*\.\s*clipboard\b/g, rule: 'clipboard', message: '禁止 navigator.clipboard，改用可选中文本' },
  { re: /\bnavigator\s*\.\s*geolocation\b/g, rule: 'web-geolocation', message: '禁止 navigator.geolocation，改用平台 getLocation' },
  { re: /\bwindow\s*\.\s*open\s*\(/g, rule: 'window-open', message: '禁止 window.open()' },
  { re: /\bnavigator\s*\.\s*wakeLock\b/g, rule: 'wake-lock', message: '禁止 Wake Lock，改用平台 setKeepScreenOn' },
  { re: /\bnew\s+SharedWorker\b|\bnavigator\s*\.\s*serviceWorker\b/g, rule: 'worker-type', message: '只支持 classic Dedicated Worker' },
  { re: /\bnew\s+Worker\s*\([^)]*\{[^}]*type\s*:\s*["']module["']/g, rule: 'module-worker', message: '不支持 module Worker，只支持包内 classic 脚本' }
]

const WARN_SIGNALS = [
  { re: /\bnew\s+ResizeObserver\b/g, rule: 'resize-observer', message: 'ResizeObserver 需能力检测并回退 resize 事件' },
  { re: /\bnew\s+IntersectionObserver\b/g, rule: 'intersection-observer', message: 'IntersectionObserver 需能力检测' },
  { re: /\?\.\s*[A-Za-z_(]|\?\?=/g, rule: 'modern-syntax', message: '检测到 ES2020+ 语法，直出静态文件时需转译到 ES2017' },
  { re: /\bBigInt\s*\(|\b\d+n\b/g, rule: 'bigint', message: 'BigInt 需转译或不使用' },
  { re: /\b(?:window\s*\.\s*)?(?:localStorage|sessionStorage)\b|\bindexedDB\b|\bdocument\s*\.\s*cookie\b/g, rule: 'browser-storage', message: '正常业务应使用容器 Storage，不要用浏览器存储' },
  { re: /\brequestFullscreen\b/g, rule: 'fullscreen', message: '禁止 requestFullscreen，全屏由容器管理' },
  { re: /\bdocument\s*\.\s*execCommand\b/g, rule: 'exec-command', message: '禁止 execCommand' },
  { re: /download\s*=/g, rule: 'download-attr', message: '禁止 a[download]，改用相册保存 API' },
  { re: /\bflex[^;{}]*\bgap\b/gi, rule: 'flex-gap', message: 'flex gap 在 Chrome 61 不可用，保留 margin 基础写法' },
  { re: /:has\(|\bclamp\(|\bmin\(|\bmax\(/g, rule: 'modern-css', message: '现代 CSS 函数/选择器只作增强，需保留基础样式' }
]

function checkCode(file, text, ext) {
  for (const { re, rule, message } of CODE_SIGNALS) {
    re.lastIndex = 0
    for (const m of text.matchAll(re)) {
      add('error', rule, file, lineAt(text, m.index), message)
    }
  }
  if (ext === '.css') {
    for (const { re, rule, message } of WARN_SIGNALS.filter((s) => s.rule === 'flex-gap' || s.rule === 'modern-css')) {
      re.lastIndex = 0
      for (const m of text.matchAll(re)) {
        add('warning', rule, file, lineAt(text, m.index), message)
      }
    }
    return
  }
  for (const { re, rule, message } of WARN_SIGNALS) {
    if (rule === 'flex-gap' || rule === 'modern-css') continue
    re.lastIndex = 0
    for (const m of text.matchAll(re)) {
      add('warning', rule, file, lineAt(text, m.index), message)
    }
  }
}

async function main() {
  let rootStat
  try {
    rootStat = await stat(ROOT)
  } catch {
    console.error(`目录不存在: ${ROOT}`)
    process.exit(2)
  }
  if (!rootStat.isDirectory()) {
    console.error(`不是目录: ${ROOT}`)
    process.exit(2)
  }

  const files = await walk(ROOT)
  const rels = files.map((f) => relative(ROOT, f).replace(/\\/g, '/'))

  // 入口唯一性
  const topHtml = rels.filter((p) => p.split('/').length === 1 && extname(p).toLowerCase() === '.html')
  if (!rels.includes('index.html')) {
    add('error', 'missing-index', 'index.html', 0, 'ZIP 根目录必须有 index.html')
  }
  if (topHtml.length > 1) {
    add('error', 'multiple-entry-html', '.', 0, `根目录有多个 HTML：${topHtml.join(', ')}`)
  }
  for (const p of rels) {
    if (extname(p).toLowerCase() === '.html' && p !== 'index.html') {
      add('warning', 'extra-html', p, 0, '包内只应有一个入口 index.html，其他 HTML 建议改成数据或删除')
    }
  }

  for (const p of rels) {
    const ext = extname(p).toLowerCase()
    if (!ALLOWED_EXT.has(ext)) {
      add('error', 'disallowed-file-type', p, 0, `不允许的文件类型 ${ext || '(无扩展名)'}`)
      continue
    }
    const size = (await stat(join(ROOT, p))).size
    if ((ext === '.html' || ext === '.css' || ext === '.js') && size > 300 * 1024) {
      add('warning', 'large-entry-file', p, 0, `${p} 体积 ${(size / 1024).toFixed(1)} KiB 偏大，评估拆分或削减依赖`)
    }
    if (['.html', '.css', '.js', '.json'].includes(ext) && size > 2 * 1024 * 1024) {
      add('warning', 'oversize-file', p, 0, `${p} 超过 2 MiB，需核查解析与内存成本`)
    }
    if (!TEXT_EXT.has(ext)) continue
    const text = await readFile(join(ROOT, p), 'utf8')
    if (ext === '.html') checkHtml(p, text)
    if (ext === '.json') checkJson(p, text)
    if (ext === '.js' || ext === '.json' || ext === '.css') checkCode(p, text, ext)
    // 内联 base64 体积
    for (const m of text.matchAll(/data:[^;,/"']+;base64,/g)) {
      const idx = m.index
      let end = text.indexOf('"', idx)
      if (end < 0) end = text.indexOf("'", idx)
      if (end < 0) end = Math.min(text.length, idx + 2 * 1024 * 1024)
      const b64Len = end - (idx + m[0].length)
      if (b64Len > 140 * 1024) {
        add('warning', 'large-inline-base64', p, lineAt(text, idx), `内联 base64 约 ${(b64Len / 1024).toFixed(0)} KiB（解码 ≈ ${(b64Len * 0.75 / 1024).toFixed(0)} KiB），超过 100 KiB 建议拆成独立包内文件`)
      }
    }
  }

  // 引用文件存在性（HTML/CSS 静态引用的相对路径）
  for (const p of rels.filter((x) => x.endsWith('.html') || x.endsWith('.css'))) {
    const text = await readFile(join(ROOT, p), 'utf8')
    const dirOf = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''
    const refs = []
    for (const m of text.matchAll(/(?:src|href)\s*=\s*["']([^"'#?]+)["']/gi)) refs.push(m[1])
    for (const m of text.matchAll(/url\(\s*['"]?([^'")#?]+)['"]?\s*\)/gi)) refs.push(m[1])
    for (const ref of refs) {
      const value = ref.trim()
      if (!value || value.startsWith('data:') || value.startsWith('#') || value.startsWith('//') || value.startsWith('javascript:') || /^[a-z][a-z0-9+.-]*:/i.test(value)) continue
      if (/^(?:https?|ftp):\/\//i.test(value)) continue
      if (value.startsWith('/')) continue
      const target = join(dirOf, value).replace(/\\/g, '/')
      const normalized = target.replace(/^\.\//, '')
      if (!rels.includes(normalized)) {
        add('error', 'missing-referenced-file', p, 0, `引用的文件不在产物中（或大小写不一致）：${value}`)
      }
    }
  }

  const errors = findings.filter((f) => f.level === 'error')
  const warnings = findings.filter((f) => f.level === 'warning')

  if (jsonMode) {
    console.log(JSON.stringify({
      ok: errors.length === 0 && (!strict || warnings.length === 0),
      root: ROOT,
      files: rels.length,
      errors: errors.length,
      warnings: warnings.length,
      findings,
      note: '静态检查通过不代表容器/真机验收通过，仍需模拟器与真机验证。'
    }, null, 2))
  } else {
    const tag = (f) => `${f.level === 'error' ? 'ERROR' : 'WARN '} ${f.file}${f.line ? ':' + f.line : ''} [${f.rule}] ${f.message}`
    for (const f of findings) console.log(tag(f))
    console.log(`\n检查 ${rels.length} 个文件：${errors.length} error，${warnings.length} warning`)
    if (errors.length === 0) console.log('静态检查通过（仍需模拟器/真机验收）。')
  }
  process.exitCode = errors.length > 0 || (strict && warnings.length > 0) ? 1 : 0
}

await main()
