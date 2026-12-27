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
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const DIST_HTML = join(ROOT, 'dist', 'index.html')
const REPO_SLUG = 'vibe-coding-labs/xiaohongshu-miniapp-skills'

const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice('--only='.length)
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
      css: readFileSync(join(ROOT, 'src', 'styles.css'), 'utf8')
    }
  : null

if (visual) {
  const { ICONS, THUMBS, SECTION_ICONS, FALLBACK_ICON } = visual.icons
  const { features, rules, scripts, stats, matrix, flow, commands, facts, scaffolds } = visual.content
  const names = Object.keys(ICONS)
  const thumbKeys = Object.keys(THUMBS)

  group('visual · 图标体系')

  check(names.length >= 24, '内联 SVG 图标 ≥ 24 个', `实际 ${names.length} 个`)
  check(ICONS[FALLBACK_ICON] !== undefined, '兜底图标存在（未知键不渲染空白）')
  check(thumbKeys.length >= 10, '模板缩略图 ≥ 10 张', `实际 ${thumbKeys.length} 张`)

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

  // 每套脚手架都要有缩略图，画廊不会出现空位。
  check(scaffolds.every((s) => THUMBS[s.thumb] !== undefined), '每套脚手架都有对应的 SVG 缩略图')
  check(scaffolds.filter((s) => THUMBS[s.thumb]).length >= 9, '画廊覆盖 ≥ 9 套脚手架')

  // 图形本身必须是「有形状」的，防止某个键写成了空对象。
  const emptyIcon = names.filter((n) => !ICONS[n].shapes || ICONS[n].shapes.length === 0)
  eq(emptyIcon, [], '所有图标都有至少一个形状')
  const emptyThumb = thumbKeys.filter((n) => !THUMBS[n].shapes || THUMBS[n].shapes.length === 0)
  eq(emptyThumb, [], '所有缩略图都有至少一个形状')
  const badViewBox = [...names.map((n) => ICONS[n]), ...thumbKeys.map((n) => THUMBS[n])].filter(
    (a) => !/^0 0 \d+ \d+$/.test(a.viewBox || '')
  )
  eq(badViewBox.length, 0, '所有图形都有合法 viewBox')

  // 缩略图配色只允许 .g-* 类，颜色跟随 CSS 变量（明暗主题都能读）。
  const badCls = []
  for (const art of thumbKeys.map((n) => THUMBS[n])) {
    for (const shape of art.shapes) {
      if (shape.cls !== undefined && !/^g-[a-z0-9-]+$/.test(shape.cls)) badCls.push(shape.cls)
    }
  }
  eq(badCls, [], '缩略图颜色类全部为 .g-*')

  const shapeCount = [...names.map((n) => ICONS[n]), ...thumbKeys.map((n) => THUMBS[n])].reduce(
    (n, a) => n + a.shapes.length,
    0
  )
  check(shapeCount >= 150, 'SVG 形状总数 ≥ 150', `实际 ${shapeCount} 个`)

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

    // 新视觉元素的 DOM 结构必须在打包产物里：分区标题、模板画廊、沙箱示意图、信息条。
    check(bundle.includes('section-title'), '打包产物包含分区标题结构（section-title）')
    check(bundle.includes('gallery') && bundle.includes('card-thumb'), '打包产物包含模板画廊（gallery / card-thumb）')
    check(bundle.includes('sandbox-screen') && bundle.includes('sandbox-badge'), '打包产物包含沙箱示意图')
    check(bundle.includes('class="facts"') || bundle.includes("'facts'") || bundle.includes('"facts"'),
      '打包产物包含底部信息条数据')

    // 零外部资源：构建产物里不得出现远程脚本 / 样式 / 图片 / 字体引用。
    const cssMatch = /assets\/(index-[^"]+\.css)/.exec(html)
    check(Boolean(cssMatch), 'dist/index.html 引用了打包后的 CSS')
    const css = cssMatch ? readFileSync(join(ROOT, 'dist', 'assets', cssMatch[1]), 'utf8') : ''
    check(!/@import|url\(\s*['"]?(https?:)?\/\//.test(css), '打包 CSS 无远程 url() / @import')
    check(!/@font-face/.test(css), '打包 CSS 不加载远程或本地字体文件')
    check(/@keyframes/.test(css), '打包 CSS 含关键帧动画')
    check(/prefers-reduced-motion/.test(css), '打包 CSS 含 reduced-motion 降级')

    // index.html 里除了自身 assets 与首屏内联脚本，不应再有 <script>/<link>/<img>/<style> 外链。
    const tags = html.match(/<(script|link|img|style)\b[^>]*>/g) || []
    const external = tags.filter((tag) => {
      const src = /(?:src|href)="([^"]+)"/.exec(tag)
      return src ? /^(https?:)?\/\//.test(src[1]) : false
    })
    eq(external, [], 'dist/index.html 无远程 script/link/img 引用')
  }
}

/* ---------------------------------------------------------------- 汇总 */

process.stdout.write(`\n${failures ? '✗ 失败' : '✓ 通过'}：${passes} 项断言通过，${failures} 项失败\n`)
process.exit(failures ? 1 : 0)
