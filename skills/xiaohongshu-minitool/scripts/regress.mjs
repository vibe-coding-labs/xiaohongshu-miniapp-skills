#!/usr/bin/env node
// 全量回归：一条命令跑完 skill 的全部自检。
// 用法：
//   node scripts/regress.mjs              跑全部检查（默认）
//   node scripts/regress.mjs --json       输出机器可读结果
//   node scripts/regress.mjs --fast       跳过需要网络的文档漂移检查
//   node scripts/regress.mjs --no-visual  跳过无头浏览器自检（CI 无 Chrome 时用）
//   node scripts/regress.mjs --list       列出会跑哪些检查
//
// 覆盖：Skill 结构、官方资料离线完整（入口快照 + 站内/站外链接登记）、Markdown 链接、
//       模板静态检查、模板打包门禁、模板冒烟、Mock 行为、无头浏览器视觉/运行时自检、
//       官方文档漂移（只告警）。
// 退出码：0 全部通过（告警不算失败）；1 有检查失败；2 用法错误。

import { readFile, writeFile, stat, mkdir, rm, readdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const HERE = dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = resolve(HERE, '..')
const REPO_DIR = resolve(SKILL_DIR, '..', '..')
const TEMPLATES = join(SKILL_DIR, 'templates')

const args = process.argv.slice(2)
const jsonMode = args.includes('--json')
const fast = args.includes('--fast')
const noVisual = args.includes('--no-visual')

// 模板 / 库 / demo 元数据统一来自 templates/manifest.json（单一事实来源，
// new-project.mjs 与 test-templates.mjs 也读它）。
const MANIFEST = JSON.parse(await readFile(join(TEMPLATES, 'manifest.json'), 'utf8'))
// 零依赖模板 + demo：目录本身就是产物，可直接 lint / pack
const PRODUCT_TEMPLATES = [...MANIFEST.templates, ...MANIFEST.demos]
  .filter((t) => t.kind === 'plain')
  .map((t) => (t.group === 'demo' ? 'demos/' + t.name : t.name))
// 构建型模板：源码不是产物，只做配置语法检查（构建 + lint 由模板自己的 npm run lint 负责）
const BUILD_TEMPLATES = MANIFEST.templates.filter((t) => t.kind === 'build').map((t) => t.name)
const ALL_TEMPLATES = [...PRODUCT_TEMPLATES, ...BUILD_TEMPLATES]

function node(script, argv = []) {
  return spawnSync(process.execPath, [join(HERE, script), ...argv], { encoding: 'utf8' })
}

function lastLines(text, n = 3) {
  return (text || '').trimEnd().split('\n').slice(-n).join('\n')
}

if (args.includes('--list')) {
  console.log('检查项:')
  console.log('  1. skill-format        SKILL.md frontmatter 与目录名（skills-ref 存在时）')
  console.log('  2. docs-snapshot       官方资料离线完整：4 个入口快照 + 站内链接 + 外链登记（check-docs.mjs --links，离线）')
  console.log('  3. docs-links          Markdown 相对链接可解析（linkcheck.mjs）')
  console.log('  4. lint-templates      零依赖模板 + demo 静态检查 0 error')
  console.log('  5. pack-templates      零依赖模板 + demo 打包门禁')
  console.log('  6. libraries           libraries/* 逐个 node --check + lint + 全局名')
  console.log('  6b. build-templates    构建型模板配置语法（node --check）')
  console.log('  7. mock-behavior       Mock 行为自测（test-mock.mjs）')
  console.log('  7b. dev-server         预览服务器自测：注入顺序/越界拦截/画廊模式（dev-server.mjs --selftest）')
  console.log('  8. template-smoke      模板与 demo 冒烟（test-templates.mjs）')
  console.log('  9. new-project         从全部模板与 demo 各生成一次项目并自检')
  console.log('  9b. new-demo           一句话场景生成：--list / --match / 生成后 lint+pack / 平台 API 成功与降级冒烟')
  console.log('  9c. lint-fix           lint-h5 --fix 自动修复：内联脚本/行内事件/外域 URL/绝对路径/浏览器存储 + unfixable 说明')
  console.log(' 10. visual-check       无头 Chrome 打开每个模板与 demo，0 控制台错误（无浏览器则标记 skip，--no-visual 跳过）')
  console.log(' 11. docs-drift          官方文档修订号（需网络，只告警，--fast 跳过）')
  process.exit(0)
}

// ---------- 1. skill 格式 ----------
async function checkSkillFormat() {
  const skillMd = await readFile(join(SKILL_DIR, 'SKILL.md'), 'utf8').catch(() => '')
  if (!skillMd) return { exit: 1, summary: 'SKILL.md 不存在' }
  const fm = /^---\n([\s\S]*?)\n---/m.exec(skillMd)
  if (!fm) return { exit: 1, summary: 'SKILL.md 缺少 frontmatter' }
  const fields = {}
  for (const line of fm[1].split('\n')) {
    if (/^[A-Za-z][A-Za-z0-9_-]*\s*:/.test(line)) {
      const i = line.indexOf(':')
      fields[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  }
  const problems = []
  if (fields.name !== 'xiaohongshu-minitool') problems.push(`name=${fields.name || '(空)'}，应为 xiaohongshu-minitool`)
  if (!fields.description) problems.push('description 缺失')
  const descLen = (fields.description || '').length
  if (descLen && descLen > 1024) problems.push(`description ${descLen} 字符，超过 1024`)

  // 有官方校验器就顺带跑一次（CI 里装的是 skills-ref；PyPI 0.1.1 实际命令名是 agentskills）
  let validator = ''
  for (const bin of ['skills-ref', 'agentskills']) {
    const which = spawnSync('sh', ['-c', `command -v ${bin}`], { encoding: 'utf8' })
    if (which.status === 0) {
      const v = spawnSync(bin, ['validate', SKILL_DIR], { encoding: 'utf8' })
      validator = `${bin} validate: ${v.status === 0 ? 'Valid' : 'Invalid'}`
      if (v.status !== 0) problems.push(validator)
      break
    }
  }
  if (problems.length === 0) {
    return { exit: 0, summary: `frontmatter 正常${validator ? `，${validator}` : '（未安装 skills-ref，跳过官方校验）'}` }
  }
  return { exit: 1, summary: problems.join('；') }
}

// ---------- 2. 官方资料离线完整 ----------
function checkDocsSnapshot() {
  const r = node('check-docs.mjs', ['--links'])
  if (r.status === 0) {
    const info = JSON.parse(r.stdout || '{}')
    return { exit: 0, summary: `入口快照 ${(info.entries || []).length} 个（${(info.entries || []).join(', ')}）、站外链接 ${info.external || 0} 条均已在 references/further-reading.md 登记` }
  }
  let problems = []
  try {
    problems = JSON.parse(r.stdout || '{}').problems || []
  } catch {
    problems = lastLines(r.stdout || r.stderr, 4)
  }
  return { exit: 1, summary: Array.isArray(problems) ? problems.join('\n') : String(problems) }
}

// ---------- 3. 文档链接 ----------
function checkDocsLinks() {
  const r = node('linkcheck.mjs', [join(REPO_DIR, 'skills')])
  return { exit: r.status, summary: lastLines(r.stdout, 2), detail: r.stderr }
}

// ---------- 4. 模板静态检查 ----------
async function checkLint() {
  const failed = []
  const pass = []
  for (const t of PRODUCT_TEMPLATES) {
    const r = node('lint-h5.mjs', ['--dir', join(TEMPLATES, t)])
    if (r.status === 0) pass.push(t)
    else failed.push(`${t}: ${lastLines(r.stdout, 1)}`)
  }
  if (failed.length) return { exit: 1, summary: failed.join('\n') }
  return { exit: 0, summary: `${pass.length} 套 lint 通过（${pass.join(', ')}）` }
}

// ---------- 5. 模板打包 ----------
async function checkPack() {
  const failed = []
  const sizes = []
  for (const t of PRODUCT_TEMPLATES) {
    const out = join(tmpdir(), `minitool-regress-${t.replace(/\//g, '-')}.zip`)
    const r = node('pack.mjs', ['--dir', join(TEMPLATES, t), '--out', out])
    if (r.status !== 0) {
      failed.push(`${t}: ${lastLines(r.stdout || r.stderr, 1)}`)
    } else {
      const line = (r.stdout || '').split('\n').find((l) => l.includes('条目'))
      sizes.push(`${t} ${line ? line.trim() : ''}`)
    }
  }
  if (failed.length) return { exit: 1, summary: failed.join('\n') }
  return { exit: 0, summary: sizes.join('；') }
}

// ---------- 8. new-project 生成 ----------
async function checkNewProject() {
  const base = join(tmpdir(), `minitool-newproject-${process.pid}`)
  await rm(base, { recursive: true, force: true })
  await mkdir(base, { recursive: true })
  const problems = []
  try {
    for (const t of ALL_TEMPLATES) {
      const dest = join(base, `p-${t.replace(/\//g, '-')}`)
      const bare = t.split('/').pop()
      const r = spawnSync(process.execPath, [join(HERE, 'new-project.mjs'), '--template', bare, '--dir', dest, '--name', `冒烟 ${bare}`], { encoding: 'utf8' })
      if (r.status !== 0) problems.push(`${t}: ${lastLines(r.stdout || r.stderr, 2)}`)
      // 标题替换必须生效（vite-starter 的 <title> 也由生成脚本改写）
      const html = await readFile(join(dest, 'index.html'), 'utf8').catch(() => '')
      if (!html.includes(`<title>冒烟 ${bare}</title>`) && !html.includes(`<h1>冒烟 ${bare}</h1>`)) {
        problems.push(`${t}: 标题未替换`)
      }
    }
  } finally {
    await rm(base, { recursive: true, force: true })
  }
  if (problems.length) return { exit: 1, summary: problems.join('\n') }
  return { exit: 0, summary: `${ALL_TEMPLATES.length} 个（模板 ${TEMPLATES_COUNT} + demo ${DEMO_COUNT}）生成成功：零依赖项含 lint，构建型含 node --check` }
}

// ---------- 6a. 库文件（libraries/*）----------
async function checkLibraries() {
  const libs = MANIFEST.libraries || []
  if (libs.length < 5) return { exit: 1, summary: `libraries 只有 ${libs.length} 个（至少 5 个）` }
  const problems = []
  for (const lib of libs) {
    try {
      await stat(join(SKILL_DIR, lib.file))
    } catch {
      problems.push(`${lib.name}: 缺少 ${lib.file}`)
      continue
    }
    const syntax = spawnSync(process.execPath, ['--check', join(SKILL_DIR, lib.file)], { encoding: 'utf8' })
    if (syntax.status !== 0) problems.push(`${lib.name}: 语法错误 ${lastLines(syntax.stderr, 1)}`)
    // 库单独放进一个最小产物目录里做 lint：验证「复制到小工具里就能用」，
    // 同时复用 lint 的禁用 API 规则（fetch / new Function / 内联脚本等）。
    const sandboxDir = join(tmpdir(), `minitool-lib-${lib.name}`)
    await rm(sandboxDir, { recursive: true, force: true })
    await mkdir(sandboxDir, { recursive: true })
    const fileName = lib.file.split('/').pop()
    await writeFile(join(sandboxDir, fileName), await readFile(join(SKILL_DIR, lib.file)))
    await writeFile(join(sandboxDir, 'index.html'),
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + lib.name + '</title></head>' +
      '<body><p>library smoke</p><script src="./' + fileName + '"></script></body></html>')
    const lint = node('lint-h5.mjs', ['--dir', sandboxDir])
    await rm(sandboxDir, { recursive: true, force: true })
    if (lint.status !== 0) problems.push(`${lib.name}: lint 不通过 ${lastLines(lint.stdout, 1)}`)
    const source = await readFile(join(SKILL_DIR, lib.file), 'utf8')
    if (!new RegExp('global\\s*\\.\\s*' + lib.global).test(source)) {
      problems.push(`${lib.name}: 没有挂载 window.${lib.global}`)
    }
  }
  if (problems.length) return { exit: 1, summary: problems.join('\n') }
  const total = libs.reduce((sum, l) => sum + (l.sizeBytes || 0), 0)
  return { exit: 0, summary: `${libs.length} 个库语法与 lint 通过、全局名正确；合计 ${(total / 1024).toFixed(1)} KiB（任选其一复制即可用）` }
}

// ---------- 6. 构建型模板配置 ----------
async function checkBuildTemplates() {
  const problems = []
  for (const t of BUILD_TEMPLATES) {
    for (const file of ['vite.config.mjs', 'scripts/copy-html.mjs', 'package.json']) {
      const path = join(TEMPLATES, t, file)
      try {
        await stat(path)
      } catch {
        problems.push(`${t}/${file} 不存在`)
        continue
      }
    }
    const cfg = spawnSync(process.execPath, ['--check', join(TEMPLATES, t, 'vite.config.mjs')], { encoding: 'utf8' })
    if (cfg.status !== 0) problems.push(`vite.config.mjs 语法错误`)
    const copy = spawnSync(process.execPath, ['--check', join(TEMPLATES, t, 'scripts', 'copy-html.mjs')], { encoding: 'utf8' })
    if (copy.status !== 0) problems.push('scripts/copy-html.mjs 语法错误')
    const pkg = await readFile(join(TEMPLATES, t, 'package.json'), 'utf8').catch(() => '')
    try {
      JSON.parse(pkg)
    } catch {
      problems.push(`${t}/package.json 不是合法 JSON`)
    }

    // 库模式铁律：产物是最终 ZIP，必须自己压缩 + 钉死 production，否则体积翻 3~4 倍。
    const cfgText = await readFile(join(TEMPLATES, t, 'vite.config.mjs'), 'utf8').catch(() => '')
    if (!/minify\s*:\s*['"]esbuild['"]/.test(cfgText)) problems.push(`${t}: 缺少 minify: 'esbuild'（库模式默认不压缩）`)
    if (!/process\.env\.NODE_ENV/.test(cfgText)) problems.push(`${t}: 缺少 define 钉死 process.env.NODE_ENV=production`)

    // 源码导入约束：Pixi 运行时会带进 new Function/fetch（静态预检直接拦）；
    // three 的 loader 会带进 fetch；命名空间导入 three 会让 tree-shaking 失效。
    const srcDir = join(TEMPLATES, t, 'src')
    const files = (await readdir(srcDir).catch(() => [])).filter((f) => /\.(js|jsx|mjs|ts|tsx)$/.test(f))
    const texts = await Promise.all(files.map((f) => readFile(join(srcDir, f), 'utf8').catch(() => '')))
    let usesThree = false
    files.forEach((f, i) => {
      const text = texts[i]
      if (/from\s+['"]pixi\.js['"]/.test(text)) problems.push(`${t}/${f}: 引入 pixi.js（产物含 new Function / fetch，预检会拦）`)
      if (/from\s+['"]three\/(addons|examples)/.test(text)) problems.push(`${t}/${f}: 引入 three 的 loader（会带进 fetch）`)
      if (/import\s+\*\s+as\s+\w+\s+from\s+['"]three['"]/.test(text)) problems.push(`${t}/${f}: 用命名空间导入 three（tree-shaking 失效）`)
      if (/from\s+['"]three['"]/.test(text)) usesThree = true
    })

    // Three 必须钉在支持 WebGL1 的版本（r163 起只支持 WebGL2），容器是 WebGL1。
    if (usesThree) {
      const three = JSON.parse(pkg || '{}').dependencies?.three || ''
      const minor = Number((/^\^?0\.(\d+)/.exec(three) || [])[1] || 0)
      if (!minor || minor >= 163) problems.push(`${t}: three 版本 ${three || '(缺)'} 不支持 WebGL1（需 ≤0.160.x）`)
    }
  }
  if (problems.length) return { exit: 1, summary: problems.join('；') }
  return { exit: 0, summary: `${BUILD_TEMPLATES.join(', ')} 配置语法通过；均含 minify + production define，无 Pixi/loader 导入，three 钉在 WebGL1 版本` }
}

// ---------- 10. 视觉/运行时 ----------
function checkVisual() {
  const r = spawnSync(process.execPath, [join(HERE, 'visual-check.mjs')], { encoding: 'utf8', timeout: 180000 })
  const out = (r.stdout || '').trimEnd()
  const lastLine = lastLines(out, 1)
  if (r.status === 0 && /跳过/.test(lastLine)) {
    return { exit: 0, warnOnly: true, summary: 'SKIP：' + lastLine.replace(/^[!\s]+/, '') + '（装了 Chrome 或设 MINITOOL_CHROME 后自动生效）' }
  }
  if (r.status === 0) return { exit: 0, summary: lastLine }
  const failed = out.split('\n').filter((l) => l.trim().startsWith('✗')).map((l) => l.trim())
  return { exit: 1, summary: (failed.length ? failed.join('\n') : lastLines(out, 4)) + (r.stderr ? '\n' + lastLines(r.stderr, 3) : '') }
}

// ---------- 7b. 预览服务器 ----------
function checkDevServer() {
  const r = spawnSync(process.execPath, [join(HERE, 'dev-server.mjs'), '--selftest'], { encoding: 'utf8' })
  if (r.status === 0) {
    const line = lastLines(r.stdout, 1)
    const gallery = (r.stdout || '').split('\n').filter((l) => l.includes('画廊')).length
    return { exit: 0, summary: `${line}（其中画廊模式 ${gallery} 项）` }
  }
  const failed = (r.stdout || '').split('\n').filter((l) => l.startsWith('FAIL')).map((l) => l.trim())
  return { exit: 1, summary: failed.length ? failed.join('\n') : lastLines(r.stdout || r.stderr, 3) }
}

// ---------- 7/9. 自测 ----------
function checkMock() {
  const r = node('test-mock.mjs')
  return { exit: r.status, summary: lastLines(r.stdout, 1), detail: lastLines(r.stderr, 6) }
}
function checkSmoke() {
  const r = node('test-templates.mjs')
  return { exit: r.status, summary: lastLines(r.stdout, 1), detail: lastLines(r.stderr, 6) }
}
function checkNewDemo() {
  const r = node('test-new-demo.mjs')
  return { exit: r.status, summary: lastLines(r.stdout, 1), detail: lastLines(r.stderr, 6) }
}
function checkFix() {
  const r = node('test-fix.mjs')
  return { exit: r.status, summary: lastLines(r.stdout, 1), detail: lastLines(r.stderr, 6) }
}

// ---------- 10. 文档漂移（需网络，只告警） ----------
function checkDrift() {
  if (fast) return { exit: 0, summary: '--fast 跳过文档漂移检查', skipped: true }
  const r = node('check-docs.mjs')
  const out = lastLines(r.stdout || r.stderr, 2)
  if (r.status === 0) return { exit: 0, summary: '官方文档快照与线上修订号一致' }
  return { exit: 0, warnOnly: true, summary: `官方文档可能已更新（用 --sync 刷新）：${out}` }
}

const TEMPLATES_COUNT = MANIFEST.templates.length
const DEMO_COUNT = MANIFEST.demos.length

const tasks = [
  ['1. skill-format', await checkSkillFormat()],
  ['2. docs-snapshot', checkDocsSnapshot()],
  ['3. docs-links', await checkDocsLinks()],
  ['4. lint-templates', await checkLint()],
  ['5. pack-templates', await checkPack()],
  ['6. libraries', await checkLibraries()],
  ['6b. build-templates', await checkBuildTemplates()],
  ['7. mock-behavior', checkMock()],
  ['7b. dev-server', checkDevServer()],
  ['8. template-smoke', checkSmoke()],
  ['9. new-project', await checkNewProject()],
  ['9b. new-demo', checkNewDemo()],
  ['9c. lint-fix', checkFix()],
  ['10. visual-check', noVisual ? { exit: 0, warnOnly: true, summary: '--no-visual：跳过（浏览器自检需要本机 Chrome）' } : checkVisual()],
  ['11. docs-drift', checkDrift()]
]

const failed = tasks.filter(([, r]) => r.exit !== 0 && !r.warnOnly)
const warned = tasks.filter(([, r]) => r.warnOnly)

if (jsonMode) {
  console.log(JSON.stringify({
    ok: failed.length === 0,
    checks: tasks.map(([name, r]) => ({ name, ok: r.exit === 0, warnOnly: !!r.warnOnly, summary: r.summary }))
  }, null, 2))
} else {
  console.log('小红书小工具 Skill 全量回归\n')
  for (const [name, r] of tasks) {
    const mark = r.exit === 0 ? (r.warnOnly ? '!' : '✓') : '✗'
    console.log(`  ${mark} ${name}`)
    for (const line of String(r.summary || '').split('\n')) console.log(`      ${line}`)
  }
  console.log('')
  if (failed.length) {
    console.error(`失败 ${failed.length} 项：${failed.map(([n]) => n).join(', ')}`)
    process.exit(1)
  }
  console.log(`全部 ${tasks.length} 项通过${warned.length ? `（${warned.length} 项告警）` : ''}。`)
}
