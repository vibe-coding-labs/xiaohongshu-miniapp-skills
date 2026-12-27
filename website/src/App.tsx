import { useEffect, useMemo, useState } from 'react'
import {
  captions,
  DOCS,
  features,
  hero,
  REPO,
  rules,
  scaffolds,
  scripts,
  stats,
  WEBSITE,
  type Lang
} from './content'
import { detectLang, LANG_KEY, navLanguages, safeGet, safeSet, TITLES } from './lang.js'
import { formatStars, getStars, readStarCache } from './stars.js'

const REPO_SLUG = REPO.replace(/^https:\/\/github\.com\//, '')

function readInitialLang(): Lang {
  return detectLang({
    search: window.location.search,
    stored: safeGet(window.localStorage, LANG_KEY),
    languages: navLanguages(window.navigator)
  }).lang
}

function Icon({ name }: { name: string }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true
  }
  switch (name) {
    case 'shield':
      return <svg {...common}><path d="M12 3l7 3v6c0 4.2-2.8 7.6-7 9-4.2-1.4-7-4.8-7-9V6z" /><path d="M9 12l2 2 4-4" /></svg>
    case 'package':
      return <svg {...common}><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5" /><path d="M12 12v9" /></svg>
    case 'terminal':
      return <svg {...common}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 9l3 3-3 3M13 15h4" /></svg>
    case 'check':
      return <svg {...common}><path d="M4 12l5 5L20 6" /></svg>
    case 'compass':
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M15 9l-2 4-4 2 2-4z" /></svg>
    case 'refresh':
      return <svg {...common}><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v5h-5" /></svg>
    default:
      return <svg {...common}><circle cx="12" cy="12" r="9" /></svg>
  }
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

export default function App() {
  const [lang, setLang] = useState<Lang>(readInitialLang)

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    document.title = TITLES[lang]
    safeSet(window.localStorage, LANG_KEY, lang)
  }, [lang])

  const t = useMemo(() => hero[lang], [lang])
  const c = captions

  return (
    <div className="page">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Top">
          <span className="brand-mark">小</span>
          <span className="brand-name">MiniTool Skills</span>
        </a>
        <nav className="site-nav" aria-label="Primary">
          <a href={DOCS} rel="noreferrer" target="_blank">{lang === 'zh' ? '官方文档' : 'Official docs'}</a>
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
          <button
            type="button"
            className="lang-switch"
            onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}
            aria-label={lang === 'en' ? '切换到简体中文' : 'Switch to English'}
          >
            {lang === 'en' ? '简体中文' : 'English'}
          </button>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <p className="kicker">{t.kicker}</p>
            <h1>{t.title}</h1>
            <p className="lede">{t.sub}</p>
            <div className="hero-actions">
              <a className="btn btn-primary" href={REPO} rel="noreferrer" target="_blank">{t.startLabel}</a>
              <a className="btn btn-ghost" href={DOCS} rel="noreferrer" target="_blank">{t.viewLabel}</a>
            </div>
          </div>
          <div className="terminal" aria-label="Quick start commands">
            <div className="terminal-bar">
              <span className="dot" /><span className="dot" /><span className="dot" />
              <span className="terminal-title">bash</span>
            </div>
            <pre>
              {t.terminal.map((line) => (
                <code key={line} className={line.startsWith('#') ? 'comment' : ''}>{line}{'\n'}</code>
              ))}
            </pre>
          </div>
        </section>

        <section className="stats" aria-label="Highlights">
          {stats.map((s) => (
            <div className="stat" key={s.value}>
              <span className="stat-value">{s.value}</span>
              <span className="stat-label">{s.label[lang]}</span>
            </div>
          ))}
        </section>

        <section className="block">
          <h2>{c.features[lang]}</h2>
          <div className="feature-grid">
            {features.map((f) => (
              <article className="feature" key={f.icon}>
                <span className="feature-icon"><Icon name={f.icon} /></span>
                <h3>{f.title[lang]}</h3>
                <p>{f.body[lang]}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="block">
          <h2>{c.scaffolds[lang]}</h2>
          <table className="scaffold-table">
            <thead>
              <tr>
                <th>{lang === 'zh' ? '模板' : 'Template'}</th>
                <th>{lang === 'zh' ? '依赖' : 'Dependency'}</th>
                <th>{lang === 'zh' ? '场景' : 'Scenario'}</th>
              </tr>
            </thead>
            <tbody>
              {scaffolds.map((s) => (
                <tr key={s.name}>
                  <td><code>{s.name}</code><span className="pill">{s.tag[lang]}</span></td>
                  <td>{s.dep}</td>
                  <td>{s.use[lang]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="block block-split">
          <div>
            <h2>{c.rules[lang]}</h2>
            <ul className="rule-list">
              {rules.map((r) => (
                <li key={r.text.en}>{r.text[lang]}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2>{c.scripts[lang]}</h2>
            <ul className="script-list">
              {scripts.map((s) => (
                <li key={s.name}>
                  <code>{s.name}</code>
                  <span>{s.what[lang]}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="block">
          <h2>{c.regress[lang]}</h2>
          <pre className="output">{c.regressOutput.join('\n')}</pre>
        </section>
      </main>

      <footer className="site-footer">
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
