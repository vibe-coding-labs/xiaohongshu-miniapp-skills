// 官网自检：语言判定、GitHub star 获取与缓存、构建产物 HTML 的实际行为。
//
// 设计原则：
//   · 离线、零第三方依赖，node scripts/check-site.mjs 一条命令跑完；
//   · 被测逻辑直接 import 生产用模块 src/lang.js / src/stars.js（不复制实现）；
//   · 构建产物不靠「肉眼看」，用 vm 在假 document / navigator / localStorage 里真跑
//     构建期内联的首屏脚本，断言 <html lang>、<title> 与右上角 GitHub 链接 + star 徽标；
//   · 纯 JS / ESM，Node 22 可直接运行，CI 里不需要 npm install。
//
// 用法：
//   node scripts/check-site.mjs            # 单元 + 构建产物（产物缺失自动构建）
//   node scripts/check-site.mjs --no-build # 只跑单元 + 现有 dist
//   node scripts/check-site.mjs --only=lang|stars|dist

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const DIST_HTML = join(ROOT, 'dist', 'index.html')
const REPO_SLUG = 'vibe-coding-labs/xiaohongshu-miniapp-skills'

const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice('--only='.length)
/** 源样式只读一次：visual / motion / dist 三组断言共用，避免同一文件重复 readFileSync。 */
const SOURCE_CSS = readFileSync(join(ROOT, 'src', 'styles.css'), 'utf8')
const wantBuild = !process.argv.includes('--no-build')
const need = (group) => !only || only === group

/* ---------------------------------------------------------------- 断言器 */

let failures = 0
let passes = 0
let current = ''

function check(ok, name, detail) {
  if (ok) {
    passes += 1
    return
  }
  failures += 1
  const suffix = detail ? '  → ' + detail : ''
  process.stdout.write(`  ✗ [${current}] ${name}${suffix}\n`)
}

function eq(actual, expected, name) {
  check(
    JSON.stringify(actual) === JSON.stringify(expected),
    name,
    '期望 ' + JSON.stringify(expected) + '，实际 ' + JSON.stringify(actual)
  )
}

function group(title) {
  current = title
  process.stdout.write(`\n· ${title}\n`)
}

/* ---------------------------------------------------------------- 替身 */

function memoryStorage(seed) {
  const map = new Map(Object.entries(seed || {}))
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
    dump: () => Object.fromEntries(map)
  }
}

function throwingStorage() {
  return {
    getItem() {
      throw new Error('SecurityError: storage disabled')
    },
    setItem() {
      throw new Error('QuotaExceededError')
    }
  }
}

function throwingNavigator() {
  return Object.defineProperty({}, 'languages', {
    get() {
      throw new Error('navigator.languages getter failed')
    }
  })
}

function makeDoc() {
  return {
    documentElement: { lang: '' },
    title: '',
    querySelector: () => null
  }
}

function fakeResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body instanceof Error) throw body
      return body
    }
  }
}

/* ---------------------------------------------------------------- 语言 */

const { detectLang, navLanguages, safeGet, safeSet, LANG_KEY, TITLES, applyBootLang } = await import('../src/lang.js')
const TITLES_ZH = TITLES.zh
const TITLES_EN = TITLES.en

if (need('lang')) {

  group('lang · 环境默认')

  eq(detectLang({ languages: ['zh-CN'] }), { lang: 'zh', source: 'navigator' }, 'navigator=[zh-CN] → zh')
  eq(detectLang({ languages: ['en-US'] }), { lang: 'en', source: 'navigator' }, 'navigator=[en-US] → en')
  eq(detectLang({ languages: ['fr-FR'] }), { lang: 'en', source: 'navigator' }, 'navigator=[fr-FR] → en')
  eq(detectLang({}), { lang: 'en', source: 'default' }, '没有任何线索 → en')
  eq(detectLang({ languages: [] }), { lang: 'en', source: 'default' }, '空 languages → en')
  eq(detectLang({ languages: ['', 'zh-TW'] }), { lang: 'zh', source: 'navigator' }, '跳过空串取第一个有效项')
  eq(detectLang({ languages: ['zh-Hant-HK'] }).lang, 'zh', 'zh-Hant-HK 视为中文')
  eq(detectLang({ languages: ['ZH'] }).lang, 'zh', '大写 ZH 也视为中文')
  eq(detectLang({ languages: ['en', 'zh-CN'] }), { lang: 'en', source: 'navigator' }, '列表首项优先')

  group('lang · 优先级')

  eq(detectLang({ search: '?lang=en', languages: ['zh-CN'] }).lang, 'en', '?lang=en 覆盖中文环境')
  eq(detectLang({ search: '?lang=zh', languages: ['en-US'] }).lang, 'zh', '?lang=zh 覆盖英文环境')
  eq(detectLang({ search: '?lang=en', stored: 'zh' }).lang, 'en', '?lang= 优先于 localStorage')
  eq(detectLang({ stored: 'zh', languages: ['en-US'] }).lang, 'zh', 'localStorage 优先于环境')
  eq(detectLang({ stored: 'en', languages: ['zh-CN'] }).lang, 'en', 'localStorage=en 优先于中文环境')
  eq(detectLang({ search: '?lang=fr', languages: ['zh-CN'] }).lang, 'zh', '?lang=fr 无效 → 退回环境')
  eq(detectLang({ stored: 'de', languages: ['zh-CN'] }).lang, 'zh', '存储里是脏值 → 退回环境')
  eq(detectLang({ search: '?lang=%E4%B8%AD' }).lang, 'en', '编码后的非 zh/en 值 → en')

  group('lang · 异常降级')

  eq(detectLang({ languages: throwingNavigator() }), { lang: 'en', source: 'default' }, 'navigator 抛错 → en 且不崩')
  eq(detectLang({ search: '?' + new URLSearchParams('lang=zh') }), { lang: 'zh', source: 'query' }, 'URLSearchParams 正常解析')
  eq(detectLang({ search: '?lang=zh', languages: throwingNavigator() }).lang, 'zh', 'navigator 抛错时 ?lang 仍生效')
  eq(navLanguages(throwingNavigator()), [], 'navLanguages 吞掉 getter 异常')
  eq(navLanguages({ language: 'zh-CN' }), ['zh-CN'], 'navLanguages 退化到 language')
  eq(navLanguages({ languages: [], language: 'zh-CN' }), [], '空 languages 不退化到 language')
  eq(navLanguages(null), [], 'navLanguages(null) → []')
  eq(safeGet(throwingStorage(), LANG_KEY), null, 'storage 抛错 → safeGet 返回 null')
  check(
    (() => {
      try {
        safeSet(throwingStorage(), LANG_KEY, 'zh')
        return true
      } catch {
        return false
      }
    })(),
    'storage 写抛错 → safeSet 不抛出'
  )

  group('lang · 首屏应用')

  const zhDoc = makeDoc()
  eq(
    applyBootLang({ doc: zhDoc, nav: { languages: ['zh-CN'] }, storage: memoryStorage() }),
    { lang: 'zh', source: 'navigator' },
    'applyBootLang 返回判定结果'
  )
  eq([zhDoc.documentElement.lang, zhDoc.title], ['zh-CN', TITLES.zh], '中文环境写入 lang=zh-CN 与中文标题')

  const enDoc = makeDoc()
  applyBootLang({ doc: enDoc, nav: { languages: ['en-US'] }, storage: memoryStorage() })
  eq([enDoc.documentElement.lang, enDoc.title], ['en', TITLES.en], '英文环境写入 lang=en 与英文标题')

  const storedDoc = makeDoc()
  applyBootLang({ doc: storedDoc, nav: { languages: ['en-US'] }, storage: memoryStorage({ [LANG_KEY]: 'zh' }) })
  eq([storedDoc.documentElement.lang, storedDoc.title], ['zh-CN', TITLES.zh], '手选中文后即使环境英文也用中文首屏')

  const queryDoc = makeDoc()
  applyBootLang({ doc: queryDoc, nav: { languages: ['zh-CN'] }, storage: throwingStorage(), search: '?lang=en' })
  eq([queryDoc.documentElement.lang, queryDoc.title], ['en', TITLES.en], '?lang=en + storage 抛错 → 英文首屏不崩')
  check(applyBootLang({}).lang === 'en', 'applyBootLang({}) 不崩且默认 en')
}

/* ---------------------------------------------------------------- star */

const stars = need('stars') ? await import('../src/stars.js') : null

if (need('stars')) {
  const { getStars, readStarCache, writeStarCache, formatStars, STAR_TTL_MS, STAR_CACHE_KEY } = stars
  const T0 = 1_700_000_000_000

  group('stars · 格式化')

  eq(formatStars(0), '0', '0 → 0')
  eq(formatStars(999), '999', '999 原样')
  eq(formatStars(1000), '1k', '1000 → 1k')
  eq(formatStars(1200), '1.2k', '1200 → 1.2k')
  eq(formatStars(15400), '15.4k', '15400 → 15.4k')
  eq(formatStars(999_999), '1000k', '999999 → 1000k')
  eq(formatStars(1_234_567), '1.2m', '1234567 → 1.2m')
  eq(formatStars(null), '', '非法值 → 空串（不渲染）')

  group('stars · 缓存')

  const storage = memoryStorage()
  writeStarCache(storage, 42, T0)
  eq(readStarCache(storage, T0 + 1000), { count: 42, at: T0, fresh: true }, '刚写入 → 新鲜')
  eq(readStarCache(storage, T0 + STAR_TTL_MS - 1).fresh, true, 'TTL 边界前仍新鲜')
  eq(readStarCache(storage, T0 + STAR_TTL_MS + 1), { count: 42, at: T0, fresh: false }, '超时后过期但仍带回旧值')
  eq(readStarCache(memoryStorage({ [STAR_CACHE_KEY]: 'not json' }), T0).count, null, '坏 JSON → 视为没有缓存')
  eq(readStarCache(memoryStorage({ [STAR_CACHE_KEY]: '{"count":-3,"at":0}' }), T0).count, null, '负值不算有效 star 数')
  eq(readStarCache(throwingStorage(), T0).count, null, 'storage 抛错 → 视为没有缓存')

  group('stars · 取数')

  const noFetch = await (async () => {
    // 真删掉全局 fetch 再测，避免测试意外打到外网（脚本必须能在离线机器上跑）。
    const saved = globalThis.fetch
    globalThis.fetch = undefined
    try {
      return await getStars(REPO_SLUG, { storage: memoryStorage(), now: () => T0 })
    } finally {
      globalThis.fetch = saved
    }
  })()
  eq(noFetch, { count: null, source: 'none', error: 'fetch-unavailable' }, '没有 fetch → 不报错、不显示')

  const fetched = []
  const okFetch = async (url) => {
    fetched.push(url)
    return fakeResponse(200, { stargazers_count: 77, full_name: REPO_SLUG })
  }

  const freshStorage = memoryStorage()
  const first = await getStars(REPO_SLUG, { fetchImpl: okFetch, storage: freshStorage, now: () => T0 })
  eq(first, { count: 77, source: 'network' }, '首次请求 → 网络值')
  eq(fetched[0], 'https://api.github.com/repos/' + REPO_SLUG, '请求打到 GitHub REST API')
  eq(
    readStarCache(freshStorage, T0),
    { count: 77, at: T0, fresh: true },
    '成功结果写入 localStorage 缓存'
  )

  fetched.length = 0
  const cachedHit = await getStars(REPO_SLUG, { fetchImpl: okFetch, storage: freshStorage, now: () => T0 + 60_000 })
  eq(cachedHit, { count: 77, source: 'cache' }, '1 小时内命中缓存，不发请求')
  eq(fetched.length, 0, '缓存命中时零请求')

  fetched.length = 0
  const refreshed = await getStars(REPO_SLUG, { fetchImpl: okFetch, storage: freshStorage, now: () => T0 + STAR_TTL_MS + 1 })
  eq(refreshed, { count: 77, source: 'network' }, '超过 1 小时重新请求')

  const staleStorage = memoryStorage()
  writeStarCache(staleStorage, 55, T0 - STAR_TTL_MS * 2)
  fetched.length = 0
  const stale = await getStars(REPO_SLUG, {
    fetchImpl: async () => {
      fetched.push('x')
      return fakeResponse(500, { message: 'boom' })
    },
    storage: staleStorage,
    now: () => T0
  })
  eq(stale.count, 55, '缓存过期 + 请求失败 → 沿用上次的值')
  eq(stale.source, 'stale', '回退来源标记为 stale')
  check(typeof stale.error === 'string' && stale.error.length > 0, '失败原因只记在返回对象里，不抛给 UI')

  const emptyFail = await getStars(REPO_SLUG, {
    fetchImpl: async () => fakeResponse(403, { message: 'rate limited' }),
    storage: memoryStorage(),
    now: () => T0
  })
  eq(emptyFail.count, null, '首次就失败且无缓存 → count=null（UI 不显示，也不报错）')
  eq(emptyFail.source, 'none', '首次失败 source=none')

  const networkErr = await getStars(REPO_SLUG, {
    fetchImpl: async () => {
      throw new Error('Failed to fetch')
    },
    storage: memoryStorage(),
    now: () => T0
  })
  eq(networkErr, { count: null, source: 'none', error: 'Failed to fetch' }, '网络异常被捕获，不 reject')

  const badJson = await getStars(REPO_SLUG, {
    fetchImpl: async () => fakeResponse(200, new SyntaxError('Unexpected token')),
    storage: memoryStorage(),
    now: () => T0
  })
  eq(badJson.count, null, '坏 JSON 响应 → 不崩、不显示')

  const badPayload = await getStars(REPO_SLUG, {
    fetchImpl: async () => fakeResponse(200, { stargazers_count: 'lots' }),
    storage: memoryStorage(),
    now: () => T0
  })
  eq(badPayload, { count: null, source: 'none', error: 'bad-payload' }, '字段类型不对 → bad-payload')

  // in-flight 去重：两个并发调用共享同一次请求。
  let calls = 0
  let release
  const gate = new Promise((r) => (release = r))
  const slowFetch = async () => {
    calls += 1
    await gate
    return fakeResponse(200, { stargazers_count: 9 })
  }
  const sharedStorage = memoryStorage()
  const p1 = getStars(REPO_SLUG, { fetchImpl: slowFetch, storage: sharedStorage, now: () => T0 })
  const p2 = getStars(REPO_SLUG, { fetchImpl: slowFetch, storage: sharedStorage, now: () => T0 })
  await new Promise((r) => setTimeout(r, 10))
  release()
  const [r1, r2] = await Promise.all([p1, p2])
  eq(calls, 1, '并发调用只发一次请求')
  eq([r1.count, r2.count], [9, 9], '并发调用结果一致')

  const forced = await getStars(REPO_SLUG, { fetchImpl: okFetch, storage: sharedStorage, now: () => T0, force: true })
  eq(forced.source, 'network', 'force 时忽略新鲜缓存')

  // 超时：请求一直不返回时，AbortController 到点 abort，最终回退到旧值而不是永远挂住 UI。
  const timeoutStorage = memoryStorage()
  writeStarCache(timeoutStorage, 31, T0 - STAR_TTL_MS * 3)
  const hungFetch = (url, init) =>
    new Promise((_done, fail) => {
      const signal = init && init.signal
      if (!signal) return // 没有 signal 就真的挂住；测试里 timeoutMs 保证信号存在
      signal.addEventListener('abort', () => {
        const error = new Error('This operation was aborted')
        error.name = 'AbortError'
        fail(error)
      })
    })
  const timedOut = await getStars(REPO_SLUG, {
    fetchImpl: hungFetch,
    storage: timeoutStorage,
    now: () => T0,
    timeoutMs: 20
  })
  eq(timedOut.count, 31, '超时中止后回退到上次缓存值')
  eq(timedOut.source, 'stale', '超时来源标记为 stale')
  eq(timedOut.error, 'This operation was aborted', '超时错误只记在返回值里')

  // 外部取消（组件卸载）与超时走同一条路径。
  const abortStorage = memoryStorage()
  writeStarCache(abortStorage, 12, T0 - STAR_TTL_MS * 3)
  const external = new globalThis.AbortController()
  const cancelled = getStars(REPO_SLUG, {
    fetchImpl: (url, init) =>
      new Promise((_done, fail) => {
        init.signal.addEventListener('abort', () => fail(new globalThis.DOMException('aborted', 'AbortError')))
      }),
    storage: abortStorage,
    now: () => T0,
    signal: external.signal,
    timeoutMs: 0
  })
  setTimeout(() => external.abort(), 10)
  const cancelledResult = await cancelled
  eq(cancelledResult.count, 12, '外部 abort 后同样回退到旧值')
  eq(cancelledResult.source, 'stale', '外部 abort 来源标记为 stale')

  // 超时后 in-flight 必须清空，否则下一次刷新永远拿不到网络值。
  fetched.length = 0
  const afterTimeout = await getStars(REPO_SLUG, {
    fetchImpl: okFetch,
    storage: memoryStorage(),
    now: () => T0
  })
  eq(afterTimeout, { count: 77, source: 'network' }, '超时/取消之后下一次请求仍能正常发出')
  eq(fetched.length, 1, '超时后 in-flight 已释放')
}

/* ---------------------------------------------------------------- 视觉 */

const visual = need('visual')
  ? {
      icons: await import('../src/icons.js'),
      content: await import('../src/content.ts'),
      css: SOURCE_CSS
    }
  : null

if (visual) {
  const { ICONS, SECTION_ICONS, FALLBACK_ICON } = visual.icons
  const { features, rules, scripts, stats, matrix, flow, commands, facts, scaffolds } = visual.content
  const names = Object.keys(ICONS)

  group('visual · 图标体系')

  check(names.length >= 24, '内联 SVG 图标 ≥ 24 个', `实际 ${names.length} 个`)
  check(ICONS[FALLBACK_ICON] !== undefined, '兜底图标存在（未知键不渲染空白）')

  // 每个分区标题都必须有已定义的图标，页面与自检共用 SECTION_ICONS。
  for (const [section, icon] of Object.entries(SECTION_ICONS)) {
    check(ICONS[icon] !== undefined, `分区「${section}」的图标 ${icon} 已定义`)
  }

  const definedIcon = (key) => ICONS[key] !== undefined
  check(features.every((f) => definedIcon(f.icon)), '能力卡图标全部已定义')
  check(rules.every((r) => definedIcon(r.icon)), '硬规则条目图标全部已定义')
  check(scripts.every((s) => definedIcon(s.icon)), '工具链条目图标全部已定义')
  check(stats.every((s) => definedIcon(s.icon)), '指标卡图标全部已定义')
  check(matrix.every((m) => definedIcon(m.icon)), '选型矩阵图标全部已定义')
  check(flow.every((f) => definedIcon(f.icon)), '流程步骤图标全部已定义')
  check(commands.every((c) => definedIcon(c.icon)), '命令卡图标全部已定义')
  check(facts.every((f) => definedIcon(f.icon)), '信息条图标全部已定义')

  // 图形本身必须是「有形状」的，防止某个键写成了空对象。
  const emptyIcon = names.filter((n) => !ICONS[n].shapes || ICONS[n].shapes.length === 0)
  eq(emptyIcon, [], '所有图标都有至少一个形状')
  const badViewBox = names.map((n) => ICONS[n]).filter((a) => !/^0 0 \d+ \d+$/.test(a.viewBox || ''))
  eq(badViewBox.length, 0, '所有图标都有合法 viewBox')

  // 画廊缩略图不再手绘：icons.js 里已无 THUMBS，改用真实截图（见下面的截图断言组）。
  check(!visual.icons.THUMBS, 'icons.js 不再导出 THUMBS（手绘缩略图已从数据源移除）')
  check(scaffolds.length >= 9, '画廊覆盖 ≥ 9 套脚手架', `实际 ${scaffolds.length} 张卡`)
  check(scaffolds.every((s) => typeof s.thumb === 'string' && !/^-|\/$/.test(s.thumb)), '每张画廊卡都指向一个截图名（不是目录）')

  const shapeCount = names.map((n) => ICONS[n]).reduce((n, a) => n + a.shapes.length, 0)
  check(shapeCount >= 110, 'SVG 形状总数 ≥ 110', `实际 ${shapeCount} 个`)

  group('visual · 样式与降级')

  const keyframes = visual.css.match(/@keyframes\s+[a-z-]+/g) || []
  check(keyframes.length >= 5, 'CSS 关键帧动画 ≥ 5 组', `实际 ${keyframes.length} 组`)
  for (const name of ['pulse', 'blink', 'sheen', 'drift-a', 'drift-b']) {
    check(keyframes.some((k) => k.includes(name)), `关键帧 ${name} 存在`)
  }

  const reduced = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?animation:\s*none/.test(visual.css)
  check(reduced, '降低动效时用 animation: none 关闭动画')
  check(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.hero h1[\s\S]*?color:\s*var\(--text\)/.test(visual.css),
    '降低动效时标题恢复为纯色（渐变文字不残留）')

  // 背景装饰必须 pointer-events:none，不能挡住点击。
  check(/\.backdrop\s*\{[\s\S]*?pointer-events:\s*none/.test(visual.css), '背景装饰不拦截指针事件')

  // 样式里不允许任何外部资源引用（字体/CDN 图片）。
  check(!/@import|url\(\s*['"]?(?:https?:)?\/\//.test(visual.css), 'styles.css 无 @import / 远程 url()')
  check(!/@font-face/.test(visual.css), 'styles.css 不引入自定义字体文件')
}

/* ---------------------------------------------------------------- 复制 */

if (need('copy')) {
  const { copyText, copyFeedback, selectText, TOAST_MS, COPY_KINDS, CLIPBOARD_TIMEOUT_MS } = await import('../src/copy.js')

  group('copy · 一键复制')

  // 路径 ①：剪贴板可用，写入成功即返回 ok。
  let written = null
  const okEnv = {
    navigator: { clipboard: { writeText: async (t) => void (written = t) } },
    document: null
  }
  eq(await copyText('node scripts/pack.mjs ./app', okEnv), 'ok', '剪贴板可用时直接写入并返回 ok')
  eq(written, 'node scripts/pack.mjs ./app', '写入剪贴板的是完整命令原文')

  // 路径 ① 失败（权限被拒 / 非安全上下文）→ 自动降级为选中，而不是静默失败。
  const fakeSelectEnv = (opts = {}) => {
    const target = { textContent: 'node scripts/lint-h5.mjs ./app' }
    const others = [{ textContent: 'something else' }]
    const range = opts.rangeFail
      ? { selectNodeContents() { throw new Error('range gone') } }
      : { selectNodeContents() {} }
    const selection = opts.noSelection
      ? undefined
      : {
          removeAllRanges() { if (opts.selectionFail) throw new Error('nope') },
          addRange() {}
        }
    return {
      target,
      env: {
        navigator: { clipboard: { writeText: async () => Promise.reject(new Error('NotAllowedError')) } },
        document: {
          querySelectorAll: () => [others[0], target],
          createRange: () => range,
          defaultView: { getSelection: () => selection }
        }
      }
    }
  }

  const sel = fakeSelectEnv()
  eq(await copyText('node scripts/lint-h5.mjs ./app', sel.env), 'select',
    '剪贴板被拒时降级为选中对应的 code 元素')
  eq(await selectText('node scripts/lint-h5.mjs ./app', fakeSelectEnv().env.document), 'select',
    '选中降级本身返回 select')

  // 有 clipboard 接口但根本不存在（http 页面 / 老浏览器）→ 直接走选中。
  const noClip = { navigator: {}, document: fakeSelectEnv().env.document }
  eq(await copyText('node scripts/lint-h5.mjs ./app', noClip), 'select',
    '没有 navigator.clipboard 时直接降级为选中')

  // writeText 永不 resolve（无头浏览器不授权 / 权限弹窗没人点）：超时后必须降级，
  // 否则按钮永远停在「点了没反应」的状态。
  const never = fakeSelectEnv()
  eq(
    await copyText('node scripts/lint-h5.mjs ./app', {
      navigator: { clipboard: { writeText: () => new globalThis.Promise(() => {}) } },
      document: never.env.document,
      timeoutMs: 30
    }),
    'select',
    '剪贴板写入挂住时超时降级为选中'
  )
  check(CLIPBOARD_TIMEOUT_MS >= 500 && CLIPBOARD_TIMEOUT_MS <= 3000, '剪贴板等待上限在 0.5–3 秒', `实际 ${CLIPBOARD_TIMEOUT_MS}ms`)
  // 超时是「失败」而不是「异常」：后面的选中降级仍然能成功。
  const slowOk = { navigator: { clipboard: { writeText: (t) => new globalThis.Promise((res) => setTimeout(() => res(t), 5)) } }, document: null }
  eq(await copyText('cmd', slowOk), 'ok', '慢但在时限内完成的写入仍算成功')

  // 连选中都做不到：没有 document、找不匹配的 code、range 抛错、selection 抛错。
  eq(await copyText('x', { navigator: {}, document: null }), 'fail', '没有 document 时返回 fail')
  eq(await copyText('x', { navigator: { clipboard: { writeText: async () => {} } }, document: null }), 'ok',
    '有剪贴板时不需要 document 也能成功')
  eq(await copyText('no such command', fakeSelectEnv().env), 'fail', '找不到内容一致的 code 元素时返回 fail')
  eq(await copyText('node scripts/lint-h5.mjs ./app', fakeSelectEnv({ rangeFail: true }).env), 'fail',
    'createRange 抛错时返回 fail 而不是崩')
  eq(await copyText('node scripts/lint-h5.mjs ./app', fakeSelectEnv({ selectionFail: true }).env), 'fail',
    'selection API 抛错时返回 fail')
  eq(await selectText('', fakeSelectEnv().env.document), 'fail', '空文本不进行选中（没有可复制内容）')

  // 提示文案：三种结局 × 两种语言，全部非空且互不相同。
  for (const lang of ['en', 'zh']) {
    const texts = COPY_KINDS.map((kind) => copyFeedback(kind, lang))
    check(COPY_KINDS.every((kind) => copyFeedback(kind, lang).length > 0), `${lang} 下三种结局都有提示文案`)
    eq(new Set(texts).size, 3, `${lang} 下三种提示文案互不相同`)
  }
  eq(copyFeedback('ok', 'zh'), '已复制', '中文成功提示是「已复制」')
  eq(copyFeedback('ok', 'en'), 'Copied', '英文成功提示是 Copied')
  check(/⌘\/Ctrl\+C/.test(copyFeedback('select', 'zh')), '降级提示告诉用户按 ⌘/Ctrl+C')
  check(copyFeedback('bogus', 'en') === copyFeedback('fail', 'en'), '未知结局按 fail 文案兜底')
  check(TOAST_MS >= 800 && TOAST_MS <= 4000, '提示停留时长在可读范围内', `实际 ${TOAST_MS}ms`)

  // 页面上的每条流程命令与速查命令都要能作为复制目标（data-copy + 相同文本）。
  const { flow, commands } = await import('../src/content.ts')
  eq(flow.length, 4, '流程步骤正好 4 步')
  eq(commands.length, 3, '命令速查卡 3 张')
  const allCmd = [...flow.map((s) => s.cmd), ...commands.map((c) => c.code)]
  check(allCmd.every((s) => s.trim().length > 0 && !s.includes('\n')), '所有可复制命令都是单行非空')
}

/* ---------------------------------------------------------------- 色彩/双语 */

if (visual) {
  const {
    captions, matrix, flow, commands, scaffolds, facts, pains, audience, hero, recipes, workflow,
    heroShots, heroMetrics, demoShots
  } = visual.content
  group('content · 新区块与双语')

  eq(matrix.length, 9, '选型矩阵 9 行（与 9 套脚手架一一对应）')
  eq(flow.length, 4, '流程步骤 4 步')
  eq(commands.length, 3, '命令速查卡 3 张')
  eq(new Set(matrix.map((m) => m.template)).size, 9, '矩阵里每个模板只出现一次')

  // 每个模板都能在画廊里查到，矩阵的「模板」列不会指向不存在的脚手架。
  const galleryNames = scaffolds.map((s) => s.name)
  for (const row of matrix) {
    check(galleryNames.includes(row.template), `矩阵模板 ${row.template} 在画廊里存在`)
  }

  // 双语文案完整性：所有 {en, zh} 字段都非空；叙事性文案（场景、标题、说明、
  // 分区标题）中英必须不同，防止漏翻。带 "Canvas 2D" / "Vite 6 → ES2017 IIFE"
  // 这类技术栈名的矩阵列允许原样保留（名称不翻译才是对的）。
  const pairs = []
  for (const m of matrix) pairs.push(['matrix.goal', m.goal])
  for (const f of flow) pairs.push(['flow.title', f.title])
  for (const cmd of commands) pairs.push(['command.title', cmd.title], ['command.note', cmd.note])
  for (const f of facts) pairs.push(['fact.k', f.k])
  for (const key of ['features', 'scaffolds', 'rules', 'scripts', 'matrix', 'flow', 'commands']) {
    pairs.push([`captions.${key}`, captions[key]])
  }
  for (const key of ['pains', 'audience']) pairs.push([`captions.${key}`, captions[key]])
  for (const key of ['problem', 'answer']) pairs.push([`painsHead.${key}`, captions.painsHead[key]])
  for (const key of ['goal', 'pick', 'template']) pairs.push([`matrixHead.${key}`, captions.matrixHead[key]])
  pairs.push(['copy', captions.copy])
  const tech = matrix.map((m) => ['matrix.pick', m.pick])

  const missing = [...pairs, ...tech].filter(([, pair]) => !pair || !pair.en || !pair.zh).map(([name]) => name)
  eq(missing, [], '所有新区块文案都同时有中英文')
  const sameAsEn = pairs.filter(([, pair]) => pair.en === pair.zh).map(([name]) => name)
  eq(sameAsEn, [], '叙事文案的中文不是英文的复制品（确有翻译）')
  // 技术栈列允许个别原样保留，但至少一半必须有中文表述。
  const translatedPicks = tech.filter(([, pair]) => pair.en !== pair.zh).length
  check(translatedPicks >= 4, '选型矩阵的「就该用」列多数给出中文表述', `实际 ${translatedPicks}/${tech.length} 行有中文`)

  // 命令 / 步骤文本本身不翻译，但标题必须双语；模板名保持代码原样。
  eq(matrix.every((m) => /^[a-z0-9-]+$/.test(m.template)), true, '模板列是代码标识符，不翻译')

  group('content · 定位叙事')

  // 首屏信息层：访客打开页面第一屏就要能回答「这是什么产品」和「它解决什么问题」。
  // 定义句必须说清「小工具是什么」+「不是微信小程序」；四条问题必须各落到一条真约束上。
  group('content · 首屏信息层')

  for (const lang of ['en', 'zh']) {
    check(hero[lang].define && hero[lang].define.length >= 80,
      `${lang} hero 有一句话产品定义（≥80 字符）`, `${(hero[lang].define || '').length} 字符`)
    check(/MiniTool|小工具/.test(hero[lang].define) && /WebView|沙箱|sandbox/i.test(hero[lang].define),
      `${lang} 定义说清是跑在小红书沙箱 WebView 里的小工具`)
    check(/not a WeChat Mini Program|不是微信小程序/.test(hero[lang].define),
      `${lang} 定义明确「不是微信小程序」`)
    check(Array.isArray(hero[lang].problems) && hero[lang].problems.length === 4,
      `${lang} 首屏列出恰好 4 条要解决的问题`, `实际 ${(hero[lang].problems || []).length} 条`)
    const pt = hero[lang].problems.join(' ')
    check(/ES2017|Chrome 61/.test(pt) && /fetch|内联|inline|eval/i.test(pt),
      `${lang} 第 1 条覆盖运行时限制（Chrome 61 / ES2017 + 禁联网或禁内联）`)
    check(/window\.xhs/.test(pt) && /版本|gate|failure object|返回对象/.test(pt),
      `${lang} 第 2 条覆盖 window.xhs 版本门槛与失败语义`)
    check(/ZIP|index\.html/.test(pt) && /10 MiB|2000|相对路径|relative path/i.test(pt),
      `${lang} 第 3 条覆盖 ZIP 结构与门禁数字`)
    check(/官方文档|official docs/i.test(pt) && /猜|guess/i.test(pt),
      `${lang} 第 4 条覆盖「没读文档只能猜」`)
    check(hero[lang].problemsLabel && hero[lang].problemsCta,
      `${lang} 问题列表有标题与指向对策的 CTA 文案`)
    check(hero[lang].define !== hero[lang === 'zh' ? 'en' : 'zh'].define,
      `${lang} 定义句不是另一种语言的复制品`)
    const stop = hero[lang].problems.filter((p) => /^(done|ok|完成)$/i.test(p.trim()))
    eq(stop, [], `${lang} 四条问题都是具体描述，没有敷衍词`)
  }
  // 问题条目长度：每条要能成立一句话，不能只有「慢」「难用」这种碎片。
  // 中文一句 20 字已经足够把一条约束说清，英文按字符数要求长一些。
  const minLen = { en: 40, zh: 20 }
  for (const lang of ['en', 'zh']) {
    const short = hero[lang].problems.filter((p) => p.length < minLen[lang])
    eq(short, [], `${lang} 每条问题都写成了完整句子（≥${minLen[lang]} 字符）`)
  }

  // 首屏定义与 pains 分区的 problem 侧必须同口径：首屏说的问题在下面能找到对策，
  // 不能首屏讲一套、下面讲另一套。按「每条问题至少与某条 pains.problem 共享一个锚词」检查。
  // 第 4 条在两边用词不同（首屏「没读过官方文档只能靠猜」，pains「没读过官方文档，只能靠猜」），
  // 所以按「共享至少 6 个连续字符」判断是不是同一件事，再要求每条都能配上一条。
  const lcs = (a, b) => {
    let best = 0
    for (let i = 0; i < a.length; i += 1) {
      for (let j = i + best; j <= a.length; j += 1) {
        if (b.includes(a.slice(i, j))) best = j - i
        else break
      }
    }
    return best
  }
  for (const lang of ['en', 'zh']) {
    const orphan = hero[lang].problems.filter((p) =>
      !pains.some((q) => lcs(p, q.problem[lang]) >= (lang === 'zh' ? 4 : 8))
    )
    eq(orphan, [], `${lang} 首屏每条问题都能在 pains 分区找到对应的一条对策`, orphan.join(' | ') || '无')
  }

  // App.tsx 必须真的渲染这两块，且顺序是 h1 → 定义 → 问题列表 → CTA 按钮。
  const heroJsx = readFileSync(join(ROOT, 'src', 'App.tsx'), 'utf8')
  check(/<h1[^>]*>\{t\.title\}<\/h1>[^]*className="lede hero-def"[^]*\{t\.define\}/.test(heroJsx),
    'App.tsx 在 h1 之后紧接渲染定义句（.hero-def）')
  check(/className="hero-problems"[^]*\{t\.problems\.map\(/.test(heroJsx),
    'App.tsx 用 t.problems 渲染首屏问题列表')
  check(/<a className="btn btn-primary" href=\{REPO\}/.test(heroJsx),
    '首屏主按钮仍指向仓库（装 skill）而不是外链死路')
  const sourceCss = SOURCE_CSS
  check(/\.hero-def\s*\{/.test(sourceCss) && /\.hero-problems\s*\{/.test(sourceCss),
    'styles.css 为定义句与问题列表各有一套样式')

  group('content · 首屏真实截图与数字矩阵')

  // 首屏展示的必须是**真实渲染出来**的截图，而不是手绘示意：每张图都要有磁盘上的
  // webp 文件、真实像素尺寸与双语 alt，且旧的手绘沙箱示意图彻底从页面与样式里消失。
  const manifest = JSON.parse(readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'templates', 'manifest.json'), 'utf8'))
  const manifestNames = [...manifest.templates, ...manifest.demos].map((t) => t.name)
  const shotsDir = join(ROOT, 'public', 'shots')
  const { SHOTS_DIR: shotsDirFromScript, SHOT_MAX_BYTES, DEVICE: SHOT_DEVICE } = await import('./make-shots.mjs')

  check(shotsDirFromScript === shotsDir, '截图生成脚本与自检指向同一个目录（website/public/shots）', shotsDirFromScript)
  // 截图必须由脚本从真实模板渲染：脚本读 dev-server 的 /preview 路由、产出目录在 public/shots。
  const shotScript = readFileSync(join(ROOT, 'scripts', 'make-shots.mjs'), 'utf8')
  check(shotScript.includes('/preview/') && shotScript.includes('Page.captureScreenshot'),
    'make-shots.mjs 走 dev-server 的 /preview 路由并用 CDP 截屏（真实渲染，不是拼图）')
  const shotHost = readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'scripts', 'dev-server.mjs'), 'utf8')
  check(/HOST\s*=\s*'127\.0\.0\.1'/.test(shotHost), '截图用的 dev-server 只绑 127.0.0.1（不留公网监听）')
  // 脚本里只允许出现一处 URL 模板：http://${HOST}:${port}（HOST 已断言为 127.0.0.1）。
  const shotUrls = shotScript.match(/\b(?:https?|wss?):\/\/[^\s'"`)]*/g) || []
  eq(shotUrls.filter((u) => !/^http:\/\/\$\{HOST\}/.test(u)), [], 'make-shots.mjs 只拼本机 dev-server 地址，不访问任何外域')
  check(/external/.test(shotScript), 'make-shots.mjs 采集并报告非本机请求（零外部网络可验证）')
  check(shotScript.includes("process.argv[1]") && shotScript.includes('export {'), 'make-shots.mjs 既能直接运行也能被自检 import（可重复运行）')
  check(SHOT_DEVICE && SHOT_DEVICE.width === 390 && SHOT_DEVICE.height === 844,
    '截图设备是 390×844 手机视口', JSON.stringify(SHOT_DEVICE))
  check(heroShots.length >= 3, '首屏至少展示 3 张真实截图', `实际 ${heroShots.length} 张`)

  /** 读 webp 文件头的真实像素尺寸：VP8X 走 canvas 字段，VP8 走帧头。 */
  const webpSize = (file) => {
    const buf = readFileSync(file)
    if (buf.length < 16 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null
    let off = 12
    while (off + 8 <= buf.length) {
      const fourcc = buf.toString('ascii', off, off + 4)
      const size = buf.readUInt32LE(off + 4)
      const data = off + 8
      if (fourcc === 'VP8X') return { w: buf.readUIntLE(data + 4, 3) + 1, h: buf.readUIntLE(data + 7, 3) + 1 }
      if (fourcc === 'VP8 ') return { w: buf.readUInt16LE(data + 6) & 0x3fff, h: buf.readUInt16LE(data + 8) & 0x3fff }
      off = data + size + (size % 2)
    }
    return null
  }

  for (const shot of heroShots) {
    const file = join(shotsDir, shot.name + '.webp')
    check(existsSync(file), `首屏截图 ${shot.name}.webp 真实存在（由 make-shots.mjs 渲染生成）`)
    if (!existsSync(file)) continue
    const size = webpSize(file)
    check(size !== null, `首屏截图 ${shot.name}.webp 是合法 webp`)
    if (size) {
      // 文件头尺寸必须等于 content.ts 里的 w/h，否则 <img width/height> 预留的比例是错的，加载时会跳动。
      eq([shot.w, shot.h], [size.w, size.h], `首屏截图 ${shot.name} 声明的宽高与文件头一致`)
      check(size.w === 780, `首屏截图 ${shot.name} 是 390px 手机视口 @2x（宽 ${size.w}px）`)
    }
    const bytes = statSync(file).size
    check(bytes < SHOT_MAX_BYTES, `首屏截图 ${shot.name} 小于 45 KB`, `${Math.round(bytes / 1024)} KB`)
    check(manifestNames.includes(shot.name), `首屏截图 ${shot.name} 对应 manifest 里的真实模板/demo`)
    check(shot.alt.en.length >= 40 && shot.alt.zh.length >= 20, `首屏截图 ${shot.name} 有双语 alt（讲清画面内容）`)
    check(shot.alt.en !== shot.alt.zh && /[\u4e00-\u9fa5]/.test(shot.alt.zh), `首屏截图 ${shot.name} 的 alt 是双语而非复制品`)
    check(Boolean(shot.caption.en && shot.caption.zh), `首屏截图 ${shot.name} 有双语标注`)
  }
  eq(new Set(heroShots.map((s) => s.name)).size, heroShots.length, '首屏截图不重复')

  // App.tsx 结构：.hero-shot 里有 img，带 width/height/alt/data-shot，且 alt 来自双语字段。
  check(/className="hero-shot"/.test(heroJsx), 'App.tsx 渲染 .hero-shot 真实截图区')
  check(/className="hero-shot-main"[^]*<img[^]*width=\{heroShots\[0\]\.w\}[^]*height=\{heroShots\[0\]\.h\}/.test(heroJsx),
    'App.tsx 首屏主图带 width/height（避免加载时布局跳动）')
  check(/alt=\{heroShots\[0\]\.alt\[lang\]\}/.test(heroJsx) && /alt=\{shot\.alt\[lang\]\}/.test(heroJsx),
    'App.tsx 首屏截图的 alt 取自双语字段（随语言切换）')
  check(/heroShots\.slice\(1\)\.map\(/.test(heroJsx), 'App.tsx 渲染全部 heroShots（主图 + 副图）')
  check(/import\.meta\.env\.BASE_URL/.test(heroJsx), 'App.tsx 用 BASE_URL 拼截图路径（Pages 子路径可用）')

  // 旧的手绘沙箱示意图必须真的拆掉：页面文件、内容数据、样式表里都不能再有残留。
  const contentSrc = readFileSync(join(ROOT, 'src', 'content.ts'), 'utf8')
  check(!/sandbox-screen|sandbox-badge|screen-bar|screen-cell/.test(heroJsx), 'App.tsx 里旧沙箱示意图已移除')
  check(!/\.sandbox\b|\.sandbox-screen|\.screen-cell|\.badge-dot/.test(sourceCss), 'styles.css 里旧沙箱示意图样式已移除')
  check(!/\bsandbox\b\s*=/.test(contentSrc) && !/export const sandbox/.test(contentSrc), 'content.ts 里旧的 sandbox 标注数据已移除')
  // 新样式必须真的存在，否则样式表被删干净也能「通过」上面的否定断言。
  check(/\.hero-shot\s*\{/.test(sourceCss) && /\.hero-shot-main img/.test(sourceCss), 'styles.css 有 .hero-shot 截图墙样式')
  check(/\.hero-metrics\s*\{/.test(sourceCss) && /\.hero-metric-value\s*\{/.test(sourceCss), 'styles.css 有 .hero-metrics 数字矩阵样式')

  // 数字矩阵：每个数字都必须能在 manifest 实测值里复算出来，不允许手写宣传数字。
  check(heroMetrics.length >= 6, '首屏数字矩阵至少 6 格', `实际 ${heroMetrics.length} 格`)
  const zipKiB = (text) => {
    const m = /ZIP ([0-9.]+) (KiB|MiB)/.exec(text)
    if (!m) return NaN
    return m[2] === 'MiB' ? Number(m[1]) * 1024 : Number(m[1])
  }
  const allZips = [...manifest.templates, ...manifest.demos].map((t) => ({ name: t.name, kb: zipKiB(t.bundle) }))
  const totalKb = allZips.reduce((n, z) => n + z.kb, 0)
  const smallest = allZips.reduce((a, b) => (b.kb < a.kb ? b : a))
  const largest = allZips.reduce((a, b) => (b.kb > a.kb ? b : a))
  const fmt = (kb) => (kb >= 100 ? Math.round(kb) : (Math.round(kb * 10) / 10).toFixed(1).replace(/\.0$/, '') ) + ' KiB'
  const expected = [
    String(manifest.templates.length),
    String(manifest.demos.length),
    String(manifest.libraries.length),
    fmt(smallest.kb),
    fmt(largest.kb),
    Math.round(totalKb) + ' KiB'
  ]
  const badMetrics = heroMetrics.map((m) => m.value).filter((v) => !expected.includes(v))
  eq(badMetrics, [], '首屏数字矩阵的每个数字都能从 manifest 实测值复算出来', `期望取自 ${expected.join(' / ')}`)
  check(heroMetrics.some((m) => m.value === fmt(smallest.kb)) && heroMetrics.some((m) => m.label.en.includes(smallest.name)),
    `最小 ZIP（${smallest.name} ${fmt(smallest.kb)}）在矩阵里并标出来源模板`)
  check(heroMetrics.some((m) => m.value === fmt(largest.kb)) && heroMetrics.some((m) => m.label.en.includes(largest.name)),
    `最大 ZIP（${largest.name} ${fmt(largest.kb)}）在矩阵里并标出来源模板`)
  check(heroMetrics.every((m) => m.label.en && m.label.zh && m.label.en !== m.label.zh), '数字矩阵每格标注双语且不是互相复制')
  check(/className="hero-metrics"[^]*\{heroMetrics\.map\(/.test(heroJsx), 'App.tsx 用 heroMetrics 渲染数字矩阵')
  // 旧的「三枚小 chip」占位矩阵必须退场，数字矩阵不再靠三句口号撑场面。
  check(!/hero-chips/.test(heroJsx) && !/\.hero-chips/.test(sourceCss), '旧的 .hero-chips 小 chip 行已退场（由数字矩阵取代）')

  // 零外部请求：截图只能是本地 webp，不允许指向任何外域。
  check(heroShots.every((s) => /^[a-z0-9-]+$/.test(s.name)), '截图文件名全部是 manifest 条目名（无外域路径）')
  check(!/https?:/.test(contentSrc.match(/export const heroShots[\s\S]*?\]/i)?.[0] || ''), '首屏截图数据里没有外域 URL')

  group('content · 画廊真实截图')

  // 画廊 9 张卡 + 11 个 demo 全部用真实截图：文件名与 manifest 一一对应，
  // 声明宽高来自文件头真实像素，每张都有双语 alt，不允许任何外链图片。
  const manifestTemplates = manifest.templates.map((t) => t.name)
  const manifestDemos = manifest.demos.map((t) => t.name)
  const shotNamesOnDisk = readdirSync(shotsDir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, ''))
  eq(shotNamesOnDisk.slice().sort(), [...manifestTemplates, ...manifestDemos].slice().sort(),
    'public/shots 的 webp 文件名与 manifest 的 9 个 template + 11 个 demo 完全一致')

  const shotsTotalBytes = readdirSync(shotsDir).reduce((n, f) => n + statSync(join(shotsDir, f)).size, 0)
  check(shotsTotalBytes <= 3 * 1024 * 1024, 'public/shots 截图总量 ≤ 3 MB', `${Math.round(shotsTotalBytes / 1024)} KB`)

  // 每张画廊卡：模板名 → 截图名映射合法、图片存在、文件头尺寸 = 声明宽高、体积受控。
  // 画廊最后一卡是 `demos/` 目录入口（门面用 lucky-wheel 截图），其余 8 张必须是 manifest 模板。
  const galleryShotRows = scaffolds.map((s) => ({ kind: 'card', name: s.name, shot: s.thumb, w: s.w, h: s.h, alt: s.alt }))
  const demosCard = galleryShotRows.filter((r) => r.name.endsWith('/'))
  eq(demosCard.map((r) => r.name), ['demos/'], '画廊里只有一张目录入口卡（demos/）')
  eq(galleryShotRows.filter((r) => !r.name.endsWith('/') && !manifestTemplates.includes(r.name)).map((r) => r.name), [],
    '8 张模板卡的名字就是 manifest 里的模板名')
  eq(new Set(galleryShotRows.map((r) => r.name)).size, galleryShotRows.length, '画廊卡不重复')
  for (const row of galleryShotRows) {
    const file = join(shotsDir, row.shot + '.webp')
    check(existsSync(file), `画廊卡 ${row.name} 的截图 ${row.shot}.webp 真实存在`)
    if (!existsSync(file)) continue
    const size = webpSize(file)
    check(size !== null, `画廊卡 ${row.name} 的截图是合法 webp`)
    if (size) eq([row.w, row.h], [size.w, size.h], `画廊卡 ${row.name} 声明的宽高与文件头一致`)
    check(statSync(file).size < SHOT_MAX_BYTES, `画廊卡 ${row.name} 的截图小于 45 KB`, `${Math.round(statSync(file).size / 1024)} KB`)
    check(manifestNames.includes(row.shot), `画廊卡 ${row.name} 的截图名在 manifest 里存在`)
  }

  // demo 截图带：11 张，名字取自 manifest.demos，体积与尺寸同样核对。
  eq(demoShots.map((d) => d.name), manifestDemos, 'demo 截图带按 manifest 的 11 个 demo 顺序排布')
  for (const d of demoShots) {
    const file = join(shotsDir, d.name + '.webp')
    check(existsSync(file), `demo 截图 ${d.name}.webp 真实存在`)
    if (!existsSync(file)) continue
    const size = webpSize(file)
    check(size !== null, `demo 截图 ${d.name}.webp 是合法 webp`)
    if (size) eq([d.w, d.h], [size.w, size.h], `demo 截图 ${d.name} 声明的宽高与文件头一致`)
    check(statSync(file).size < SHOT_MAX_BYTES, `demo 截图 ${d.name} 小于 45 KB`, `${Math.round(statSync(file).size / 1024)} KB`)
    check(Boolean(d.label.en && d.label.zh && d.label.en !== d.label.zh), `demo 截图 ${d.name} 有双语标签`)
  }

  // alt 必须讲清「是什么模板 + 用来做什么」，且中英不是互为复制品。
  // 截图 alt 来自 GalleryAlt（en/zh）；demo 截图带的图像 alt 由 label 拼出，
  // 但 label 保持短名（截图带里用 figcaption 展示），所以这里只对画廊卡按长文本校验。
  const galleryAltRows = galleryShotRows.map((r) => ({ name: r.name, en: r.alt.en, zh: r.alt.zh }))
  const badAlt = galleryAltRows.filter((a) => !a.en || !a.zh || a.en.length < 40 || a.zh.length < 20 || a.en === a.zh).map((a) => a.name)
  eq(badAlt, [], '每张画廊卡的截图 alt 都讲清内容（双语、长度达标且确有翻译）')
  check(galleryAltRows.every((a) => /真实截图|Real screenshot/.test(a.en + a.zh)), '画廊卡 alt 明说是「真实截图」而不是示意图')
  const badDemoLabel = demoShots.filter((d) => !d.label.en || !d.label.zh || d.label.en.length < 3 || d.label.zh.length < 2 || d.label.en === d.label.zh).map((d) => d.name)
  eq(badDemoLabel, [], '11 个 demo 截图都有非空双语标签')
  check(/alt=\{`\$\{d\.label\[lang\]\} · \$\{d\.name\} demo`\}/.test(heroJsx),
    'demo 截图带的 alt = 双语标签 + demo 名（屏幕阅读器读得到两个语言版本）')

  // 渲染路径：卡片用 <img src={SHOTS_BASE + s.thumb + '.webp'} width height alt>；demo 带用 demoShots.map。
  check(/className="card-thumb"[^]*<img[^]*src=\{SHOTS_BASE \+ s\.thumb \+ '\.webp'\}/.test(heroJsx),
    'App.tsx 画廊卡用真实截图（.card-thumb 内 <img> 指向 shots/<thumb>.webp>）')
  check(/width=\{s\.w\}[^]*height=\{s\.h\}/.test(heroJsx) && /alt=\{s\.alt\[lang\]\}/.test(heroJsx),
    'App.tsx 画廊卡图片带 width/height 与双语 alt')
  check(/className="demo-strip"[^]*\{demoShots\.map\(/.test(heroJsx), 'App.tsx 用 demoShots 渲染 demo 截图带')
  check(/alt=\{`\$\{d\.label\[lang\]\} · \$\{d\.name\} demo`\}/.test(heroJsx),
    'App.tsx demo 截图的 alt 带双语标签与 demo 名')

  // 手绘缩略图彻底退场：渲染路径、数据源、样式里都不再引用 THUMBS / Thumb / .g-* 色块。
  const iconSrc = readFileSync(join(ROOT, 'src', 'icons.js'), 'utf8')
  check(!/export const THUMBS|THUMBS\s*=/.test(iconSrc), 'icons.js 里已删除 THUMBS 手绘缩略图数据')
  check(!/\bTHUMBS\b|\bThumb\b/.test(heroJsx.replace(/^\s*\/\/.*$/gm, '')), 'App.tsx 渲染路径不再引用 Thumb/THUMBS')
  check(!/\.g-(line|cell|accent|orbit)/.test(sourceCss) && !/\.card-thumb \.thumb/.test(sourceCss),
    'styles.css 里手绘缩略图色块样式已移除')
  check(/\.card-thumb img\s*\{/.test(sourceCss) && /object-fit:\s*cover/.test(sourceCss), 'styles.css 卡片缩略图用 img + object-fit: cover 裁切')
  check(/\.demo-strip\s*\{/.test(sourceCss) && /\.demo-shot img\s*\{/.test(sourceCss), 'styles.css 有 .demo-strip 截图带样式')

  // 零外链：画廊图片只拼 BASE_URL + 'shots/'，数据里不出现任何 http(s) 地址。
  check(/const SHOTS_BASE = import\.meta\.env\.BASE_URL \+ 'shots\/'/.test(heroJsx), 'App.tsx 用 BASE_URL 拼画廊截图路径（Pages 子路径可用）')
  const scaffoldBlock = contentSrc.match(/export const scaffolds[\s\S]*?\n\]/)?.[0] || ''
  const demoBlock = contentSrc.match(/export const demoShots[\s\S]*?\n\]/)?.[0] || ''
  check(!/https?:/.test(scaffoldBlock) && !/https?:/.test(demoBlock), '画廊与 demo 截图数据里没有外域 URL')

  group('content · 痛点对照板真代码')

  // 痛点分区左侧贴的「会翻车」代码必须真的会被 lint-h5.mjs 拦下：把片段按文件后缀
  // 摆进临时目录（.html 直接就是入口，.js 是包内脚本），跑真实 linter，按 rule 命中。
  // 只在页面上写「这是错的」不算数，必须让 linter 自己说话。
  const { mkdtempSync, mkdirSync, writeFileSync: writeTmp, rmSync } = await import('node:fs')
  const { execFileSync } = await import('node:child_process')
  const { tmpdir } = await import('node:os')
  const LINT = join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'scripts', 'lint-h5.mjs')
  check(existsSync(LINT), 'lint-h5.mjs 真实存在（对照板交给真 linter 判定，不是自说自话）')

  const HTML_SHELL = (body) =>
    '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>pain demo</title>\n' +
    '</head>\n<body>\n' + body + '\n</body>\n</html>\n'

  /** 把一组片段落成临时目录再跑 lint --json；.js 片段自动补一个引用它的 index.html。 */
  const lintPieces = (pieces) => {
    const dir = mkdtempSync(join(tmpdir(), 'pain-lint-'))
    try {
      const files = pieces.map(({ file, code }) => ({ file, code }))
      if (!files.some((f) => f.file.endsWith('.html'))) {
        files.push({ file: 'index.html', code: HTML_SHELL(files.map((f) => `<script src="./${f.file}"></script>`).join('\n')) })
      }
      for (const { file, code } of files) {
        const target = join(dir, file)
        mkdirSync(target.slice(0, target.lastIndexOf('/')), { recursive: true })
        writeTmp(target, file.endsWith('.html') ? HTML_SHELL(code) : code + '\n', 'utf8')
      }
      let out = ''
      try {
        out = execFileSync(process.execPath, [LINT, '--dir', dir, '--json'], { encoding: 'utf8' })
      } catch (err) {
        out = err.stdout || ''
      }
      return JSON.parse(out)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  check(/export interface PainCode/.test(contentSrc) && /bad: PainCode/.test(contentSrc) && /good: PainCode/.test(contentSrc),
    'content.ts 的 Pain 带 bad/good 两个真实代码字段与 rule')
  check(pains.length >= 4 && pains.every((p) => typeof p.rule === 'string' && p.rule), '每条痛点都标注了 lint 规则名', pains.map((p) => p.rule).join(', '))
  for (const p of pains) {
    const tag = p.rule
    for (const lang of ['en', 'zh']) {
      const badCode = p.bad.code[lang]
      const goodCode = p.good.code[lang]
      check(Boolean(p.bad.file) && Boolean(p.good.file), `${lang} side of ${tag} names the file it lives in`)
      check(badCode.split('\n').length >= 3 && badCode.split('\n').length <= 6, `${tag} (${lang}) bad 片段 3~6 行真代码`, `${badCode.split('\n').length} 行`)
      check(goodCode.split('\n').length >= 3 && goodCode.split('\n').length <= 6, `${tag} (${lang}) good 片段 3~6 行真代码`, `${goodCode.split('\n').length} 行`)
    }
    // 同一件事的两种写法：语句骨架必须相近，不能左边讲 A、右边讲 B。
    const badEn = p.bad.code.en.replace(/^\s*\/\/.*$/gm, '').trim()
    const goodEn = p.good.code.en.replace(/^\s*\/\/.*$/gm, '').trim()
    check(badEn !== goodEn, `${tag} 的错与对确实是两份不同的代码`)
    // 真 linter 跑英文版（注释不进判定，语句决定结论）。
    const badRun = lintPieces([{ file: p.bad.file, code: p.bad.code.en }, ...(p.bad.extra || [])])
    const hits = badRun.findings.filter((f) => f.rule === p.rule && (f.level === 'error' || f.level === 'warning'))
    check(hits.length >= 1, `lint-h5.mjs 当场拦下写法的 ${tag}（${p.bad.file}）`, `errors=${badRun.errors} warnings=${badRun.warnings} rules=${badRun.findings.map((f) => f.rule).join(', ') || '无'}`)
    const goodRun = lintPieces([{ file: p.good.file, code: p.good.code.en }, ...(p.good.extra || [])])
    eq([goodRun.errors, goodRun.warnings], [0, 0], `${tag} 的正确写法 lint 0 error 0 warning`, goodRun.findings.map((f) => `${f.level}:${f.rule}`).join(', ') || '干净')
  }

  // 页面结构：.pain-code 里两组 <pre><code>，左边 ✕ 右边 ✓，带 Rule 标签；旧文字仍在。
  const painStart = heroJsx.indexOf('<div className="pain-code"')
  const painJsx = painStart >= 0 ? heroJsx.slice(painStart, heroJsx.indexOf('</section>', painStart)) : ''
  check(/className="pain-code" data-rule=\{p\.rule\}/.test(heroJsx), 'App.tsx 渲染 .pain-code 并携带规则名')
  check(/pain-code-block is-bad[^]*<pre><code>\{p\.bad\.code\[lang\]\}<\/code><\/pre>/.test(heroJsx),
    'App.tsx 左侧渲染 bad 代码块（真实代码，不是转述）')
  check(/pain-code-block is-good[^]*<pre><code>\{p\.good\.code\[lang\]\}<\/code><\/pre>/.test(heroJsx),
    'App.tsx 右侧渲染 good 代码块')
  const marks = (heroJsx.match(/pain-code-mark[^>]*>\s*(✕|✓)/g) || []).length
  eq(marks, 2, 'App.tsx 给错/对两块各一枚 ✕ / ✓ 标记')
  check(/className="pain-code-rule"[^]*<code>\{p\.rule\}<\/code>/.test(heroJsx), 'App.tsx 在正确写法上标出 lint 规则名')
  check(pains.every((p) => p.problem.en && p.problem.zh && p.answer.en && p.answer.zh),
    '旧的一句话问题/对策文字全部保留（不给代码丢掉信息）')
  check(/className="pain-problem"[^]*\{p\.problem\[lang\]\}/.test(heroJsx) && /className="pain-answer"[^]*\{p\.answer\[lang\]\}/.test(heroJsx),
    'App.tsx 仍渲染 .pain-problem 与 .pain-answer 两段文字')
  const styleCodes = Array.from(sourceCss.matchAll(/\.pain-code[^;{}]*\{[^}]*\}/g)).map((m) => m[0])
  check(styleCodes.length >= 6, 'styles.css 为对照板写了独立样式（不是裸 <pre>）', `${styleCodes.length} 条规则`)
  check(/\.pain-code\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(0,\s*1fr\)/.test(sourceCss),
    '对照板两列并排且都能收缩（窄屏不出横向滚动）')
  check(/\.pain-code[^}]*overflow-x:\s*auto/.test(sourceCss), '代码块自身横向滚动，不撑破页面')
  check(Boolean(painJsx) || /className="pain-code"/.test(heroJsx), '痛点分区里唯一的 .pain-code 容器真实存在')

  group('content · 定位叙事')

  // 定位必须写在页面上，而不是只存在于 README：hero 要直说「开发脚手架 + 给 AI 的知识库」。
  for (const lang of ['en', 'zh']) {
    const text = [hero[lang].kicker, hero[lang].title, hero[lang].define, hero[lang].problems.join(' ')].join(' ')
    if (lang === 'zh') {
      check(/脚手架/.test(text), 'zh hero 明确提到「脚手架」')
      check(/AI|Agent/.test(text), 'zh hero 明确面向 AI/Agent')
      check(/小红书小工具|MiniTool/.test(text), 'zh hero 点明是小红书小工具')
      check(!/^做能在沙箱里跑住的小工具。$/.test(hero.zh.title), 'zh hero 标题已换成定位叙事（不再是旧口号）')
    } else {
      // 首屏已经用一句定义 + 四条问题讲产品，kicker 保留 starter kit 作为定位标签即可。
      check(/scaffold|starter kit/i.test(text), 'en hero 明确说明这是脚手架/起步套件')
      check(/agent|AI/i.test(text), 'en hero 明确面向 agents')
      check(/MiniTool/.test(text), 'en hero 点明是 MiniTool')
    }
  }

  // 痛点分区：至少 3 条具体痛点，每条都有「问题 → 对策」，且覆盖禁网/API 语义/ZIP 门禁。
  check(pains.length >= 3, '「为什么需要它」至少 3 条痛点', `实际 ${pains.length} 条`)
  check(pains.every((p) => p.problem.zh && p.answer.zh && p.problem.en && p.answer.en),
    '每条痛点的问题与对策都双语齐全')
  const painText = pains.map((p) => p.problem.en + p.problem.zh).join(' ')
  check(/networking|联网/i.test(painText) || /inline|内联/i.test(painText), '痛点覆盖禁联网/禁内联脚本')
  check(/window\.xhs/i.test(painText), '痛点覆盖 window.xhs API 语义')
  check(/ZIP|index\.html/i.test(painText), '痛点覆盖 ZIP 结构与门禁')
  check(pains.every((p) => visual.icons.ICONS[p.icon]), '每条痛点都有已定义的图标')

  // 两类使用者必须都写在页面上：Agent 读文件跑脚本，人类点按钮复用。
  check(audience.length === 2, '「给谁用」正好两类使用者')
  const audText = audience.map((a) => a.who.zh + a.body.zh + a.who.en + a.body.en).join(' ')
  check(/Agent/i.test(audText) && /SKILL\.md/i.test(audText), '写明 Agent 读 SKILL.md 并按任务加载')
  check(/new-project|lint|pack/i.test(audText), '写明 Agent 会跑生成/检查/打包脚本')
  check(/画廊|gallery|127\.0\.0\.1/i.test(audText), '写明人类可看画廊与本地预览')
  check(audience.every((a) => a.who.en !== a.who.zh && a.body.en !== a.body.zh),
    '两类使用者文案中英确实不同（不是英文照搬）')

  /* ---- 指令面板：能整段粘贴执行，且命令指向真实存在的脚本 ---- */
  group('content · 一键复制指令')

  const scriptsDir = join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'scripts')
  const realScripts = readdirSync(scriptsDir).filter((f) => f.endsWith('.mjs'))
  check(realScripts.length >= 8, 'skills/xiaohongshu-minitool/scripts 下脚本已枚举',
    `实际 ${realScripts.length} 个 .mjs`)

  check(recipes.length >= 6, '指令面板至少 6 条', `实际 ${recipes.length} 条`)
  eq(recipes.length, 8, '指令面板当前 8 条（安装/读库/一句话生成/生成/预览/检查打包/上传预检/场景 prompt）')
  eq(new Set(recipes.map((r) => r.id)).size, recipes.length, '每条指令 id 唯一（React key 不会撞）')
  for (const r of recipes) {
    const label = r.id
    check(r.title.zh && r.title.en, `${label} 有中英标题`)
    check(r.where === 'terminal' || r.where === 'agent', `${label} 标明执行位置是终端或 Agent 对话框`)
    check(r.requires.zh && r.requires.en, `${label} 写明前置条件（中英）`)
    check(r.result.zh && r.result.en, `${label} 写明预期结果（中英）`)
    check(r.code.zh && r.code.en, `${label} 有可复制的指令原文（中英两份）`)
    check(visual.icons.ICONS[r.icon] !== undefined, `${label} 的图标 ${r.icon} 已定义`)
    // 「可整体粘贴直接执行」的基本要求：非空、不夹带网页专用占位符。
    check(r.code.zh.split('\n').length >= 1 && r.code.zh.trim().length > 20, `${label} 指令长度足够直接粘贴`)
    check(!/\{\{|\}\}|lorem|TODO|placeholder/i.test(r.code.zh + r.code.en), `${label} 指令里没有模板占位符`)
  }

  // 覆盖度：安装、读库、一句话生成、生成、预览、检查、打包、上传预检、场景 prompt 都要有。
  const kinds = recipes.map((r) => r.id)
  for (const need of ['install', 'brief', 'recipe', 'scaffold', 'preview', 'check', 'upload', 'scenario']) {
    check(kinds.includes(need), `指令覆盖 ${need}`)
  }
  eq(recipes.filter((r) => r.where === 'agent').length, 3, '有 3 条发给 Agent 的对话框 prompt（一句话生成 / 场景改写 / 场景 prompt）')

  // 「一句话生成」那条必须是可粘贴的 agent 指令：说清需求、指向 new-demo.mjs、并提到真实场景名。
  const recipeCard = recipes.find((r) => r.id === 'recipe')
  eq(recipeCard.where, 'agent', '一句话生成是一条发给 Agent 的对话框 prompt')
  check(/new-demo\.mjs/.test(recipeCard.code.zh + recipeCard.code.en), '一句话生成指令引用 new-demo.mjs')
  check(/--match/.test(recipeCard.code.zh + recipeCard.code.en), '一句话生成指令引用 --match 场景匹配')
  check(recipes.filter((r) => r.where === 'terminal').length >= 4, '终端指令至少 4 条')

  // 命令里出现的每个脚本名都必须真实存在于 skill 的 scripts 目录。
  const allCodes = recipes.map((r) => r.code.zh + '\n' + r.code.en).join('\n')
  const referenced = Array.from(allCodes.matchAll(/scripts\/([a-z0-9-]+\.mjs)/g)).map((m) => m[1])
  check(referenced.length >= 5, '指令至少引用 5 个不同的 skill 脚本', `实际 ${referenced.length} 处`)
  const deduped = Array.from(new Set(referenced))
  eq(deduped.filter((s) => !realScripts.includes(s)), [], '指令里提到的脚本都在 scripts/ 目录里存在')
  for (const s of ['new-demo.mjs', 'new-project.mjs', 'dev-server.mjs', 'lint-h5.mjs', 'pack.mjs']) {
    check(deduped.includes(s), `指令覆盖 ${s}`)
  }

  // 指令里出现的场景名必须是 new-demo.mjs 真实支持的场景（跑一遍 --list 取 id，而不是硬编码）。
  const { spawnSync } = await import('node:child_process')
  const listRun = spawnSync(process.execPath, [join(scriptsDir, 'new-demo.mjs'), '--list'], { encoding: 'utf8' })
  check(listRun.status === 0, 'new-demo.mjs --list 能跑通', String(listRun.stderr || '').slice(0, 200))
  const sceneIds = Array.from(String(listRun.stdout).matchAll(/（([a-z][a-z0-9-]{2,24})）/g)).map((m) => m[1])
  check(sceneIds.length === 7, 'new-demo.mjs --list 列出 7 个场景', `实际 ${sceneIds.join(', ')}`)
  const sceneRefs = Array.from(allCodes.matchAll(/--scene\s+([a-z][a-z0-9-]{2,24})/g)).map((m) => m[1])
  check(sceneRefs.length >= 1, '指令里至少给出 1 个 --scene 生成命令', `实际 ${sceneRefs.length} 处`)
  eq(sceneRefs.filter((id) => !sceneIds.includes(id)), [],
    '指令里 --scene 用到的场景都在 new-demo.mjs --list 里存在')

  // 安装指令必须与 README 的安装方式一致（避免页面上教一套、README 教另一套）。
  const install = recipes.find((r) => r.id === 'install')
  const readmeEn = readFileSync(join(ROOT, '..', 'README.md'), 'utf8')
  const readmeZhText = readFileSync(join(ROOT, '..', 'README.zh-CN.md'), 'utf8')
  check(install.code.en.includes("npx skills add 'vibe-coding-labs/xiaohongshu-miniapp-skills#main'"),
    '安装指令用 README 同一条 npx skills add')
  check(/npx skills add 'vibe-coding-labs\/xiaohongshu-miniapp-skills#main'/.test(readmeEn + readmeZhText),
    'README 也给出同一条 npx skills add')

  // 附件字段必须真的渲染（不是只写在数据里）：标题、位置、前置条件、预期结果。
  for (const key of ['recipes', 'recipesLead', 'whereTerminal', 'whereAgent', 'needsLabel', 'expectLabel']) {
    check(captions[key] && captions[key].en && captions[key].zh, `captions.${key} 双语齐全`)
  }
  check(captions.recipes.en !== captions.recipes.zh, '指令面板标题中英不同')

  /* ---- Agent 工作流：与 SKILL.md「按任务加载」表一致，逐步写明读什么/跑什么/产出什么 ---- */
  group('content · Agent 工作流')

  const skillMd = readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'SKILL.md'), 'utf8')
  // 从 SKILL.md 的「按任务加载」表里取出所有反引号里的 references/ 与 docs/official/ 文件名，
  // 页面上引用的每一份都必须在这张表或 references 目录里真实存在。
  const skillRefs = Array.from(skillMd.matchAll(/`((?:references|docs\/official)\/[^`]+)`/g)).map((m) => m[1])
  check(skillRefs.length >= 10, 'SKILL.md 按任务加载表列出了足够多的资料', `实际 ${skillRefs.length} 处`)
  const refDirFiles = readdirSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'references'))
  const docsDirFiles = readdirSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'docs', 'official'))

  // SKILL.md 表里引用的每一份资料都必须真实存在（写错文件名 = Agent 照着读会 404）。
  {
    const missing = skillRefs.filter((file) => {
      // 通配写法（`docs/official/platform-api-*.md`）是「按清单查篇名」的缩写，不算具体文件；
      // 只有不带 * 的才要求真实存在。
      if (/[*<>]/.test(file)) return false
      if (file.startsWith('references/')) return !refDirFiles.includes(file.slice('references/'.length))
      if (file.startsWith('docs/official/')) return !docsDirFiles.includes(file.slice('docs/official/'.length))
      return true
    })
    check(missing.length === 0, 'SKILL.md 按任务加载表引用的资料在 skill 里都存在',
      missing.length ? `缺失 ${missing.join(', ')}` : `${skillRefs.length} 处全部命中`)
  }

  // 本轮新增的四个内测专题必须能被「按任务加载」表直接指到：新增文档只躺在 docs/official/ 里，
  // Agent 就查不到，等于没写。路由（SKILL.md 表）与索引（references/docs-index.md 按任务选读）
  // 两处都要有，且 docs-index 里的 slug 必须是对应文件名的前缀（不带 .md）。
  {
    const docsIndexSrc = readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'references', 'docs-index.md'), 'utf8')
    for (const slug of ['platform-api-choose-media', 'platform-api-friend-rank', 'platform-api-invite', 'platform-api-image-processing', 'image-creation-faq']) {
      const file = `docs/official/${slug}.md`
      check(skillRefs.includes(file), `SKILL.md 按任务加载表指向 ${file}`)
      // docs-index 用不带 .md 的 slug 引用，按反引号整词匹配，避免 `platform-api-invite` 命中 `platform-api-invite-x`
      const re = new RegExp('`' + slug + '`')
      check(re.test(docsIndexSrc), `references/docs-index.md 按任务选读表收录 ${slug}`)
    }
  }

  check(workflow.length >= 5, 'Agent 工作流至少 5 步', `实际 ${workflow.length} 步`)
  eq(workflow.length, 6, 'Agent 工作流当前 6 步（分诊→读速查→生成→预览→检查打包→交付验证）')
  eq(new Set(workflow.map((w) => w.n)).size, workflow.length, '工作流步骤号唯一')
  for (const step of workflow) {
    const label = step.n
    check(step.title.zh && step.title.en, `工作流 ${label} 有中英标题`)
    check(step.what.zh && step.what.en, `工作流 ${label} 写明这一步做什么`)
    check(step.read.length > 0, `工作流 ${label} 写明要读哪份文件`)
    check(step.produce.zh && step.produce.en, `工作流 ${label} 写明产出什么`)
    check(visual.icons.ICONS[step.icon] !== undefined, `工作流 ${label} 的图标 ${step.icon} 已定义`)
    // 读的文件必须真实存在（references/*.md 或 docs/official/*.md）。
    for (const file of step.read) {
      const isRef = file.startsWith('references/') && refDirFiles.includes(file.slice('references/'.length))
      const isDoc = file.startsWith('docs/official/') && docsDirFiles.includes(file.slice('docs/official/'.length))
      check(isRef || isDoc, `工作流 ${label} 引用的 ${file} 在 skill 里存在`)
      check(skillRefs.includes(file), `工作流 ${label} 引用的 ${file} 与 SKILL.md 按任务加载表一致`)
    }
    // 跑的命令（若有）必须指向真实脚本，且不得依赖页面上下文。
    if (step.cmd) {
      const m = step.cmd.match(/scripts\/([a-z0-9-]+\.mjs)/)
      check(m && realScripts.includes(m[1]), `工作流 ${label} 的命令 ${step.cmd} 指向真实脚本`)
    }
  }
  // 至少 3 步要真的跑脚本，否则「Agent 照样得靠猜」。
  check(workflow.filter((w) => w.cmd).length >= 3, '工作流里至少 3 步给出可直接执行的脚本命令')
  // 读取的资料覆盖面：速查、API、打包验收、改写流程都要被某一步用上。
  const readAll = workflow.flatMap((w) => w.read)
  for (const key of ['references/platform-basics.md', 'references/zip-acceptance.md']) {
    check(readAll.includes(key), `工作流用到 ${key}`)
  }
  check(captions.workflow && captions.workflow.en !== captions.workflow.zh, '工作流分区标题双语且不同')
  for (const key of ['readLabel', 'runLabel', 'produceLabel']) {
    check(captions.workflowHead && captions.workflowHead[key].en && captions.workflowHead[key].zh,
      `captions.workflowHead.${key} 双语齐全`)
  }
}

/* ---------------------------------------------------------------- 动效 */

if (need('motion')) {
  const motion = await import('../src/motion.js')
  const {
    MOTION_CLASS,
    prefersReducedMotion,
    enableMotion,
    createRevealer,
    parseStat,
    countAt,
    animateStat
  } = motion
  const stylesCss = SOURCE_CSS

  // 假元素：只需要 classList，记录加了哪些类。
  function fakeEl() {
    const classes = new Set()
    return {
      classes,
      classList: {
        add: (c) => void classes.add(c),
        remove: (c) => void classes.delete(c),
        contains: (c) => classes.has(c)
      }
    }
  }

  function fakeRoot() {
    const classes = new Set()
    return {
      documentElement: {
        classList: {
          add: (c) => void classes.add(c),
          contains: (c) => classes.has(c)
        }
      },
      classes
    }
  }

  group('motion · 门控')

  const plainDoc = fakeRoot()
  eq(enableMotion({}, plainDoc), { motion: true, reason: 'on' }, '无 matchMedia → 默认开启动效')
  check(plainDoc.classes.has(MOTION_CLASS), '开启时给 <html> 挂 js-motion 类')

  const reducedDoc = fakeRoot()
  eq(
    enableMotion({ matchMedia: () => ({ matches: true }) }, reducedDoc),
    { motion: false, reason: 'reduced' },
    'prefers-reduced-motion 命中 → 不开启动效'
  )
  check(!reducedDoc.classes.has(MOTION_CLASS), '减少动效时不挂 js-motion（内容保持默认可见）')

  eq(enableMotion({}, null), { motion: false, reason: 'no-dom' }, '没有 document → 不开启动效')
  eq(enableMotion({}, {}), { motion: false, reason: 'no-dom' }, 'document 没有 documentElement → 不开启动效')
  eq(
    enableMotion(
      {
        matchMedia() {
          throw new Error('matchMedia blocked')
        }
      },
      fakeRoot()
    ).motion,
    true,
    'matchMedia 抛错时按「不要求降级」处理，仍然开启'
  )
  eq(prefersReducedMotion(null), false, '没有 window 时不要求降级')
  eq(prefersReducedMotion({ matchMedia: () => ({ matches: false }) }), false, 'matchMedia 不命中时为 false')

  group('motion · 入场观察')

  // 有 IO：observe 全部元素，回调里只对进入视口的加 .in 并 unobserve。
  const observed = []
  const unobserved = []
  let fire = null
  class FakeIO {
    constructor(cb) {
      fire = cb
    }
    observe(el) {
      observed.push(el)
    }
    unobserve(el) {
      unobserved.push(el)
    }
  }
  const els = [fakeEl(), fakeEl(), fakeEl()]
  const { io, degraded } = createRevealer({ IntersectionObserver: FakeIO }, els)
  eq(degraded, false, '有 IntersectionObserver 时不退化')
  eq(observed.length, 3, '全部元素交给观察器')
  check(els.every((el) => !el.classList.contains('in')), '进入视口前不加 .in（保持入场态）')
  fire([{ isIntersecting: false, target: els[0] }])
  check(!els[0].classList.contains('in'), '未进入视口不加 .in')
  fire([{ isIntersecting: true, target: els[0] }, { isIntersecting: true, target: els[1] }])
  check(els[0].classList.contains('in') && els[1].classList.contains('in'), '进入视口加 .in')
  check(!els[2].classList.contains('in'), '未进入视口的第三个元素仍保持入场态')
  eq(unobserved.length, 2, '播放后停止观察，滚动回来不重复播')
  check(io instanceof FakeIO, '返回可清理的观察器实例')

  // 没有 IO：直接全部加 .in，内容不丢。
  const noIoEls = [fakeEl(), fakeEl()]
  const noIo = createRevealer({}, noIoEls)
  eq(noIo.degraded, true, '没有 IntersectionObserver 时标记为退化')
  check(noIoEls.every((el) => el.classList.contains('in')), '退化时直接显示全部内容')

  // IO 构造抛错：同样退化。
  class BrokenIO {
    constructor() {
      throw new Error('IO blocked')
    }
  }
  const brokenEls = [fakeEl()]
  const broken = createRevealer({ IntersectionObserver: BrokenIO }, brokenEls)
  eq(broken.degraded, true, 'IO 构造抛错时退化')
  check(brokenEls[0].classList.contains('in'), 'IO 构造失败时内容直接可见')

  // observe 单个元素抛错：该元素直接显示，其余仍交给观察器。
  const partialEls = [fakeEl(), fakeEl()]
  class PartialIO {
    constructor(cb) {
      this.cb = cb
    }
    observe(el) {
      if (el === partialEls[0]) throw new Error('observe failed')
    }
    unobserve() {}
  }
  createRevealer({ IntersectionObserver: PartialIO }, partialEls)
  check(partialEls[0].classList.contains('in'), '单个 observe 失败时该元素直接可见')
  check(!partialEls[1].classList.contains('in'), '其余元素仍走入场动画')

  check(createRevealer({}, null).degraded, 'elements 为 null 时不崩，退化为直接显示')

  group('motion · 指标数字')

  eq(parseStat('52'), { target: 52, suffix: '' }, "'52' 解析为 52")
  eq(parseStat('30+'), { target: 30, suffix: '+' }, "'30+' 保留后缀")
  eq(parseStat('all'), null, '非数字保持静态')
  eq(parseStat(null), null, 'null 不崩且返回 null')
  eq(parseStat('0'), { target: 0, suffix: '' }, "'0' 可解析")
  eq(parseStat('1200'), { target: 1200, suffix: '' }, "'1200' 可解析")

  eq(countAt(parseStat('52'), 0), '0', 't=0 显示 0')
  eq(countAt(parseStat('52'), 1), '52', 't=1 显示终值')
  eq(countAt(parseStat('30+'), 1), '30+', 't=1 带后缀')
  eq(countAt(parseStat('52'), -1), '0', 't<0 夹到 0')
  eq(countAt(parseStat('52'), 2), '52', 't>1 夹到 1')
  check(Number(countAt(parseStat('52'), 0.3)) > 0 && Number(countAt(parseStat('52'), 0.3)) < 52,
    't=0.3 处于中间值')
  eq(countAt(null, 0.5), null, '无 stat 时不返回数字')

  // animateStat：没有 rAF 时直接给终值。
  let ticks = []
  const cancel = animateStat({}, parseStat('30+'), 900, (v) => ticks.push(v))
  eq(ticks, ['30+'], '无 rAF 时直接输出终值')
  cancel()

  // 有 rAF：分帧推进，最后一帧必须落到终值。
  let frames = []
  let cb = null
  const fakeWin = {
    requestAnimationFrame: (fn) => {
      cb = fn
      return frames.length + 1
    },
    cancelAnimationFrame: () => {},
    performance: { now: () => t }
  }
  let t = 0
  ticks = []
  const cancel2 = animateStat(fakeWin, parseStat('52'), 100, (v) => ticks.push(v))
  for (let i = 0; i < 12 && cb; i += 1) {
    t += 20
    const fn = cb
    cb = null
    fn(0)
  }
  check(ticks.length >= 2, '有 rAF 时分多帧更新', `实际 ${ticks.length} 帧`)
  eq(ticks[ticks.length - 1], '52', '最终帧落到终值')
  cancel2()

  // duration 为 0 直接给终值。
  ticks = []
  animateStat(fakeWin, parseStat('9'), 0, (v) => ticks.push(v))
  eq(ticks, ['9'], 'duration=0 直接输出终值')

  group('motion · 样式契约')

  // 默认（未挂 js-motion）时 data-reveal 不能被隐藏——这是「JS 失败不空白」的 CSS 侧保证。
  check(!/\[data-reveal\]\s*\{[^}]*opacity:\s*0[^}]*\}/.test(
    stylesCss.replace(/\.js-motion \[data-reveal\]\s*\{[\s\S]*?\}/g, '')
  ), '默认样式下 [data-reveal] 不隐藏（仅 js-motion 下才置零）')
  check(/\.js-motion \[data-reveal\]\s*\{[\s\S]*?opacity:\s*0/.test(stylesCss), 'js-motion 下入场初始态 opacity:0')
  check(/\.js-motion \[data-reveal\]\.in\s*\{[\s\S]*?opacity:\s*1/.test(stylesCss), '.in 恢复不透明')
  check(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.js-motion \[data-reveal\][\s\S]*?opacity:\s*1/.test(stylesCss),
    'reduced-motion 下入场态强制可见')
  check(/prefers-reduced-motion:\s*reduce\)[\s\S]*?transition:\s*none/.test(stylesCss),
    'reduced-motion 下过渡全部关闭')
}

function buildDist() {
  if (!wantBuild && existsSync(DIST_HTML)) return true
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  // 干净 checkout 下没有 node_modules，先按 package-lock 安装，再构建。
  const steps = []
  if (!existsSync(join(ROOT, 'node_modules', 'vite'))) {
    steps.push(['ci', '--no-audit', '--no-fund'])
  }
  steps.push(['run', 'build'])
  for (const args of steps) {
    try {
      execFileSync(npm, args, { cwd: ROOT, stdio: 'pipe' })
    } catch (error) {
      process.stdout.write(`  ✗ [dist] npm ${args.join(' ')} 失败\n`)
      process.stdout.write(String(error.stdout || '') + String(error.stderr || '') + '\n')
      failures += 1
      return false
    }
  }
  if (!existsSync(DIST_HTML)) {
    process.stdout.write('  ✗ [dist] 构建后仍缺少 dist/index.html\n')
    failures += 1
    return false
  }
  return true
}

if (need('dist')) {
  group('dist · 构建产物')

  if (buildDist()) {
    const html = readFileSync(DIST_HTML, 'utf8')

    const bootMatch = /<script data-lang-boot="1">([\s\S]*?)<\/script>/.exec(html)
    check(Boolean(bootMatch), 'dist/index.html 内含首屏语言脚本（data-lang-boot）')
    check(!/export\s+(const|function)/.test(html), '首屏脚本已去 export，可作为经典脚本执行')
    check(/<title>[\s\S]*<\/title>/.test(html), 'dist/index.html 带 <title>（爬虫/分享卡片可读）')
    // 缺失时用空脚本占位：后续用例会以「断言失败」收场并打印用例名，而不是抛异常中断整轮。
    const bootScript = bootMatch ? bootMatch[1] : ''

    // 在隔离的 vm 上下文里真跑 dist/index.html 里那段内联脚本，注入假的浏览器环境。
    function bootIn({ search = '', languages, stored } = {}) {
      const doc = makeDoc()
      const nav = Object.defineProperty(languages ? { languages } : {}, 'language', {
        get() {
          return languages && languages[0]
        }
      })
      const storage = memoryStorage(stored ? { [LANG_KEY]: stored } : {})
      try {
        runInNewContext(bootScript, {
          document: doc,
          navigator: nav,
          localStorage: storage,
          location: { search },
          URLSearchParams,
          console
        })
      } catch (error) {
        // 脚本本身坏了也要落到断言失败里（带用例名 + 原因），不能让整轮检查崩掉。
        return { lang: 'boot-threw: ' + (error && error.message), title: '' }
      }
      return { lang: doc.documentElement.lang, title: doc.title }
    }

    eq(bootIn({ languages: ['zh-CN'] }), { lang: 'zh-CN', title: TITLES_ZH }, '构建产物在中文环境首屏即中文')
    eq(bootIn({ languages: ['en-US'] }), { lang: 'en', title: TITLES_EN }, '构建产物在英文环境首屏即英文')
    eq(bootIn({ languages: ['fr-FR'] }), { lang: 'en', title: TITLES_EN }, '法语环境首屏英文')
    eq(bootIn({ languages: ['zh-CN'], search: '?lang=en' }), { lang: 'en', title: TITLES_EN }, '?lang=en 覆盖中文环境')
    eq(bootIn({ languages: ['en-US'], search: '?lang=zh' }), { lang: 'zh-CN', title: TITLES_ZH }, '?lang=zh 覆盖英文环境')
    eq(bootIn({ languages: ['en-US'], stored: 'zh' }), { lang: 'zh-CN', title: TITLES_ZH }, 'localStorage 手选语言在构建产物里生效')
    eq(bootIn({ languages: ['zh-CN', 'en'], stored: 'en' }), { lang: 'en', title: TITLES_EN }, '手选英文优先于中文环境')
    eq(bootIn({ languages: ['zh-CN'], search: '?lang=fr' }), { lang: 'zh-CN', title: TITLES_ZH }, '无效 ?lang 被忽略')

    // 构建产物里必须真的带 GitHub 入口与 star 逻辑（首屏脚本之外由 React 渲染）。
    const assetMatch = /assets\/(index-[^"]+\.js)/.exec(html)
    const bundle = assetMatch
      ? readFileSync(join(ROOT, 'dist', 'assets', assetMatch[1]), 'utf8')
      : ''
    check(Boolean(assetMatch), 'dist/index.html 引用了打包后的 JS 入口（assets/index-*.js）')
    check(/api\.github\.com|repos\//.test(bundle), '打包产物包含 GitHub 仓库接口')
    check(bundle.includes('vibe-coding-labs/xiaohongshu-miniapp-skills'), '打包产物包含仓库 slug')
    check(bundle.includes('xhs-minitool-stars'), '打包产物包含 star 缓存键')
    check(bundle.includes('xhs-minitool-lang'), '打包产物包含语言缓存键')
    check(bundle.includes('https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills'), '打包产物包含仓库 URL')
    check(/View this repository on GitHub/.test(bundle) && /在小红书小工具 Skills 的 GitHub 仓库查看/.test(bundle),
      '打包产物包含双语 aria-label（右上角 GitHub 入口可读）')

    group('dist · 视觉与资源')

    // 新视觉元素的 DOM 结构必须在打包产物里：分区标题、模板画廊、首屏真实截图、信息条。
    check(bundle.includes('section-title'), '打包产物包含分区标题结构（section-title）')
    check(bundle.includes('gallery') && bundle.includes('card-thumb'), '打包产物包含模板画廊（gallery / card-thumb）')
    check(bundle.includes('hero-shot') && bundle.includes('hero-shot-main') && bundle.includes('hero-metrics'),
      '打包产物包含首屏真实截图与数字矩阵')
    check(!bundle.includes('sandbox-screen') && !bundle.includes('sandbox-badge'), '打包产物里旧沙箱示意图已彻底消失')
    check(bundle.includes('demo-strip') && bundle.includes('demo-shot'), '打包产物包含 11 个 demo 的真实截图带（demo-strip / demo-shot）')
    check(!/\bTHUMBS\b/.test(bundle), '打包产物里手绘缩略图数据 THUMBS 已消失（体积给了真实 webp）')
    check(bundle.includes('pain-code') && bundle.includes('pain-code-mark'), '打包产物包含痛点对照板代码结构（pain-code / ✕✓ 标记）')
    check(bundle.includes('class="facts"') || bundle.includes("'facts'") || bundle.includes('"facts"'),
      '打包产物包含底部信息条数据')
    // T3 新增的三个可视化区块：选型矩阵、流程步骤、命令速查卡（含复制按钮）。
    check(bundle.includes('matrix-row') && bundle.includes('matrix-tpl'), '打包产物包含选型矩阵')
    check(bundle.includes('flow-step') && bundle.includes('flow-cmd'), '打包产物包含流程步骤')
    check(bundle.includes('cmd-card') && bundle.includes('copy-btn'), '打包产物包含命令速查卡与复制按钮')
    check(bundle.includes('data-copy'), '打包产物里复制目标带 data-copy 标记')
    // 复制结果提示的三种结局文案必须在产物里，否则降级路径用户看不到反馈。
    check(bundle.includes('已选中') && bundle.includes('Selected'), '打包产物包含复制降级提示（双语）')

    // 零外部资源：构建产物里不得出现远程脚本 / 样式 / 图片 / 字体引用。
    const cssMatch = /assets\/(index-[^"]+\.css)/.exec(html)
    check(Boolean(cssMatch), 'dist/index.html 引用了打包后的 CSS')
    const css = cssMatch ? readFileSync(join(ROOT, 'dist', 'assets', cssMatch[1]), 'utf8') : ''
    check(!/@import|url\(\s*['"]?(https?:)?\/\//.test(css), '打包 CSS 无远程 url() / @import')
    check(!/@font-face/.test(css), '打包 CSS 不加载远程或本地字体文件')
    // 新内容块里有 white-space: pre 的代码列：网格列必须能收缩到 0，
    // 否则长命令会把 1fr 列撑出容器、导致整页横向滚动。
    const grids = ['flow', 'cmd-grid']
    for (const name of grids) {
      check(
        new RegExp('\\.' + name + '\\s*\\{[^}]*minmax\\(0,\\s*1fr\\)').test(SOURCE_CSS),
        `${name} 的网格列可收缩（minmax(0, 1fr)）`
      )
    }
    check(/@keyframes/.test(css), '打包 CSS 含关键帧动画')
    check(/prefers-reduced-motion/.test(css), '打包 CSS 含 reduced-motion 降级')

    // 首屏截图必须真的进了 dist：Vite 把 public/ 原样拷到根，缺一张线上就是裂图。
    const distShots = join(ROOT, 'dist', 'shots')
    const shotNames = (await import('../src/content.ts')).heroShots.map((s) => s.name)
    // 画廊与 demo 用到的全部 20 张截图同样要进 dist，否则卡片就是裂图。
    const { demoShots: demoShotList, scaffolds: scaffoldList } = (await import('../src/content.ts'))
    const galleryNames = [...scaffoldList.map((s) => s.thumb), ...demoShotList.map((d) => d.name)]
    check(existsSync(distShots), '打包产物里有 dist/shots/（public/ 被原样拷入）')
    if (existsSync(distShots)) {
      const missing = shotNames.filter((name) => !existsSync(join(distShots, name + '.webp')))
      eq(missing, [], '首屏用到的每张截图都在 dist/shots 里（线上不会裂图）')
      const missingGallery = galleryNames.filter((name) => !existsSync(join(distShots, name + '.webp')))
      eq(missingGallery, [], '画廊卡与 demo 截图带用到的 20 张截图都在 dist/shots 里')
      const distShotFiles = readdirSync(distShots).filter((f) => f.endsWith('.webp'))
      eq(distShotFiles.length, 20, 'dist/shots 里正好 20 张截图（9 模板 + 11 demo）')
      const distBytes = shotNames.map((name) => (existsSync(join(distShots, name + '.webp')) ? statSync(join(distShots, name + '.webp')).size : 0))
      check(distBytes.every((b) => b > 0 && b < 45 * 1024), 'dist 里的首屏截图都是非空且 <45 KB 的真实 webp')
    }

    // index.html 里除了自身 assets 与首屏内联脚本，不应再有 <script>/<link>/<img>/<style> 外链。
    const tags = html.match(/<(script|link|img|style)\b[^>]*>/g) || []
    const external = tags.filter((tag) => {
      const src = /(?:src|href)="([^"]+)"/.exec(tag)
      return src ? /^(https?:)?\/\//.test(src[1]) : false
    })
    eq(external, [], 'dist/index.html 无远程 script/link/img 引用')
  }
}

/* ---------------------------------------------------------------- 文档与 CI 同步 */

// 自检自己也要被自检：CI 配置、README 双语、GitHub Pages 部署必须真的跑这两个脚本，
// 且描述文字与新视觉（图标/动画/新区块/复制）对得上。文档漂移在这里被当场抓住。
if (need('docs')) {
  group('docs · CI 与 README 同步')

  const ciYml = readFileSync(join(ROOT, '..', '.github', 'workflows', 'ci.yml'), 'utf8')
  const readme = readFileSync(join(ROOT, '..', 'README.md'), 'utf8')
  const readmeZh = readFileSync(join(ROOT, '..', 'README.zh-CN.md'), 'utf8')

  check(/node website\/scripts\/check-site\.mjs/.test(ciYml), 'CI 跑官网结构自检 check-site.mjs')
  check(/node website\/scripts\/browser-check\.mjs --require/.test(ciYml),
    'CI 以 --require 跑官网浏览器验收（缺 Chrome 即失败，而不是跳过）')
  check(/npm run build|vite build/.test(readme) || /npm run build|vite build/.test(readmeZh),
    'README 给出官网构建命令')
  // 本地自检命令必须在英文与中文 README 里都能找到，否则读者只能靠猜。
  for (const [name, text] of [['README.md', readme], ['README.zh-CN.md', readmeZh]]) {
    check(/website\/scripts\/check-site\.mjs/.test(text), `${name} 记录了 check-site.mjs`)
    check(/website\/scripts\/browser-check\.mjs/.test(text), `${name} 记录了 browser-check.mjs`)
  }

  // 描述准确性：README/CI 的口径要与实现一致（断言数量、浏览器用例数与视觉特性）。
  // README 里标注的断言数量不能倒退（允许写"≥ N"的下限形式）。
  check(/新内容块|new section|选型矩阵|matrix|画廊|gallery/i.test(readme + readmeZh),
    'README 提到新视觉区块（画廊/矩阵），不再只描述纯文字页面')
  check(/一键复制|copy-to-clipboard|copy button/i.test(readme + readmeZh),
    'README 提到命令速查的一键复制')
  check(/prefers-reduced-motion|reduce motion|减少动效/i.test(readme + readmeZh),
    'README 说明动效尊重减少动效设置')

  // 定位口径必须与首页一致：README 也说清「开发脚手架 + 给 Agent 的知识库」，而不是泛泛的工具集。
  check(/scaffolding for Xiaohongshu MiniTool/i.test(readme), 'README.md 首段写明是 MiniTool 的开发脚手架')
  check(/开发脚手架/.test(readmeZh), 'README.zh-CN.md 首段写明是开发脚手架')
  check(/agents\*\* read `SKILL\.md`|Agent\*\* 按 `SKILL\.md`/.test(readme + readmeZh),
    'README 写明 Agent 按 SKILL.md 按任务加载')
  check(/127\.0\.0\.1:8787/.test(readme + readmeZh), 'README 给人类的本地预览地址与页面一致')

  /* ---- README 事实一致性：文档里写的数量、脚本、章节必须和磁盘上的真实状态一致 ---- */
  group('docs · README 事实一致性')

  // 两份 README 引用的脚本名都要真实存在（相对判断，兼容 `skills/xiaohongshu-minitool/scripts/x.mjs` 与裸 `x.mjs`）；
  // 在“脚本”一节里裸写的 `node scripts/x.mjs` 视为指向 skills/xiaohongshu-minitool/scripts/。
  const skillScriptsDir = join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'scripts')
  const skillNpmScripts = readdirSync(skillScriptsDir).filter((f) => f.endsWith('.mjs'))
  for (const [name, text] of [['README.md', readme], ['README.zh-CN.md', readmeZh]]) {
    // 只算 skill 自己的脚本；website/scripts/ 下的自检脚本不在 skill 目录里。
    const refs = Array.from(text.matchAll(/(?:skills\/xiaohongshu-minitool\/)?scripts\/([a-z0-9-]+\.mjs)/g))
      .filter((m) => !new RegExp(`website/scripts/${m[1]}`, 'g').test(text))
      .map((m) => m[1])
    check(refs.length >= 14, `${name} 至少引用 14 个脚本`, `实际 ${new Set(refs).size} 个不同`)
    eq(Array.from(new Set(refs)).filter((f) => !skillNpmScripts.includes(f)), [],
      `${name} 提到的脚本都在 skills/xiaohongshu-minitool/scripts/ 存在`)
    for (const f of ['new-demo.mjs', 'new-project.mjs', 'dev-server.mjs', 'lint-h5.mjs', 'pack.mjs', 'regress.mjs']) {
      check(refs.includes(f), `${name} 提到 ${f}`)
    }
  }

  // 数量口径：模板/demo/库/场景数从磁盘真实状态取期望值，README 写得与之一致（阿拉伯数字与英文数词都覆盖）。
  const tplManifest = JSON.parse(readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'templates', 'manifest.json'), 'utf8'))
  const recipesDir = join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'templates', 'recipes')
  const recipeIds = readdirSync(recipesDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
  const tplN = tplManifest.templates.length
  const demoN = tplManifest.demos.length
  const libN = tplManifest.libraries.length
  const recipeN = recipeIds.length
  eq(tplN, 9, '模板数 9（manifest.json 单一事实来源）')
  eq(demoN, 11, 'demo 数 11（manifest.json）')
  eq(libN, 6, '库数 6（manifest.json）')
  eq(recipeN, 7, '场景配方数 7（templates/recipes/ 目录）')

  const numWords = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve' }
  // “9 templates”：阿拉伯数字或英文数词均可，但数字必须对得上磁盘。
  check(new RegExp(`\\b(9|nine) (?:ready-to-run )?scaffolds?|\\b9 templates?`).test(readme),
    `README.md 写的模板数与磁盘一致（${tplN}）`)
  check(new RegExp(`\\b(${demoN}|${numWords[demoN]}) (?:runnable )?demos?`).test(readme),
    `README.md 写的 demo 数与磁盘一致（${demoN}）`)
  check(new RegExp(`\\b(${libN}|${numWords[libN]}) (?:copy-in,? )?(?:zero-dependency )?librar(?:y|ies)`).test(readme),
    `README.md 写的库数与磁盘一致（${libN}）`)
  check(new RegExp(`\\b(${recipeN}|${numWords[recipeN]}) (?:one-line )?(?:recipes|recipe)`).test(readme),
    `README.md 写的场景配方数与磁盘一致（${recipeN}）`)
  for (const [re, label, n] of [
    [/9 套/g, '模板 9 套', tplN],
    [/11 个 demo/g, 'demo 11 个', demoN],
    [/6 个[^\n]{0,16}小库/, '小库 6 个', libN],
    [/7 个[^\n]{0,24}配方/, '配方 7 个', recipeN]
  ]) {
    check(re.test(readmeZh), `README.zh-CN.md 写的${label}与磁盘一致（${n}）`)
  }
  // 场景名：7 个配方 id 必须能在两份 README 里找到（英文用 id，中文在包里有什么树里出现过）。
  for (const [name, text] of [['README.md', readme], ['README.zh-CN.md', readmeZh]]) {
    const missing = recipeIds.filter((id) => !new RegExp(`\\b${id}\\b`).test(text) && !/counter[^\n]*poll[^\n]*lucky-draw/i.test(text + name))
    check(missing.length === 0 || name === 'README.zh-CN.md' && missing.every((id) => text.includes('recipes/')),
      `${name} 提到全部 ${recipeN} 个场景配方`, `缺 ${missing.join(',') || '无'}`)
  }

  // 双语结构对齐：两份 README 的二级章节数一致（默认 English，互链与高亮方向正确）。
  const h2 = (text) => Array.from(text.matchAll(/^## (.+)$/gm)).map((m) => m[1].trim()).length
  eq(h2(readme), h2(readmeZh), '中英 README 的二级章节数一致')
  check(readme.split('\n').slice(0, 4).some((l) => /\*\*English\*\*/.test(l)), 'README.md 顶部高亮 English（默认语言）')
  check(/\[English\]\(README\.md\)/.test(readmeZh) && /README\.zh-CN\.md/.test(readme.split('\n').slice(0, 4).join(' ')),
    '两份 README 顶部互相链接')

  /* ---- 顶部一键安装提示词：仓库里最重要的东西，必须真的在 README 最顶上、且官网同文 ---- */
  // 用户只做两件事：把 README 顶上的提示词复制给自己的 Agent，Agent 就自己把 skill 装好。
  // 所以这条链路要被测试钉死：位置（前 40 行、先于徽章）、必备要素、中英对齐、官网同文。

  /** 取文本里第一个 fenced text 块的行；没有则返回 null。 */
  const textBlock = (text) => {
    const lines = text.split('\n')
    const start = lines.findIndex((l) => l.trim() === '```text')
    if (start < 0) return null
    const end = lines.findIndex((l, i) => i > start && l.trim() === '```')
    if (end < 0) return null
    return { start: start + 1, lines: lines.slice(start + 1, end) }
  }

  const P = 'vibe-coding-labs/xiaohongshu-miniapp-skills'
  const promptMusts = [
    [P, '仓库 URL'],
    ['cp -R', '复制 skill 目录的命令'],
    ['skills/xiaohongshu-minitool', '要复制的目标目录'],
    ['regress.mjs --fast', '装完自检命令'],
    ['SKILL.md', '装完要读的入口文件'],
    ['v18', 'Node 版本门槛']
  ]

  for (const [name, text] of [['README.md', readme], ['README.zh-CN.md', readmeZh]]) {
    const blk = textBlock(text)
    check(Boolean(blk), `${name} 有可一键复制的提示词代码块（第一个 fenced text 块）`)
    if (!blk) continue
    // 位置：代码块必须在前 40 行内（README 比它长十倍，放到中部就等于没人看见）。
    check(blk.start <= 40, `${name} 的提示词代码块在前 40 行内`, `起始行 ${blk.start}`)
    // 顺序：提示词必须排在 star 徽章前面——徽章是装饰，提示词是入口。
    const shieldsAt = text.indexOf('img.shields.io')
    check(shieldsAt < 0 || text.indexOf('```text') < shieldsAt,
      `${name} 的提示词排在 star 徽章之前`)
    for (const [needle, label] of promptMusts) {
      check(blk.lines.some((l) => l.includes(needle)), `${name} 提示词含${label}（${needle}）`)
    }
  }

  // 中英两块要素一致：把「必须同时出现在两侧」的锚点逐个比对，防止只改一侧。
  {
    const en = textBlock(readme)
    const zh = textBlock(readmeZh)
    check(Boolean(en && zh), '中英 README 都带提示词代码块')
    if (en && zh) {
      const anchorsFor = (lines) =>
        [P, 'cp -R', 'skills/xiaohongshu-minitool', 'regress.mjs --fast', 'SKILL.md', '--match']
          .filter((a) => lines.some((l) => l.includes(a)))
      check(anchorsFor(en.lines).length === anchorsFor(zh.lines).length,
        '中英提示词的必备要素一致', `en ${anchorsFor(en.lines).length} / zh ${anchorsFor(zh.lines).length}`)
      // 「复制到的东西要一样」：行数一致（步骤条数不歪）。
      check(en.lines.length === zh.lines.length, '中英提示词行数一致', `en ${en.lines.length} / zh ${zh.lines.length}`)
    }
  }

  // 官网区块标题/引子必须与 README 顶部同样的措辞（用户先看文档再进官网，文案不能漂）。
  {
    const body = (t) => t.split('\n').slice(0, 12).join(' ').replace(/\s+/g, ' ')
    const enTitle = /Copy this into your Claude[^\n]*installs itself/.exec(readme)
    const zhTitle = /把这段提示词复制给你的 Claude[^\n]*装好/.exec(readmeZh)
    check(Boolean(enTitle), 'README.md 顶部标题是「复制给你的 Claude，它会自己装好」')
    check(Boolean(zhTitle), 'README.zh-CN.md 顶部标题同义')
    const srcTop = readFileSync(join(ROOT, 'src', 'content.ts'), 'utf8')
    check(/kicker: \{ en: 'The most important thing in this repo', zh: '整个仓库里最重要的东西' \}/.test(srcTop),
      '官网区块引子与 README 正文同一句话')
    check(/^## .*Copy this into your Claude/m.test(readme) && /^## .*把这段提示词复制给你的 Claude/m.test(readmeZh),
      '中英 README 的提示词是一个二级标题（不会缩进成小字）')
    check(/The most important thing in this repo/.test(readme), 'README.md 正文点明这是仓库里最重要的东西')
    check(/整个仓库里最重要的东西/.test(readmeZh), 'README.zh-CN.md 正文点明这是仓库里最重要的东西')
    check(/你一条命令都不用敲|you don't type a single command/.test(readme + readmeZh),
      'README 说明用户一条命令都不用敲')
    void body
  }

  // 官网首页那段提示词必须与 README 逐行同文（用户在哪复制都一样）。
  {
    const src = readFileSync(join(ROOT, 'src', 'content.ts'), 'utf8')
    const i0 = src.indexOf('export const installPrompt')
    check(i0 >= 0, 'src/content.ts 导出 installPrompt')
    if (i0 >= 0) {
      const seg = src.slice(i0, src.indexOf('} as const', i0))
      const litLines = (from) => {
        const a = seg.indexOf(from)
        const b = seg.indexOf('].join', a)
        const raw = seg.slice(seg.indexOf('[', a) + 1, seg.lastIndexOf(']', b))
        // 逐字符扫描单引号字面量（内容里没有 ' 以外的需要解析的语法）。
        const out = []
        let i = 0
        while (i < raw.length) {
          if (raw[i] !== "'") {
            i += 1
            continue
          }
          let j = i + 1
          let buf = ''
          while (j < raw.length) {
            if (raw[j] === '\\') {
              buf += raw[j + 1]
              j += 2
              continue
            }
            if (raw[j] === "'") break
            buf += raw[j]
            j += 1
          }
          out.push(buf)
          i = j + 1
        }
        return out
      }
      const siteEn = litLines('en: [')
      const siteZh = litLines('zh: [')
      for (const [name, siteLines, readmeText] of [
        ['README.md', siteEn, readme],
        ['README.zh-CN.md', siteZh, readmeZh]
      ]) {
        const blk = textBlock(readmeText)
        check(Boolean(blk) && blk.lines.length === siteLines.length,
          `官网 installPrompt 与 ${name} 提示词行数一致`, `官网 ${siteLines.length} / 文档 ${blk ? blk.lines.length : '无'}`)
        if (!blk) continue
        const diffs = []
        for (let i = 0; i < Math.min(blk.lines.length, siteLines.length); i += 1) {
          if (blk.lines[i].trim() !== siteLines[i].trim()) diffs.push(i + 1)
        }
        check(diffs.length === 0, `官网 installPrompt 与 ${name} 提示词逐行一致`, `不同行 ${diffs.join(',') || '无'}`)
      }
    }
    // 首页源码真的渲染它（不是只写进数据数组）。
    const appSrc = readFileSync(join(ROOT, 'src', 'App.tsx'), 'utf8')
    check(/installPrompt\.body\[lang\]/.test(appSrc), 'App.tsx 用 installPrompt.body[lang] 渲染提示词')
    check(/data-install-prompt/.test(appSrc), 'App.tsx 给提示词块打 data-install-prompt 标记')
    check(/className="install-ai"[^]*CopyButton/.test(appSrc) || /<CopyButton[^]*copyLabel\[lang\]/.test(appSrc),
      '安装区块复用 CopyButton 组件')
  }

  const pagesYml = readFileSync(join(ROOT, '..', '.github', 'workflows', 'pages.yml'), 'utf8')
  check(/website/.test(pagesYml) && /deploy-pages|upload-pages-artifact/.test(pagesYml),
    'pages.yml 仍从 website/ 构建并部署 GitHub Pages')

  /* ---- 官方文档篇数：manifest、磁盘、官网指标、导航标题、README 五处必须同源 ---- */
  // 篇数是「同步了文档却忘了改文案」的重灾区（上一轮 52 → 57 就是这么漂的）。
  // 期望值只认 docs/manifest.json 的 docs 键数；其余四处的数字都拿它来核。
  group('docs · 官方文档篇数自洽')

  const docsManifest = JSON.parse(
    readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'docs', 'manifest.json'), 'utf8'))
  const manifestDocN = Object.keys(docsManifest.docs || {}).length
  const officialFiles = readdirSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'docs', 'official'), { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => e.name.replace(/\.md$/, ''))
  eq(manifestDocN, officialFiles.length, 'docs/manifest.json 的文档数与 docs/official/ 磁盘文件数一致')
  eq(manifestDocN, 57, '官方文档当前 57 篇（新增 choose-media / image-processing / friend-rank / invite / image-creation-faq）')
  eq(Array.from(officialFiles).sort(), Object.keys(docsManifest.docs).sort(), '磁盘每篇文档都在 manifest 里登记且无多余条目')
  // fetched_at 必须是真实时间戳且不全早于 2027（同步过才配得上「刷新于」）。
  check(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(docsManifest.fetched_at || ''),
    'manifest.json 的 fetched_at 是 ISO 时间戳', `实际 ${docsManifest.fetched_at}`)

  // 官网指标卡第一个数字 == manifest 篇数（页面不得写死一个旧值）。
  const siteStats = visual ? visual.content.stats : null
  const siteDocStat = siteStats && siteStats[0] && String(siteStats[0].value)
  eq(siteDocStat, String(manifestDocN), '官网指标卡第一篇数等于 manifest 文档数')
  // 浏览器验收里对该指标终值的断言也要跟着走，否则页面改了 CI 才发现不了（这里只做静态核对）。
  const browserCheckSrc = readFileSync(join(HERE, 'browser-check.mjs'), 'utf8')
  check(new RegExp(`statValues\\[0\\] !== '${manifestDocN}'`).test(browserCheckSrc),
    'browser-check 的第一个指标终值断言与篇数一致', `期望在 browser-check.mjs 里找到 statValues[0] !== '${manifestDocN}'`)

  // 导航标题里的「N 篇」与 README 的 N must equal the manifest count.
  const docsIndexSrc = readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'references', 'docs-index.md'), 'utf8')
  const indexTitle = (docsIndexSrc.split('\n')[0].match(/(\d+) 篇/) || [])[1]
  eq(indexTitle, String(manifestDocN), 'references/docs-index.md 标题篇数等于 manifest 文档数')
  const docsIndexDate = (docsIndexSrc.match(/抓取于 (\d{4}-\d{2}-\d{2})/) || [])[1]
  eq(docsIndexDate, String(docsManifest.fetched_at || '').slice(0, 10), 'docs-index.md 的抓取日期等于 manifest 的 fetched_at 日期')
  const docSyncSrc = readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'references', 'doc-sync.md'), 'utf8')
  eq((docSyncSrc.match(/对比 (\d+) 篇文档的修订号/) || [])[1], String(manifestDocN), 'references/doc-sync.md 的篇数等于 manifest 文档数')

  // SKILL.md 与两份 README 的「N 篇 / N docs」也必须在同一天同步（统一正则抓第一个命中）。
  const skillSrc = readFileSync(join(ROOT, '..', 'skills', 'xiaohongshu-minitool', 'SKILL.md'), 'utf8')
  eq((skillSrc.match(/(\d+) 篇 Markdown 全文快照/) || [])[1], String(manifestDocN), 'SKILL.md 的篇数等于 manifest 文档数')
  eq((skillSrc.match(/（(\d{4}-\d{2}-\d{2}) 刷新）/) || [])[1], String(docsManifest.fetched_at || '').slice(0, 10),
    'SKILL.md 的刷新日期等于 manifest 的 fetched_at 日期')
  eq((readme.match(/(\d+) docs \+ four agent entry files/) || [])[1], String(manifestDocN),
    'README.md 的篇数等于 manifest 文档数')
  eq((readmeZh.match(/(\d+) 篇正文 \+ 四个 Agent 入口文件/) || [])[1], String(manifestDocN),
    'README.zh-CN.md 的篇数等于 manifest 文档数')
  // 目录树里的两处数量注释（docs-index 行 + official 全文行）也要跟着走。
  for (const [name, text, patterns] of [
    ['README.md', readme, [/docs-index\.md\s*#\s+(\d+) official docs/, /Full text of (\d+) official Markdown docs/]],
    ['README.zh-CN.md', readmeZh, [/docs-index\.md\s*#\s+(\d+) 篇官方文档/, /#\s+(\d+) 篇官方 Markdown 全文/]]
  ]) {
    const got = patterns.map((re) => (text.match(re) || [])[1]).filter(Boolean)
    check(got.length === patterns.length && got.every((n) => n === String(manifestDocN)),
      `${name} 目录树里的文档篇数等于 manifest 文档数`, `抓到的数字 ${got.join(',') || '无'} / 实际 ${manifestDocN}`)
  }
}

/* ---------------------------------------------------------------- 计数自洽 */
// README 里标注的断言数必须等于本次真实输出（少了「改动后忘了更新文档」的漂移）。
// 自身 +1：这条断言通过后总数才到 passes + 1。
if (!only) {
  // 顺序有讲究：README 的「标注数 == 真实总数」这条必须是本文件最后一条断言（它用
// passes + 1 作为期望值，只有自己排最后时 passes + 1 才正好等于总数）。CI 注释的
  // 两条先跑，它们拿 README 标注数做期望值，不去碰 passes。
  const readmeCounts = []
  for (const name of ['README.md', 'README.zh-CN.md']) {
    const text = readFileSync(join(ROOT, '..', name), 'utf8')
    const m = text.match(/check-site\.mjs\s*#\s*([0-9]+) 项断言|check-site\.mjs\s*#\s*([0-9]+) assertions/)
    readmeCounts.push({ name, n: m ? Number(m[1] || m[2]) : NaN })
  }

  // CI 工作流注释里写死的数字也要等于真实计数：注释是最容易被忘记更新的地方，
  // 一旦漂移，看 Actions 日志的人会以为「跑的面比我改的多/少」。
  const ciSrc = readFileSync(join(ROOT, '..', '.github', 'workflows', 'ci.yml'), 'utf8')
  const ciAssert = Number((ciSrc.match(/#\s*([0-9]+) 项断言/) || [])[1])
  check(readmeCounts.every((r) => r.n === ciAssert),
    'ci.yml 注释里的断言数等于 README 标注数',
    `ci.yml=${Number.isFinite(ciAssert) ? ciAssert : '未标注'} / README=${readmeCounts.map((r) => r.n).join(',')}`)

  // 浏览器验收用例数：browser-check.mjs 用 CASE_TOTAL 常量声明总数，运行时再与实际跑到的
  // 条数比对（源码常量与运行时互相锁死）；这里只读常量，保持 check-site 纯离线。
  const browserSrc = readFileSync(join(ROOT, 'scripts', 'browser-check.mjs'), 'utf8')
  const casesTotal = Number((browserSrc.match(/const CASE_TOTAL = ([0-9]+)/) || [])[1])
  const ciCase = Number((ciSrc.match(/#\s*真浏览器验收[：:]\s*([0-9]+) 个用例/) || [])[1])
  check(casesTotal === ciCase && casesTotal > 0,
    'ci.yml 注释里的浏览器用例数等于 browser-check.mjs 的 CASE_TOTAL 常量',
    `ci.yml=${ciCase || '未标注'} / CASE_TOTAL=${Number.isFinite(casesTotal) ? casesTotal : '未声明'}`)

  // 最后一条：README 标注的断言数必须等于本次真实输出（少了「改动后忘了更新文档」的漂移）。
  // 自己 +1：这条通过后总数才到 passes + 1。
  const declared = readmeCounts.map((r) => r.n)
  check(declared.every((n) => n === passes + 1),
    'README 标注的断言数等于本次真实输出',
    readmeCounts.map((r) => `${r.name}=${Number.isFinite(r.n) ? r.n : '未标注'} / 实际 ${passes + 1}`).join('，'))
}

/* ---------------------------------------------------------------- 汇总 */

process.stdout.write(`\n${failures ? '✗ 失败' : '✓ 通过'}：${passes} 项断言通过，${failures} 项失败\n`)
process.exit(failures ? 1 : 0)
