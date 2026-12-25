#!/usr/bin/env node
// 打包小工具产物并做结构/体积/完整性检查（不依赖系统 zip 命令，语气与官方预检一致）。
// 用法：
//   node scripts/pack.mjs --dir ./dist --out ./tool.zip     打包 + 检查
//   node scripts/pack.mjs --check-only ./tool.zip           只检查已有 ZIP
//   node scripts/pack.mjs --dir ./dist --out ./tool.zip --json
//
// 上限：非空、≤ 10 MiB、解压 ≤ 30 MiB、≤ 2000 条目、根目录唯一 index.html。

import { readFile, readdir, stat, writeFile, mkdir } from 'node:fs/promises'
import { join, relative, extname, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync, inflateRawSync, crc32 } from 'node:zlib'
import { createHash } from 'node:crypto'

const HERE = dirname(fileURLToPath(import.meta.url))

const LIMITS = {
  zipBytes: 10 * 1024 * 1024,
  unzippedBytes: 30 * 1024 * 1024,
  entries: 2000,
  targetZipBytes: 2 * 1024 * 1024
}

const ALLOWED_EXT = new Set(['.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.woff', '.woff2', '.json'])

// 开发态说明文件：打包时跳过（不参与上传包），避免模板目录里的 README 混进产物
const DEV_DOCS = new Set(['README.md', 'readme.md', 'CHANGELOG.md', '.gitignore', '.npmrc'])
function isDevDoc(name) {
  return DEV_DOCS.has(name) || name.startsWith('docs/') || name.startsWith('.github/')
}

const args = process.argv.slice(2)
const jsonMode = args.includes('--json')
const onlyIdx = args.indexOf('--check-only')
const dirIdx = args.indexOf('--dir')
const outIdx = args.indexOf('--out')

function fail(message) {
  console.error(message)
  process.exit(2)
}

// ---------- 极简 ZIP 读取（中央目录） ----------
function readZipEntries(buffer) {
  let eocd = -1
  for (let i = buffer.length - 22; i >= 0; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('不是有效的 ZIP（找不到中央目录）')
  const count = buffer.readUInt16LE(eocd + 10)
  const cdOffset = buffer.readUInt32LE(eocd + 16)
  const entries = []
  let p = cdOffset
  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(p) !== 0x02014b50) throw new Error('中央目录损坏')
    const flags = buffer.readUInt16LE(p + 8)
    const method = buffer.readUInt16LE(p + 10)
    const crc = buffer.readUInt32LE(p + 16)
    const compSize = buffer.readUInt32LE(p + 20)
    const size = buffer.readUInt32LE(p + 24)
    const nameLen = buffer.readUInt16LE(p + 28)
    const extraLen = buffer.readUInt16LE(p + 30)
    const commentLen = buffer.readUInt16LE(p + 32)
    const localOffset = buffer.readUInt32LE(p + 42)
    const name = buffer.toString('utf8', p + 46, p + 46 + nameLen)
    entries.push({ name, flags, method, crc, compSize, size, localOffset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

function readEntryData(buffer, entry) {
  const p = entry.localOffset
  if (buffer.readUInt32LE(p) !== 0x04034b50) throw new Error(`本地头损坏: ${entry.name}`)
  const nameLen = buffer.readUInt16LE(p + 26)
  const extraLen = buffer.readUInt16LE(p + 28)
  const start = p + 30 + nameLen + extraLen
  const raw = buffer.subarray(start, start + entry.compSize)
  const data = entry.method === 0 ? raw : inflateRawSync(raw)
  if (data.length !== entry.size) throw new Error(`解压长度不符: ${entry.name}`)
  if (crc32(data) !== entry.crc) throw new Error(`CRC 校验失败: ${entry.name}`)
  return data
}

// ---------- 极简 ZIP 写入（stored / deflate，UTF-8，无 zip64） ----------
function buildZip(files) {
  const locals = []
  const centrals = []
  let offset = 0
  const now = new Date()
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8')
    const data = file.data
    const crc = crc32(data)
    const deflated = deflateRawSync(data, { level: 9 })
    const useDeflate = deflated.length < data.length
    const body = useDeflate ? deflated : data
    const method = useDeflate ? 8 : 0
    const flags = 0x0800
    const local = Buffer.alloc(30 + nameBuf.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(flags, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(dosTime, 10)
    local.writeUInt16LE(dosDate, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    nameBuf.copy(local, 30)

    const central = Buffer.alloc(46 + nameBuf.length)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(flags, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt16LE(dosTime, 12)
    central.writeUInt16LE(dosDate, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(body.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38)
    central.writeUInt32LE(offset, 42)
    nameBuf.copy(central, 46)

    locals.push(local, body)
    centrals.push(central)
    offset += local.length + body.length
  }

  const cd = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(files.length, 8)
  eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cd.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, cd, eocd])
}

// ---------- 检查 ----------
function checkEntries(entries, zipBytes) {
  const errors = []
  const warnings = []
  const names = entries.map((e) => e.name)
  const dirs = names.filter((n) => n.endsWith('/'))

  if (entries.length > LIMITS.entries) errors.push(`条目数 ${entries.length} 超过上限 ${LIMITS.entries}`)
  const uncompressed = entries.reduce((sum, e) => sum + e.size, 0)
  if (uncompressed > LIMITS.unzippedBytes) errors.push(`解压总量 ${(uncompressed / 1048576).toFixed(2)} MiB 超过上限 30 MiB`)
  if (zipBytes > LIMITS.zipBytes) errors.push(`ZIP ${(zipBytes / 1048576).toFixed(2)} MiB 超过上传预检上限 10 MiB`)
  if (zipBytes > LIMITS.targetZipBytes) warnings.push(`ZIP ${(zipBytes / 1048576).toFixed(2)} MiB 超过性能建议 2 MiB`)

  const htmlRoot = names.filter((n) => n.split('/').length === 1 && extname(n).toLowerCase() === '.html')
  if (!names.includes('index.html')) errors.push('根目录缺少 index.html')
  if (htmlRoot.length > 1) errors.push(`根目录有多个 HTML 入口：${htmlRoot.join(', ')}`)

  const dupes = names.filter((n, i) => names.indexOf(n) !== i)
  if (dupes.length) errors.push(`重复条目：${[...new Set(dupes)].join(', ')}`)

  for (const name of names) {
    if (name.startsWith('/') || name.split('/').includes('..')) errors.push(`非法路径（绝对路径或含 ..）：${name}`)
    if (name.includes('\\')) errors.push(`路径含反斜杠：${name}`)
    if (dirs.includes(name)) continue
    const ext = extname(name).toLowerCase()
    if (!ALLOWED_EXT.has(ext) && !isDevDoc(name)) errors.push(`不允许的文件类型：${name}`)
    if (name.endsWith('.map')) errors.push(`不应包含 source map：${name}`)
  }
  for (const e of entries) {
    if (e.name.startsWith('.git') || e.name.includes('/.git/')) errors.push(`不应包含版本控制文件：${e.name}`)
    if (e.name.includes('node_modules/')) errors.push(`不应包含依赖目录：${e.name}`)
  }
  const htmlCount = names.filter((n) => extname(n).toLowerCase() === '.html').length
  if (htmlCount > 1) warnings.push(`包内有 ${htmlCount} 个 HTML 文件，建议只保留入口`)

  return { errors, warnings, uncompressed, entries: entries.length }
}

async function collectDir(root, prefix = '', out = []) {
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (isDevDoc(rel)) continue
    if (entry.isDirectory()) {
      if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '.DS_Store') continue
      await collectDir(root, rel, out)
    } else if (entry.isFile()) {
      out.push({ name: rel, data: await readFile(join(root, rel)) })
    } else {
      throw new Error(`产物目录含非普通文件：${rel}`)
    }
  }
  return out
}

function printResult(result, jsonMode) {
  if (jsonMode) {
    console.log(JSON.stringify(result, null, 2))
  } else {
    for (const e of result.errors) console.log(`ERROR ${e}`)
    for (const w of result.warnings) console.log(`WARN  ${w}`)
    console.log(`\n${result.entries} 条目，ZIP ${(result.zipBytes / 1024).toFixed(1)} KiB，解压 ${(result.uncompressed / 1024).toFixed(1)} KiB${result.sha256 ? `，sha256 ${result.sha256.slice(0, 16)}…` : ''}`)
    console.log(result.ok ? '检查通过。' : '检查未通过。')
  }
}

async function main() {
  if (onlyIdx >= 0) {
    const file = args[onlyIdx + 1]
    if (!file) fail('用法: --check-only <zip 路径>')
    const buffer = await readFile(file)
    const entries = readZipEntries(buffer)
    const { errors, warnings, uncompressed } = checkEntries(entries, buffer.length)
    for (const e of entries) {
      if (!(e.flags & 0x0800) && /[^\x00-\x7f]/.test(e.name)) {
        warnings.push(`条目名含非 ASCII 且未标记 UTF-8，可能乱码：${e.name}`)
      }
    }
    // 完整性：逐个解压并校验 CRC
    try {
      for (const e of entries) readEntryData(buffer, e)
    } catch (error) {
      errors.push(`完整性校验失败：${error.message}`)
    }
    const result = {
      ok: errors.length === 0,
      zip: resolve(file),
      zipBytes: buffer.length,
      entries: entries.length,
      uncompressed,
      sha256: createHash('sha256').update(buffer).digest('hex'),
      errors,
      warnings,
      note: '静态结构检查通过不代表容器/真机验收通过，仍需模拟器与真机验证。'
    }
    printResult(result, jsonMode)
    process.exitCode = result.ok ? 0 : 1
    return
  }

  if (dirIdx < 0 || !args[dirIdx + 1]) fail('用法: node scripts/pack.mjs --dir <产物目录> --out <zip 路径>')
  const root = resolve(args[dirIdx + 1])
  try {
    const s = await stat(root)
    if (!s.isDirectory()) fail(`${root} 不是目录`)
  } catch {
    fail(`目录不存在：${root}`)
  }
  const files = await collectDir(root)
  if (files.length === 0) fail(`${root} 是空目录`)
  if (!files.some((f) => f.name === 'index.html')) fail('产物目录根必须包含 index.html')

  const zip = buildZip(files)
  const entries = readZipEntries(zip)
  const { errors, warnings, uncompressed } = checkEntries(entries, zip.length)
  for (const e of entries) readEntryData(zip, e) // 自校验

  let outPath = null
  if (outIdx >= 0 && args[outIdx + 1]) {
    outPath = resolve(args[outIdx + 1])
    await mkdir(dirname(outPath), { recursive: true })
    await writeFile(outPath, zip)
  }

  const result = {
    ok: errors.length === 0,
    dir: root,
    out: outPath,
    zipBytes: zip.length,
    entries: entries.length,
    uncompressed,
    sha256: createHash('sha256').update(zip).digest('hex'),
    errors,
    warnings,
    note: '静态结构检查通过不代表容器/真机验收通过，仍需模拟器与真机验证。'
  }
  printResult(result, jsonMode)
  process.exitCode = result.ok ? 0 : 1
}

await main()
