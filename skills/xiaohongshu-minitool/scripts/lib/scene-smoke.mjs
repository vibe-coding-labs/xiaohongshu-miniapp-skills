// 各个场景的冒烟：生成 → 加载 → 点主按钮 → 走到平台 API（成功 / 降级两种）。
// 只在 test-new-demo.mjs 里用：不依赖 test-templates 的 DOM 桩，这里直接读 src 里的界面结构，
// 用最小 DOM 桩加载 app.js，并注入平台 Mock（dev-mock.js）验证真实调用日志。
//
// 每个 case：
//   scene     场景 id（生成目录 templates/demos/<id>）
//   click     要触发的元素 id 列表（依次点）
//   success   客户端为 current 时，必须出现的调用日志 API 与界面文案
//   degraded  客户端为 9.42 / none 时，必须出现的降级说明

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import vm from 'node:vm'

export const SCENE_CASES = [
  {
    scene: 'counter',
    click: ['mainBtn'],
    success: { api: 'setStorage', text: /已保存/ },
    degraded: { api: null, text: /仅本次会话|不支持|不可用|降级/ }
  },
  {
    scene: 'poll',
    click: ['optA', 'mainBtn'],
    success: { api: 'setStorage', text: /已保存|平台 Storage/ },
    degraded: { api: null, text: /仅本次会话|不支持|不可用|降级/ }
  },
  {
    scene: 'lucky-draw',
    click: ['mainBtn'],
    // 转盘要等缓动跑完（冒烟里 spinMs 缩短到 60ms）才写 Storage
    settleMs: 220,
    success: { api: 'setStorage', text: /抽到了/ },
    degraded: { api: null, text: /仅本次会话|不支持|不可用/ }
  },
  {
    scene: 'countdown',
    click: ['preset60'],
    success: { api: 'setStorage', text: /已保存|平台 Storage/ },
    degraded: { api: null, text: /仅本次会话|不支持|不可用/ }
  },
  {
    scene: 'scoreboard',
    click: ['mainBtn'],
    success: { api: 'setStorage', text: /已保存|平台 Storage|A 方/ },
    degraded: { api: null, text: /仅本次会话|不支持|不可用/ }
  },
  {
    scene: 'checkin',
    click: ['mainBtn'],
    success: { api: 'setStorage', text: /已保存|平台 Storage|已打卡/ },
    degraded: { api: null, text: /仅本次会话|不支持|不可用/ }
  },
  {
    scene: 'todo',
    click: ['textInput', 'mainBtn'],
    fill: { textInput: '买菜' },
    success: { api: 'setStorage', text: /已保存|平台 Storage/ },
    degraded: { api: null, text: /仅本次会话|不支持|不可用/ }
  }
]

// 最小 DOM 桩：只覆盖场景脚本实际用到的接口（getElementById / addEventListener / classList /
// innerHTML / appendChild / createElement / textContent / value / setAttribute / getAttribute）。
export function makeStubDom(html) {
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1])
  const listeners = new Map()
  const byId = {}
  const created = []

  function make(id) {
    const el = {
      id: id || '',
      value: '',
      textContent: '',
      innerHTML: '',
      disabled: false,
      className: '',
      children: [],
      attrs: {},
      style: { setProperty() {} },
      classList: {
        add(name) { el.className = (el.className ? el.className + ' ' : '') + name },
        remove(name) { el.className = el.className.split(' ').filter((c) => c && c !== name).join(' ') },
        contains(name) { return el.className.split(' ').indexOf(name) !== -1 }
      },
      addEventListener(type, fn) {
        const set = listeners.get(el) || new Map()
        const list = set.get(type) || []
        list.push(fn)
        set.set(type, list)
        listeners.set(el, set)
      },
      removeEventListener() {},
      dispatch(type) {
        const set = listeners.get(el) || new Map()
        const event = { type, target: el, currentTarget: el, key: undefined }
        for (const fn of set.get(type) || []) fn(event)
      },
      setAttribute(k, v) { el.attrs[k] = String(v) },
      getAttribute(k) { return el.attrs[k] === undefined ? null : el.attrs[k] },
      removeAttribute(k) { delete el.attrs[k] },
      appendChild(child) { el.children.push(child); return child },
      removeChild(child) { el.children = el.children.filter((c) => c !== child); return child },
      focus() {},
      getContext() { return stubCtx }
    }
    return el
  }

  const stubCtx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '', globalAlpha: 1,
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, stroke() {},
    translate() {}, rotate() {}, scale() {}, setTransform() {}, clip() {},
    clearRect() {}, fillRect() {}, strokeRect() {},
    arc() {}, fill() {}, fillText() {},
    measureText(t) { return { width: String(t).length * 10 } },
    createLinearGradient() { return { addColorStop() {} } },
    drawImage() {}
  }

  for (const id of ids) byId[id] = make(id)
  // 画布要能画出内容（lucky-draw 用 arc/fill）
  const document = {
    readyState: 'complete',
    documentElement: { style: { setProperty() {} } },
    getElementById(id) { return byId[id] || null },
    createElement(tag) { const el = make(); el.tagName = tag; created.push(el); return el },
    createTextNode(text) { return { textContent: text } },
    addEventListener() {},
    removeEventListener() {}
  }
  return { document, byId, created, listeners }
}

// 在带平台 Mock 的沙盒里跑一个生成产物，返回调用日志与界面文本。
export async function runScene(dir, mockSource, clientVersion, clicks, fill, settleMs) {
  const html = await readFile(join(dir, 'index.html'), 'utf8')
  const dom = makeStubDom(html)
  const sandbox = {
    // 动画类场景（抽奖）在冒烟里缩短时长，真机仍是完整时长
    __MINITOOL_DEMO_TUNING__: { spinMs: 60 },
    __MINITOOL_DEV_CONFIG__: { clientVersion, panel: false },
    setTimeout, clearTimeout, setInterval, clearInterval,
    console: { log() {}, warn() {}, error() {}, info() {} },
    Promise, Error, Math, Date, JSON, Object, Array, String, Number, Boolean, isFinite, Infinity, NaN,
    document: dom.document,
    location: { href: 'file:///index.html' },
    requestAnimationFrame(cb) { return setTimeout(() => cb(Date.now()), 8) },
    cancelAnimationFrame(id) { clearTimeout(id) },
    navigator: { userAgent: 'new-demo-smoke' }
  }
  sandbox.window = sandbox
  sandbox.self = sandbox
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  vm.runInContext(mockSource, context, { filename: 'dev-mock.js' })
  const scripts = [...html.matchAll(/<script\s+([^>]*)>/gi)].map((m) => m[1])
    .filter((attrs) => /\bsrc=/.test(attrs))
    .map((attrs) => (/src="([^"]+)"/.exec(attrs) || [])[1])
    .filter((src) => src && !/^https?:/.test(src))
    .map((src) => src.replace(/^\.?\//, ''))
  for (const file of scripts) {
    vm.runInContext(await readFile(join(dir, file), 'utf8'), context, { filename: file })
  }
  await settle(30)
  for (const id of clicks) {
    if (fill && fill[id] !== undefined) dom.byId[id].value = fill[id]
    const el = dom.byId[id]
    if (!el) throw new Error('缺少元素 #' + id)
    el.dispatch('click')
    await settle(40)
  }
  await settle(settleMs || 60)
  const log = sandbox.__MINITOOL_DEV_LOG__ || []
  const texts = {}
  for (const id of Object.keys(dom.byId)) texts[id] = dom.byId[id].textContent || ''
  return { log, texts, sandbox }
}

function settle(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
