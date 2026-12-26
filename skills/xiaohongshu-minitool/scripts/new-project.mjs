#!/usr/bin/env node
// 从模板一键生成小工具项目：复制模板目录、替换标题/包名、修正脚本路径、生成后立刻 lint。
// 用法：
//   node scripts/new-project.mjs --list                             列出全部模板
//   node scripts/new-project.mjs --template canvas-poster --dir ./my-poster
//   node scripts/new-project.mjs --template vite-starter --dir ./my-app --name "我的小工具"
//   node scripts/new-project.mjs --template starter --dir ./x --force   覆盖已存在的目录
//
// 退出码：0 生成成功且 lint 通过；1 lint 有 error；2 用法错误或目标已存在。

import { readFile, writeFile, readdir, mkdir, stat, rm } from 'node:fs/promises'
import { dirname, join, relative, resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const HERE = dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = resolve(HERE, '..')
const TEMPLATES_DIR = join(SKILL_DIR, 'templates')
const LINT = join(HERE, 'lint-h5.mjs')

// 生成的项目里不需要的构建残留
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git'])
const SKIP_FILES = new Set(['tool.zip', '.tool.zip', '.DS_Store', 'Thumbs.db'])

// 模板/库/demo 的元信息统一来自 templates/manifest.json（单一事实来源）。
// kind:
//   plain → 目录本身就是产物，生成后直接 lint
//   build → 源码不是产物（.mjs 不是允许类型、index.html 引用构建后的 app.js），
//           生成后只做语法自检，lint 要 npm install && npm run build 之后对 dist/ 跑
const MANIFEST = JSON.parse(await readFile(join(SKILL_DIR, 'templates', 'manifest.json'), 'utf8'))
const TEMPLATES = [...MANIFEST.templates, ...MANIFEST.demos]

const args = process.argv.slice(2)

function fail(message) {
  console.error(message)
  process.exit(2)
}

function usage() {
  console.error('用法:\n  node scripts/new-project.mjs --list\n  node scripts/new-project.mjs --template <模板名> --dir <目标目录> [--name <标题>] [--force]')
}

if (args.includes('--help') || args.includes('-h')) {
  usage()
  process.exit(0)
}

if (args.includes('--list')) {
  console.log('可用模板:\n')
  const width = Math.max(...TEMPLATES.map((t) => t.name.length))
  for (const group of ['template', 'demo']) {
    const rows = TEMPLATES.filter((t) => (t.group || 'template') === group)
    if (!rows.length) continue
    console.log(group === 'demo' ? '快速 demo:' : '模板:')
    for (const t of rows) {
      console.log(`  ${t.name.padEnd(width)}  ${(t.deps || '').padEnd(18)}  ${t.use}`)
    }
    console.log('')
  }
  console.log('库（可直接复制到项目里）:')
  for (const lib of MANIFEST.libraries) {
    console.log(`  ${lib.name.padEnd(width)}  ${(formatKiB(lib.sizeBytes) + ' | gzip ' + formatKiB(lib.gzipBytes)).padEnd(18)}  ${lib.use}`)
  }
  console.log('\n示例:\n  node scripts/new-project.mjs --template canvas-poster --dir ./my-poster')
  process.exit(0)
}

function formatKiB(bytes) {
  return (bytes / 1024).toFixed(1) + ' KiB'
}

function readArg(flag) {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : undefined
}

const templateName = readArg('--template')
const destArg = readArg('--dir')
const title = readArg('--name')
const force = args.includes('--force')

if (!templateName) fail('缺少 --template（可用 --list 查看模板）')
if (!destArg) fail('缺少 --dir（生成到哪个目录）')

// 允许用 "demos/<name>" 指定 demo（regress 里按清单路径传参）
const wanted = templateName.replace(/^templates\//, '').replace(/^demos\//, '')
const meta = TEMPLATES.find((t) => t.name === wanted)
if (!meta) fail(`未知模板 "${templateName}"，可用: ${TEMPLATES.map((t) => t.name).join(', ')}`)

const DEST = resolve(destArg)
// 禁止把项目生成到 skill 内部（会污染模板目录与打包检查）
if (DEST.startsWith(TEMPLATES_DIR) || DEST === SKILL_DIR || SKILL_DIR.startsWith(DEST)) {
  fail(`目标目录不能是 skill 模板或 skill 目录本身: ${DEST}`)
}

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

if (await exists(DEST)) {
  if (!force) fail(`目标已存在: ${DEST}\n确认要覆盖时加 --force（会先删除该目录）`)
  await rm(DEST, { recursive: true, force: true })
}

// ---------- 复制模板（跳过构建残留与 node_modules） ----------
async function copyTree(src, dst, rel = '') {
  await mkdir(dst, { recursive: true })
  for (const entry of await readdir(src, { withFileTypes: true })) {
    const from = join(src, entry.name)
    const to = join(dst, entry.name)
    const relPath = rel ? `${rel}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      await copyTree(from, to, relPath)
    } else if (entry.isFile()) {
      if (SKIP_FILES.has(entry.name)) continue
      await writeFile(to, await readFile(from))
      copied.push(relPath)
    }
  }
}

const copied = []
const SRC = join(TEMPLATES_DIR, meta.group === 'demo' ? 'demos' : '', templateName)
if (!(await exists(SRC))) fail(`模板目录不存在: ${SRC}`)
await copyTree(SRC, DEST)

// ---------- 替换标题与包名 ----------
const name = title || basename(DEST)
const slug = basename(DEST).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'minitool'

const indexHtml = join(DEST, 'index.html')
if (await exists(indexHtml)) {
  const html = await readFile(indexHtml, 'utf8')
  let next = html.replace(/<title>([^<]*)<\/title>/i, `<title>${escapeHtml(name)}</title>`)
  next = next.replace(/<h1>([^<]*)<\/h1>/i, `<h1>${escapeHtml(name)}</h1>`)
  if (next !== html) await writeFile(indexHtml, next)
}

// vite-starter 的 package.json 里 lint/pack/preview 指向 skill 的 scripts/（../../scripts/），
// 项目生成到别处后这个相对路径会断，改写为 skill scripts 的绝对路径。
const pkgFile = join(DEST, 'package.json')
if (await exists(pkgFile)) {
  const pkg = JSON.parse(await readFile(pkgFile, 'utf8'))
  // 用绝对路径：生成的项目通常在 skill 目录之外，相对路径会绕出多级 .. 更脆弱
  const scriptsToSkill = join(SKILL_DIR, 'scripts').replace(/\\/g, '/')
  for (const [key, cmd] of Object.entries(pkg.scripts || {})) {
    if (cmd.includes('../../scripts/')) pkg.scripts[key] = cmd.replaceAll('../../scripts/', `${scriptsToSkill}/`)
  }
  pkg.name = `xhs-minitool-${slug}`
  await writeFile(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`)
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const rel = 'skills/xiaohongshu-minitool/scripts'
console.log(`已生成 ${templateName} → ${DEST}`)
console.log(`  文件 ${copied.length} 个，标题「${name}」`)

// ---------- 生成后立刻自检 ----------
if (meta.kind === 'build') {
  // 构建型模板：先检查配置文件语法，lint 要等构建产物
  const checks = ['vite.config.mjs', 'scripts/copy-html.mjs']
  for (const file of checks) {
    const target = join(DEST, file)
    if (!(await exists(target))) continue
    const r = spawnSync(process.execPath, ['--check', target], { encoding: 'utf8' })
    if (r.status !== 0) {
      console.error(`语法检查失败: ${file}\n${(r.stderr || '').trimEnd()}`)
      process.exit(1)
    }
    console.log(`  node --check ${file} ✓`)
  }
  console.log('\n下一步（构建型模板，源码目录不是产物）:')
  console.log(`  cd ${destArg} && npm install && npm run build && npm run lint && npm run pack`)
  console.log(`  构建产物在 dist/，可直接 node ${rel}/dev-server.mjs --dir dist 预览`)

  // 未安装依赖时 lint 产物不现实；构建后 lint 由 npm run lint 完成
  process.exit(0)
}

const lintTarget = DEST
const lint = spawnSync(process.execPath, [LINT, '--dir', lintTarget], { encoding: 'utf8' })

console.log(`\nlint(${relative(process.cwd(), lintTarget)})：`)
process.stdout.write((lint.stdout || '').trimEnd() + '\n')
if (lint.status !== 0) process.stdout.write((lint.stderr || '').trimEnd() + '\n')

if (lint.status !== 0) {
  console.error(`\n生成的项目没有通过 lint（见上），请修好后再打包。`)
  process.exit(1)
}

console.log('\n下一步:')
console.log(`  node ${rel}/dev-server.mjs --dir ${destArg}       # 本地预览（平台 Mock）`)
console.log(`  node ${rel}/pack.mjs --dir ${destArg} --out tool.zip   # 打包 + 门禁`)
