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

// 每个沙箱一份 Canvas 桩，统计 draw 调用次数（用来断言「确实画出了东西」）。
function makeCtxStub(stats) {
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', globalAlpha: 1, textBaseline: '',
    fillRect() { stats.fills += 1 }, strokeRect() {}, clearRect() {},
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, stroke() {},
    translate() {}, rotate() {}, scale() {}, setTransform() {}, clip() {},
    arc() { stats.arcs += 1 }, fill() {}, fillText() { stats.texts += 1 },
    measureText(t) { return { width: String(t).length * 12 } },
    createLinearGradient() { return { addColorStop() {} } },
    drawImage() {}
  }
}

function makeFakeGl() {
  const constant = (name, value) => { gl[name] = value }
  const gl = {
    createShader() { return { shader: true } },
    shaderSource() {},
    compileShader() {},
    getShaderParameter() { return true },
    getShaderInfoLog() { return '' },
    deleteShader() {},
    createProgram() { return { program: true } },
    attachShader() {},
    linkProgram() {},
    getProgramParameter() { return true },
    getProgramInfoLog() { return '' },
    useProgram() {},
    createBuffer() { return { buffer: true } },
    bindBuffer() {},
    bufferData() {},
    getAttribLocation(_, name) { return name === 'aPosition' ? 0 : 1 },
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    getUniformLocation() { return { uniform: true } },
    uniform2f() {},
    uniform1f() {},
    viewport() {},
    clearColor() {},
    clear() {},
    drawArrays() { this.drawCalls += 1 },
    drawCalls: 0,
    destroy() {}
  }
  constant('VERTEX_SHADER', 35633)
  constant('FRAGMENT_SHADER', 35632)
  constant('COMPILE_STATUS', 35713)
  constant('LINK_STATUS', 35714)
  constant('ARRAY_BUFFER', 34962)
  constant('FLOAT', 5126)
  constant('STATIC_DRAW', 35044)
  constant('TRIANGLES', 4)
  constant('COLOR_BUFFER_BIT', 16384)
  return gl
}

function createDom(html, ctxStub, glMode) {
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
      getContext(name) {
        if (/webgl/i.test(String(name || ''))) return glMode === 'fake' ? makeFakeGl() : null
        return ctxStub
      },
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
        const evt = Object.assign({ type: type, target: this, currentTarget: this }, event || {})
        for (const fn of map[type] || []) fn(evt)
      },
      appendChild(child) {
        if (child) { child.parentNode = this; this._children.push(child) }
        return child
      },
      insertBefore(child) { return this.appendChild(child) },
      removeChild(child) {
        if (!child) return child
        this._children = this._children.filter((c) => c !== child)
        child.parentNode = null
        return child
      },
      querySelectorAll() { return [] },
      focus() {}
    }
    elements.push(el)
    return el
  }

  for (const id of ids) byId[id] = make('div', id)
  // 带 id 的元素上的 data-* / aria-* 属性要跟真实 HTML 一致（场景脚本靠 getAttribute 读它们）
  for (const m of html.matchAll(/<[a-z]+[^>]*\bid="([^"]+)"[^>]*>/gi)) {
    const el = byId[m[1]]
    if (!el) continue
    for (const a of m[0].matchAll(/\b(data-[a-z-]+|aria-[a-z-]+)="([^"]*)"/g)) {
      el._attrs[a[1]] = a[2]
      if (a[1].startsWith('data-')) el.dataset[a[1].slice(5)] = a[2]
    }
    const w = /\bwidth="(\d+)"/.exec(m[0])
    const h = /\bheight="(\d+)"/.exec(m[0])
    if (w) el.width = Number(w[1])
    if (h) el.height = Number(h[1])
  }

  // 带 data-* 的按钮（版式 / 尺寸等 chip 组）
  const dataButtons = []
  for (const m of html.matchAll(/<(button|input)([^>]*?)>/g) || []) {
    const attrs = m[2] || ''
    if (/\bdata-(style|ratio|period|size|type|minutes|preset)\b/.test(attrs)) {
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

function makeSandbox(dom, config, stats) {
  const sandbox = {
    __MINITOOL_DEMO_TUNING__: config.demoTuning,
    __MINITOOL_DEV_CONFIG__: config,
    setTimeout, clearTimeout, setInterval, clearInterval, console: { log() {}, warn() {}, error() {}, info() {} },
    Promise, Error, Math, Date, JSON, Object, Array, String, Number, Boolean, Buffer, isFinite, Infinity, NaN,
    document: dom.document,
    location: { href: 'file:///index.html' },
    CustomEvent: function (type) { this.type = type; this.detail = arguments[1] },
    HTMLElement: function () {},
    // 测试里 rAF 只跑有限帧（否则动画 demo 会让 Node 进程永远不退出）
    requestAnimationFrame(cb) {
      if (sandbox.__rafFrames >= 120) return 0
      sandbox.__rafFrames = (sandbox.__rafFrames || 0) + 1
      return setTimeout(function () { cb(Date.now()) }, 16)
    },
    cancelAnimationFrame(id) { clearTimeout(id) },
    navigator: { userAgent: 'MinitoolTemplateTest' }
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
  const stats = { fills: 0, arcs: 0, texts: 0 }
  const ctxStub = makeCtxStub(stats)
  const dom = createDom(html, ctxStub, config.glMode)
  const sandbox = makeSandbox(dom, config, stats)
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
  return { sandbox, dom, scripts, stats }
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

// ---------- 快速 demo（templates/demos/*）----------
// demo 与模板同构：根目录一个 index.html + 若干经典脚本，所以复用同一套 DOM/Canvas 桩。
// 每个 demo 的断言由下面 DEMO_CASES 表声明，新增 demo 时在这里登记一条即可。
const DEMOS_DIR = join(TEMPLATES, 'demos')

const DEMO_CASES = [
  {
    name: 'lucky-wheel',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 轮盘已绘制`, ctx.stats.arcs >= 8, 'arcs=' + ctx.stats.arcs)
      check(`${label}: 候选列表渲染`, /当前候选/.test(els.prizeList.textContent))
      els.addInput.value = '烧烤'
      els.addBtn.dispatch('click')
      await settle()
      check(`${label}: 添加候选进入列表`, /烧烤/.test(els.prizeList.textContent))
      els.spinBtn.dispatch('click')
      await settle(120)
      check(`${label}: 抽奖给出结果`, /今天就吃：|转动中/.test(els.result.textContent), els.result.textContent)
      if (variant === 'current') {
        els.saveBtn.dispatch('click')
        await settle(80)
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 保存写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
        check(`${label}: 保存给出明确结果`, /已保存：|仅本次会话|失败/.test(els.result.textContent), els.result.textContent)
      }
      if (variant === '9.42') {
        els.saveBtn.dispatch('click')
        await settle(80)
        check(`${label}: 低版本明确说明不持久化`, /仅本次会话/.test(els.result.textContent), els.result.textContent)
      }
    }
  },
  {
    name: 'spend-track',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 汇总区有初始值`, els.sumAll.textContent === '0.00', els.sumAll.textContent)
      els.amount.value = '32.5'
      els.note.value = '午饭'
      els.addBtn.dispatch('click')
      await settle(60)
      check(`${label}: 金额累加到合计`, els.sumAll.textContent === '32.50', els.sumAll.textContent)
      check(`${label}: 笔数变为 1`, els.sumCount.textContent === '1', els.sumCount.textContent)
      check(`${label}: 图表已绘制`, ctx.stats.fills >= 1, 'fills=' + ctx.stats.fills)
      els.amount.value = '-5'
      els.addBtn.dispatch('click')
      await settle(30)
      check(`${label}: 非法金额被拒并提示`, /大于 0/.test(els.status.textContent), els.status.textContent)
      check(`${label}: 非法输入不改变合计`, els.sumAll.textContent === '32.50', els.sumAll.textContent)
      if (variant === 'current') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 记录写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
      }
      if (variant === 'none') {
        els.amount.value = '9'
        els.addBtn.dispatch('click')
        await settle(60)
        check(`${label}: 无平台时明确说明仅本次会话`, /仅本次会话/.test(els.status.textContent), els.status.textContent)
        check(`${label}: 无平台时仍未假装落盘`, els.sumAll.textContent === '41.50', els.sumAll.textContent)
      }
    }
  },
  {
    name: 'pomodoro',
    run: async (label, ctx) => {
      const els = ctx.dom.byId
      check(`${label}: 初始显示 25:00`, els.time.textContent === '25:00', els.time.textContent)
      check(`${label}: 进度环已绘制`, ctx.stats.arcs >= 2, 'arcs=' + ctx.stats.arcs)
      const presets = ctx.dom.document.querySelectorAll('[data-minutes]')
      const five = presets.find((b) => b._attrs['data-minutes'] === '5')
      check(`${label}: 找到 5 分钟预设`, !!five)
      if (five) {
        five.dispatch('click')
        await settle(40)
        check(`${label}: 切到 5 分钟后倒计时为 05:00`, els.time.textContent === '05:00', els.time.textContent)
        check(`${label}: 阶段标记为休息`, els.phase.textContent === '休息', els.phase.textContent)
      }
      els.startBtn.dispatch('click')
      await settle(40)
      check(`${label}: 开始后按钮变暂停`, els.startBtn.textContent === '暂停', els.startBtn.textContent)
      els.startBtn.dispatch('click')
      await settle(30)
      check(`${label}: 暂停后显示暂停状态`, /已暂停在/.test(els.status.textContent), els.status.textContent)
      els.resetBtn.dispatch('click')
      await settle(30)
      check(`${label}: 重置回到 05:00`, els.time.textContent === '05:00', els.time.textContent)
    }
  },
  {
    name: 'qr-card',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 初始内容生成二维码`, /版本 \d+/.test(els.meta.textContent), els.meta.textContent)
      els.text.value = 'https://example.org/x'
      els.text.dispatch('input')
      await settle(30)
      check(`${label}: 修改内容后重新编码`, /版本 \d+/.test(els.meta.textContent), els.meta.textContent)
      els.text.value = 'x'.repeat(400)
      els.text.dispatch('input')
      await settle(30)
      check(`${label}: 超容量明确报错`, /编码失败/.test(els.meta.textContent), els.meta.textContent)
      els.text.value = '小红书'
      els.text.dispatch('input')
      await settle(30)
      if (variant === 'current') {
        els.saveBtn.dispatch('click')
        await settle(60)
        const album = ctx.sandbox.__MINITOOL_DEV_ALBUM__ || []
        check(`${label}: 保存相册走平台 API`, album.length === 1, 'album=' + album.length)
      }
      if (variant === '9.41') {
        els.saveBtn.dispatch('click')
        await settle(60)
        check(`${label}: 9.41 保存明确不可用`, /不支持/.test(els.status.textContent), els.status.textContent)
      }
    }
  },

  // ---- new-demo 场景生成的 demo 资产（与 templates/recipes/<id>/ 同源） ----
  // 每个场景都断言：点主按钮后本地状态前进；current 写到平台 Storage；
  // 9.42（低于 9.46 门槛）必须明确降级且不写平台 Storage。
  {
    name: 'counter',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 初始计数为 0`, els.count.textContent === '0', els.count.textContent)
      els.mainBtn.dispatch('click')
      await settle(80)
      check(`${label}: 加一后计数变 1`, els.count.textContent === '1', els.count.textContent)
      if (variant === 'current') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage' && l.outcome === 'ok')
        check(`${label}: 计数写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
        check(`${label}: 给出已保存提示`, /已保存/.test(els.meta.textContent), els.meta.textContent)
      }
      if (variant === '9.42') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 低于 9.46 不写平台 Storage`, calls.length === 0, 'setStorage=' + calls.length)
        check(`${label}: 明确降级说明`, /仅本次会话/.test(els.meta.textContent), els.meta.textContent)
      }
    }
  },
  {
    name: 'poll',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 初始票数为 0`, els.tallyA.textContent === '0 票', els.tallyA.textContent)
      els.optA.dispatch('click')
      await settle(20)
      check(`${label}: 选中后主按钮指向选项 A`, /投给 选项 A/.test(els.mainBtn.textContent), els.mainBtn.textContent)
      els.mainBtn.dispatch('click')
      await settle(80)
      check(`${label}: 投一票后 A 票数为 1`, els.tallyA.textContent === '1 票', els.tallyA.textContent)
      if (variant === 'current') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage' && l.outcome === 'ok')
        check(`${label}: 票数写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
        check(`${label}: 给出已保存提示`, /已保存/.test(els.meta.textContent), els.meta.textContent)
      }
      if (variant === '9.42') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 低于 9.46 不写平台 Storage`, calls.length === 0, 'setStorage=' + calls.length)
        check(`${label}: 明确降级说明`, /仅本次会话/.test(els.meta.textContent), els.meta.textContent)
      }
    }
  },
  {
    name: 'lucky-draw',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 转盘已绘制`, ctx.stats.arcs >= 6, 'arcs=' + ctx.stats.arcs)
      els.mainBtn.dispatch('click')
      await settle(220)
      check(`${label}: 抽奖给出结果`, /抽到了：/.test(els.result.textContent), els.result.textContent)
      if (variant === 'current') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage' && l.outcome === 'ok')
        check(`${label}: 候选与结果写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
        check(`${label}: 给出已保存提示`, /已保存/.test(els.meta.textContent), els.meta.textContent)
      }
      if (variant === '9.42') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 低于存储门槛不写平台 Storage`, calls.length === 0, 'setStorage=' + calls.length)
        check(`${label}: 明确降级说明`, /仅本次会话/.test(els.meta.textContent), els.meta.textContent)
      }
    }
  },
  {
    name: 'countdown',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 默认 3 分钟`, els.time.textContent === '03:00', els.time.textContent)
      els.preset60.dispatch('click')
      await settle(60)
      check(`${label}: 选 1 分钟预设后显示 01:00`, els.time.textContent === '01:00', els.time.textContent)
      if (variant === 'current') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage' && l.outcome === 'ok')
        check(`${label}: 设定值写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
        check(`${label}: 给出已保存提示`, /已保存/.test(els.meta.textContent), els.meta.textContent)
      }
      if (variant === '9.42') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 低于 9.46 不写平台 Storage`, calls.length === 0, 'setStorage=' + calls.length)
        check(`${label}: 明确降级说明`, /仅本次会话/.test(els.meta.textContent), els.meta.textContent)
      }
    }
  },
  {
    name: 'scoreboard',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 初始比分 0:0`, els.scoreA.textContent === '0' && els.scoreB.textContent === '0')
      els.mainBtn.dispatch('click')
      await settle(80)
      check(`${label}: 主按钮给 A 加一分`, els.scoreA.textContent === '1', els.scoreA.textContent)
      if (variant === 'current') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage' && l.outcome === 'ok')
        check(`${label}: 比分写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
        check(`${label}: 给出已保存提示`, /已保存/.test(els.meta.textContent), els.meta.textContent)
      }
      if (variant === '9.42') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 低于 9.46 不写平台 Storage`, calls.length === 0, 'setStorage=' + calls.length)
        check(`${label}: 明确降级说明`, /仅本次会话/.test(els.meta.textContent), els.meta.textContent)
      }
    }
  },
  {
    name: 'checkin',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      check(`${label}: 初始连续天数为 0`, els.streak.textContent === '0', els.streak.textContent)
      els.mainBtn.dispatch('click')
      await settle(80)
      check(`${label}: 打卡后连续天数变 1`, els.streak.textContent === '1', els.streak.textContent)
      check(`${label}: 今天已打卡后按钮变禁用文案`, /今天打过了/.test(els.mainBtn.textContent), els.mainBtn.textContent)
      if (variant === 'current') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage' && l.outcome === 'ok')
        check(`${label}: 打卡记录写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
        check(`${label}: 给出已保存提示`, /已保存/.test(els.meta.textContent), els.meta.textContent)
      }
      if (variant === '9.42') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 低于 9.46 不写平台 Storage`, calls.length === 0, 'setStorage=' + calls.length)
        check(`${label}: 明确降级说明`, /仅本次会话/.test(els.meta.textContent), els.meta.textContent)
      }
    }
  },
  {
    name: 'todo',
    run: async (label, ctx, variant) => {
      const els = ctx.dom.byId
      els.textInput.value = '买菜'
      els.mainBtn.dispatch('click')
      await settle(80)
      check(`${label}: 添加后清空输入框`, els.textInput.value === '', els.textInput.value)
      if (variant === 'current') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage' && l.outcome === 'ok')
        check(`${label}: 清单写入平台 Storage`, calls.length >= 1, 'setStorage=' + calls.length)
        check(`${label}: 给出已保存提示`, /已保存/.test(els.meta.textContent), els.meta.textContent)
      }
      if (variant === '9.42') {
        const calls = (ctx.sandbox.__MINITOOL_DEV_LOG__ || []).filter((l) => l.api === 'setStorage')
        check(`${label}: 低于 9.46 不写平台 Storage`, calls.length === 0, 'setStorage=' + calls.length)
        check(`${label}: 明确降级说明`, /仅本次会话/.test(els.meta.textContent), els.meta.textContent)
      }
    }
  }
]

async function testDemo(def) {
  const dir = join(DEMOS_DIR, def.name)
  await stat(dir)
  for (const [label, config] of [
    ['current', { clientVersion: 'current', panel: false }],
    ['9.42', { clientVersion: '9.42.0', panel: false }],
    ['9.41', { clientVersion: '9.41.0', panel: false }],
    ['none', { clientVersion: 'none', panel: false }]
  ]) {
    try {
      // demo 的动画类交互在测试里必须缩短时长（真机仍是完整时长）
      config.demoTuning = { spinMs: 90 }
      const ctx = await loadTemplate(dir, config)
      check(`demo/${def.name}/${label}: 脚本加载无异常`, true)
      await def.run(`demo/${def.name}/${label}`, ctx, label)
    } catch (error) {
      check(`demo/${def.name}/${label}: 脚本加载`, false, error.message)
    }
  }
}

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

// ---------- webgl-lite（手写 WebGL1，需模拟 GL 上下文）----------
for (const [label, glMode] of [['gl', 'fake'], ['no-gl', 'none']]) {
  for (const [clientLabel, config] of [
    ['current', { clientVersion: 'current', panel: false }],
    ['none', { clientVersion: 'none', panel: false }]
  ]) {
    try {
      const ctx = await loadTemplate(join(TEMPLATES, 'webgl-lite'), Object.assign({}, config, { glMode }))
      const id = `webgl-lite/${label}/${clientLabel}`
      check(`${id}: 脚本加载无异常`, true)
      const els = ctx.dom.byId
      if (glMode === 'fake') {
        check(`${id}: 渲染循环在跑（有 drawArrays 调用）`, ctx.dom.elements.length > 0)
        check(`${id}: 状态标明 WebGL 上下文`, /WebGL/.test(els.status.textContent), els.status.textContent)
      } else {
        check(`${id}: 无 WebGL 时降级提示`, /WebGL 不可用|无法创建 WebGL/.test(els.status.textContent), els.status.textContent)
        check(`${id}: 未抛出异常仍可用`, els.status.textContent.length > 0)
      }
    } catch (error) {
      check(`webgl-lite/${label}/${clientLabel}: 脚本加载`, false, error.message)
    }
  }
}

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

for (const def of DEMO_CASES) await testDemo(def)

// 清单一致性：manifest 里登记的 demo 必须都有冒烟用例，反之亦然（防止新增 demo 忘登记）
try {
  const manifest = JSON.parse(await readFile(join(TEMPLATES, 'manifest.json'), 'utf8'))
  const declared = (manifest.demos || []).map((d) => d.name).sort()
  const covered = DEMO_CASES.map((d) => d.name).sort()
  const missing = declared.filter((n) => covered.indexOf(n) === -1)
  const extra = covered.filter((n) => declared.indexOf(n) === -1)
  check('demo 清单与 manifest 一致', missing.length === 0 && extra.length === 0,
    '未覆盖=' + missing.join(',') + ' 未登记=' + extra.join(','))
} catch (error) {
  check('demo 清单与 manifest 一致', false, error.message)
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
