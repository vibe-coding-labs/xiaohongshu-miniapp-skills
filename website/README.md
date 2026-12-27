# Website

The project site for **Xiaohongshu MiniTool Skills**: TypeScript + React + Vite, deployed to GitHub Pages.

- Live: https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/
- Language: follows the browser. A Chinese browser (`zh`, `zh-CN`, `zh-Hans`, …) opens the site in 简体中文,
  every other locale opens it in English. A manual pick in the header wins and is remembered in
  `localStorage`; `?lang=zh` / `?lang=en` override both. The header's GitHub button shows the repo's live
  star count (GitHub REST API, 1-hour `localStorage` cache, last known value kept when the request fails).

## Develop

```sh
cd website
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # tsc -b && vite build -> dist/
npm run preview
```

## Checks

```sh
npm run check          # language + star logic (offline, node vm) + built dist/index.html
npm run check:browser  # headless Chrome: zh/en/fr environments, ?lang=, manual pick, star fallback
```

`check-site.mjs` is dependency-free and safe to run on a clean checkout (it runs `npm ci` + build first);
CI runs it on every push. `browser-check.mjs` exits 0 when no Chrome is found and fails with `--require`.

`vite.config.ts` sets `base: '/xiaohongshu-miniapp-skills/'` because GitHub Pages serves a project site under
`/<repo>/`. If the site ever moves to a custom domain or the org root, change that base.

## Deploy

`.github/workflows/pages.yml` builds `website/dist` on every push touching `website/**` and deploys it with
`actions/deploy-pages`. Pages for this repository uses **build_type: workflow** (no `gh-pages` branch).
