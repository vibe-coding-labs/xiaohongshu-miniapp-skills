#!/usr/bin/env node
// 一句话生成小工具：按场景拼装一份完整可运行的小工具目录。
//
// 用法：
//   node scripts/new-demo.mjs --list                     列出全部场景（中文名 / 用途 / 所需能力）
//   node scripts/new-demo.mjs --match "做个投票器"        按关键词找到最合适的场景
//   node scripts/new-demo.mjs --scene counter --dir ./my-counter
//   node scripts/new-demo.mjs --scene counter --dir ./x --name "我的计数器"
//   node scripts/new-demo.mjs --scene counter --dir ./x --force         覆盖已存在的目录
//   node scripts/new-demo.mjs --scene counter --dir ./x --no-verify     跳过生成后的 lint + pack
//
// 场景定义在 templates/recipes/<id>/：meta.json（场景元数据）、body.html（内容区）、
// style.css（场景样式）、app.js（业务脚本，可读 window.__MINITOOL_DEMO_TUNING__ 缩短动画）。
// 生成器负责拼 index.html、复制 platform.js 与场景声明的本地库、替换包名，
// 然后自动跑 lint-h5（必须 0 error）与 pack（ZIP ≤ 2 MiB），并打印预览/打包命令。
//
// 退出码：0 生成并自检通过；1 生成后 lint/pack 失败；2 用法错误或目标已存在。

import { readFile, writeFile, readdir, mkdir, stat, rm } from 'node:fs/promises'
import { dirname, join, relative, resolve, basename } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const HERE = dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = resolve(HERE, '..')
const TEMPLATES_DIR = join(SKILL_DIR, 'templates')
const RECIPES_DIR = join(TEMPLATES_DIR, 'recipes')
const DEMOS_DIR = join(TEMPLATES_DIR, 'demos')
const SHARED_DIR = join(TEMPLATES_DIR, '_shared')
const LINT = join(HERE, 'lint-h5.mjs')
const PACK = join(HERE, 'pack.mjs')
const MAX_ZIP_BYTES = 2 * 1024 * 1024

const MANIFEST = JSON.parse(await readFile(join(TEMPLATES_DIR, 'manifest.json'), 'utf8'))
// 库 id → 文件（生成时按场景声明取，复制到项目根，与 index.html 同层）
const LIB_FILES = {}
for (const lib of MANIFEST.libraries) LIB_FILES[lib.name] = join(SKILL_DIR, lib.file)

const args = process.argv.slice(2)

function fail(message, code = 2) {
  console.error(message)
  process.exit(code)
}

function readArg(flag) {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : undefined
}

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

async function readScenes() {
  let entries
  try {
    entries = await readdir(RECIPES_DIR, { withFileTypes: true })
  } catch {
    return fail(`场景目录不存在: ${RECIPES_DIR}`)
  }
  const scenes = []
  for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const dir = join(RECIPES_DIR, entry.name)
    let meta
    try {
      meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8'))
    } catch (error) {
      fail(`场景 ${entry.name} 的 meta.json 读不到或不是合法 JSON：${error.message}`)
    }
    meta.id = entry.name
    meta.dir = dir
    scenes.push(meta)
  }
  return scenes
}

// 中文关键词匹配：需求里命中越多关键词分越高，同分看词长（长的更具体）。
function scoreScene(scene, text) {
  const lower = String(text || '').toLowerCase()
  let score = 0
  for (const word of scene.keywords || []) {
    if (word && lower.includes(String(word).toLowerCase())) score += String(word).length
  }
  return score
}

function describe(scene) {
  return `${scene.title}（${scene.id}）\n    用途：${scene.use}\n    能力：${(scene.capabilities || []).join('、') || '无'}`
}

if (args.includes('--help') || args.includes('-h')) {
  console.log(`用法:
  node scripts/new-demo.mjs --list                     列出全部场景
  node scripts/new-demo.mjs --match "<一句话需求>"       按关键词找场景
  node scripts/new-demo.mjs --scene <场景> --dir <目录>  生成完整小工具
  node scripts/new-demo.mjs --scene <场景> --dir <目录> --name <标题> [--force] [--no-verify]`)
  process.exit(0)
}

const scenes = await readScenes()
if (!scenes.length) fail('没有任何场景定义（templates/recipes/ 为空）')

if (args.includes('--list')) {
  console.log(`可用场景（${scenes.length} 个）：\n`)
  for (const scene of scenes) {
    console.log(describe(scene))
    console.log(`    关键词：${(scene.keywords || []).join('、')}`)
    console.log(`    主按钮：${scene.primaryAction || '(无)'}`)
    console.log('')
  }
  console.log('示例：\n  node scripts/new-demo.mjs --scene counter --dir ./my-counter')
  process.exit(0)
}

const matchText = readArg('--match')
if (matchText) {
  const ranked = scenes
    .map((scene) => ({ scene, score: scoreScene(scene, matchText) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
  if (!ranked.length) {
    fail(`没有场景匹配「${matchText}」，可用场景：${scenes.map((s) => s.id).join(', ')}（--list 看详情）`)
  }
  console.log(`「${matchText}」最接近的场景：\n`)
  for (const { scene, score } of ranked.slice(0, 3)) console.log(`  [${score} 分] ${scene.id} — ${scene.title}：${scene.use}`)
  console.log(`\n生成命令：\n  node scripts/new-demo.mjs --scene ${ranked[0].scene.id} --dir ./my-${ranked[0].scene.id}`)
  process.exit(0)
}

const sceneName = readArg('--scene')
const destArg = readArg('--dir')
const title = readArg('--name')
const force = args.includes('--force')
const noVerify = args.includes('--no-verify')
// --asset：把场景渲染成 skill 自带的 demo 资产（templates/demos/<id>），供 test-templates 冒烟
const assetMode = args.includes('--asset')

if (!sceneName) fail(`缺少 --scene（可用场景：${scenes.map((s) => s.id).join(', ')}；--list 看详情）`)
if (!destArg) fail('缺少 --dir（生成到哪个目录）')

const scene = scenes.find((s) => s.id === sceneName)
if (!scene) {
  fail(`未知场景「${sceneName}」。可用场景：${scenes.map((s) => s.id).join(', ')}\n用 --list 查看每个场景的中文名、用途与所需能力。`)
}

const DEST = resolve(destArg)
if (assetMode) {
  // 资产目录固定为 templates/demos/<场景 id>，不允许改名，否则 manifest 与测试会对不上
  if (DEST !== join(DEMOS_DIR, scene.id)) fail(`--asset 的目标必须是 ${join(DEMOS_DIR, scene.id)}（当前 ${DEST}）`)
} else if (DEST.startsWith(TEMPLATES_DIR) || DEST === SKILL_DIR || SKILL_DIR.startsWith(DEST)) {
  fail(`目标目录不能是 skill 模板或 skill 目录本身: ${DEST}`)
}

if (await exists(DEST)) {
  if (!force) fail(`目标已存在: ${DEST}\n确认要覆盖时加 --force（会先删除该目录）`)
  await rm(DEST, { recursive: true, force: true })
}

// ---------- 读取场景素材 ----------
const body = (await readFile(join(scene.dir, 'body.html'), 'utf8')).trim()
const style = (await readFile(join(scene.dir, 'style.css'), 'utf8')).trim()
const script = (await readFile(join(scene.dir, 'app.js'), 'utf8')).trim()
const name = title || scene.title
const slug = basename(DEST).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'minitool'
const storageApp = `xhs-minitool/${slug}`

const libs = scene.libraries || []
for (const lib of libs) {
  if (!LIB_FILES[lib]) fail(`场景 ${scene.id} 声明了不存在的库「${lib}」（可用：${Object.keys(LIB_FILES).join(', ')}）`)
}

// ---------- 拼 index.html ----------
const scriptTags = ['platform.js', ...libs.map((id) => id + '.js'), 'app.js']
  .map((file) => `  <script src="./${file}"></script>`)
  .join('\n')

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <title>${escapeHtml(name)}</title>
  <style>
${indent(style, 4)}
  </style>
</head>
<body>
  <div class="app" id="app" data-scene="${escapeHtml(scene.id)}">
    <h1>${escapeHtml(name)}</h1>
${indent(body, 4)}
    <p id="status" role="status" aria-live="polite"></p>
  </div>

${scriptTags}
</body>
</html>
`

function indent(text, spaces) {
  const pad = ' '.repeat(spaces)
  return text.split('\n').map((line) => (line ? pad + line : line)).join('\n')
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// ---------- 落盘 ----------
await mkdir(DEST, { recursive: true })
await writeFile(join(DEST, 'index.html'), html)
await writeFile(join(DEST, 'platform.js'), await readFile(join(SHARED_DIR, 'platform.js')))
for (const lib of libs) await writeFile(join(DEST, lib + '.js'), await readFile(LIB_FILES[lib]))
const appJs = `// ${scene.title}（场景 ${scene.id}）：由 new-demo.mjs 生成。\n// 生成器会把 __MINITOOL_STORAGE_APP__ 替换为项目专属的存储命名空间。\n${script}\n`
await writeFile(join(DEST, 'app.js'), appJs.replace(/__MINITOOL_STORAGE_APP__/g, storageApp))

const copied = 2 + libs.length + 1
console.log(`已生成场景「${scene.title}」(id: ${scene.id}) → ${DEST}`)
console.log(`  文件 ${copied} 个：index.html、platform.js、${libs.map((l) => l + '.js').join('、') || '（无库）'}、app.js`)
console.log(`  标题「${name}」，存储命名空间 ${storageApp}`)

// ---------- 生成后立刻自检：lint 0 error + pack 门禁 ----------
if (!noVerify) {
  const lint = spawnSync(process.execPath, [LINT, '--dir', DEST, '--json'], { encoding: 'utf8' })
  let lintJson = null
  try {
    lintJson = JSON.parse(lint.stdout || '{}')
  } catch {
    lintJson = null
  }
  if (lint.status !== 0 || (lintJson && lintJson.errors > 0)) {
    console.error('\nlint 没有通过：')
    process.stdout.write((lint.stdout || '').trimEnd() + '\n')
    if (lint.stderr) process.stdout.write(lint.stderr.trimEnd() + '\n')
    console.error('生成的项目有静态违规，修好后才能打包。')
    process.exit(1)
  }
  console.log(`\nlint：0 error${lintJson ? `（${lintJson.files} 个文件，${lintJson.warnings || 0} warning）` : ''}`)

  // 临时 ZIP 必须放在项目目录之外：pack 会遍历目录，把 .zip 收进去后按扩展名报错
  const tmpZip = join(tmpdir(), `new-demo-check-${slug}-${process.pid}.zip`)
  const pack = spawnSync(process.execPath, [PACK, '--dir', DEST, '--out', tmpZip, '--json'], { encoding: 'utf8' })
  let packJson = null
  try {
    packJson = JSON.parse(pack.stdout || '{}')
  } catch {
    packJson = null
  }
  await rm(tmpZip, { force: true })
  if (pack.status !== 0 || !packJson || (packJson.errors || []).length > 0) {
    console.error('\npack 没有通过：')
    process.stdout.write((pack.stdout || pack.stderr || '').trimEnd() + '\n')
    process.exit(1)
  }
  if (packJson.zipBytes > MAX_ZIP_BYTES) {
    console.error(`\nZIP ${(packJson.zipBytes / 1048576).toFixed(2)} MiB 超过 2 MiB 性能目标`)
    process.exit(1)
  }
  console.log(`pack：${packJson.entries} 条目，ZIP ${(packJson.zipBytes / 1024).toFixed(1)} KiB，解压 ${(packJson.uncompressed / 1024).toFixed(1)} KiB（≤ 2 MiB ✓）`)
}

const relPath = relative(process.cwd(), DEST)
// 相对路径层数太多时直接给绝对路径，方便复制粘贴
const shown = !relPath || relPath.startsWith('..') ? DEST : relPath
console.log('\n下一步：')
console.log(`  node ${join(SKILL_DIR, 'scripts', 'dev-server.mjs')} --dir ${shown}   # 本地预览（平台 Mock）`)
console.log(`  node ${join(SKILL_DIR, 'scripts', 'pack.mjs')} --dir ${shown} --out tool.zip   # 打包上传`)
console.log(`  想调整界面/交互：改 ${join(shown, 'index.html')}、${join(shown, 'app.js')}（业务逻辑在 app.js 顶部常量区）`)
