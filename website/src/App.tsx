import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  audience,
  captions,
  commands,
  demoShots,
  DOCS,
  facts,
  features,
  flow,
  hero,
  heroMetrics,
  heroShots,
  installPrompt,
  matrix,
  pains,
  recipes,
  REPO,
  rules,
  scaffolds,
  scripts,
  stats,
  WEBSITE,
  workflow,
  type Lang
} from './content'
import { copyFeedback, copyText, TOAST_MS } from './copy.js'
import { detectLang, LANG_KEY, navLanguages, safeGet, safeSet, TITLES } from './lang.js'
import { FALLBACK_ICON, ICONS, SECTION_ICONS } from './icons.js'
import { animateStat, createRevealer, enableMotion, parseStat } from './motion.js'
import { formatStars, getStars, readStarCache } from './stars.js'

const REPO_SLUG = REPO.replace(/^https:\/\/github\.com\//, '')

/** 截图放在 Vite 的 public/ 下，线上挂在 /<repo>/ 前缀后，必须用 BASE_URL 拼路径。 */
const SHOTS_BASE = import.meta.env.BASE_URL + 'shots/'

function readInitialLang(): Lang {
  return detectLang({
    search: window.location.search,
    stored: safeGet(window.localStorage, LANG_KEY),
    languages: navLanguages(window.navigator)
  }).lang
}

type Shape = { t: string; cls?: string } & Record<string, unknown>

/** 把 icons.js 里的形状数据渲染成 SVG 元素；未知键回退到 sparkle，不留空白。 */
function shape(shape: Shape, i: number) {
  const { t, cls, ...rest } = shape
  const props: Record<string, unknown> = { key: i, ...rest }
  if (cls) props.className = cls
  switch (t) {
    case 'path':
      return <path {...props} />
    case 'circle':
      return <circle {...props} />
    case 'rect':
      return <rect {...props} />
    case 'line':
      return <line {...props} />
    case 'ellipse':
      return <ellipse {...props} />
    default:
      return null
  }
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const art = ICONS[name] || ICONS[FALLBACK_ICON]
  return (
    <svg
      className="ico"
      width={size}
      height={size}
      viewBox={art.viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {art.shapes.map(shape)}
    </svg>
  )
}

function SectionTitle({ icon, text }: { icon: string; text: string }) {
  return (
    <h2 className="section-title">
      <span className="section-icon"><Icon name={icon} size={18} /></span>
      {text}
    </h2>
  )
}

/**
 * 一键复制按钮：点一下把 code 内容写进剪贴板，按钮短暂变成「已复制」。
 * 剪贴板不可用（非 https、权限被拒、老浏览器）时退化为选中那段命令，
 * 并提示用户自己按 ⌘/Ctrl+C —— 每种结局都有可见反馈，不会点了没反应。
 */
function CopyButton({ code, lang, label }: { code: string; lang: Lang; label: string }) {
  const [kind, setKind] = useState<'ok' | 'select' | 'fail' | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const onClick = () => {
    copyText(code, { navigator: window.navigator, document }).then((result) => {
      setKind(result)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setKind(null), TOAST_MS)
    })
  }

  return (
    <span className="copy-wrap">
      <button
        type="button"
        className={'copy-btn' + (kind ? ' is-' + kind : '')}
        onClick={onClick}
        aria-label={label}
      >
        <Icon name={kind ? 'check' : 'clipboardCheck'} size={14} />
        <span className="copy-text">{label}</span>
      </button>
      {kind ? (
        <span className={'copy-toast is-' + kind} role="status">{copyFeedback(kind, lang)}</span>
      ) : null}
    </span>
  )
}

function GitHubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.55 7.55 0 0 1 4 0c1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

function StarCount({ lang }: { lang: Lang }) {
  // 初值直接读 localStorage 缓存：刷新页面时立刻显示上次拿到的 star 数，不等网络。
  // undefined 表示「还没算出来」，null 表示「拿不到」——两种都渲染不可见占位，避免整行跳动。
  const [count, setCount] = useState<number | null | undefined>(() => {
    try {
      return readStarCache(window.localStorage, Date.now()).count
    } catch {
      return null
    }
  })

  useEffect(() => {
    let alive = true
    getStars(REPO_SLUG, { storage: window.localStorage })
      .then((result) => {
        if (alive) setCount(result.count)
      })
      .catch(() => {
        if (alive) setCount((prev) => prev ?? null)
      })
    return () => {
      alive = false
    }
  }, [])

  if (count === null || count === undefined) {
    // 占位保持宽度稳定但不可见，避免拿到数字时整行跳动；拿不到就永久不显示。
    return <span className="star-count" aria-hidden="true" />
  }
  return (
    <span className="star-count" title={lang === 'zh' ? count + ' 个 star' : count + ' stars'}>
      <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 1.3l2.05 4.15 4.58.67-3.31 3.23.78 4.56L8 11.76l-4.1 2.15.78-4.56L1.37 6.12l4.58-.67z" />
      </svg>
      {formatStars(count)}
    </span>
  )
}

/** 指标数字：默认静态显示；开启动效且进入视口后从 0 滚到目标值（'30+' 保留后缀）。 */
function StatValue({ value, motion }: { value: string; motion: boolean }) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [text, setText] = useState(value)

  useEffect(() => {
    if (!motion) return
    const stat = parseStat(value)
    const el = ref.current
    if (!stat || !el) return
    let cancel = () => {}
    const start = () => {
      cancel = animateStat(window, stat, 900, setText)
    }
    const IO = typeof window.IntersectionObserver === 'function' ? window.IntersectionObserver : null
    if (!IO) {
      start()
      return () => cancel()
    }
    let io: IntersectionObserver | null = null
    const showAll = () => {
      start()
      if (io) {
        try {
          io.unobserve(el)
        } catch {
          /* ignore */
        }
      }
    }
    try {
      io = new IO((entries) => {
        if (entries.some((e) => e.isIntersecting)) showAll()
      }, { threshold: 0.4 })
      io.observe(el)
    } catch {
      showAll()
    }
    return () => {
      cancel()
      try {
        io && io.disconnect()
      } catch {
        /* ignore */
      }
    }
  }, [motion, value])

  // animateStat 会持续写终值；若中途卸载，state 停留在最后一个中间值也不影响下次挂载（会重新从 0 开始）。
  return <span className="stat-value" ref={ref}>{text}</span>
}

export default function App() {
  const [lang, setLang] = useState<Lang>(readInitialLang)
  // 动效门控同步判定：只有 html.js-motion 存在时 CSS 才会把 .reveal 置为初始隐藏态，
  // 因此判定失败（无 document / matchMedia 抛错 / 要求减少动效）时页面就是静态完整内容。
  const [motion] = useState(() => enableMotion(window, document).motion)

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    document.title = TITLES[lang]
    safeSet(window.localStorage, LANG_KEY, lang)
  }, [lang])

  useEffect(() => {
    if (!motion) return
    // 入场动画：每个 [data-reveal] 元素进入视口时加 .in；没有 IntersectionObserver 时直接显示。
    const targets = document.querySelectorAll('[data-reveal]')
    const { io } = createRevealer(window, targets)
    return () => {
      if (io) {
        targets.forEach((el) => {
          try {
            io.unobserve(el)
          } catch {
            /* 已停止观察 */
          }
        })
      }
    }
  }, [motion])

  const t = useMemo(() => hero[lang], [lang])
  const c = captions

  return (
    <div className="page">
      <div className="backdrop" aria-hidden="true">
        <span className="glow glow-a" />
        <span className="glow glow-b" />
        <span className="grid-lines" />
      </div>

      <header className="site-header">
        <a className="brand" href="#top" aria-label="Top">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="sparkle" size={17} />
          </span>
          <span className="brand-name">MiniTool Skills</span>
        </a>
        <nav className="site-nav" aria-label="Primary">
          <a href={DOCS} rel="noreferrer" target="_blank">{lang === 'zh' ? '官方文档' : 'Official docs'}</a>
          <button
            type="button"
            className="lang-switch"
            onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}
            aria-label={lang === 'en' ? '切换到简体中文' : 'Switch to English'}
          >
            {lang === 'en' ? '简体中文' : 'English'}
          </button>
          <a
            className="gh-link"
            href={REPO}
            rel="noreferrer"
            target="_blank"
            aria-label={lang === 'zh' ? '在小红书小工具 Skills 的 GitHub 仓库查看' : 'View this repository on GitHub'}
          >
            <GitHubMark />
            <span>GitHub</span>
            <StarCount lang={lang} />
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <p className="kicker" data-reveal><span className="pulse-dot" aria-hidden="true" />{t.kicker}</p>
            <h1 data-reveal>{t.title}</h1>
            {/* 首屏必须先回答两个问题：这东西是什么（一句话定义），以及它替你挡掉什么
                （四条具体硬约束，对策在下面的 pains 分区展开）。 */}
            <p className="lede hero-def" data-reveal>{t.define}</p>
            <div className="hero-problems" data-reveal>
              <p className="hero-problems-label"><Icon name="ban" size={14} />{t.problemsLabel}</p>
              <ul>
                {t.problems.map((p) => (
                  <li key={p}><span className="hero-problem-x" aria-hidden="true">✕</span><span>{p}</span></li>
                ))}
              </ul>
              <a className="hero-problems-cta" href="#pains">{t.problemsCta}<span className="cta-arrow" aria-hidden="true">↓</span></a>
            </div>
            <div className="hero-actions" data-reveal>
              <a className="btn btn-primary" href={REPO} rel="noreferrer" target="_blank">{t.startLabel}</a>
              <a className="btn btn-ghost" href={DOCS} rel="noreferrer" target="_blank">{t.viewLabel}</a>
            </div>
          </div>

          <div className="hero-visual" data-reveal>
            {/* 首屏右侧是真实模板截图：make-shots.mjs 在无头 Chrome 里跑模板后截下来的图，
                不是手绘示意。访客第一眼就能看到「做出来长什么样」。 */}
            <div className="hero-shot" role="group" aria-label={t.shotLabel}>
              <div className="hero-shot-stage">
                <figure className="hero-shot-main">
                  <img
                    src={SHOTS_BASE + heroShots[0].name + '.webp'}
                    width={heroShots[0].w}
                    height={heroShots[0].h}
                    data-shot={heroShots[0].name}
                    alt={heroShots[0].alt[lang]}
                    decoding="async"
                    fetchPriority="high"
                  />
                  <figcaption>{heroShots[0].caption[lang]}</figcaption>
                </figure>
                <div className="hero-shot-side">
                  {heroShots.slice(1).map((shot) => (
                    <figure className="hero-shot-mini" key={shot.name}>
                      <img
                        src={SHOTS_BASE + shot.name + '.webp'}
                        width={shot.w}
                        height={shot.h}
                        data-shot={shot.name}
                        alt={shot.alt[lang]}
                        decoding="async"
                      />
                      <figcaption>{shot.caption[lang]}</figcaption>
                    </figure>
                  ))}
                </div>
              </div>
              <p className="hero-shot-label"><Icon name="eye" size={14} />{t.shotLabel}</p>
            </div>

            {/* 数字矩阵：全部来自 manifest 实测值（ZIP 体积），不是宣传口径。 */}
            <div className="hero-metrics" aria-label={t.metricsLabel}>
              {heroMetrics.map((m) => (
                <div className="hero-metric" key={m.value + m.label.en}>
                  <span className="hero-metric-value">{m.value}</span>
                  <span className="hero-metric-label">{m.label[lang]}</span>
                </div>
              ))}
            </div>

            <div className="terminal" aria-label="Quick start commands">
              <div className="terminal-bar">
                <span className="dot" /><span className="dot" /><span className="dot" />
                <span className="terminal-title">bash</span>
              </div>
              <pre>
                {t.terminal.map((line, i) => (
                  <code key={line} className={line.startsWith('#') ? 'comment' : ''}>
                    {i === t.terminal.length - 1 ? null : <span className="prompt" aria-hidden="true">$ </span>}
                    {line}{'\n'}
                  </code>
                ))}
                <code className="cursor-line" aria-hidden="true">$ <span className="caret" /></code>
              </pre>
            </div>
          </div>
        </section>

        <section className="install-ai" data-reveal aria-labelledby="install-ai-title">
          <div className="install-ai-head">
            <p className="install-ai-kicker"><span className="pulse-dot" aria-hidden="true" />{installPrompt.kicker[lang]}</p>
            <h2 id="install-ai-title"><Icon name="sparkle" size={18} />{c.install[lang]}</h2>
          </div>
          <div className="install-ai-code">
            <pre data-install-prompt>{installPrompt.body[lang]}</pre>
            <CopyButton code={installPrompt.body[lang]} lang={lang} label={installPrompt.copyLabel[lang]} />
          </div>
        </section>

        <section className="stats" aria-label="Highlights">
          {stats.map((s) => (
            <div className="stat" key={s.value} data-reveal>
              <span className="stat-icon"><Icon name={s.icon} size={20} /></span>
              <StatValue value={s.value} motion={motion} />
              <span className="stat-label">{s.label[lang]}</span>
            </div>
          ))}
        </section>

        {/* Agent 工作流：把 SKILL.md 的「按任务加载」表变成看得见的链路——
            每步读哪份文件、跑哪个脚本、产出什么，和指令面板一一对得上。 */}
        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.workflow} text={c.workflow[lang]} />
          <ol className="wf" aria-label={c.workflow[lang]}>
            {workflow.map((step, i) => (
              <li className="wf-step" key={step.n} style={{ '--i': i } as CSSProperties}>
                <div className="wf-head">
                  <span className="wf-n" aria-hidden="true">{step.n}</span>
                  <span className="wf-icon"><Icon name={step.icon} size={17} /></span>
                  <h3>{step.title[lang]}</h3>
                </div>
                <p className="wf-what">{step.what[lang]}</p>
                <dl className="wf-meta">
                  <dt>{c.workflowHead.readLabel[lang]}</dt>
                  <dd className="wf-files">
                    {step.read.map((file) => (
                      <code className="wf-file" key={file}>{file}</code>
                    ))}
                  </dd>
                  {step.cmd ? (
                    <>
                      <dt>{c.workflowHead.runLabel[lang]}</dt>
                      <dd className="wf-run">
                        <code data-copy>{step.cmd}</code>
                        <CopyButton code={step.cmd} lang={lang} label={c.copy[lang]} />
                      </dd>
                    </>
                  ) : null}
                  <dt>{c.workflowHead.produceLabel[lang]}</dt>
                  <dd>{step.produce[lang]}</dd>
                </dl>
              </li>
            ))}
          </ol>
        </section>

        {/* 指令面板：7 条能整段粘贴的指令，每条标明位置、前置条件与预期结果。 */}
        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.recipes} text={c.recipes[lang]} />
          <p className="recipes-lead">{c.recipesLead[lang]}</p>
          <div className="recipes">
            {recipes.map((r, i) => {
              const code = r.code[lang]
              const where = r.where === 'terminal' ? c.whereTerminal[lang] : c.whereAgent[lang]
              return (
                <article className="recipe" key={r.id} style={{ '--i': i } as CSSProperties} data-where={r.where}>
                  <header className="recipe-head">
                    <span className="recipe-icon"><Icon name={r.icon} size={17} /></span>
                    <h3>{r.title[lang]}</h3>
                    <span className={'recipe-where is-' + r.where}>
                      <Icon name={r.where === 'terminal' ? 'terminal' : 'sparkle'} size={12} />
                      {where}
                    </span>
                  </header>
                  <div className="recipe-code">
                    <code data-copy>{code}</code>
                    <CopyButton code={code} lang={lang} label={c.copy[lang]} />
                  </div>
                  <dl className="recipe-meta">
                    <dt>{c.needsLabel[lang]}</dt>
                    <dd>{r.requires[lang]}</dd>
                    <dt>{c.expectLabel[lang]}</dt>
                    <dd>{r.result[lang]}</dd>
                  </dl>
                </article>
              )
            })}
          </div>
        </section>

        {/* 定位分区：先说清 Agent 在 MiniTool 上最容易翻车的四件事，再说谁能用。
            id=pains 供首屏 hero-problems 的 CTA 直接跳下来。 */}
        <section className="block" id="pains" data-reveal>
          <SectionTitle icon={SECTION_ICONS.pains} text={c.pains[lang]} />
          <div className="pains">
            <p className="pains-lead">{c.painCode.lead[lang]}</p>
            <div className="pains-head" aria-hidden="true">
              <span>{c.painsHead.problem[lang]}</span>
              <span>{c.painsHead.answer[lang]}</span>
            </div>
            {pains.map((p, i) => (
              <div className="pain" key={p.problem.en} style={{ '--i': i } as CSSProperties}>
                <div className="pain-problem">
                  <span className="pain-icon"><Icon name={p.icon} size={17} /></span>
                  <span>{p.problem[lang]}</span>
                </div>
                <div className="pain-arrow" aria-hidden="true"><Icon name="cycle" size={14} /></div>
                <div className="pain-answer">
                  <span className="pain-check"><Icon name="check" size={15} /></span>
                  <span>{p.answer[lang]}</span>
                </div>
                {/* 同一件事的两份真实代码：左边 lint 会拦下，右边能过。 */}
                <div className="pain-code" data-rule={p.rule}>
                  <div className="pain-code-block is-bad">
                    <div className="pain-code-head">
                      <span className="pain-code-mark" aria-hidden="true">✕</span>
                      <span className="pain-code-title">{c.painCode.bad[lang]}</span>
                      <code className="pain-code-file">{p.bad.file}</code>
                    </div>
                    <pre><code>{p.bad.code[lang]}</code></pre>
                  </div>
                  <div className="pain-code-block is-good">
                    <div className="pain-code-head">
                      <span className="pain-code-mark" aria-hidden="true">✓</span>
                      <span className="pain-code-title">{c.painCode.good[lang]}</span>
                      <code className="pain-code-file">{p.good.file}</code>
                      <span className="pain-code-rule">
                        <span>{c.painCode.rule[lang]}</span>
                        <code>{p.rule}</code>
                      </span>
                    </div>
                    <pre><code>{p.good.code[lang]}</code></pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.audience} text={c.audience[lang]} />
          <div className="audience">
            {audience.map((a, i) => (
              <article className="aud-card" key={a.who.en} data-reveal style={{ '--i': i } as CSSProperties}>
                <span className="aud-icon"><Icon name={a.icon} size={20} /></span>
                <h3>{a.who[lang]}</h3>
                <p>{a.body[lang]}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.features} text={c.features[lang]} />
          <div className="feature-grid">
            {features.map((f, i) => (
              <article className="feature" key={f.icon} data-reveal style={{ '--i': i } as CSSProperties}>
                <span className="feature-icon"><Icon name={f.icon} size={22} /></span>
                <h3>{f.title[lang]}</h3>
                <p>{f.body[lang]}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.scaffolds} text={c.scaffolds[lang]} />
          <p className="gallery-lead">{c.galleryLead[lang]}</p>
          <div className="gallery">
            {scaffolds.map((s, i) => (
              <article className="card" key={s.name} data-reveal style={{ '--i': i } as CSSProperties}>
                <div className="card-thumb">
                  <img
                    src={SHOTS_BASE + s.thumb + '.webp'}
                    width={s.w}
                    height={s.h}
                    data-shot={s.thumb}
                    alt={s.alt[lang]}
                    decoding="async"
                  />
                </div>
                <div className="card-head">
                  <code className="card-name">{s.name}</code>
                  <span className="pill">{s.tag[lang]}</span>
                </div>
                <p className="card-use">{s.use[lang]}</p>
                <div className="card-foot">
                  <span className="card-size"><Icon name="archive" size={13} />{s.size}</span>
                  <span className={'card-kind ' + s.kind}>
                    {s.kind === 'zero'
                      ? (lang === 'zh' ? '零依赖' : 'zero-dep')
                      : (lang === 'zh' ? '需构建' : 'needs build')}
                  </span>
                </div>
              </article>
            ))}
          </div>
          {/* 11 个 demo 的截图带：证明「可跑」不是嘴上说的，每一条都有真机截图。 */}
          <div className="demo-strip" role="list" aria-label={c.demoStrip[lang]}>
            {demoShots.map((d) => (
              <figure className="demo-shot" role="listitem" key={d.name}>
                <img
                  src={SHOTS_BASE + d.name + '.webp'}
                  width={d.w}
                  height={d.h}
                  data-shot={d.name}
                  alt={`${d.label[lang]} · ${d.name} demo`}
                  decoding="async"
                />
                <figcaption>{d.label[lang]}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.matrix} text={c.matrix[lang]} />
          <div className="matrix" role="table" aria-label={c.matrix[lang]}>
            <div className="matrix-head" role="row">
              <span role="columnheader">{c.matrixHead.goal[lang]}</span>
              <span role="columnheader">{c.matrixHead.pick[lang]}</span>
              <span role="columnheader">{c.matrixHead.template[lang]}</span>
            </div>
            {matrix.map((m, i) => (
              <div className="matrix-row" role="row" key={m.template} style={{ '--i': i } as CSSProperties}>
                <span className="matrix-goal" role="cell">
                  <span className="matrix-icon"><Icon name={m.icon} size={16} /></span>
                  {m.goal[lang]}
                </span>
                <span className="matrix-pick" role="cell">{m.pick[lang]}</span>
                <code className="matrix-tpl" role="cell">{m.template}</code>
              </div>
            ))}
          </div>
        </section>

        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.flow} text={c.flow[lang]} />
          <ol className="flow">
            {flow.map((step, i) => (
              <li className="flow-step" key={step.n} style={{ '--i': i } as CSSProperties}>
                <span className="flow-n" aria-hidden="true">{step.n}</span>
                <span className="flow-icon"><Icon name={step.icon} size={18} /></span>
                <span className="flow-title">{step.title[lang]}</span>
                <code className="flow-cmd" data-copy>{step.cmd}</code>
              </li>
            ))}
          </ol>
        </section>

        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.commands} text={c.commands[lang]} />
          <div className="cmd-grid">
            {commands.map((cmd, i) => (
              <article className="cmd-card" key={cmd.code} style={{ '--i': i } as CSSProperties}>
                <div className="cmd-head">
                  <span className="cmd-icon"><Icon name={cmd.icon} size={18} /></span>
                  <h3>{cmd.title[lang]}</h3>
                </div>
                <div className="cmd-code">
                  <code data-copy>{cmd.code}</code>
                  <CopyButton code={cmd.code} lang={lang} label={c.copy[lang]} />
                </div>
                <p className="cmd-note">{cmd.note[lang]}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="block block-split" data-reveal>
          <div>
            <SectionTitle icon={SECTION_ICONS.rules} text={c.rules[lang]} />
            <ul className="rule-list">
              {rules.map((r) => (
                <li key={r.text.en}>
                  <span className="rule-icon"><Icon name={r.icon} size={16} /></span>
                  <span>{r.text[lang]}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <SectionTitle icon={SECTION_ICONS.scripts} text={c.scripts[lang]} />
            <ul className="script-list">
              {scripts.map((s) => (
                <li key={s.name}>
                  <span className="script-icon"><Icon name={s.icon} size={15} /></span>
                  <code>{s.name}</code>
                  <span>{s.what[lang]}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="block" data-reveal>
          <SectionTitle icon={SECTION_ICONS.regress} text={c.regress[lang]} />
          <pre className="output">{c.regressOutput.join('\n')}</pre>
        </section>

        <section className="facts" aria-label="Facts" data-reveal>
          {facts.map((f) => (
            <div className="fact" key={f.v}>
              <Icon name={f.icon} size={17} />
              <span className="fact-k">{f.k[lang]}</span>
              <span className="fact-v">{f.v}</span>
            </div>
          ))}
        </section>
      </main>

      <footer className="site-footer" data-reveal>
        <div>
          <a href={REPO} rel="noreferrer" target="_blank">GitHub</a>
          <a href={`${REPO}/blob/main/README.zh-CN.md`} rel="noreferrer" target="_blank">README · 中文</a>
          <a href={`${REPO}/blob/main/README.md`} rel="noreferrer" target="_blank">README · English</a>
        </div>
        <p>{c.footerNote[lang]}</p>
        <p className="tiny">{WEBSITE}</p>
      </footer>
    </div>
  )
}
