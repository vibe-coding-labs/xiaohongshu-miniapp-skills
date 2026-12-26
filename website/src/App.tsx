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

const LANG_KEY = 'xhs-minitool-lang'

function readInitialLang(): Lang {
  const fromQuery = new URLSearchParams(window.location.search).get('lang')
  if (fromQuery === 'zh' || fromQuery === 'en') return fromQuery
  try {
    const saved = window.localStorage.getItem(LANG_KEY)
    if (saved === 'zh' || saved === 'en') return saved
  } catch {
    /* storage may be unavailable */
  }
  return 'en'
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

export default function App() {
  const [lang, setLang] = useState<Lang>(readInitialLang)

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    try {
      window.localStorage.setItem(LANG_KEY, lang)
    } catch {
      /* ignore */
    }
  }, [lang])

  const t = useMemo(() => hero[lang], [lang])
  const c = captions

  return (
    <div className="page">
      <header className="site-header">
        <a className="brand" href={REPO} aria-label="Repository">
          <span className="brand-mark">小</span>
          <span className="brand-name">MiniTool Skills</span>
        </a>
        <nav className="site-nav" aria-label="Primary">
          <a href={DOCS} rel="noreferrer" target="_blank">{lang === 'zh' ? '官方文档' : 'Official docs'}</a>
          <a href={REPO} rel="noreferrer" target="_blank">GitHub</a>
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

      <main>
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
