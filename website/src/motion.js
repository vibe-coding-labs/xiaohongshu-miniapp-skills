// 官网入场动效与指标数字滚动的纯逻辑。
//
// 拆分动机（与 lang.js / stars.js 一致）：
//   · 页面只有一条硬性底线——「内容在 JS 失败时也必须可见」。所以动画的初始隐藏态
//     只能由这里在确认环境允许后挂到 <html> 上（js-motion），CSS 只认这个类；
//   · Node 自检要能直接 import 这些函数，在假 document / 假 IntersectionObserver
//     上把分支全跑一遍，而不是靠肉眼看页面。
//
// 所有函数都在浏览器环境里调用，但内部对缺失的 API 全部做存在性判断，不抛异常。

export const MOTION_CLASS = 'js-motion'
export const REVEAL_CLASS = 'in'

/** 读取 prefers-reduced-motion；matchMedia 不可用或抛错时视为「不要求降级」。 */
export function prefersReducedMotion(win) {
  try {
    const mm = win && typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)') : null
    return Boolean(mm && mm.matches)
  } catch {
    return false
  }
}

/**
 * 决定本轮是否开启动效，并在允许时给 <html> 挂 MOTION_CLASS。
 * 返回 { motion, reason }：'on' 已开启 / 'reduced' 用户要求减少动效 / 'no-dom' 没有可挂载的根。
 * 只有 motion=true 时 CSS 才会把 .reveal 置为初始隐藏态——这是「JS 失败不空白」的实现方式。
 */
export function enableMotion(win, doc) {
  const root = doc && doc.documentElement
  if (!root || !root.classList) return { motion: false, reason: 'no-dom' }
  if (prefersReducedMotion(win)) return { motion: false, reason: 'reduced' }
  try {
    root.classList.add(MOTION_CLASS)
  } catch {
    return { motion: false, reason: 'no-dom' }
  }
  return { motion: true, reason: 'on' }
}

function markIn(el) {
  try {
    el.classList.add(REVEAL_CLASS)
  } catch {
    /* 非元素节点，跳过 */
  }
}

/**
 * 为需要入场动画的元素建一个观察器：进入视口后加 .in，随后立刻 unobserve（只播一次）。
 * · 没有 IntersectionObserver（老浏览器 / 受限环境）→ 直接给所有元素加 .in（退化不丢内容）；
 * · 构造 IO 失败 → 同上；
 * · 单个元素 observe 失败 → 只让该元素直接显示。
 */
export function createRevealer(win, elements) {
  const list = Array.from(elements || [])
  const IO = win && typeof win.IntersectionObserver === 'function' ? win.IntersectionObserver : null
  const showAll = () => list.forEach(markIn)
  if (!IO) return { io: null, degraded: true, shown: showAll() }
  let io
  try {
    io = new IO(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          markIn(entry.target)
          try {
            io.unobserve(entry.target)
          } catch {
            /* 已停止观察，忽略 */
          }
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }
    )
  } catch {
    return { io: null, degraded: true, shown: showAll() }
  }
  for (const el of list) {
    try {
      io.observe(el)
    } catch {
      markIn(el)
    }
  }
  return { io, degraded: false, shown: undefined }
}

/**
 * 指标数字解析：'52' → { target: 52, suffix: '' }；'30+' → { target: 30, suffix: '+' }；
 * 非数字（如 'all'）→ null，调用方保持静态显示。
 */
export function parseStat(value) {
  const m = /^\d+(\D*)$/.exec(String(value == null ? '' : value))
  if (!m) return null
  return { target: Number(m[0].replace(m[1], '')), suffix: m[1] }
}

/**
 * 数字滚动取值：t ∈ [0,1] → 当前应显示的字符串。
 * 用 easeOutCubic，结尾收敛更快；t 越界自动夹到 [0,1]。
 */
export function countAt(stat, t) {
  if (!stat) return null
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t
  const eased = 1 - Math.pow(1 - clamped, 3)
  return String(Math.round(stat.target * eased)) + stat.suffix
}

/**
 * 用 requestAnimationFrame 把数字从 0 滚到目标值；没有 rAF 或 duration<=0 时直接给终值。
 * 返回取消函数，组件卸载时调用即可（不取消也不影响正确性）。
 */
export function animateStat(win, stat, duration, onTick) {
  if (!stat) return () => {}
  const done = () => onTick(String(stat.target) + stat.suffix)
  const raf = win && typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame : null
  if (!raf || duration <= 0) {
    done()
    return () => {}
  }
  const now = () => (win.performance && typeof win.performance.now === 'function' ? win.performance.now() : Date.now())
  const start = now()
  let id = 0
  let stopped = false
  const tick = () => {
    if (stopped) return
    const t = (now() - start) / duration
    if (t >= 1) {
      done()
      return
    }
    onTick(countAt(stat, t))
    id = raf(tick)
  }
  id = raf(tick)
  return () => {
    stopped = true
    if (win && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(id)
  }
}
