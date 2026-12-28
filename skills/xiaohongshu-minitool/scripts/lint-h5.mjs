#!/usr/bin/env node
// 静态检查小工具产物目录是否符合容器约束。
// 用法：node scripts/lint-h5.mjs --dir ./dist [--json] [--strict] [--fix]
// 退出码：0 通过（可能有 warning）；1 有 error；--strict 时 warning 也算失败；2 用法错误。
//
// --fix 自动修复常见的可机械改写的问题：
//   inline-script          内联 <script> 正文外置成 ./__inline-N.js 并以 <script src> 引入
//   inline-event-handler   行内 onclick 等改写成 data-onN 属性（同时注入派发自定义事件的桥）
//   external-url           <script>/<link> 外域引用删除；<img> 换成内联占位图；其余属性置为 #
//   protocol-relative-url  同上
//   root-absolute-path     根绝对路径改成 ./ 相对路径（CSS url() 按文件目录换算）
//   browser-storage        localStorage/sessionStorage 替换为平台 Storage 包装（不回退浏览器存储）
// 不能机械修的错误（eval / new Function / WASM / 各类联网 API / 缺文件等）保持 error，
// 并在 --json 的 unfixable 数组里给出 rule 与原因。

import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { join, relative, extname, resolve } from 'node:path'

const args = process.argv.slice(2)
const jsonMode = args.includes('--json')
const strict = args.includes('--strict')
const fixMode = args.includes('--fix')
const dirFlag = args.indexOf('--dir')
if (dirFlag < 0 || !args[dirFlag + 1]) {
  console.error('用法: node scripts/lint-h5.mjs --dir <产物目录> [--json] [--strict] [--fix]')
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

function checkCssUrls(file, text) {
  for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
    const value = m[1].trim()
    if (/^(?:(?:https?|ftp):\/\/|\/\/)/i.test(value) && !/^\/\/(localhost|127\.0\.0\.1)/i.test(value)) {
      add('error', 'external-url-in-css', file, lineAt(text, m.index), `CSS 中禁止外域资源：${value.slice(0, 120)}`)
    }
    if (value.startsWith('/') && !value.startsWith('//')) {
      add('error', 'root-absolute-path-in-css', file, lineAt(text, m.index), `CSS 中禁止根绝对路径：${value.slice(0, 120)}`)
    }
  }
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

  // CSS url() 外域（内联 style 与外部 .css 用同一套规则）
  checkCssUrls(file, text)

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

// 浏览器存储的可修规则（单独列出，--fix 替换用）
const STORAGE_PATTERN = /(?:\bwindow\s*\.\s*)?(?:localStorage|sessionStorage)/g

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

// ---------- --fix 自动修复 ----------
//
// 只做机械可安全改写的修复；修完重新跑同一套检查，残留的 error 进 unfixable 并给出原因。
//   inline-script             内联 <script> 正文外置成 ./__inline-N.js，原位置换成 <script src>
//   script-src-with-body      带 src 又带正文：正文外置，保留 src
//   inline-event-handler      行内 onclick 等改成 data-onN，并插入事件桥 __inline-event-bridge.js
//   external-url              script/link 等外域引用整条删除；img/source 换成 1px 占位图；其余属性改成 #
//   protocol-relative-url     同上
//   root-absolute-path        /xxx 改成 ./xxx
//   root-absolute-path-in-css / external-url-in-css：CSS url() 同步处理
//   browser-storage           localStorage/sessionStorage 换成 window.__XhsStorage 包装（平台 Storage，不回退浏览器）

const fixes = []     // {file, rule, line, before, after}
const unfixable = [] // {file, rule, line, reason}

const UNFIXABLE_REASONS = {
  eval: 'eval 会执行任意代码，无法机械改写，需删掉并改成普通函数或查表',
  'new-function': 'new Function 等价 eval，需改成静态函数',
  wasm: '容器不支持 WebAssembly，需换纯 JS 实现',
  fetch: '页面不能联网，需改成包内静态数据或平台 API',
  xhr: '页面不能联网，需改成包内静态数据或平台 API',
  websocket: '页面不能联网，需删掉实时连接逻辑',
  sse: '页面不能联网，需删掉流式连接逻辑',
  'send-beacon': '页面不能联网，需删掉上报逻辑',
  clipboard: '改用可选中文本或平台分享能力',
  'web-geolocation': '改用平台 getLocation',
  'window-open': '容器内不能开新窗口，需改成页内提示或平台分享',
  'wake-lock': '改用平台 setKeepScreenOn',
  'worker-type': '只支持 classic Dedicated Worker',
  'module-worker': '不支持 module Worker，需改为 classic 脚本',
  'javascript-uri': '需改成 addEventListener 逻辑（自动改写有风险）',
  'forbidden-element-iframe': '需删掉 iframe 逻辑',
  'forbidden-element-object': '需删掉 object 嵌入',
  'forbidden-element-embed': '需删掉 embed 嵌入',
  'forbidden-element-base': '需删掉 <base>',
  'missing-index': '需手动补 ZIP 根目录的 index.html',
  'multiple-entry-html': '需手动删掉多余的根目录 HTML，只留 index.html',
  'missing-referenced-file': '引用的文件不在产物中，需补文件或改正路径（大小写敏感）',
  'non-regular-file': '产物里不能有符号链接等非普通文件，需手动替换',
  'disallowed-file-type': '该扩展名不能上传，需移除或转成允许的类型',
  'invalid-json': 'JSON 语法错误需手动修，不动它以免写坏数据'
}

const FIXABLE_RULES = new Set([
  'inline-script', 'script-src-with-body', 'inline-event-handler',
  'external-url', 'protocol-relative-url', 'root-absolute-path',
  'root-absolute-path-in-css', 'external-url-in-css', 'browser-storage'
])

function reasonOf(rule) {
  return UNFIXABLE_REASONS[rule] || '无法自动修复，需手动处理'
}

function markUnfixable(file, rule, line) {
  if (unfixable.some((u) => u.file === file && u.rule === rule && u.line === line)) return
  unfixable.push({ file, rule, line: line || 0, reason: reasonOf(rule) })
}

function record(file, rule, line, before, after) {
  fixes.push({ file, rule, line: line || 0, before: String(before).slice(0, 120), after: String(after).slice(0, 120) })
}

const PLACEHOLDER_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

// 平台 Storage 包装：平台可用时读写平台 Storage，不可用时只保留本次会话内存态。
// 绝不回退到浏览器存储 —— 浏览器存储本身正是 lint 要拦的行为。
const STORAGE_SHIM = `// added by lint-h5 --fix: browser storage -> platform Storage wrapper (no browser storage fallback)
(function (global) {
  function platform() {
    var p = global.XhsPlatform || (global.xhs && global.xhs.miniTool) || null;
    if (!p || typeof p.getMiniToolForClient !== "function") return null;
    return p;
  }
  function call(name, args) {
    var p = platform();
    if (!p) return Promise.resolve({ ok: false, unavailable: true });
    return Promise.resolve(p.getMiniToolForClient(9460, ["getStorage", "setStorage", "removeStorage"])).then(function (mt) {
      if (!mt || typeof mt[name] !== "function") return { ok: false, unavailable: true };
      return Promise.resolve(mt[name](args)).then(function (res) { return { ok: true, res: res }; });
    }).catch(function (err) { return { ok: false, err: err }; });
  }
  function makeArea() {
    var mem = {};
    var ids = [];
    function readBack(k) {
      call("getStorage", { key: k }).then(function (r) {
        var d = r && r.res && (r.res.data !== undefined ? r.res.data : r.res.value);
        if (d !== undefined && d !== null) mem[k] = String(d);
      }, function () {});
    }
    return {
      getItem: function (key) {
        var k = String(key);
        if (Object.prototype.hasOwnProperty.call(mem, k)) return mem[k];
        readBack(k);
        return null;
      },
      setItem: function (key, value) {
        var k = String(key);
        mem[k] = String(value);
        if (ids.indexOf(k) < 0) ids.push(k);
        call("setStorage", { key: k, data: String(value) });
      },
      removeItem: function (key) {
        var k = String(key);
        delete mem[k];
        var i = ids.indexOf(k);
        if (i >= 0) ids.splice(i, 1);
        call("removeStorage", { key: k });
      },
      clear: function () { mem = {}; ids = []; call("clearStorage", {}); },
      key: function (i) { return ids[i] || null; },
      get length() { return ids.length; }
    };
  }
  global.__XhsStorage = { local: makeArea(), session: makeArea() };
}(window));`

// 行内事件桥：把 data-onN 还原成 DOM 自定义事件 inline:<attr>:<handler>，
// 业务脚本可 window.addEventListener("inline:data-onclick:go", ...) 接管。
const EVENT_BRIDGE = `// added by lint-h5 --fix: inline attribute events -> dispatched DOM custom events
(function (global) {
  var doc = global.document;
  if (!doc || !doc.addEventListener) return;
  var ATTR = /^data-on([a-z]+)$/i;
  function dispatch(el, attrName, code) {
    var m = /^\\s*([A-Za-z_$][\\w$.]*)\\s*\\(/.exec(code || "");
    var evtName = "inline:" + attrName + ":" + (m ? m[1] : "expr");
    var evt;
    try {
      evt = new global.Event(evtName, { bubbles: true });
    } catch (e) {
      evt = doc.createEvent("Event");
      evt.initEvent(evtName, true, false);
    }
    evt.inlineCode = code || "";
    el.dispatchEvent(evt);
  }
  function bind(el) {
    var attrs = el.attributes;
    if (!attrs) return;
    for (var i = 0; i < attrs.length; i += 1) {
      var a = attrs[i];
      var m = ATTR.exec(a.name);
      if (!m) continue;
      (function (type, name, code) {
        el.addEventListener(type, function () { dispatch(el, name, code); });
      }(m[1].toLowerCase(), a.name, a.value));
    }
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    var nodes = root.querySelectorAll("[data-onclick],[data-oninput],[data-onchange],[data-onsubmit]");
    for (var i = 0; i < nodes.length; i += 1) bind(nodes[i]);
  }
  if (doc.readyState !== "loading") scan(doc);
  else doc.addEventListener("DOMContentLoaded", function () { scan(doc); });
}(window));`

// 收集所有命中并按行号回调改写，再一次性拼接（避免边扫边替换导致索引错位）。
function rewrite(text, regex, onMatch) {
  const parts = []
  for (const m of text.matchAll(regex)) {
    const replace = onMatch(m, lineAt(text, m.index))
    if (replace === null || replace === undefined || replace === m[0]) continue
    parts.push({ start: m.index, end: m.index + m[0].length, replace })
  }
  if (parts.length === 0) return text
  let out = ''
  let pos = 0
  for (const p of parts) {
    if (p.start < pos) continue
    out += text.slice(pos, p.start) + p.replace
    pos = p.end
  }
  return out + text.slice(pos)
}

const STORAGE_IDENT = /(?:\bwindow\s*\.\s*)?(?:localStorage|sessionStorage)/g
const REMOTE_VALUE = /^(?:https?|ftp):\/\/|\/\/[^/]/i

function fixHtmlText(file, text) {
  const created = []
  let seq = 0

  // 1) 内联脚本 / 带 src 又带正文
  let out = rewrite(text, /<script(?![^>]*\btype\s*=\s*["']?(?:application\/json|application\/ld\+json)["']?)([^>]*)>([\s\S]*?)<\/script>/gi, (m, line) => {
    const attrs = m[1] || ''
    const body = m[2].trim()
    const srcAttr = attrs.match(/\ssrc\s*=\s*["']([^"']*)["']/i)
    if (srcAttr) {
      if (body.length === 0) return null
      seq += 1
      const name = `__inline-${seq}.js`
      created.push({ name, body })
      const tag = `<script${attrs}></script>`
      record(file, 'script-src-with-body', line, m[0].slice(0, 80), tag)
      return tag
    }
    if (body.length === 0) return null
    seq += 1
    const name = `__inline-${seq}.js`
    created.push({ name, body })
    const tag = `<script src="./${name}"></script>`
    record(file, 'inline-script', line, m[0].slice(0, 80), tag)
    return tag
  })

  // 2) 行内事件 -> data-onN
  out = rewrite(out, /<[a-zA-Z][^>]*>/g, (m, line) => {
    if (/<\/?script/i.test(m[0])) return null
    const hit = m[0].match(/\s(on([a-z]+))\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    if (!hit) return null
    const type = hit[2].toLowerCase()
    const code = hit[3] !== undefined ? hit[3] : hit[4] !== undefined ? hit[4] : hit[5]
    const replaced = m[0].replace(hit[0], ` data-on${type}="${code.replace(/"/g, '&quot;')}"`)
    record(file, 'inline-event-handler', line, hit[0].trim(), `data-on${type}="${code.slice(0, 60)}"`)
    return replaced
  })

  // 3a) 外域引用所在的整个标签：script/link 等删除，img/source 换 1px 占位
  out = rewrite(out, /<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?\b(src|href|poster|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>(?:[\s\S]*?<\/\1>)?/g, (m, line) => {
    const kind = m[1].toLowerCase()
    const value = (m[3] !== undefined ? m[3] : m[4] || '').trim()
    if (!REMOTE_VALUE.test(value)) return null
    const replaced = m[0].replace(/(\b(?:src|srcset)\s*=\s*)(["'])[^"']*\2/i, `$1"${PLACEHOLDER_PNG}"`)
    if (kind === 'img' || kind === 'source') {
      record(file, 'external-url', line, m[0].slice(0, 100), PLACEHOLDER_PNG.slice(0, 60))
      return replaced
    }
    record(file, 'external-url', line, m[0].slice(0, 100), '(删除)')
    return ''
  })

  // 3b) 剩下的属性值：外域 / 协议相对 -> #，根绝对 -> ./xxx
  out = rewrite(out, /(\b(?:src|href|action|poster|data|srcset)\s*=\s*)(["'])([^"']*)\2/gi, (m, line) => {
    const value = m[3].trim()
    if (!value) return null
    if (REMOTE_VALUE.test(value)) {
      record(file, 'external-url', line, m[0].slice(0, 100), `${m[2]}#${m[2]}`)
      return `${m[1]}${m[2]}#${m[2]}`
    }
    if (value.startsWith('/') && !value.startsWith('//')) {
      record(file, 'root-absolute-path', line, m[0].slice(0, 100), `${m[2]}.${value}${m[2]}`)
      return `${m[1]}${m[2]}.${value}${m[2]}`
    }
    return null
  })

  return { text: out, created }
}

function fixCssText(file, text, fileDir) {
  const depth = fileDir ? fileDir.split('/').filter(Boolean).length : 0
  const out = rewrite(text, /url\(\s*(['"]?)([^'")]+)(['"]?)\s*\)/gi, (m, line) => {
    const value = m[2].trim()
    if (!value) return null
    if (REMOTE_VALUE.test(value) && !/^\/\/(localhost|127\.0\.0\.1)/.test(value)) {
      record(file, 'external-url-in-css', line, m[0].slice(0, 100), PLACEHOLDER_PNG.slice(0, 60))
      return `url(${PLACEHOLDER_PNG})`
    }
    if (value.startsWith('/') && !value.startsWith('//')) {
      const rel = depth === 0 ? './' + value.replace(/^\//, '') : '../'.repeat(depth) + value.replace(/^\//, '')
      record(file, 'root-absolute-path-in-css', line, m[0].slice(0, 100), `url(${rel})`)
      return `url(${m[1]}${rel}${m[3]})`
    }
    return null
  })
  return { text: out, created: [] }
}

function fixJsText(file, text) {
  const hits = Array.from(text.matchAll(STORAGE_IDENT))
  if (hits.length === 0) return { text, storage: false }
  for (const h of hits) {
    record(file, 'browser-storage', lineAt(text, h.index), h[0], h[0].includes('sessionStorage') ? 'window.__XhsStorage.session' : 'window.__XhsStorage.local')
  }
  const out = text.replace(STORAGE_IDENT, (m) => (/sessionStorage/.test(m) ? 'window.__XhsStorage.session' : 'window.__XhsStorage.local'))
  return { text: out, storage: true }
}

function insertBeforeFirstScript(html, tag) {
  const m = /<script\b[^>]*\bsrc\s*=/.exec(html)
  if (m) return html.slice(0, m.index) + tag + '\n' + html.slice(m.index)
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, tag + '\n</head>')
  const body = /<body[^>]*>/.exec(html)
  if (body) return html.slice(0, body.index + body[0].length) + '\n' + tag + html.slice(body.index + body[0].length)
  return tag + '\n' + html
}

async function fileExists(p) {
  return stat(p).then(() => true, () => false)
}

// 执行一轮修复：读全部文本 → 逐文件改写 → 落盘（含新建外置文件与桥脚本）
async function applyFixes(rels) {
  const texts = new Map()
  for (const p of rels) {
    const ext = extname(p).toLowerCase()
    if (TEXT_EXT.has(ext)) texts.set(p, await readFile(join(ROOT, p), 'utf8'))
  }
  const htmlFiles = Array.from(texts.keys()).filter((p) => extname(p).toLowerCase() === '.html')
  const created = []
  let needBridge = false
  let needShim = false

  for (const [p, text] of texts) {
    const ext = extname(p).toLowerCase()
    const dirOf = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''
    if (ext === '.html') {
      const r = fixHtmlText(p, text)
      texts.set(p, r.text)
      created.push(...r.created)
      if (/\bdata-on[a-z]+\s*=/i.test(r.text)) needBridge = true
    } else if (ext === '.css') {
      const r = fixCssText(p, text, dirOf)
      texts.set(p, r.text)
    } else if (ext === '.js') {
      const r = fixJsText(p, text)
      texts.set(p, r.text)
      if (r.storage) needShim = true
    }
  }

  for (const c of created) {
    let name = c.name
    let i = 1
    while (rels.includes(name) || await fileExists(join(ROOT, name))) {
      i += 1
      name = c.name.replace(/\.js$/, `-${i}.js`)
    }
    await writeFile(join(ROOT, name), c.body + '\n', 'utf8')
    rels.push(name)
  }

  if (needBridge && !rels.includes('__inline-event-bridge.js')) {
    await writeFile(join(ROOT, '__inline-event-bridge.js'), EVENT_BRIDGE + '\n', 'utf8')
    rels.push('__inline-event-bridge.js')
    for (const p of htmlFiles) {
      const t = texts.get(p)
      if (t && /\bdata-on[a-z]+\s*=/i.test(t) && !t.includes('__inline-event-bridge.js')) {
        texts.set(p, insertBeforeFirstScript(t, '<script src="./__inline-event-bridge.js"></script>'))
      }
    }
  }
  if (needShim && !rels.includes('__storage-shim.js')) {
    await writeFile(join(ROOT, '__storage-shim.js'), STORAGE_SHIM + '\n', 'utf8')
    rels.push('__storage-shim.js')
    for (const p of htmlFiles) {
      const t = texts.get(p)
      if (t && !t.includes('__storage-shim.js')) {
        texts.set(p, insertBeforeFirstScript(t, '<script src="./__storage-shim.js"></script>'))
      }
    }
  }

  for (const p of rels) {
    const ext = extname(p).toLowerCase()
    if ((ext === '.html' || ext === '.css' || ext === '.js') && texts.has(p)) {
      await writeFile(join(ROOT, p), texts.get(p), 'utf8')
    }
  }
  return fixes.length > 0
}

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

function dedupe() {
  const seen = new Set()
  for (let i = findings.length - 1; i >= 0; i -= 1) {
    const f = findings[i]
    const key = `${f.level}|${f.rule}|${f.file}|${f.line}|${f.message}`
    if (seen.has(key)) findings.splice(i, 1)
    else seen.add(key)
  }
}

async function collect(rels) {
  const files = await walk(ROOT)
  for (const f of files) {
    const p = relative(ROOT, f).replace(/\\/g, '/')
    if (!rels.includes(p)) rels.push(p)
  }
  return rels
}

async function runChecks(rels) {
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
    if (ext === '.css') checkCssUrls(p, text)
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
}

async function main() {
  const rootStat = await stat(ROOT).catch(() => null)
  if (!rootStat) {
    console.error(`目录不存在: ${ROOT}`)
    process.exit(2)
  }
  if (!rootStat.isDirectory()) {
    console.error(`不是目录: ${ROOT}`)
    process.exit(2)
  }

  const rels = []
  await collect(rels)

  // --fix：先修一轮，再重新收集文件、重跑同一套检查；残留 error 进 unfixable
  if (fixMode) {
    findings.length = 0
    const changed = await applyFixes(rels)
    findings.length = 0
    await collect(rels)
    await runChecks(rels)
    dedupe()
    for (const f of findings) {
      if (f.level === 'error' && !FIXABLE_RULES.has(f.rule)) markUnfixable(f.file, f.rule, f.line)
    }
    if (changed && !jsonMode) {
      console.log(`\n--fix 已改写 ${fixes.length} 处（${Array.from(new Set(fixes.map((f) => f.rule))).join(', ')}）`)
    }
  } else {
    await runChecks(rels)
    dedupe()
  }

  const errors = findings.filter((f) => f.level === 'error')
  const warnings = findings.filter((f) => f.level === 'warning')

  if (jsonMode) {
    const payload = {
      ok: errors.length === 0 && (!strict || warnings.length === 0),
      root: ROOT,
      files: rels.length,
      errors: errors.length,
      warnings: warnings.length,
      findings,
      note: '静态检查通过不代表容器/真机验收通过，仍需模拟器与真机验证。'
    }
    if (fixMode) {
      payload.fixed = fixes
      payload.unfixable = unfixable
    }
    console.log(JSON.stringify(payload, null, 2))
  } else {
    if (fixMode) {
      for (const f of fixes) console.log(`FIXED ${f.file}${f.line ? ':' + f.line : ''} [${f.rule}] ${f.before} -> ${f.after}`)
      if (unfixable.length) {
        console.log('\n以下 error 无法自动修复，需手动改：')
        for (const u of unfixable) console.log(`MANUAL ${u.file}${u.line ? ':' + u.line : ''} [${u.rule}] ${u.reason}`)
      }
    }
    const tag = (f) => `${f.level === 'error' ? 'ERROR' : 'WARN '} ${f.file}${f.line ? ':' + f.line : ''} [${f.rule}] ${f.message}`
    for (const f of findings) console.log(tag(f))
    console.log(`\n检查 ${rels.length} 个文件：${errors.length} error，${warnings.length} warning`)
    if (errors.length === 0) console.log('静态检查通过（仍需模拟器/真机验收）。')
  }
  process.exitCode = errors.length > 0 || (strict && warnings.length > 0) ? 1 : 0
}

await main()
