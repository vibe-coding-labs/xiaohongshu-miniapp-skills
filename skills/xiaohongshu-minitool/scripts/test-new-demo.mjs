#!/usr/bin/env node
// new-demo 自测：验证「一句话场景 → 生成可运行小工具」的整条链路。
// 用法：node scripts/test-new-demo.mjs
// 退出码：0 全部通过；1 有失败。
//
// 覆盖：
//   1. --list 列出 ≥6 个场景，每项含中文名、用途、所需平台能力
//   2. 每个场景都能生成项目：lint 0 error、pack 通过、ZIP ≤ 2 MiB
//   3. 生成产物含三件套守卫（版本未知时拒绝、不回退浏览器存储）与降级文案
//   4. 生成产物在平台 Mock 里能加载、点主按钮走到平台 API（成功 / 降级两种）
//   5. 场景登记进 templates/manifest.json、references/library-catalog.md，
//      且 test-templates.mjs 的 demo 冒烟覆盖它们（DEMO_CASES 与 manifest 双向一致）

import { readFile, rm, mkdir, stat, readdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { SCENE_CASES, runScene } from './lib/scene-smoke.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = join(HERE, '..')
const NEW_DEMO = join(HERE, 'new-demo.mjs')
const MOCK = join(HERE, 'lib', 'dev-mock.js')
const MANIFEST = join(SKILL_DIR, 'templates', 'manifest.json')
const TEST_TEMPLATES = join(HERE, 'test-templates.mjs')
// 场景定义在 templates/recipes/<id>/{meta.json,body.html,style.css,app.js}
const RECIPES_DIR = join(SKILL_DIR, 'templates', 'recipes')
const DEMOS_DIR = join(SKILL_DIR, 'templates', 'demos')
const REQUIRED_FIELDS = ['title', 'use', 'capabilities', 'primaryAction', 'keywords']

// 「三件套守卫」：脚本必须从 window.XhsPlatform 拿平台对象，并调 getMiniToolForClient 逐项判空
const GUARD = /window\.XhsPlatform[\s\S]{0,4000}?getMiniToolForClient/

const results = []
const failures = []
function check(name, condition, detail) {
  if (condition) results.push('PASS ' + name)
  else { results.push('FAIL ' + name + (detail ? ' — ' + detail : '')); failures.push(name) }
}

function run(script, argv) {
  return spawnSync(process.execPath, [script, ...argv], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
}

// ---------- 0. 场景目录存在且结构完整 ----------
let recipes = null
try {
  const dirs = (await readdir(RECIPES_DIR, { withFileTypes: true })).filter((d) => d.isDirectory())
  const scenes = []
  for (const d of dirs.sort((a, b) => a.name.localeCompare(b.name))) {
    const dir = join(RECIPES_DIR, d.name)
    const meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8'))
    scenes.push({
      id: d.name,
      ...meta,
      libraries: Array.isArray(meta.libraries) ? meta.libraries : [],
      html: await readFile(join(dir, 'body.html'), 'utf8'),
      script: await readFile(join(dir, 'app.js'), 'utf8'),
      style: await readFile(join(dir, 'style.css'), 'utf8')
    })
  }
  recipes = { scenes }
  check('templates/recipes/<id>/ 场景目录存在且 meta.json 合法', true)
} catch (error) {
  check('templates/recipes/<id>/ 场景目录存在且 meta.json 合法', false, error.message)
}

if (recipes) {
  const list = recipes.scenes || []
  check('场景数 ≥ 6', list.length >= 6, 'scenes=' + list.length)
  const required = ['counter', 'poll', 'lucky-draw', 'countdown', 'scoreboard', 'checkin']
  for (const id of required) {
    check('场景存在：' + id, list.some((s) => s.id === id), '缺少 ' + id)
  }
  for (const s of list) {
    for (const field of REQUIRED_FIELDS) {
      const value = s[field]
      const ok = Array.isArray(value) ? value.length > 0 : typeof value === 'string' && value.trim().length > 0
      check(`场景 ${s.id} 有 ${field}`, ok, `${field} 缺失`)
    }
    check(`场景 ${s.id} 有关键词数组（≥2）`, Array.isArray(s.keywords) && s.keywords.length >= 2)
    // 生成器需要的四份素材
    check(`场景 ${s.id} 有 body.html`, s.html.trim().length > 20, '内容区太短')
    check(`场景 ${s.id} 有 style.css`, s.style.includes('.'), '样式文件缺失')
    check(`场景 ${s.id} app.js 正文长度 > 400`, s.script.length > 400, 'script 太短')
    // 每个场景都必须是「直接调平台守卫」的业务脚本（不能只靠 StorageLite 等库间接调用）
    check(`场景 ${s.id} app.js 直接使用三件套守卫`, GUARD.test(s.script))
    check(`场景 ${s.id} app.js 不含浏览器存储`, !/localStorage|sessionStorage/.test(s.script))
    check(`场景 ${s.id} app.js 有降级说明`, /仅本次会话|不支持|不可用|降级/.test(s.script))
    // 界面必须有一个主按钮 + 一个状态/说明位，冒烟点击才有目标
    check(`场景 ${s.id} body.html 有主按钮 #mainBtn`, /id="mainBtn"/.test(s.html), '缺少 #mainBtn')
    check(`场景 ${s.id} body.html 有说明位（#meta 或 #status）`, /id="(meta|status)"/.test(s.html), '缺少 #meta/#status')
  }
  const ids = list.map((s) => s.id)
  check('场景 id 唯一', new Set(ids).size === ids.length, ids.join(','))

  // 冒烟用例表必须与场景目录一一对应（新增场景忘加 case 时这里就失败）
  const caseIds = SCENE_CASES.map((c) => c.scene)
  const missingCase = ids.filter((id) => caseIds.indexOf(id) === -1)
  const extraCase = caseIds.filter((id) => ids.indexOf(id) === -1)
  check('冒烟用例覆盖全部场景', missingCase.length === 0 && extraCase.length === 0,
    '未覆盖=' + missingCase.join(',') + ' 多余=' + extraCase.join(','))
  // 每个 case 的主按钮 id 必须真实存在于该场景 body.html 里
  for (const c of SCENE_CASES) {
    const scene = list.find((s) => s.id === c.scene)
    if (!scene) continue
    for (const id of c.click) {
      check(`冒烟用例 ${c.scene} 的点击目标 #${id} 存在`, scene.html.includes(`id="${id}"`), 'body.html 缺少 #' + id)
    }
  }
}

// ---------- 1. --list ----------
if (recipes) {
  const r = run(NEW_DEMO, ['--list'])
  check('--list 退出码 0', r.status === 0, r.status + ' ' + (r.stderr || '').slice(0, 200))
  for (const s of recipes.scenes || []) {
    check(`--list 列出场景 ${s.id}`, r.stdout.includes(s.id))
    check(`--list 显示中文名「${s.title}」`, r.stdout.includes(s.title))
    check(`--list 显示用途 ${s.id}`, r.stdout.includes(s.use))
    for (const cap of s.capabilities) {
      check(`--list 显示所需能力「${cap}」（${s.id}）`, r.stdout.includes(cap))
    }
  }
  // one-liner match：一句话需求 → 命中的场景
  const m = run(NEW_DEMO, ['--match', '帮我做一个投票器'])
  check('--match 命中投票场景', m.status === 0 && /poll/.test(m.stdout), (m.stdout || m.stderr).slice(0, 300))
  const miss = run(NEW_DEMO, ['--match', '量子纠缠可视化'])
  check('--match 无命中时非 0 且列出可用场景', miss.status !== 0 && /counter/.test(miss.stderr || ''), (miss.stderr || '').slice(0, 300))
}

// ---------- 2. 每个场景生成 + lint + pack ----------
const base = join(tmpdir(), `minitool-newdemo-${process.pid}`)
await rm(base, { recursive: true, force: true })
await mkdir(base, { recursive: true })
const mockSource = await readFile(MOCK, 'utf8')
// 生成出来的产物也留在临时目录里，供第 3 段冒烟与第 4 段比对
const generated = {}

for (const s of recipes?.scenes || []) {
  const dest = join(base, s.id)
  const gen = run(NEW_DEMO, ['--scene', s.id, '--dir', dest, '--name', '冒烟 ' + s.title])
  check(`生成 ${s.id} 退出码 0`, gen.status === 0, (gen.stdout || gen.stderr || '').slice(-300))
  if (gen.status !== 0) continue
  generated[s.id] = dest

  // 生成器自己已经跑过 lint + pack，输出里要有这两项结论
  check(`${s.id} 生成时自动 lint 0 error`, /lint：0 error/.test(gen.stdout), (gen.stdout || '').slice(-300))
  check(`${s.id} 生成时自动 pack 且 ≤ 2 MiB`, /pack：.*≤ 2 MiB ✓/.test(gen.stdout), (gen.stdout || '').slice(-300))
  check(`${s.id} 打印预览与打包下一步`, gen.stdout.includes('dev-server.mjs --dir') && gen.stdout.includes('pack.mjs --dir'))

  for (const file of ['index.html', 'platform.js', 'app.js']) {
    let exists = true
    try { await stat(join(dest, file)) } catch { exists = false }
    check(`${s.id} 产物含 ${file}`, exists)
  }
  for (const lib of s.libraries) {
    let exists = true
    try { await stat(join(dest, lib + '.js')) } catch { exists = false }
    check(`${s.id} 产物含声明的库 ${lib}.js`, exists)
  }

  // 独立复跑一遍 lint 与 pack（不依赖生成器自述）
  const lint = run(join(HERE, 'lint-h5.mjs'), ['--dir', dest, '--json'])
  let lintErrors = -1
  try { lintErrors = JSON.parse(lint.stdout).errors } catch { lintErrors = lint.status === 0 ? 0 : -1 }
  check(`${s.id} 独立复跑 lint 0 error`, lintErrors === 0, 'errors=' + lintErrors + ' ' + (lint.stdout || '').slice(0, 200))

  const zip = join(base, s.id + '.zip')
  const pack = run(join(HERE, 'pack.mjs'), ['--dir', dest, '--out', zip, '--json'])
  check(`${s.id} 独立复跑 pack 通过`, pack.status === 0, (pack.stdout || pack.stderr || '').slice(-200))
  if (pack.status === 0) {
    const bytes = Number((pack.stdout.match(/"zipBytes"\s*:\s*(\d+)/) || [])[1] || 0)
    check(`${s.id} ZIP ≤ 2 MiB`, bytes > 0 && bytes <= 2 * 1024 * 1024, 'zipBytes=' + bytes)
  }

  // 生成的 index.html 必须含 viewport / 标题替换 / 外置脚本 / 无行内事件
  const html = await readFile(join(dest, 'index.html'), 'utf8')
  check(`${s.id} index.html 含 viewport`, /name="viewport"/.test(html))
  check(`${s.id} index.html 标题按 --name 替换`, html.includes('<title>冒烟 ' + s.title + '</title>'))
  check(`${s.id} index.html 脚本全部外置`, !/<script(?![^>]*src)[^>]*>[\s\S]{1,100}<\/script>/i.test(html))
  check(`${s.id} index.html 无行内事件`, !/\son[a-z]+=/i.test(html))

  // 三件套守卫与降级文案
  const app = await readFile(join(dest, 'app.js'), 'utf8')
  check(`${s.id} app.js 使用三件套守卫`, GUARD.test(app))
  check(`${s.id} app.js 不含浏览器存储`, !/localStorage|sessionStorage/.test(app))
  check(`${s.id} app.js 有降级文案`, /仅本次会话|不支持|不可用|降级/.test(app), '缺少降级提示')
}

// ---------- 3. 加载 → 点主按钮 → 走到平台 API（成功 / 降级）----------
for (const c of SCENE_CASES) {
  const dest = generated[c.scene]
  if (!dest) {
    check(`冒烟 ${c.scene}：产物存在`, false, '生成失败，跳过冒烟')
    continue
  }

  // current：平台能力全开，点击后必须真的写到平台 API
  try {
    const r = await runScene(dest, mockSource, 'current', c.click, c.fill, c.settleMs)
    const hit = r.log.filter((entry) => entry.api === c.success.api && entry.outcome === 'ok')
    check(`冒烟 ${c.scene}/current 加载成功`, true)
    check(`冒烟 ${c.scene}/current 走到平台 API ${c.success.api}`, hit.length >= 1,
      'log=' + r.log.map((e) => e.api + ':' + e.outcome).join(','))
    const shown = Object.values(r.texts).join(' ')
    check(`冒烟 ${c.scene}/current 界面给出明确结果`, c.success.text.test(shown), shown.slice(0, 160))
  } catch (error) {
    check(`冒烟 ${c.scene}/current 加载成功`, false, error.message)
    check(`冒烟 ${c.scene}/current 走到平台 API ${c.success.api}`, false, '加载失败')
    check(`冒烟 ${c.scene}/current 界面给出明确结果`, false, '加载失败')
  }

  // 版本未知（none）：方法仍存在但版本读不到 → 业务必须自己拒绝，说明仅本次会话有效
  try {
    const r = await runScene(dest, mockSource, 'none', c.click, c.fill, c.settleMs)
    check(`冒烟 ${c.scene}/none 加载成功`, true)
    check(`冒烟 ${c.scene}/none 不写平台 API（版本未知要拒绝）`,
      r.log.filter((entry) => c.success.api && entry.api === c.success.api).length === 0,
      'log=' + r.log.map((e) => e.api + ':' + e.outcome).join(','))
    const shown = Object.values(r.texts).join(' ')
    check(`冒烟 ${c.scene}/none 明确降级（仅本次会话/不支持）`, c.degraded.text.test(shown), shown.slice(0, 160))
  } catch (error) {
    check(`冒烟 ${c.scene}/none 加载成功`, false, error.message)
    check(`冒烟 ${c.scene}/none 不写平台 API（版本未知要拒绝）`, false, '加载失败')
    check(`冒烟 ${c.scene}/none 明确降级（仅本次会话/不支持）`, false, '加载失败')
  }
}

// ---------- 4. 场景名不存在时给出可操作报错 ----------
{
  const r = run(NEW_DEMO, ['--scene', 'no-such-scene', '--dir', join(base, 'nope')])
  check('未知场景退出码非 0', r.status !== 0)
  check('未知场景报错列出可用场景', (r.stderr || '').includes('--list') || (r.stderr || '').includes('可用'))
}

// ---------- 5. 场景作为 demo 资产登记，并被 test-templates 覆盖 ----------
if (recipes) {
  const manifest = JSON.parse(await readFile(MANIFEST, 'utf8'))
  const demos = manifest.demos || []
  const ttSource = await readFile(TEST_TEMPLATES, 'utf8')
  for (const s of recipes.scenes || []) {
    const demo = demos.find((d) => d.name === s.id)
    check(`场景 ${s.id} 已登记进 manifest.demos`, !!demo, '缺少 manifest.demo ' + s.id)
    if (demo) {
      check(`场景 ${s.id} 在 manifest 里 group=demo kind=plain`, demo.group === 'demo' && demo.kind === 'plain',
        `group=${demo.group} kind=${demo.kind}`)
      check(`场景 ${s.id} 在 manifest 里声明了主按钮/用途/库`,
        typeof demo.use === 'string' && demo.use.length > 0 && Array.isArray(demo.libraries),
        'use/libraries 不完整')
      check(`场景 ${s.id} 在 manifest 里声明了与场景一致的库`,
        JSON.stringify(demo.libraries.slice().sort()) === JSON.stringify((s.libraries || []).slice().sort()),
        `manifest=${(demo.libraries || []).join(',')} scene=${(s.libraries || []).join(',')}`)
      let demoDir = true
      try { await stat(join(DEMOS_DIR, s.id)) } catch { demoDir = false }
      check(`场景 ${s.id} 目录存在于 templates/demos`, demoDir)
      // 模板资产必须与生成器输出同构：生成的 index.html 含平台的脚本顺序
      if (demoDir) {
        const assetHtml = await readFile(join(DEMOS_DIR, s.id, 'index.html'), 'utf8')
        check(`资产 ${s.id} index.html 含 platform.js 守卫`,
          assetHtml.includes('platform.js') && !/<script(?![^>]*src)[^>]*>[\s\S]{1,100}<\/script>/i.test(assetHtml))
      }
    }
    // test-templates 的 DEMO_CASES 必须登记该 demo，否则冒烟覆盖不到
    check(`场景 ${s.id} 已被 test-templates 冒烟覆盖`,
      new RegExp(`name: '${s.id}',\\s*\\n\\s*run:`).test(ttSource), 'DEMO_CASES 缺少 ' + s.id)
  }
  // 场景资产必须被 library-catalog 收录（Agent 读文档时能发现它）
  const catalog = await readFile(join(SKILL_DIR, 'references', 'library-catalog.md'), 'utf8')
  for (const s of recipes.scenes || []) {
    check(`场景 ${s.id} 已登记进 library-catalog.md`, catalog.includes(s.id), 'catalog 缺少 ' + s.id)
  }
}

await rm(base, { recursive: true, force: true })

for (const line of results) console.log(line)
console.log(`\n${results.length - failures.length}/${results.length} 通过`)
if (failures.length) {
  console.error('失败：' + failures.join('; '))
  process.exit(1)
}
