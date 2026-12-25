#!/usr/bin/env node
// 文档相对链接检查：扫描 skills/ 下所有 .md 中指向本地文件的相对链接与图片，
// 确认目标存在。外链（http/https/mailto/锚点）不检查。
//
// 用法：node skills/xiaohongshu-minitool/scripts/linkcheck.mjs <目录> [--json]
// 退出码：0 全部可解析；1 有缺失；2 用法错误。

import { readFile, readdir, stat } from 'node:fs/promises'
import { join, resolve, dirname, relative } from 'node:path'

const args = process.argv.slice(2).filter((a) => a !== '--json')
const jsonMode = process.argv.includes('--json')
if (args.length === 0) {
  console.error('用法: node scripts/linkcheck.mjs <目录> [--json]')
  process.exit(2)
}
const ROOT = resolve(args[0])

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue
      out.push(...await walk(full))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(full)
    }
  }
  return out
}

const LINK_RE = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
const IMG_RE = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
// <img src>、<script src>、<link href> 也顺手查
const HTML_REF_RE = /(?:src|href)=["']([^"']+)["']/g

const missing = []
const checked = new Set()

function isExternal(target) {
  return /^(?:https?:|mailto:|tel:|data:|javascript:|#|\/\/|\/)/.test(target)
}

function cleanTarget(raw) {
  let target = raw.trim()
  const hash = target.indexOf('#')
  if (hash >= 0) target = target.slice(0, hash)
  const query = target.indexOf('?')
  if (query >= 0) target = target.slice(0, query)
  try {
    return decodeURIComponent(target)
  } catch {
    return target
  }
}

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

const files = await walk(ROOT)
for (const file of files) {
  const rawText = await readFile(file, 'utf8')
  // 代码块（``` / ~~~）里的路径是示例，不按相对链接检查；用等长空白替换保住行号
  const text = rawText
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, (block) => block.replace(/[^\n]/g, ' '))
    .replace(/`[^`\n]+`/g, (span) => ' '.repeat(span.length))
  const refs = []
  for (const re of [LINK_RE, IMG_RE, HTML_REF_RE]) {
    for (const m of text.matchAll(re)) {
      const raw = m[1]
      if (isExternal(raw)) continue
      const target = cleanTarget(raw)
      if (!target) continue
      // 只处理相对路径
      if (/^[a-zA-Z]:\\/.test(target)) continue
      refs.push({ raw, target, line: text.slice(0, m.index).split('\n').length })
    }
  }
  for (const ref of refs) {
    const full = resolve(dirname(file), ref.target)
    const key = relative(ROOT, full) + '|' + ref.raw
    if (checked.has(key)) continue
    checked.add(key)
    if (!(await exists(full))) {
      missing.push({ file: relative(ROOT, file), line: ref.line, target: ref.raw })
    }
  }
}

if (jsonMode) {
  console.log(JSON.stringify({ ok: missing.length === 0, scanned: files.length, refs: checked.size, missing }, null, 2))
} else {
  console.log(`扫描 ${files.length} 个 Markdown，检查 ${checked.size} 条本地引用`)
  if (missing.length === 0) {
    console.log('全部可解析。')
  } else {
    for (const m of missing) console.log(`${m.file}:${m.line} → 缺失 ${m.target}`)
  }
}
process.exit(missing.length === 0 ? 0 : 1)
