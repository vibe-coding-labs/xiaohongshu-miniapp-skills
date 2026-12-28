#!/usr/bin/env node
// lint-h5 --fix 自动修复自测：内联脚本 / 行内事件 / 外域 URL / 根绝对路径 / 浏览器存储。
// 不可自动修的错误（eval / new Function / WASM）必须仍然报 error，并输出说明。
// 用法：node scripts/test-fix.mjs   （regress 里作为独立一项跑）
// 退出码：0 全部通过；1 有失败。

import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const HERE = dirname(fileURLToPath(import.meta.url))
const LINT = join(HERE, 'lint-h5.mjs')

let passed = 0
let failed = 0
function check(name, ok, detail = '') {
  if (ok) {
    passed += 1
    console.log(`PASS ${name}`)
  } else {
    failed += 1
    console.log(`FAIL ${name}${detail ? ' — ' + detail : ''}`)
  }
}

function lint(dir, ...extra) {
  const r = spawnSync(process.execPath, [LINT, '--dir', dir, ...extra], { encoding: 'utf8' })
  let json = null
  if (extra.includes('--json')) {
    try { json = JSON.parse(r.stdout) } catch { json = null }
  }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json }
}

// ---------- 样本 A：全部可自动修 ----------
const SAMPLE_A_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>可修样本</title>
<script>
window.__booted = true
function go() { document.getElementById('status').textContent = 'ok' }
</script>
<link rel="stylesheet" href="/styles/app.css">
</head>
<body>
<h1 onclick="go()">点我</h1>
<button onclick="go()">再点</button>
<img src="https://cdn.example.com/a.png" alt="外域">
<img src="/img/b.png" alt="根绝对">
<p id="status">等待</p>
<script src="https://cdn.example.com/lib.js"></script>
</body>
</html>
`
const SAMPLE_A_JS = `function go() {
  document.getElementById('status').textContent = 'ok'
}
localStorage.setItem('count', '1')
var saved = sessionStorage.getItem('count')
document.getElementById('status').textContent = 'localStorage ok'
`
const SAMPLE_A_CSS = `body { background: url(/img/bg.png) no-repeat; }
.card { color: #333; }
`

// ---------- 样本 B：含不可自动修的错误 ----------
const SAMPLE_B_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>不可修样本</title>
<script>
window.__x = 1
</script>
</head>
<body>
<button onclick="run()">跑</button>
<p id="status">等待</p>
<script src="run.js"></script>
</body>
</html>
`
const SAMPLE_B_JS = `function run() {
  eval('var a = 1')
  var f = new Function('return 2')
  var wasmOk = typeof WebAssembly
  document.getElementById('status').textContent = 'ran'
}
`

async function makeSample(base, name, files) {
  const dir = join(base, name)
  await mkdir(dir, { recursive: true })
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(dirname(join(dir, rel)), { recursive: true })
    await writeFile(join(dir, rel), text, 'utf8')
  }
  return dir
}

async function main() {
  const base = await mkdtemp(join(tmpdir(), 'minitool-fix-'))
  try {
    // ---------- 段 0：未修前样本 A 有 error ----------
    const sampleA = await makeSample(base, 'sample-a', {
      'index.html': SAMPLE_A_HTML,
      'styles/app.css': SAMPLE_A_CSS,
      'app.js': SAMPLE_A_JS,
      // 修复会把 /img/b.png 改成 ./img/b.png、/img/bg.png 改成 ../img/bg.png，
      // 目标文件必须真实存在，否则会留下 missing-referenced-file
      'img/b.png': 'placeholder',
      'img/bg.png': 'placeholder'
    })
    const before = lint(sampleA, '--json')
    const beforeRules = before.json ? before.json.findings.filter((f) => f.level === 'error').map((f) => f.rule).sort() : []
    check('段0 样本A 未修复前有 error', before.status === 1 && before.json && before.json.errors >= 5, JSON.stringify(beforeRules))
    for (const rule of ['inline-script', 'inline-event-handler', 'external-url', 'root-absolute-path', 'root-absolute-path-in-css']) {
      check(`段0 样本A 未修复前命中 ${rule}`, beforeRules.includes(rule), `实际：${beforeRules.join(', ')}`)
    }

    // ---------- 段 1：--fix 修到 0 error ----------
    const fix = lint(sampleA, '--fix', '--json')
    check('段1 --fix 退出码 0', fix.status === 0, fix.stderr)
    check('段1 --fix 输出可解析 JSON', fix.json !== null, (fix.stdout || fix.stderr).slice(0, 200))
    check('段1 --fix 后 errors === 0', fix.json && fix.json.errors === 0, fix.json ? String(fix.json.errors) : 'no json')

    const fixed = fix.json && Array.isArray(fix.json.fixed) ? fix.json.fixed : []
    check('段1 --fix --json 含 fixed 数组', fixed.length >= 5, `实际 ${fixed.length} 条`)
    const FIXED_RULES = ['inline-script', 'inline-event-handler', 'external-url', 'root-absolute-path', 'root-absolute-path-in-css', 'browser-storage']
    for (const rule of FIXED_RULES) {
      check(`段1 fixed 数组含 rule=${rule}`, fixed.some((f) => f.rule === rule), fixed.map((f) => f.rule).join(', '))
    }
    for (const entry of fixed) {
      const keys = ['file', 'rule', 'line', 'before', 'after'].filter((k) => Object.prototype.hasOwnProperty.call(entry, k))
      check(`段1 fixed 条目 ${entry.rule} 字段齐全（file/rule/line/before/after）`, keys.length === 5, keys.join(','))
      if (keys.length === 5) {
        check(`段1 fixed 条目 ${entry.rule} line ≥ 1`, Number.isInteger(entry.line) && entry.line >= 1, String(entry.line))
        check(`段1 fixed 条目 ${entry.rule} before 与 after 不同`, String(entry.before) !== String(entry.after), `${entry.before} -> ${entry.after}`)
      }
    }

    // 修复后的文件内容
    const htmlAfter = await readFile(join(sampleA, 'index.html'), 'utf8')
    const jsAfter = await readFile(join(sampleA, 'app.js'), 'utf8')
    const cssAfter = await readFile(join(sampleA, 'styles/app.css'), 'utf8')

    check('段1 内联脚本已外置为 __inline-1.js 并带 src', /<script\s+src="\.\/__inline-1\.js">/.test(htmlAfter) && !/<script>[\s\S]*?window\.__booted/i.test(htmlAfter))
    const inlineFile = await readFile(join(sampleA, '__inline-1.js'), 'utf8').catch(() => '')
    check('段1 外置文件保留了原脚本正文', inlineFile.includes('window.__booted'), inlineFile.slice(0, 80))
    check('段1 行内事件已改写为 data-onclick', /<h1 data-onclick="go\(\)">点我<\/h1>/.test(htmlAfter) && /<button data-onclick="go\(\)">再点<\/button>/.test(htmlAfter))
    const bridgePath = join(sampleA, '__inline-event-bridge.js')
    const bridgeSource = await readFile(bridgePath, 'utf8').catch(() => '')
    check('段1 生成的事件桥脚本存在且用 addEventListener', bridgeSource.includes('addEventListener') && bridgeSource.includes('dispatchEvent') && /data-on/i.test(bridgeSource), bridgeSource.slice(0, 120))
    check('段1 HTML 已引入事件桥脚本', htmlAfter.includes('<script src="./__inline-event-bridge.js"></script>'))
    check('段1 用到浏览器存储时 HTML 引入平台 Storage 包装', htmlAfter.includes('<script src="./__storage-shim.js"></script>'))
    check('段1 外域 img src 已改为本地 data URI', /src="data:image\/png;base64,[^"]+"/.test(htmlAfter) && !htmlAfter.includes('cdn.example.com/a.png'))
    check('段1 外域 script 引用已删除', !htmlAfter.includes('cdn.example.com/lib.js'))
    check('段1 根绝对 href 已改为相对路径', htmlAfter.includes('href="./styles/app.css"') && !htmlAfter.includes('href="/styles/app.css"'))
    check('段1 根绝对 img src 已改为相对路径', htmlAfter.includes('src="./img/b.png"'))
    check('段1 CSS url() 根绝对路径已改为相对', !cssAfter.includes('url(/img/bg.png)') && /url\(\s*(?:'|")?[./]*img\/bg\.png/.test(cssAfter), cssAfter)
    check('段1 localStorage/sessionStorage 已替换为平台 Storage', !/localStorage|sessionStorage/.test(jsAfter), jsAfter.slice(0, 200))
    check('段1 替换后保留原来的键名', jsAfter.includes("'count'"), jsAfter.slice(0, 300))

    // 再跑一次不带 --fix 的检查必须 0 error
    const after = lint(sampleA, '--json')
    check('段1 修复后重跑 lint errors === 0', after.json && after.json.errors === 0, after.json ? after.json.findings.map((f) => f.rule).join(', ') : after.stderr)
    check('段1 修复后重跑 lint 退出码 0', after.status === 0, String(after.status))
    const syntax = spawnSync(process.execPath, ['--check', join(sampleA, 'app.js')], { encoding: 'utf8' })
    const syntaxInline = spawnSync(process.execPath, ['--check', join(sampleA, '__inline-1.js')], { encoding: 'utf8' })
    check('段1 修复后的 JS 语法正确', syntax.status === 0 && syntaxInline.status === 0, (syntax.stderr || syntaxInline.stderr || '').slice(0, 200))

    // ---------- 段 1b：幂等 ----------
    const again = lint(sampleA, '--fix', '--json')
    check('段1b 再跑一次 --fix 不再产生改写（幂等）', again.status === 0 && again.json && again.json.fixed.length === 0, again.json ? JSON.stringify(again.json.fixed).slice(0, 200) : 'no json')

    // ---------- 段 2：不可自动修的错误保持 ----------
    const sampleB = await makeSample(base, 'sample-b', {
      'index.html': SAMPLE_B_HTML,
      'run.js': SAMPLE_B_JS
    })
    const fixB = lint(sampleB, '--fix', '--json')
    check('段2 含 eval 的样本 --fix 退出码 1', fixB.status === 1, String(fixB.status))
    check('段2 仍是 error 的规则含 eval / new-function / wasm', fixB.json && ['eval', 'new-function', 'wasm'].every((r) => fixB.json.findings.some((f) => f.rule === r && f.level === 'error')), fixB.json ? fixB.json.findings.map((f) => f.rule + ':' + f.level).join(', ') : 'no json')
    const unfixable = fixB.json && Array.isArray(fixB.json.unfixable) ? fixB.json.unfixable : []
    check('段2 --json 输出 unfixable 数组（含 rule 与说明）', unfixable.length >= 3 && unfixable.every((u) => u.rule && typeof u.reason === 'string' && u.reason.length > 0), JSON.stringify(unfixable).slice(0, 200))
    check('段2 可修的行内事件在含 eval 样本里仍被修掉', fixB.json && !fixB.json.findings.some((f) => f.rule === 'inline-event-handler'))
    const htmlB = await readFile(join(sampleB, 'index.html'), 'utf8')
    check('段2 eval 样本的内联脚本仍被外置', /<script\s+src="\.\/__inline-1\.js">/.test(htmlB), htmlB.slice(0, 300))
    const jsB = await readFile(join(sampleB, 'run.js'), 'utf8')
    check('段2 eval/new Function/WASM 源码未被改写', jsB.includes("eval('var a = 1')") && jsB.includes('new Function') && jsB.includes('WebAssembly'), jsB)

    // 文本模式也给一段说明
    const fixBPlain = lint(sampleB, '--fix')
    check('段2 --fix 文本模式提示不可自动修复', /无法自动修复|需手动/.test(fixBPlain.stdout), fixBPlain.stdout.split('\n').slice(-3).join(' | '))

    // ---------- 段 3：干净样本 ----------
    const clean = await makeSample(base, 'clean', {
      'index.html': `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>干净</title></head><body><p id="status">ok</p><script src="./app.js"></script></body></html>`,
      'app.js': `document.getElementById('status').textContent = 'ok'\n`
    })
    const fixClean = lint(clean, '--fix', '--json')
    check('段3 干净样本 --fix 退出码 0 且 fixed 为空', fixClean.status === 0 && fixClean.json && Array.isArray(fixClean.json.fixed) && fixClean.json.fixed.length === 0, fixClean.json ? JSON.stringify(fixClean.json.fixed) : 'no json')

    // ---------- 段 4：--fix 不写坏无法识别的文件 ----------
    const bad = await makeSample(base, 'bad-json', { 'index.html': '<!doctype html><html><body><p>x</p></body></html>', 'data.json': '{not json' })
    const fixBad = lint(bad, '--fix', '--json')
    check('段4 非法 JSON 在 --fix 下仍报 error（不改文件）', fixBad.json && fixBad.json.findings.some((f) => f.rule === 'invalid-json' && f.level === 'error'), fixBad.json ? fixBad.json.findings.map((f) => f.rule).join(', ') : '')

    console.log(`\n${passed}/${passed + failed} 通过`)
    if (failed > 0) process.exit(1)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
}

await main()
