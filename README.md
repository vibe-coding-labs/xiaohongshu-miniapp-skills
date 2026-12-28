# Xiaohongshu MiniTool Skills

**English** · [简体中文](README.zh-CN.md)

Website: https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/  (language follows the browser: 简体中文 for `zh` locales, English otherwise; header toggle, `?lang=zh|en`)

**The development scaffolding for Xiaohongshu MiniTool (RedNote MiniTool) that lets an AI get it right the first time.** A MiniTool is an offline H5 app (HTML/CSS/JS) that runs inside a restricted sandbox WebView of the Xiaohongshu app — no networking, no inline scripts, Chrome 61 baseline, and a ZIP whose root must hold exactly one `index.html`. That constraint set is where agents usually fail, so this repo is built to tell them what will be rejected before they write the code:
an **offline snapshot of the entire official doc site** plus condensed cheat sheets, workflows for greenfield / rewrite / API / packaging, **nine ready-to-run scaffolds** (zero-build, Vite, Vue, React,
WebGL, Three.js), **eleven runnable demos**, **seven one-line recipes** (counter, poll, lucky draw, countdown,
scoreboard, check-in, todo — a single sentence in, a lint-clean packable project out, via `new-demo.mjs --match/--scene`),
**six copy-in libraries** (QR, charts, tween, date, text layout, storage),
a **platform API mock + preview server + gallery**, a **headless-browser visual check**, and **static check /
packaging / regression scripts** that need nothing but Node.

It serves two audiences: **agents** read `SKILL.md` (task-based loading table), turn one sentence into a project with `new-demo.mjs`, and run the scripts; **humans** browse the gallery, preview at `http://127.0.0.1:8787`, and copy commands verbatim.

## What MiniTool is

MiniTool is **not** a WeChat Mini Program: no WXML, no custom components, no `wx.*` APIs.
You ship a ZIP whose root contains exactly one `index.html`; the container boots from it.
The runtime is an offline sandbox: **no networking** (`fetch`/`XHR`/WebSocket/SSE are blocked),
no inline `<script>`, no inline event handlers, no `eval`/`new Function`/WebAssembly,
no iframes, no external CDN or fonts. Android devices must be compatible with **Chrome / WebView 61**
(ES2017). Platform capabilities are exposed through `window.xhs` (`miniTool`) behind client-version gates.

## Install

As a project-local Skill in Claude Code:

```sh
mkdir -p .claude/skills
git clone https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git /tmp/xhs-minitool-skills
cp -R /tmp/xhs-minitool-skills/skills/xiaohongshu-minitool .claude/skills/
```

Or copy `skills/xiaohongshu-minitool/` into whatever directory your agent uses for skills.
`SKILL.md` is the entry point; `docs/official/` and `references/` are bundled references;
`scripts/` and `templates/` are directly runnable.

Via the Vercel Skills CLI (GitHub source supported):

```sh
npx skills add 'vibe-coding-labs/xiaohongshu-miniapp-skills#main' --skill xiaohongshu-minitool --agent claude
```

## What's inside

```text
skills/xiaohongshu-minitool/
├── SKILL.md                     # Agent entry: task router, hard rules, load-on-demand chart
├── references/
│   ├── platform-basics.md       # Cheat sheet: baseline, banned list, client-version gates, ZIP limits
│   ├── docs-index.md            # 52 official docs -> which one to read (by task / notice / section)
│   ├── workflow-from-scratch.md # Greenfield: layout, entry, scripts, preview, packaging, acceptance
│   ├── workflow-rewrite.md      # Rewrite H5 / mini program: capability replacement, checklist
│   ├── api-cookbook.md          # window.xhs: three-level guard, per-family notes, error handling
│   ├── zip-acceptance.md        # ZIP layout, gates, check commands, hand-off template
│   ├── constraints.md           # Static constraints (error/warning) and compatibility reminders
│   ├── doc-sync.md              # Snapshot freshness policy and re-sync
│   ├── further-reading.md       # 23 external links cited by the official docs, grouped by topic
│   ├── tech-stack.md            # Scenario -> stack matrix (zero-build / Vite / Vue / React / WebGL / Three)
│   └── library-catalog.md       # All templates / demos / libraries with sizes, budgets and "which one" table
├── docs/
│   ├── official/                # Full text of 52 official Markdown docs (section numbers kept)
│   ├── llms.txt / skill.md / install.md / topics.json   # All four official agent entry files
│   ├── manifest.json            # slug/title/summary/topics/revision per doc + entries etags
│   └── docs-assets/             # Images referenced by official docs
├── templates/                   # Copy-and-go scaffolds
│   ├── starter/                 # Minimal skeleton: version guard, safe area, album save, graceful degrade
│   ├── canvas-poster/           # Canvas render -> save to album / post note
│   ├── todo-storage/            # Platform Storage persisted list
│   ├── api-playground/          # Capability lab with per-API version gate and fallback
│   ├── webgl-lite/              # Hand-written WebGL1 scene (PixiJS replacement, ~6 KiB ZIP)
│   ├── vite-starter/            # Vite 6 zero-framework: ES2017 / Chrome 61 classic IIFE + entry copy
│   ├── vue-starter/             # Vue 3 + Vite 6 (runtime-only), ZIP ~29 KiB
│   ├── react-starter/           # React 18 + Vite 6, ZIP ~48 KiB
│   ├── three-scene/             # Three.js r160 (last WebGL1 release), ZIP ~113 KiB
│   ├── demos/                   # lucky-wheel / qr-card / spend-track / pomodoro
│   ├── manifest.json            # Single source of truth for templates / demos / libraries
│   └── _shared/platform.js      # Shared capability guard (window.XhsPlatform)
├── libraries/                   # Copy-in zero-dependency libraries (see library-catalog.md)
│   ├── qr-lite/  chart-mini/    # QR encoder (L/M/Q/H, v1-40) / canvas charts
│   ├── anim-lite/  date-lite/   # Tween + easing / date formatting + countdown
│   └── layout-lite/ storage-lite/  # CJK-aware text layout / platform Storage wrapper
└── scripts/
    ├── check-docs.mjs           # Compare revisions / --sync re-download the whole site
    ├── lint-h5.mjs              # Static constraint linter (inline scripts, external URLs, eval, WASM, ...)
    ├── pack.mjs                 # Build ZIP + structure/size/integrity checks (no system zip needed)
    ├── dev-server.mjs           # Local preview + window.xhs mock (binds 127.0.0.1 only; --gallery lists all templates)
    ├── lib/dev-mock.js          # Mock implementation following official API semantics
    ├── new-project.mjs          # Generate a project from any template
    ├── test-mock.mjs            # Mock self-test (version gates / validation / failure injection / AI error codes / call log export)
    ├── test-templates.mjs       # Template smoke test (each template runs against a DOM stub)
    ├── linkcheck.mjs            # Markdown relative link checker
    ├── visual-check.mjs         # Headless-Chrome check: every template/demo, zero console errors, --shots
    └── regress.mjs              # Full regression, 13 checks (lint + pack + libraries + mock + templates + links + browser)
```

## Quick start

```sh
# One-liner: render a whole mini tool from a scene
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --list
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --match "make me a poll"
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --scene poll --dir ./my-poll

# List / scaffold from any of the 9 templates or 11 demos
node skills/xiaohongshu-minitool/scripts/new-project.mjs --list
node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/new-project.mjs --template demos/pomodoro --dir ./my-timer

# Gallery: one page listing every template and demo, each clickable for a live preview
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --gallery

# Local preview (platform mock: client version, window/capsule, failure injection, call log panel)
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster --client-version 9.42.0
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster --fail share --fail-code share=10001

# Static check + package
node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poster --out ./tool.zip
```

All scripts use Node built-ins only (Node 18+), no `npm install` needed (the `vite-starter` template itself needs Vite).

One command for every self-check (generation, lint, pack, mock, template smoke, links):

```sh
node skills/xiaohongshu-minitool/scripts/regress.mjs          # includes official-doc drift check (needs network)
node skills/xiaohongshu-minitool/scripts/regress.mjs --fast   # offline: skips the drift check
```

## Scaffolds

| Template | Dependency | Scenario |
| --- | --- | --- |
| `starter` | none | Minimal skeleton: safe area, version guard, album save |
| `canvas-poster` | none | Canvas poster -> save to album / post note |
| `todo-storage` | none | Platform Storage list (empty-string semantics, no browser-storage fallback) |
| `api-playground` | none | Capability lab: window / Storage / album / share / post note / location / vibrate / AI |
| `vite-starter` | vite 6 | Modern toolchain: ES2017 / Chrome 61 IIFE, CSS down-leveling, entry copy |

`references/tech-stack.md` gives the "which stack for which job" matrix (zero-build / Vite / webpack,
React/Vue, Pixi/Three, Worker, asset strategy).

## Scripts

```sh
# Doc freshness: compare the 52 revisions; --sync re-downloads and rewrites the manifest
node scripts/check-docs.mjs
node scripts/check-docs.mjs --sync --prune

# Local preview / mock (binds 127.0.0.1 only; injection never lands in the ZIP)
node scripts/dev-server.mjs --dir ./dist
node scripts/dev-server.mjs --gallery           # gallery of all 9 templates + 11 demos
node scripts/dev-server.mjs --selftest          # preview server self-test (26 assertions, incl. gallery, /__calls.json, --log-json)
node scripts/dev-server.mjs --dir ./dist --fail AI --ai-mode AI_QUOTA_EXCEEDED   # AI error codes: NOT_ALLOWED / CONTENT_BLOCKED / QUOTA_EXCEEDED
node scripts/dev-server.mjs --dir ./dist --log-json ./calls.json                # call log to disk; inspect via /__calls.json

# Headless browser check (0 console errors required; --shots writes .visual-shots/, gitignored)
node scripts/visual-check.mjs
node scripts/visual-check.mjs --shots

# Self-tests
node scripts/test-mock.mjs                      # mock behavior, 75 assertions (AI error codes / empty choices / call log export)
node scripts/test-templates.mjs                 # template + demo smoke, 209 assertions

# Product checks and packaging
node scripts/lint-h5.mjs --dir ./dist
node scripts/pack.mjs --dir ./dist --out ./tool.zip
node scripts/pack.mjs --check-only ./tool.zip

# Full regression + doc links
node scripts/regress.mjs
node scripts/linkcheck.mjs ../..
```

## Relationship to official assets

- **Version**: see `metadata.version` in `skills/xiaohongshu-minitool/SKILL.md` (currently 0.2.0); changes in `CHANGELOG.md`.
- **Official doc site** `https://miniapp-sandbox.xiaohongshu.com/minitool/guide/`: `docs/official/` is a snapshot
  refreshed 2026-12-27, catalog revision `fb90fca2…` (see `docs/manifest.json`). Snapshots age; run `check-docs.mjs` before delivery.
- **Official Skill repo** `red-minitool/minitool-public-skill` (`minitool-cli`, `minitool-h5-builder`,
  `minitool-official-publish-bar`): tracks the official releases and depends on MiniTool CLI. Both can coexist;
  when the upload page passphrase pins an official Skill version, that wins; this repo is the offline fallback and local checker.
- **MiniTool CLI** `@skillbuilder/minitool-cli`: with network you can use `redminitool docs topics/get`
  and `redminitool upload --dry-run` instead of the scripts here.

## Maintenance

- Update docs: `node scripts/check-docs.mjs --sync` (keeps the grouping info in `manifest.json`).
- After changing skill content: bump `metadata.version` in `SKILL.md`, then validate the format:
  `python -m pip install skills-ref==0.1.1 && skills-ref validate skills/xiaohongshu-minitool`.
- CI: `.github/workflows/ci.yml` runs format validation and `regress.mjs --fast` on push / PR
  (template lint / pack, libraries, mock, template smoke, headless browser check when Chrome exists, links), and warns
  when official docs moved.
- Website: `website/` (TypeScript + React + Vite) is deployed to GitHub Pages by `.github/workflows/pages.yml`.

### Website checks

The site is a single-page overview: hero with a sandbox diagram, a template gallery (one hand-drawn SVG thumbnail per
scaffold), a scenario → stack → template matrix, a six-step Agent workflow, and command cards with one-click copy. All graphics
are inline SVG, zero third-party libraries, zero external requests (only the GitHub star API is called live).

```sh
cd website && npm ci && npm run build    # tsc -b + vite build -> dist/

# from the repository root:
node website/scripts/check-site.mjs      # 434 assertions, offline: language default, star cache,
                                         # icons/thumbnails, positioning copy, copy-paste recipes (scripts must
                                         # exist on disk), agent workflow steps vs SKILL.md loading table,
                                         # motion gating, copy branches, dist output, CI/README sync
node website/scripts/browser-check.mjs --require   # headless Chrome: 6 language cases, 4 star cases,
                                         # new sections, positioning sections, 7 copy-paste recipes with per-card copy
                                         # feedback, 6-step agent workflow, entrance motion, 375px overflow,
                                         # reduced motion, no-IntersectionObserver fallback,
                                         # copy success + copy fallback
```

Both commands run in CI (`Website self-check` / `Website browser acceptance`) and in the goal validate step.
Entrance animations only apply under `html.js-motion`, so a failed script or `prefers-reduced-motion: reduce`
leaves the page fully visible and static.

## License

Code and curated content in this repository are released under Apache-2.0 (see `LICENSE`).
`docs/official/` is Xiaohongshu official documentation; copyright belongs to Xiaohongshu.
It is bundled only as an offline development reference; always defer to the official site.
