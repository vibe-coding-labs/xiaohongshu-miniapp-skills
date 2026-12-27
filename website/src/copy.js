// 命令速查卡「一键复制」的纯逻辑。
//
// 为什么单独成模块：复制这一步有三种结局——复制成功、剪贴板不可用（降级成选中文本让
// 用户手动 ⌘C）、连选中都做不到。这些分支要在真实浏览器里都跑一遍成本高，抽成不碰
// DOM 的纯函数后 Node 自检就能逐条覆盖；页面上的按钮只负责把结果映射成提示文案。
//
// 约定：每个函数都返回一个结果对象，而不是布尔或抛错——调用处不需要 try/catch，
// 也不会出现「按钮点了没反应、也不知道为什么」的情况。

/** 提示可见时长：足够读完，又不至于一直挡视线。 */
export const TOAST_MS = 1600

/** 结果种类：ok = 已写入剪贴板；select = 降级为选中，用户手动复制；fail = 两样都做不到。 */
export const COPY_KINDS = ['ok', 'select', 'fail']

/**
 * 把「复制」结果映射成给用户看的短句。
 * @param {'ok'|'select'|'fail'} kind
 * @param {'en'|'zh'} lang
 */
export function copyFeedback(kind, lang) {
  const table = {
    ok: { en: 'Copied', zh: '已复制' },
    select: { en: 'Selected — press ⌘/Ctrl+C', zh: '已选中，请按 ⌘/Ctrl+C' },
    fail: { en: 'Copy failed — select it manually', zh: '复制失败，请手动选中' }
  }
  const row = table[kind] || table.fail
  return row[lang] || row.en
}

/** 秒数：提示里要说的「1.6s」这类文案统一走这里，避免各处写死不同。 */
export function toastSeconds() {
  return (TOAST_MS / 1000).toFixed(1)
}

/** 剪贴板写入的等待上限：权限弹窗未处理 / 无头浏览器不授权时 writeText 会一直挂着，
 * 超时后按失败处理，改走选中降级，保证点击一定看得见反应。 */
export const CLIPBOARD_TIMEOUT_MS = 900

/**
 * 复制一段文本。
 *
 * 路径 ①：navigator.clipboard.writeText —— 现代浏览器、https/localhost 才有；
 *          权限被拒、接口抛错或迟迟不 resolve（超过 CLIPBOARD_TIMEOUT_MS）都归到失败，
 *          失败后继续走路径 ②。
 * 路径 ②：选中目标元素（通常是显示这段命令的 <code>），让用户自己按快捷键；
 *          没有 selection API 或 range 建不起来，返回 fail。
 *
 * @param {string} text 要复制的原文
 * @param {{ navigator?: any, document?: any, timeoutMs?: number }} env 显式注入依赖，便于测试
 * @returns {Promise<'ok'|'select'|'fail'>}
 */
export async function copyText(text, env = {}) {
  const nav = env.navigator !== undefined ? env.navigator : globalThis.navigator
  const doc = env.document !== undefined ? env.document : globalThis.document
  const clip = nav && nav.clipboard
  if (clip && typeof clip.writeText === 'function' && typeof text === 'string') {
    const timeoutMs = typeof env.timeoutMs === 'number' ? env.timeoutMs : CLIPBOARD_TIMEOUT_MS
    try {
      const written = Promise.resolve(clip.writeText(text))
      const settled = await withTimeout(written, timeoutMs)
      if (settled) return 'ok'
    } catch {
      /* 权限被拒 / 非安全上下文 / 超时：继续走选中降级 */
    }
  }
  return selectText(text, doc)
}

/** Promise 化的一次性超时闸门：resolve(true) 表示按时完成，超时 resolve(false)。 */
function withTimeout(promise, ms) {
  if (!(ms > 0) || typeof setTimeout !== 'function') {
    return promise.then(() => true)
  }
  return new Promise((done, fail) => {
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        done(false)
      }
    }, ms)
    promise.then(
      () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        done(true)
      },
      (error) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        fail(error)
      }
    )
  })
}

/**
 * 选中与 text 内容一致的可见元素，供用户手动复制。
 * @param {string} text
 * @param {any} doc
 * @returns {'select'|'fail'}
 */
export function selectText(text, doc) {
  if (!doc || typeof text !== 'string' || !text) return 'fail'
  const sel = typeof doc.querySelectorAll === 'function' ? doc.querySelectorAll('code[data-copy]') : null
  const win = doc.defaultView || (typeof globalThis !== 'undefined' ? globalThis : null)
  if (!sel || !win || typeof win.getSelection !== 'function') return 'fail'

  let target = null
  for (const el of Array.from(sel)) {
    if (el && el.textContent === text) {
      target = el
      break
    }
  }
  if (!target) return 'fail'

  try {
    const range = doc.createRange()
    range.selectNodeContents(target)
    const selection = win.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    return 'select'
  } catch {
    return 'fail'
  }
}
