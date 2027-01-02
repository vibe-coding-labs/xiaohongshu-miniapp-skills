# Xiaohongshu MiniTool Skills

**English** · [简体中文](README.zh-CN.md)

<!-- copy-install-prompt -->
## 👇 Copy this into your Claude — it installs itself

The most important thing in this repo. Select everything inside the box, paste it into a Claude Code (or any agent
with a shell) chat, and send. The agent installs the skill itself, verifies it, and tells you what it found — you
don't type a single command.

```text
Install the Xiaohongshu MiniTool Skill from https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills, then tell me what is in it.

Steps (do them in order, and stop instead of guessing):
1. Confirm you can run shell commands and that `node --version` already prints v18 or higher. If either is false, stop and tell me.
2. From the project where you are working, run:
   mkdir -p .claude/skills
   git clone --depth 1 https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git /tmp/xhs-minitool-skills
   cp -R /tmp/xhs-minitool-skills/skills/xiaohongshu-minitool .claude/skills/
   If your own agent uses a different skills directory, copy the same folder there instead of `.claude/skills/`.
3. Verify the install from the clone:
   cd /tmp/xhs-minitool-skills && node skills/xiaohongshu-minitool/scripts/regress.mjs --fast
   It must end with "全部 15 项通过". If it does not, stop and show me the last 30 lines.
   If it hangs or Chrome crashes, run it once more with `MINITOOL_CHROME=none` in front (skips the browser-only check) and say that you did.
4. Read `.claude/skills/xiaohongshu-minitool/SKILL.md` and follow its "load by task" table for what I ask next.
5. Do not npm install, do not run scripts from languages other than Node, and make no network requests beyond the two git clone/mkdir/cp steps above. Never touch files outside the project's skills directory and `/tmp/xhs-minitool-skills`.
6. Reply with: the install path you used, the regress result, the three-part version guard in one sentence, and the exact command that turns a one-sentence idea into a project (`new-demo.mjs --match`).
```

Verified by hand on 2026-12-30 with Claude Code from a clean clone; the same prompt works in any agent that can run shell commands.

<p align="center">
  <a href="https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/"><img alt="Website" src="https://img.shields.io/badge/website-live-ff2e4d"></a>
  <img alt="Node" src="https://img.shields.io/badge/node-%E2%89%A518-informational">
  <img alt="Runtime" src="https://img.shields.io/badge/sandbox-Chrome%2061%20%2F%20ES2017-informational">
  <img alt="ZIP" src="https://img.shields.io/badge/ZIP-%E2%89%A410%20MiB-informational">
  <img alt="Offline" src="https://img.shields.io/badge/offline-no%20network%20at%20runtime-success">
  <img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue">
</p>

**The development scaffolding for Xiaohongshu MiniTool that lets an AI (or you) get it right the first time.**

A MiniTool (RedNote MiniTool) is an offline H5 app (HTML/CSS/JS) that runs inside a restricted sandbox WebView of the
Xiaohongshu app. It is **not** a WeChat Mini Program: you ship a ZIP whose root holds exactly one `index.html`, there is
**no networking** at runtime (`fetch` / XHR / WebSocket / SSE are blocked), no inline `<script>` or inline event handlers,
no `eval` / `new Function` / WebAssembly, no external CDN or fonts, and Android devices must be compatible with
**Chrome / WebView 61 (ES2017)**. Platform capabilities come from `window.xhs` behind client-version gates.

That constraint set is exactly where agents and humans usually fail. This repo tells you what will be rejected **before**
you write the code, and turns one sentence into a working tool:

- **One sentence → a working tool.** `new-demo.mjs --match "<your idea>"` picks one of **seven recipes** (counter, poll,
  lucky draw, countdown, scoreboard, check-in, todo) and renders a whole lint-clean, packable project.
- **Nine ready-to-run scaffolds** (zero-build, Vite, Vue, React, WebGL, Three.js) plus **eleven runnable demos**.
- **The entire official doc site offline** (57 docs + four agent entry files), condensed cheat sheets and task-based
  workflows for greenfield / rewrite / API / packaging.
- **Six copy-in, zero-dependency libraries** (QR, charts, tween, date, text layout, storage).
- **A platform-API mock + preview server + gallery, a headless-browser visual check, and static check / packaging /
  regression scripts** that need nothing but Node ≥ 18.

It serves two audiences: **agents** read `SKILL.md` (task-based loading table),
turn a sentence into a project with `new-demo.mjs`, and run the scripts; **humans** browse the gallery, preview at
[`http://127.0.0.1:8787`](http://127.0.0.1:8787), and copy commands verbatim. Live overview (zh + en):
**https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/** — language follows the browser, header toggle, `?lang=zh|en`.

## Table of contents

- [Copy this into your Claude (one-click install prompt)](#-copy-this-into-your-claude--it-installs-itself)
- [Install](#install)
- [One sentence → a working tool](#one-sentence--a-working-tool)
- [Quick start](#quick-start)
- [What's inside](#whats-inside)
- [Scaffolds](#scaffolds)
- [Scripts](#scripts)
- [Relationship to official assets](#relationship-to-official-assets)
- [Maintenance](#maintenance)
- [License](#license)

## Install

As a project-local Skill in Claude Code:

```sh
mkdir -p .claude/skills
git clone https://github.com/vibe-coding-labs/xiaohongshu-miniapp-skills.git /tmp/xhs-minitool-skills
cp -R /tmp/xhs-minitool-skills/skills/xiaohongshu-minitool .claude/skills/
```

Or copy `skills/xiaohongshu-minitool/` into whatever directory your agent uses for skills. `SKILL.md` is the entry
point; `docs/official/` and `references/` are bundled references; `scripts/` and `templates/` are directly runnable.

Via the Vercel Skills CLI (GitHub source supported):

```sh
npx skills add 'vibe-coding-labs/xiaohongshu-miniapp-skills#main' --skill xiaohongshu-minitool --agent claude
```

Requirements: **Node ≥ 18**. Scripts use Node built-ins only, no `npm install` needed — except the `vite-*` /
`vue-*` / `react-*` / `three-scene` templates, which build with Vite.

## One sentence → a working tool

Tell the agent what you want (or run the commands yourself). The five steps below are also documented in
`SKILL.md` and `references/workflow-from-scratch.md §3.5`.

```sh
# 1. See the seven recipes: name / use / platform capabilities / keywords
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --list

# 2. Match one sentence to the closest recipe (+ the generate command)
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --match "make me a poll"

# 3. Generate a complete project (lint-clean + ZIP ≤ 2 MiB, automatically)
node skills/xiaohongshu-minitool/scripts/new-demo.mjs --scene poll --dir ./my-poll

# 4. Preview against the platform mock (normal / low version / capability missing)
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poll

# 5. Static check + package
node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --fix --dir ./my-poll
node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poll --out ./my-poll.zip
```

| Step | What you do | Where |
| --- | --- | --- |
| 1 Pick a recipe | match the sentence to the closest recipe, read its required capabilities | `new-demo.mjs --match` / `--list` |
| 2 Generate | render `index.html` + `platform.js` + the recipe's libraries + `app.js` | `new-demo.mjs --scene` |
| 3 Customize | change only copy, colors and business fields; keep the version guard intact | generated `body.html` / `style.css` / `app.js` |
| 4 Preview | run it against the mock: normal, old client version, capability missing | `dev-server.mjs --client-version 9.42.0` / `unknown` |
| 5 Check & pack | zero lint errors, then package and pass the ZIP gates | `lint-h5.mjs --fix` → `pack.mjs` |

The recipe sources live in `templates/recipes/<id>/` (`meta.json` + `body.html` + `style.css` + `app.js`). The generator
keeps the **three-part version guard** (`window.xhs.miniTool` → client version ≥ threshold → method exists) and degrades
gracefully instead of falling back to browser storage. When the sentence matches nothing, pick the closest recipe and
edit it — do not start from an empty directory.

## Quick start

```sh
# Gallery: one page listing every template and demo, each clickable for a live preview
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --gallery

# Scaffold from any of the 9 templates or 11 demos
node skills/xiaohongshu-minitool/scripts/new-project.mjs --list
node skills/xiaohongshu-minitool/scripts/new-project.mjs --template canvas-poster --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/new-project.mjs --template demos/pomodoro --dir ./my-timer

# Local preview (platform mock: client version, window/capsule, failure injection, call log panel)
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster --client-version 9.42.0
node skills/xiaohongshu-minitool/scripts/dev-server.mjs --dir ./my-poster --fail share --fail-code share=10001

# Static check + package
node skills/xiaohongshu-minitool/scripts/lint-h5.mjs --dir ./my-poster
node skills/xiaohongshu-minitool/scripts/pack.mjs --dir ./my-poster --out ./tool.zip
```

The preview server binds **127.0.0.1 only**; mock injection never lands in the ZIP.

One command for every self-check (generation, lint, fix, pack, mock, template smoke, links, browser):

```sh
node skills/xiaohongshu-minitool/scripts/regress.mjs          # includes official-doc drift check (needs network)
node skills/xiaohongshu-minitool/scripts/regress.mjs --fast   # offline: skips the drift check
```

## What's inside

```text
skills/xiaohongshu-minitool/
├── SKILL.md                     # Agent entry: task router, hard rules, load-on-demand chart, the 5-step one-liner flow
├── references/
│   ├── platform-basics.md       # Cheat sheet: baseline, banned list, client-version gates, ZIP limits
│   ├── docs-index.md            # 57 official docs -> which one to read (by task / notice / section)
│   ├── workflow-from-scratch.md # Greenfield: layout, entry, scripts, preview, packaging, acceptance (+ §3.5 recipes)
│   ├── workflow-rewrite.md      # Rewrite H5 / mini program: capability replacement, checklist
│   ├── api-cookbook.md          # window.xhs: three-level guard, per-family notes, error handling
│   ├── zip-acceptance.md        # ZIP layout, gates, check commands, hand-off template
│   ├── constraints.md           # Static constraints (error/warning) and compatibility reminders
│   ├── doc-sync.md              # Snapshot freshness policy and re-sync
│   ├── further-reading.md       # 24 external links cited by the official docs, grouped by topic
│   ├── tech-stack.md            # Scenario -> stack matrix (zero-build / Vite / Vue / React / WebGL / Three)
│   └── library-catalog.md       # All templates / demos / libraries with sizes, budgets and "which one" table
├── docs/
│   ├── official/                # Full text of 57 official Markdown docs (section numbers kept)
│   ├── llms.txt / skill.md / install.md / topics.json   # All four official agent entry files
│   ├── manifest.json            # slug/title/summary/topics/revision per doc + entries etags
│   └── docs-assets/             # Images referenced by official docs
├── templates/
│   ├── recipes/                 # 7 one-line recipes: counter / poll / lucky-draw / countdown / scoreboard / checkin / todo
│   ├── starter/                 # Minimal skeleton: version guard, safe area, album save, graceful degrade
│   ├── canvas-poster/           # Canvas render -> save to album / post note
│   ├── todo-storage/            # Platform Storage persisted list
│   ├── api-playground/          # Capability lab with per-API version gate and fallback
│   ├── webgl-lite/              # Hand-written WebGL1 scene (PixiJS replacement, ~6 KiB ZIP)
│   ├── vite-starter/            # Vite 6 zero-framework: ES2017 / Chrome 61 classic IIFE + entry copy
│   ├── vue-starter/             # Vue 3 + Vite 6 (runtime-only), ZIP ~29 KiB
│   ├── react-starter/           # React 18 + Vite 6, ZIP ~48 KiB
│   ├── three-scene/             # Three.js r160 (last WebGL1 release), ZIP ~113 KiB
│   ├── demos/                   # 11 demos: lucky-wheel / qr-card / spend-track / pomodoro + the 7 recipes above
│   ├── manifest.json            # Single source of truth for templates / demos / libraries
│   └── _shared/platform.js      # Shared capability guard (window.XhsPlatform)
├── libraries/                   # 6 copy-in zero-dependency libraries, 51.8 KiB together
│   ├── anim-lite/               # Tween + easing (replaces GSAP / anime.js)
│   ├── chart-mini/              # Canvas bar / line / donut charts (replaces ECharts / Chart.js)
│   ├── date-lite/               # Date formatting, relative time, wall-clock countdown (replaces dayjs)
│   ├── layout-lite/             # CJK-aware text layout, fit-to-box, safe area
│   ├── qr-lite/                 # Offline QR encoder v1-40 L/M/Q/H (replaces qrcode)
│   └── storage-lite/            # Platform Storage wrapper: guard + QUOTA/UNSUPPORTED + session fallback
└── scripts/
    ├── new-demo.mjs             # One-line recipes: --list / --match / --scene / --asset; auto lint + pack
    ├── new-project.mjs          # Generate a project from any template
    ├── lint-h5.mjs              # Static constraint linter (inline scripts, external URLs, eval, WASM, ...); --fix
    ├── pack.mjs                 # Build ZIP + structure/size/integrity checks (no system zip needed)
    ├── dev-server.mjs           # Preview + window.xhs mock (127.0.0.1 only; --gallery; /__calls.json)
    ├── lib/dev-mock.js          # Mock implementation following official API semantics
    ├── check-docs.mjs           # Compare revisions / --sync re-download the whole site
    ├── visual-check.mjs         # Headless-Chrome check: every template/demo, zero console errors, --shots
    ├── linkcheck.mjs            # Markdown relative link checker
    ├── test-mock.mjs            # Mock self-test: version gates / validation / failure injection / new beta APIs / AI codes / call log
    ├── test-templates.mjs       # Template + demo smoke test (each entry runs against a DOM stub)
    ├── test-new-demo.mjs        # Recipe generation chain (incl. platform-API success / degrade smoke)
    ├── test-fix.mjs             # lint-h5 --fix self-test
    └── regress.mjs              # Full regression, 15 checks (lint + pack + libraries + mock + recipes + fix + links + browser)
```

## Scaffolds

**Nine templates** (all registered in `templates/manifest.json`, the single source of truth):

| Template | Dependency | ZIP | Scenario |
| --- | --- | --- | --- |
| `starter` | none | 3.2 KiB | Minimal skeleton: safe area, version guard, album save |
| `canvas-poster` | none | 7.4 KiB | Canvas poster -> save to album / post note |
| `todo-storage` | none | 6.8 KiB | Platform Storage list (empty-string semantics, no browser-storage fallback) |
| `api-playground` | none | 8.1 KiB | Capability lab: window / Storage / album / share / post note / location / vibrate / AI |
| `webgl-lite` | none | 6.0 KiB | Hand-written WebGL1: vertex buffers + shaders, zero third-party engine |
| `vite-starter` | vite ^6 | 2.3 KiB | Modern toolchain: ES2017 / Chrome 61 IIFE, entry copy |
| `vue-starter` | vue ^3.5 + vite ^6 | 29.2 KiB | Vue 3 runtime-only, component-heavy apps |
| `react-starter` | react ^18.3 + vite ^6 | 47.9 KiB | React 18 (production `NODE_ENV` pinned) |
| `three-scene` | three ^0.160 + vite ^6 | 113.1 KiB | Three.js r160, named imports only for tree-shaking |

`references/tech-stack.md` gives the "which stack for which job" matrix (zero-build / Vite, React / Vue, Pixi / Three,
Worker, asset strategy). The **11 demos** (`templates/demos/`) are `lucky-wheel`, `qr-card`, `spend-track`, `pomodoro`
plus the 7 recipe demos above; all are runnable and clickable in the gallery.

## Scripts

All scripts live in `skills/xiaohongshu-minitool/scripts/` and use Node built-ins only.

```sh
# One-line recipes (the fastest path from a sentence to a ZIP)
node scripts/new-demo.mjs --list                     # 7 recipes with name / use / capabilities / keywords
node scripts/new-demo.mjs --match "make me a poll"    # sentence -> closest recipe + generate command
node scripts/new-demo.mjs --scene poll --dir ./my-poll  # full project, auto lint + pack

# Local preview / mock (binds 127.0.0.1 only; injection never lands in the ZIP)
node scripts/dev-server.mjs --dir ./dist
node scripts/dev-server.mjs --gallery            # gallery of all 9 templates + 11 demos
node scripts/dev-server.mjs --selftest           # preview server self-test (29 assertions, incl. gallery, /__calls.json, --log-json)
node scripts/dev-server.mjs --dir ./dist --fail AI --ai-mode AI_QUOTA_EXCEEDED   # AI error codes: NOT_ALLOWED / CONTENT_BLOCKED / QUOTA_EXCEEDED
node scripts/dev-server.mjs --dir ./dist --log-json ./calls.json                # call log to disk; inspect via /__calls.json

# Static check (with auto-fix) + package
node scripts/lint-h5.mjs --dir ./dist
node scripts/lint-h5.mjs --fix --dir ./dist       # fix inline scripts / events / external URLs / storage; eval & WASM still error
node scripts/pack.mjs --dir ./dist --out ./tool.zip
node scripts/pack.mjs --check-only ./tool.zip

# Doc freshness: compare the 57 revisions; --sync re-downloads and rewrites the manifest
node scripts/check-docs.mjs
node scripts/check-docs.mjs --sync --prune

# Headless browser check (0 console errors required; --shots writes .visual-shots/, gitignored)
node scripts/visual-check.mjs
node scripts/visual-check.mjs --shots

# Self-tests
node scripts/test-mock.mjs                      # mock behavior, 130 assertions (version gates / chooseMedia / friend rank / invite / image processing / AI error codes / call log export)
node scripts/test-templates.mjs                 # template + demo smoke, 325 assertions
node scripts/test-new-demo.mjs                  # recipe generation chain, 379 assertions
node scripts/test-fix.mjs                       # lint --fix auto-repair, 75 assertions

# Full regression + doc links
node scripts/regress.mjs
node scripts/linkcheck.mjs ../..
```

`regress.mjs --fast` runs **15 checks** offline (lint / pack / libraries / mock / recipes / fix / links / browser) and
takes about a minute; without `--fast` it also checks official-doc drift (needs network).

## Relationship to official assets

- **Version**: see `metadata.version` in `skills/xiaohongshu-minitool/SKILL.md` (currently 0.3.0); changes in `CHANGELOG.md`.
- **Official doc site** `https://miniapp-sandbox.xiaohongshu.com/minitool/guide/`: `docs/official/` is a snapshot
  refreshed 2026-12-26, catalog revision `fb90fca2…` (see `docs/manifest.json`). Snapshots age; run `check-docs.mjs` before delivery.
- **Official Skill repo** `red-minitool/minitool-public-skill` (`minitool-cli`, `minitool-h5-builder`,
  `minitool-official-publish-bar`): tracks the official releases and depends on MiniTool CLI. Both can coexist;
  when the upload page passphrase pins an official Skill version, that wins; this repo is the offline fallback and local checker.
- **MiniTool CLI** `@skillbuilder/minitool-cli`: with network you can use `redminitool docs topics/get`
  and `redminitool upload --dry-run` instead of the scripts here.

## Maintenance

- Update docs: `node scripts/check-docs.mjs --sync` (keeps the grouping info in `manifest.json`).
- After changing skill content: bump `metadata.version` in `SKILL.md`, then validate the format:
  `python -m pip install skills-ref==0.1.1 && skills-ref validate skills/xiaohongshu-minitool`.
- CI: `.github/workflows/ci.yml` runs format validation, `regress.mjs --fast` and the website checks on push / PR
  (template lint / pack, libraries, mock, template smoke, recipe generation, lint auto-fix, headless browser check when
  Chrome exists, links), and warns when official docs moved.
- Website: `website/` (TypeScript + React + Vite) is deployed to GitHub Pages by `.github/workflows/pages.yml`.

### Website checks

The site is a single-page overview: a hero with real template screenshots and a measured-number matrix, a gallery of 20
real webp screenshots (9 scaffolds + 11 demos), a toolchain hard-constraint board pairing rejected vs accepted code for
each lint rule, a scenario → stack → template matrix, a six-step Agent workflow, and command cards with one-click copy.
Screenshots are rendered from the real templates by `make-shots.mjs`; everything else is inline SVG, zero third-party
libraries, zero external requests (only the GitHub star API is called live).

```sh
cd website && npm ci && npm run build    # tsc -b + vite build -> dist/

# from the repository root:
node website/scripts/check-site.mjs      # 798 assertions, offline: language default, star cache, icons,
                                         # gallery/demo screenshots (file headers vs declared size), positioning
                                         # copy, pain-board code snippets re-run through lint-h5.mjs, copy-paste
                                         # recipes (scripts and
                                         # recipe ids must exist on disk), agent workflow steps vs SKILL.md loading table,
                                         # motion gating, copy branches, dist output, CI/README sync
node website/scripts/browser-check.mjs --require   # headless Chrome: 32 cases total: 6 language, 4 star,
                                         # new sections, positioning sections, 8 copy-paste recipes with per-card copy
                                         # feedback, 6-step agent workflow, entrance motion, 375px overflow,
                                         # reduced motion, no-IntersectionObserver fallback,
                                         # copy success + copy fallback
```

Both commands run in CI (`Website self-check` / `Website browser acceptance`) and in the goal validate step.
Entrance animations only apply under `html.js-motion`, so a failed script or `prefers-reduced-motion: reduce` leaves
the page fully visible and static.

## License

Code and curated content in this repository are released under Apache-2.0 (see `LICENSE`).
`docs/official/` is Xiaohongshu official documentation; copyright belongs to Xiaohongshu.
It is bundled only as an offline development reference; always defer to the official site.
