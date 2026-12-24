#!/usr/bin/env node
// 同步 / 校验官方文档站快照。
// 用法：
//   node scripts/check-docs.mjs               只比对修订号，列出过期文档（退出码 1 表示有过期）
//   node scripts/check-docs.mjs --sync        重新下载全部文档、llms.txt、topics.json 并重写 manifest
//   node scripts/check-docs.mjs --sync --prune 同时删除官方目录中已不存在的旧文档
//   node scripts/check-docs.mjs --docs-origin <url>  覆盖文档站地址（默认官方 origin）

import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = resolve(HERE, '..')
const DOCS_DIR = join(SKILL_DIR, 'docs', 'official')
const MANIFEST = join(SKILL_DIR, 'docs', 'manifest.json')

const DEFAULT_ORIGIN = 'https://miniapp-sandbox.xiaohongshu.com'
const BASE_PATH = '/minitool/guide/'
const ASSETS_DIR = join(SKILL_DIR, 'docs', 'docs-assets')
// 官方正文里以 ../docs-assets/ 引用图片，实际地址在文档站根下的 docs-assets/
const DOC_ASSETS = {
  '../docs-assets/follow-author-menu.jpg': 'https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs-assets/follow-author-menu.jpg'
}

const args = process.argv.slice(2)
const sync = args.includes('--sync')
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

  console.log(JSON.stringify({
    ok: stale.length === 0 && removed.length === 0 && added.length === 0 && errors.length === 0,
    catalog: {
      local: manifest.catalog_revision,
      remote: catalog.catalog_revision,
      same: manifest.catalog_revision === catalog.catalog_revision
    },
    stale,
    removed,
    added,
    errors
  }, null, 2))

  if (!(catalog.catalog_revision === manifest.catalog_revision) || stale.length || removed.length || added.length || errors.length) {
    process.exitCode = 1
  }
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

  // 保留原有离线快照字段：分组、抓取时间、origin；剩余按远端重写
  const previous = await readManifest()
  const next = {
    catalog_revision: catalog.catalog_revision,
    fetched_at: new Date().toISOString(),
    docs_origin: origin,
    docs_base: base,
    docs: {},
    groups: previous.groups && previous.groups.length ? previous.groups : buildGroups(catalog.topics)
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
} else {
  await verify()
}
