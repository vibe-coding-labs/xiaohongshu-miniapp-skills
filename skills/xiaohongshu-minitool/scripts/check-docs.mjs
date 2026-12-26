#!/usr/bin/env node
// 同步 / 校验官方文档站快照。
// 用法：
//   node scripts/check-docs.mjs               只比对修订号，列出过期文档（退出码 1 表示有过期）
//   node scripts/check-docs.mjs --links       只做离线检查：Agent 入口快照齐备 + 正文外链与 further-reading.md 对齐
//   node scripts/check-docs.mjs --sync        重新下载全部文档、四个 Agent 入口（含 install.md）并重写 manifest
//   node scripts/check-docs.mjs --sync --prune 同时删除官方目录中已不存在的旧文档
//   node scripts/check-docs.mjs --docs-origin <url>  覆盖文档站地址（默认官方 origin）
//
// --links 不需要网络，是 regress 里检查「官方资料是否全部离线化」的那一项。

import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = resolve(HERE, '..')
const DOCS_DIR = join(SKILL_DIR, 'docs', 'official')
const MANIFEST = join(SKILL_DIR, 'docs', 'manifest.json')
const FURTHER_READING = join(SKILL_DIR, 'references', 'further-reading.md')

const DEFAULT_ORIGIN = 'https://miniapp-sandbox.xiaohongshu.com'
const BASE_PATH = '/minitool/guide/'
const ASSETS_DIR = join(SKILL_DIR, 'docs', 'docs-assets')
// 官方正文里以 ../docs-assets/ 引用图片，实际地址在文档站根下的 docs-assets/
const DOC_ASSETS = {
  '../docs-assets/follow-author-menu.jpg': 'https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs-assets/follow-author-menu.jpg'
}

// Agent 入口：install.md 与 agent-setup.md 正文相同，但地址是独立入口，单独快照到 docs/install.md
const ENTRY_DOCS = [
  { name: 'llms', file: 'llms.txt', path: 'llms.txt', url: 'llms.txt', accept: 'text/plain' },
  { name: 'skill', file: 'skill.md', path: 'skill.md', url: 'skill.md', accept: 'text/markdown' },
  { name: 'topics', file: 'topics.json', path: 'docs/topics.json', url: 'docs/topics.json', accept: 'application/json' },
  { name: 'install', file: 'install.md', path: 'install.md', url: 'install.md', accept: 'text/markdown' }
]

const args = process.argv.slice(2)
const sync = args.includes('--sync')
const linksOnly = args.includes('--links')
const prune = args.includes('--prune')
const originFlag = args.indexOf('--docs-origin')
const origin = originFlag >= 0 ? args[originFlag + 1] : process.env.REDMINITOOL_DOCS_ORIGIN || DEFAULT_ORIGIN
const base = origin.replace(/\/$/, '') + BASE_PATH

const TIMEOUT_MS = 15000

async function fetchText(url, type) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      headers: { Accept: type },
      redirect: 'error',
      signal: controller.signal
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`)
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim()
    if (contentType !== type) throw new Error(`期望 ${type}，实际 ${contentType}: ${url}`)
    const body = await res.text()
    if (!body.trim() || /^\s*(?:<!doctype\s+html|<html\b)/i.test(body)) {
      throw new Error(`返回的不是有效正文: ${url}`)
    }
    return { body, revision: res.headers.get('x-minitool-document-revision'), etag: res.headers.get('etag') }
  } finally {
    clearTimeout(timer)
  }
}

async function fetchHead(url, type) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { method: 'HEAD', headers: { Accept: type }, redirect: 'error', signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`)
    return { revision: res.headers.get('x-minitool-document-revision'), etag: res.headers.get('etag') }
  } finally {
    clearTimeout(timer)
  }
}

function buildGroups(topics) {
  return Object.entries(topics).map(([topic, value]) => ({
    topic,
    when: value.when,
    docs: value.documents.map((doc) => doc.slug)
  }))
}

async function readManifest() {
  try {
    return JSON.parse(await readFile(MANIFEST, 'utf8'))
  } catch {
    return { catalog_revision: null, docs: {}, groups: [] }
  }
}

function summarize(topics) {
  const out = []
  for (const [topicId, topic] of Object.entries(topics)) {
    for (const doc of topic.documents) {
      out.push({ topicId, doc })
    }
  }
  return out
}

async function verify() {
  const manifest = await readManifest()
  if (!manifest.docs || Object.keys(manifest.docs).length === 0) {
    console.error('缺少 docs/manifest.json，先运行 --sync 建立快照。')
    process.exitCode = 2
    return
  }
  let catalog = null
  try {
    const { body } = await fetchText(base + 'docs/topics.json', 'application/json')
    catalog = JSON.parse(body)
  } catch (error) {
    console.error(`无法读取专题目录，离线状态无法确认文档时效：${error.message}`)
    process.exitCode = 2
    return
  }

  const remoteSlugs = new Set()
  for (const { doc } of summarize(catalog.topics)) remoteSlugs.add(doc.slug)

  const stale = []
  const removed = []
  const errors = []
  for (const slug of Object.keys(manifest.docs)) {
    if (!remoteSlugs.has(slug)) {
      removed.push(slug)
      continue
    }
    try {
      const head = await fetchHead(`${base}docs/${slug}.md`, 'text/markdown')
      if (head.revision && head.revision !== manifest.docs[slug].revision) {
        stale.push({ slug, local: manifest.docs[slug].revision, remote: head.revision })
      }
    } catch (error) {
      errors.push({ slug, message: error.message })
    }
  }
  const added = [...remoteSlugs].filter((slug) => !manifest.docs[slug])

  const entryStale = []
  for (const entry of ENTRY_DOCS) {
    const recorded = manifest.entries && manifest.entries[entry.name]
    if (!recorded) {
      entryStale.push({ entry: entry.name, reason: 'manifest 缺少该入口，重新 --sync' })
      continue
    }
    try {
      const head = await fetchHead(entry.url === 'docs/topics.json' ? base + entry.url : base + entry.url, entry.accept)
      const remote = head.etag || head.revision
      if (remote && remote !== recorded.etag) {
        entryStale.push({ entry: entry.name, local: recorded.etag, remote })
      }
    } catch (error) {
      errors.push({ entry: entry.name, message: error.message })
    }
  }

  console.log(JSON.stringify({
    ok: stale.length === 0 && removed.length === 0 && added.length === 0 && errors.length === 0 && entryStale.length === 0,
    catalog: {
      local: manifest.catalog_revision,
      remote: catalog.catalog_revision,
      same: manifest.catalog_revision === catalog.catalog_revision
    },
    stale,
    removed,
    added,
    entries: entryStale,
    errors
  }, null, 2))

  if (!(catalog.catalog_revision === manifest.catalog_revision) || stale.length || removed.length || added.length || entryStale.length || errors.length) {
    process.exitCode = 1
  }
}

// ---------- 离线检查：入口快照 + 外链登记 ----------

const URL_RE = /https?:\/\/[^\s)\]<>"'`]+/g

function normalizeUrl(url) {
  return url.replace(/[.,;:]+$/, '').replace(/#.*$/, '').replace(/\/$/, '')
}

// 官方正文里所有站外链接（排除文档站自身）
async function collectExternalLinks() {
  const names = await readdir(DOCS_DIR).catch(() => [])
  const found = new Map()
  for (const name of names.filter((n) => n.endsWith('.md')).sort()) {
    const text = await readFile(join(DOCS_DIR, name), 'utf8')
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
      for (const raw of lines[i].match(URL_RE) || []) {
        const url = normalizeUrl(raw)
        if (url.includes(DEFAULT_ORIGIN) || url.includes('miniapp-sandbox.xiaohongshu.com')) continue
        const hits = found.get(url) || []
        hits.push(`${name}:${i + 1}`)
        found.set(url, hits)
      }
    }
  }
  return found
}

// further-reading.md 里登记的链接
async function collectRegisteredLinks() {
  const text = await readFile(FURTHER_READING, 'utf8').catch(() => '')
  const found = new Set()
  for (const raw of text.match(URL_RE) || []) found.add(normalizeUrl(raw))
  return found
}

// 官方正文里的站内链接必须能对应到本地快照（docs/official/<slug>.md 或入口文件）
async function collectSiteLinks() {
  const names = await readdir(DOCS_DIR).catch(() => [])
  const slugs = new Set(names.filter((n) => n.endsWith('.md')).map((n) => n.replace(/\.md$/, '')))
  const problems = []
  for (const name of names.filter((n) => n.endsWith('.md'))) {
    const text = await readFile(join(DOCS_DIR, name), 'utf8')
    for (const raw of text.match(URL_RE) || []) {
      const url = raw.replace(/[.,;:]+$/, '')
      const m = /miniapp-sandbox\.xiaohongshu\.com\/minitool\/guide\/(?:docs\/([A-Za-z0-9_-]+)(?:\.md)?|(llms\.txt|skill\.md|install\.md|docs\/topics\.json))/.exec(url)
      if (!m) continue
      if (m[2]) {
        const entry = ENTRY_DOCS.find((e) => e.path === m[2] || e.url === m[2])
        if (!entry) problems.push(`${name}: 未知入口 ${url}`)
        continue
      }
      if (!slugs.has(m[1])) problems.push(`${name}: 站内链接无本地快照 docs/${m[1]}.md（${url}）`)
    }
  }
  return problems
}

async function verifyOfflineLinks() {
  const problems = []
  const detail = {}

  // 1) 四个 Agent 入口快照存在且内容有效
  for (const entry of ENTRY_DOCS) {
    const path = join(SKILL_DIR, 'docs', entry.file)
    let text = ''
    try {
      text = await readFile(path, 'utf8')
    } catch {
      problems.push(`入口快照缺失：docs/${entry.file}`)
      continue
    }
    if (!text.trim()) problems.push(`入口快照为空：docs/${entry.file}`)
    if (/^\s*<!doctype\s+html|<html\b/i.test(text)) problems.push(`入口快照是 HTML 而非正文：docs/${entry.file}`)
    if (entry.name === 'topics') {
      try {
        JSON.parse(text)
      } catch {
        problems.push('docs/topics.json 不是合法 JSON')
      }
    }
  }
  // install.md 与 agent-setup.md 是同一正文的两个入口，内容应一致
  const install = await readFile(join(SKILL_DIR, 'docs', 'install.md'), 'utf8').catch(() => null)
  const agentSetup = await readFile(join(SKILL_DIR, 'docs', 'official', 'agent-setup.md'), 'utf8').catch(() => null)
  if (install && agentSetup && install !== agentSetup) {
    problems.push('docs/install.md 与 docs/official/agent-setup.md 内容不一致（用 --sync 重抓）')
  }
  detail.entries = ENTRY_DOCS.map((e) => e.file)

  // 2) manifest 记录了入口的 etag
  const manifest = await readManifest()
  const missingMeta = ENTRY_DOCS.filter((e) => !(manifest.entries && manifest.entries[e.name])).map((e) => e.name)
  if (missingMeta.length) problems.push(`docs/manifest.json 缺少入口元数据：${missingMeta.join(', ')}（运行 --sync）`)

  // 3) 站内链接都能对应本地快照
  for (const p of await collectSiteLinks()) problems.push(p)

  // 4) 站外链接：正文里出现的必须在 further-reading.md 登记，登记的也不应过剩
  const external = await collectExternalLinks()
  const registered = await collectRegisteredLinks()
  const missing = [...external.keys()].filter((u) => !registered.has(u))
  const extra = [...registered].filter((u) => !external.has(u))
  for (const u of missing) problems.push(`未登记外链：${u}（出现在 ${external.get(u).join(', ')}）`)
  for (const u of extra) problems.push(`further-reading.md 登记了正文中不存在的链接：${u}`)
  detail.external = external.size
  detail.registered = registered.size

  console.log(JSON.stringify({ ok: problems.length === 0, ...detail, problems }, null, 2))
  if (problems.length) process.exitCode = 1
}

async function downloadAssets() {
  const entries = Object.entries(DOC_ASSETS)
  await mkdir(ASSETS_DIR, { recursive: true })
  const results = []
  for (const [ref, url] of entries) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = Buffer.from(await res.arrayBuffer())
      const name = ref.split('/').pop()
      await writeFile(join(ASSETS_DIR, name), data)
      results.push({ ref, name, bytes: data.length, ok: true })
    } catch (error) {
      results.push({ ref, url, ok: false, error: error.message })
    }
  }
  return results
}

async function downloadAll() {
  const { body: topicBody } = await fetchText(base + 'docs/topics.json', 'application/json')
  const catalog = JSON.parse(topicBody)

  await mkdir(DOCS_DIR, { recursive: true })
  const docMeta = {}

  for (const [topicId, topic] of Object.entries(catalog.topics)) {
    for (const doc of topic.documents) {
      const entry = docMeta[doc.slug] || (docMeta[doc.slug] = {
        title: doc.title,
        summary: doc.summary || '',
        canonical_url: doc.canonical_url,
        topics: []
      })
      if (!entry.topics.includes(topicId)) entry.topics.push(topicId)
      const url = `${base}docs/${doc.slug}.md`
      const { body, revision, etag } = await fetchText(url, 'text/markdown')
      await writeFile(join(DOCS_DIR, `${doc.slug}.md`), body.endsWith('\n') ? body : `${body}\n`)
      entry.revision = revision
      entry.etag = etag
    }
  }

  const { body: llms } = await fetchText(base + 'llms.txt', 'text/plain')
  await writeFile(join(SKILL_DIR, 'docs', 'llms.txt'), llms)
  await writeFile(join(SKILL_DIR, 'docs', 'topics.json'), JSON.stringify(catalog, null, 2) + '\n')
  try {
    const { body: skill } = await fetchText(base + 'skill.md', 'text/markdown')
    await writeFile(join(SKILL_DIR, 'docs', 'skill.md'), skill)
  } catch (error) {
    console.error(`skill.md 下载失败（非致命）: ${error.message}`)
  }
  try {
    const { body: install } = await fetchText(base + 'install.md', 'text/markdown')
    await writeFile(join(SKILL_DIR, 'docs', 'install.md'), install.endsWith('\n') ? install : `${install}\n`)
  } catch (error) {
    console.error(`install.md 下载失败（非致命）: ${error.message}`)
  }

  // 保留原有离线快照字段：分组、抓取时间、origin；剩余按远端重写
  const previous = await readManifest()
  const next = {
    catalog_revision: catalog.catalog_revision,
    fetched_at: new Date().toISOString(),
    docs_origin: origin,
    docs_base: base,
    entries: { ...(previous.entries || {}) },
    docs: {},
    groups: previous.groups && previous.groups.length ? previous.groups : buildGroups(catalog.topics)
  }
  // Agent 入口的 etag（llms.txt / skill.md 没有正文修订号，只能靠 etag 判断变化）
  const entryUrls = {
    llms: ['llms.txt', 'text/plain'],
    skill: ['skill.md', 'text/markdown'],
    topics: ['docs/topics.json', 'application/json'],
    install: ['install.md', 'text/markdown']
  }
  for (const [name, [url, accept]] of Object.entries(entryUrls)) {
    try {
      const head = await fetchHead(base + url, accept)
      next.entries[name] = { url: base + url, etag: head.etag, revision: head.revision || null, fetched_at: next.fetched_at }
    } catch (error) {
      console.error(`入口 ${name} 的 HEAD 失败（非致命）: ${error.message}`)
    }
  }
  for (const [slug, info] of Object.entries(docMeta)) {
    next.docs[slug] = {
      title: info.title,
      summary: info.summary,
      canonical_url: info.canonical_url,
      topics: info.topics,
      revision: info.revision,
      etag: info.etag
    }
  }

  if (prune) {
    const existing = await readdir(DOCS_DIR).catch(() => [])
    const remote = new Set(Object.keys(docMeta))
    const pruned = existing.filter((name) => name.endsWith('.md') && !remote.has(name.replace(/\.md$/, '')))
    for (const name of pruned) await unlink(join(DOCS_DIR, name))
    if (pruned.length) console.log(JSON.stringify({ pruned }, null, 2))
  }

  const assets = await downloadAssets()
  next.assets = assets
  await writeFile(MANIFEST, JSON.stringify(next, null, 2) + '\n')
  console.log(JSON.stringify({
    ok: assets.every((a) => a.ok),
    catalog_revision: catalog.catalog_revision,
    docs: Object.keys(docMeta).length,
    assets,
    origin
  }, null, 2))
}

if (sync) {
  await downloadAll()
  await verifyOfflineLinks()
} else if (linksOnly) {
  await verifyOfflineLinks()
} else {
  await verify()
}
