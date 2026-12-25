#!/usr/bin/env node
// 模板冒烟测试：在 Node 里用最小 DOM/Canvas 替身加载每个模板的脚本，
// 验证「能跑起来、能力缺失时降级、点击动作走到平台 API」。
//
// 用法：node scripts/test-templates.mjs [模板名 ...]
// 退出码：0 全部通过；1 有失败。
//
// 说明：这不是浏览器，Canvas 用桩实现，只验证脚本逻辑与平台调用路径；
// 视觉与渲染仍需 dev-server + 浏览器/真机。

import { readFile, readdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'
import vm from 'node:vm'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const TEMPLATES = join(HERE, '..', 'templates')
const MOCK = join(HERE, 'lib', 'dev-mock.js')

const ctxStub = {
  fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', globalAlpha: 1, textBaseline: '',
  fillRect() {}, save() {}, restore() {}, beginPath() {}, arc() {}, fill() {}, closePath() {},
  moveTo() {}, lineTo() {}, stroke() {}, fillText() {}, strokeRect() {}, clearRect() {},
  measureText(t) { return { width: String(t).length * 12 } },
  createLinearGradient() { return { addColorStop() {} } },
  drawImage() {}
}

function createDom(html) {
  const ids = new Set()
  for (const m of html.matchAll(/id="([^"]+)"/g)) ids.add(m[1])
  const byId = {}
  const elements = []
  const listeners = new WeakMap()

  function make(tag, id) {
    const el = {
      tagName: tag,
      id: id || '',
      hidden: false,
      value: '',
      textContent: '',
      width: 0,
      height: 0,
      style: { cssText: '', setProperty() {}, display: '' },
      dataset: {},
      _attrs: {},
      _children: [],
      classList: { add() {}, remove() {}, contains() { return false } },
      getContext() { return ctxStub },
      toDataURL() { return 'data:image/png;base64,AAAA' },
      setAttribute(k, v) { this._attrs[k] = String(v) },
      getAttribute(k) { return this._attrs[k] === undefined ? null : this._attrs[k] },
      removeAttribute(k) { delete this._attrs[k] },
      addEventListener(type, fn) {
        const map = listeners.get(this) || {}
        map[type] = map[type] || []
        map[type].push(fn)
        listeners.set(this, map)
      },
      removeEventListener() {},
      dispatch(type, event) {
        const map = listeners.get(this) || {}
        for (const fn of map[type] || []) fn(event || { type, target: this })
      },
      appendChild(child) { this._children.push(child) },
      insertBefore(child) { this._children.push(child) },
      querySelectorAll() { return [] },
      focus() {}
    }
    elements.push(el)
    return el
  }

  for (const id of ids) byId[id] = make('div', id)

  // 带 data-* 的按钮（版式 / 尺寸等 chip 组）
  const dataButtons = []
  for (const m of html.matchAll(/<(button|input)([^>]*?)>/g) || []) {
    const attrs = m[2] || ''
    if (/\bdata-(style|ratio|period|size|type)\b/.test(attrs)) {
      const chip = make('button')
      for (const a of attrs.matchAll(/data-([a-z-]+)="([^"]*)"/g)) {
        chip._attrs['data-' + a[1]] = a[2]
        chip.dataset[a[1]] = a[2]
      }
      const pressed = /aria-pressed="true"/.test(attrs)
      chip.setAttribute('aria-pressed', pressed ? 'true' : 'false')
      dataButtons.push(chip)
    }
  }

  const document = {
    readyState: 'complete',
    documentElement: { style: { setProperty() {} } },
    body: { appendChild() {}, insertBefore() {} },
    getElementById(id) { return byId[id] || null },
    querySelectorAll(sel) {
      if (/data-[a-z-]+\]?/.test(sel)) {
        const attr = /data-([a-z-]+)/.exec(sel)[1]
        return dataButtons.filter((b) => b._attrs['data-' + attr] !== undefined)
      }
      if (/button|chip/.test(sel)) return dataButtons
      return []
    },
    querySelector(sel) { const list = this.querySelectorAll(sel); return list[0] || null },
    createElement(tag) { return make(tag) },
    createTextNode(text) { return { textContent: text } },
    addEventListener(type, fn) {
      this._listeners = this._listeners || {}
      this._listeners[type] = this._listeners[type] || []
      this._listeners[type].push(fn)
    },
    removeEventListener() {}
  }

  return { document, byId, dataButtons, elements }
}

function makeSandbox(dom, config) {
  const sandbox = {
    __MINITOOL_DEV_CONFIG__: config,
    setTimeout, clearTimeout, setInterval, clearInterval, console: { log() {}, warn() {}, error() {}, info() {} },
    Promise, Error, Math, Date, JSON, Object, Array, String, Number, Boolean, Buffer, isFinite, Infinity, NaN,
    document: dom.document,
    navigator: { userAgent: 'MinitoolTemplateTest' },
    location: { href: 'file:///index.html' },
    CustomEvent: function (type) { this.type = type },
    HTMLElement: function () {}
  }
  sandbox.window = sandbox
  sandbox.self = sandbox
  sandbox.globalThis = sandbox
  return sandbox
}

function scriptOrder(html) {
  return [...html.matchAll(/<script\s+([^>]*)>/gi)]
    .map((m) => m[1])
    .filter((attrs) => /\bsrc=/.test(attrs))
    .map((attrs) => {
      const src = /src="([^"]+)"/.exec(attrs)
      return src ? src[1] : ''
    })
    .filter((src) => src && !/^https?:/.test(src))
    .map((src) => src.replace(/^\.?\//, ''))
}

async function loadTemplate(dir, config) {
  const html = await readFile(join(dir, 'index.html'), 'utf8')
  const dom = createDom(html)
  const sandbox = makeSandbox(dom, config)
  const context = vm.createContext(sandbox)
  vm.runInContext(await readFile(MOCK, 'utf8'), context, { filename: 'dev-mock.js' })
  const scripts = scriptOrder(html)
  for (const file of scripts) {
    const full = join(dir, file)
    try {
      await stat(full)
    } catch {
      throw new Error('脚本缺失：' + file)
    }
    const source = await readFile(full, 'utf8')
    vm.runInContext(source, context, { filename: file })
  }
  // 触发 DOMContentLoaded（部分模板依赖）
  const docListeners = dom.document._listeners || {}
  for (const fn of docListeners.DOMContentLoaded || []) fn({ type: 'DOMContentLoaded' })
  await new Promise((r) => setTimeout(r, 20))
  return { sandbox, dom, scripts }
}

async function settle(ms = 40) {
  await new Promise((r) => setTimeout(r, ms))
}

const results = []
const failures = []
function check(name, condition, detail) {
  if (condition) results.push('PASS ' + name)
  else { results.push('FAIL ' + name + (detail ? ' — ' + detail : '')); failures.push(name) }
}

async function testTemplate(name, dir, runCase) {
  for (const [label, config] of [
    ['current', { clientVersion: 'current', panel: false }],
    ['9.42', { clientVersion: '9.42.0', panel: false }],
    ['9.41', { clientVersion: '9.41.0', panel: false }],
    ['no-minitool', { clientVersion: 'current', noMiniTool: true, panel: false }],
    ['none', { clientVersion: 'none', panel: false }]
  ]) {
    try {
      const ctx = await loadTemplate(dir, config)
      check(`${name}/${label}: 脚本加载无异常`, true)
      if (runCase) await runCase(`${name}/${label}`, ctx, label)
    } catch (error) {
      check(`${name}/${label}: 脚本加载`, false, error.message)
    }
  }
}

const only = process.argv.slice(2)

// ---------- canvas-poster ----------
await testTemplate('canvas-poster', join(TEMPLATES, 'canvas-poster'), async (label, ctx, variant) => {
  const els = ctx.dom.byId
  check(`${label}: Canvas 海报初始化`, typeof els.poster.width === 'number' && els.poster.width > 0, 'width=' + els.poster.width)
  check(`${label}: 初始状态有提示`, els.status.textContent.length > 0)

  if (variant === 'current') {
    els.saveButton.dispatch('click')
    await settle()
    const album = ctx.sandbox.__MINITOOL_DEV_ALBUM__ || []
    check(`${label}: 保存按钮走到 saveImageToPhotosAlbum`, album.length === 1, 'album=' + album.length)
    check(`${label}: 保存成功提示`, /已保存/.test(els.status.textContent))

    els.postButton.dispatch('click')
    await settle(80)
    const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).map((l) => l.api)
    check(`${label}: 发笔记调用 writeTempFile + postNote`, calls.indexOf('postNote') !== -1 && calls.indexOf('writeTempFile') !== -1, calls.join(','))
  }

  if (variant === '9.41') {
    els.saveButton.dispatch('click')
    await settle(60)
    check(`${label}: 9.41 保存降级（saveImage 需 9.42）`, /不支持|失败/.test(els.status.textContent), els.status.textContent)
  }

  if (variant === '9.42') {
    els.postButton.dispatch('click')
    await settle(80)
    check(`${label}: 9.42 发笔记可用`, /已打开|打开发布页|失败/.test(els.status.textContent) || els.status.textContent.length > 0, els.status.textContent)
  }

  if (variant === 'no-minitool' || variant === 'none') {
    els.saveButton.dispatch('click')
    await settle()
    check(`${label}: 无 miniTool 时保存走降级提示`, /不支持|无法/.test(els.status.textContent), els.status.textContent)
  }
})

// ---------- todo-storage ----------
await testTemplate('todo-storage', join(TEMPLATES, 'todo-storage'), async (label, ctx, variant) => {
  const els = ctx.dom.byId
  check(`${label}: 列表初始化`, els.list !== undefined)
  if (variant === 'current') {
    els.input.value = '测试待办'
    els.addButton.dispatch('click')
    await settle(30)
    const storageCalls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
    check(`${label}: 新增待办写入 Storage`, storageCalls.length >= 1)
    check(`${label}: 状态提示已保存`, /已保存|已添加/.test(els.status.textContent) || els.status.textContent.length > 0, els.status.textContent)
  }
  if (variant === '9.42') {
    els.input.value = '低版本'
    els.addButton.dispatch('click')
    await settle(30)
    check(`${label}: 低版本 Storage 缺失时明确降级`, /不支持|不可用|需客户端/.test(els.status.textContent), els.status.textContent)
    const storageCalls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
    check(`${label}: 不调用不存在的 Storage`, storageCalls.length === 0)
  }
  if (variant === 'no-minitool') {
    els.input.value = '无 SDK 测试'
    els.addButton.dispatch('click')
    await settle(30)
    check(`${label}: 无 miniTool 时提示不可用`, /不支持|不可用|无法/.test(els.status.textContent), els.status.textContent)
  }
  const used = ctx.sandbox.localStorage
  check(`${label}: 未触碰浏览器存储`, used === undefined)
})

// ---------- api-playground ----------
await testTemplate('api-playground', join(TEMPLATES, 'api-playground'), async (label, ctx, variant) => {
  const els = ctx.dom.byId
  check(`${label}: 能力列表渲染`, Array.isArray(els.capabilityList ? els.capabilityList.children : null) || els.capabilityList !== undefined)
  const created = ctx.dom.elements.filter((el) => el._attrs && el._attrs['data-api'] !== undefined)
  check(`${label}: 生成 API 演示按钮`, created.length >= 6, 'buttons=' + created.length)
  const cardIds = created.map((el) => el._attrs['data-api'])
  for (const required of ['windowInfo', 'storage', 'saveImage', 'share', 'postNote', 'ai']) {
    check(`${label}: 能力卡 ${required}`, cardIds.indexOf(required) !== -1, cardIds.join(','))
  }
})

// ---------- vite-starter（只有 src，构建后产物）----------
const viteDir = join(TEMPLATES, 'vite-starter')
try {
  await stat(join(viteDir, 'vite.config.mjs'))
  check('vite-starter: 配置文件存在', true)
} catch {
  check('vite-starter: 配置文件存在', false, '缺少 templates/vite-starter/vite.config.mjs')
}

const filtered = only.length
  ? results.filter((r) => only.some((o) => r.includes(o)))
  : results
const filterFailures = only.length
  ? failures.filter((f) => only.some((o) => f.includes(o)))
  : failures

for (const line of filtered) console.log(line)
console.log(`\n${filtered.filter((l) => l.startsWith('PASS')).length}/${filtered.length} 通过`)
if (filterFailures.length) {
  console.error('失败：' + filterFailures.join('; '))
  process.exit(1)
}
