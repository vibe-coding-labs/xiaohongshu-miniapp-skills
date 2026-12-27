// 语言判定与首屏应用。
//
// 这份文件同时被三处使用，保证「默认语言」只有一个事实来源：
//   1. 运行时 App.tsx（import）；
//   2. 首屏 lang-boot.js —— 构建时由 vite.config.ts 把本文件去掉 export 内联成经典脚本，
//      在 <head> 里同步执行，避免先渲染英文再被 React 改成中文的闪烁；
//   3. 自检脚本 website/scripts/check-site.mjs（Node 直接 import 本文件）。
//
// 判定优先级：?lang=zh|en > localStorage 里用户手动选择的 > 浏览器语言 > en。

export const LANG_KEY = 'xhs-minitool-lang'

export const TITLES = {
  zh: '小红书小工具 Skills',
  en: 'Xiaohongshu MiniTool Skills'
}

/** 只接受 'zh' / 'en'，其余一律视为「没有选择」。 */
export function normalizeLang(value) {
  return value === 'zh' || value === 'en' ? value : null
}

/** 中文环境：zh、zh-CN、zh-Hans、zh-Hant-TW … */
export function isChineseLocale(tag) {
  return typeof tag === 'string' && /^zh(-|$)/i.test(tag.trim())
}

function queryLang(search) {
  if (typeof search !== 'string' || !search) return null
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : '?' + search)
    return normalizeLang(params.get('lang'))
  } catch {
    return null
  }
}

/**
 * @param {{ search?: string, stored?: string | null, languages?: ArrayLike<string> | null }} env
 * @returns {{ lang: 'zh' | 'en', source: 'query' | 'stored' | 'navigator' | 'default' }}
 */
export function detectLang(env) {
  const input = env || {}
  const fromQuery = queryLang(input.search)
  if (fromQuery) return { lang: fromQuery, source: 'query' }

  const fromStore = normalizeLang(input.stored)
  if (fromStore) return { lang: fromStore, source: 'stored' }

  let first = ''
  try {
    const list = input.languages && typeof input.languages.length === 'number' ? input.languages : []
    for (let i = 0; i < list.length; i += 1) {
      if (typeof list[i] === 'string' && list[i].trim()) {
        first = list[i]
        break
      }
    }
  } catch {
    // 某些环境（隐私模式、被扩展改写的 navigator）读 languages 会抛错，不能因此白屏。
    first = ''
  }
  if (!first) return { lang: 'en', source: 'default' }
  return { lang: isChineseLocale(first) ? 'zh' : 'en', source: 'navigator' }
}

/** 安全读 storage：隐私模式下 getItem 可能抛 DOMException。 */
export function safeGet(storage, key) {
  try {
    return storage && typeof storage.getItem === 'function' ? storage.getItem(key) : null
  } catch {
    return null
  }
}

/** 安全写 storage：配额满 / 禁用时静默失败（语言选择只影响舒适度，不能因此报错）。 */
export function safeSet(storage, key, value) {
  try {
    if (storage && typeof storage.setItem === 'function') storage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

/** 浏览器环境里的 languages 列表（navigator.languages 优先，退化到 navigator.language）。 */
export function navLanguages(nav) {
  if (!nav) return []
  try {
    if (Array.isArray(nav.languages)) return nav.languages.slice()
    return typeof nav.language === 'string' && nav.language ? [nav.language] : []
  } catch {
    // navigator.languages 的 getter 在少数环境下会抛，降级为「没有语言信息」。
    return []
  }
}

/**
 * 首屏应用：把 lang 写到 <html lang> 与 <title>，返回判定结果。
 * @param {{ doc?: any, nav?: any, storage?: any, search?: string }} env
 */
export function applyBootLang(env) {
  const input = env || {}
  const doc = input.doc
  const stored = safeGet(input.storage, LANG_KEY)
  const result = detectLang({
    search: typeof input.search === 'string' ? input.search : '',
    stored,
    languages: navLanguages(input.nav)
  })
  try {
    if (doc && doc.documentElement) doc.documentElement.lang = result.lang === 'zh' ? 'zh-CN' : 'en'
    if (doc) doc.title = TITLES[result.lang]
  } catch {
    /* ignore */
  }
  return result
}
