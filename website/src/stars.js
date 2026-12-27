// GitHub star 数的获取与缓存。
//
// 目标：右上角显示仓库真实 star 数，但页面绝不能因为它而变慢、报错或空白。
//   · 缓存放在 localStorage，TTL 1 小时（跨会话复用）；
//   · 请求失败 / 超时 / 限流 → 用上一次成功缓存的值；再没有就什么都不显示；
//   · 不并发重复请求：同一个 key 的请求在 in-flight 期间共享同一个 Promise。
//
// 本文件被 App.tsx 与自检脚本共同 import，注入 fetch / 时钟 / storage 便于离线测试。

export const STAR_CACHE_KEY = 'xhs-minitool-stars'
export const STAR_TTL_MS = 60 * 60 * 1000
export const STAR_TIMEOUT_MS = 8000

/**
 * 读缓存。过期不等于失效：过期时仍返回 stale 值供失败回退。
 * @returns {{ count: number | null, at: number | null, fresh: boolean, stale: number | null }}
 */
export function readStarCache(storage, now) {
  const raw = safeGetItem(storage, STAR_CACHE_KEY)
  const miss = { count: null, at: null, fresh: false }
  if (!raw) return miss
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    return miss
  }
  const count = validCount(parsed && parsed.count)
  if (count === null) return miss
  const at = typeof parsed.at === 'number' && Number.isFinite(parsed.at) ? parsed.at : null
  const fresh = at !== null && Math.abs(now - at) < STAR_TTL_MS
  // count 即使过期也返回：请求失败时用它回退，避免页面上数字消失。
  return { count, at, fresh }
}

export function writeStarCache(storage, count, now) {
  safeSetItem(storage, STAR_CACHE_KEY, JSON.stringify({ count, at: now }))
}

function safeGetItem(storage, key) {
  try {
    return storage && typeof storage.getItem === 'function' ? storage.getItem(key) : null
  } catch {
    return null
  }
}

function safeSetItem(storage, key, value) {
  try {
    if (storage && typeof storage.setItem === 'function') storage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

function validCount(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

/** GitHub 数字简写：1200 → 1.2k，15400 → 15.4k，1234567 → 1.2m。 */
export function formatStars(count) {
  const n = validCount(count)
  if (n === null) return ''
  if (n < 1000) return String(n)
  if (n < 1_000_000) {
    const k = n / 1000
    return (k >= 100 ? Math.round(k) : Math.round(k * 10) / 10) + 'k'
  }
  const m = n / 1_000_000
  return (m >= 100 ? Math.round(m) : Math.round(m * 10) / 10) + 'm'
}

const inflight = new Map()

/**
 * 读 star 数：先给缓存，再（必要时）刷新。
 * @param {string} repo 形如 vibe-coding-labs/xiaohongshu-miniapp-skills
 * @param {{
 *   fetchImpl?: (url: string, init?: any) => Promise<any>,
 *   storage?: any,
 *   now?: () => number,
 *   force?: boolean,
 *   signal?: any,
 *   headers?: Record<string, string>,
 *   timeoutMs?: number
 * }} [opts]
 * @returns {Promise<{ count: number | null, source: 'cache' | 'network' | 'stale' | 'none', error?: string }>}
 */
export async function getStars(repo, opts) {
  const options = opts || {}
  const now = typeof options.now === 'function' ? options.now : Date.now
  const storage = options.storage
  const cached = readStarCache(storage, now())
  const hasFresh = cached.fresh && cached.count !== null
  if (hasFresh && !options.force) {
    return { count: cached.count, source: 'cache' }
  }

  const key = 'stars:' + repo
  if (inflight.has(key)) {
    const shared = await inflight.get(key)
    return resolveResult(shared, cached)
  }

  const task = fetchStars(repo, options).finally(() => inflight.delete(key))
  inflight.set(key, task)
  const shared = await task
  return resolveResult(shared, cached)
}

function resolveResult(shared, cached) {
  if (shared && shared.ok) return { count: shared.count, source: 'network' }
  if (cached && cached.count !== null) return { count: cached.count, source: 'stale', error: shared && shared.error }
  return { count: null, source: 'none', error: shared && shared.error }
}

function fetchStars(repo, options) {
  const fetchImpl = typeof options.fetchImpl === 'function' ? options.fetchImpl : globalThis.fetch
  if (typeof fetchImpl !== 'function') {
    return Promise.resolve({ ok: false, error: 'fetch-unavailable' })
  }
  const now = typeof options.now === 'function' ? options.now : Date.now
  const url = 'https://api.github.com/repos/' + repo
  const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : STAR_TIMEOUT_MS
  const controller = hasAbort() ? new globalThis.AbortController() : null
  const signal = options.signal || (controller && controller.signal)
  const timer =
    controller && timeoutMs > 0
      ? setTimeout(() => {
          try {
            controller.abort()
          } catch {
            /* ignore */
          }
        }, timeoutMs)
      : null
  const init = {
    headers: { Accept: 'application/vnd.github+json', ...(options.headers || {}) },
    signal: signal || undefined
  }

  const done = (value) => {
    if (timer) clearTimeout(timer)
    return value
  }

  let pending
  try {
    pending = Promise.resolve(fetchImpl(url, init))
  } catch (error) {
    return Promise.resolve(done({ ok: false, error: stringify(error) }))
  }

  return pending.then(
    async (response) => {
      if (!response || !response.ok) {
        return done({ ok: false, error: 'http-' + (response && response.status) })
      }
      let body
      try {
        body = await response.json()
      } catch (error) {
        return done({ ok: false, error: stringify(error) })
      }
      const count = validCount(body && body.stargazers_count)
      if (count === null) return done({ ok: false, error: 'bad-payload' })
      writeStarCache(options.storage, count, now())
      return done({ ok: true, count })
    },
    (error) => done({ ok: false, error: stringify(error) })
  )
}

function hasAbort() {
  return typeof globalThis.AbortController === 'function' && typeof globalThis.setTimeout === 'function'
}

function stringify(error) {
  if (!error) return 'error'
  if (typeof error === 'string') return error
  return error.message || error.name || 'error'
}
