# Website

The project site for **Xiaohongshu MiniTool Skills**: TypeScript + React + Vite, deployed to GitHub Pages.

- Live: https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/
- Language: English by default, toggle to 简体中文 in the header (also `?lang=zh`).

## Develop

```sh
cd website
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # tsc -b && vite build -> dist/
npm run preview
```

`vite.config.ts` sets `base: '/xiaohongshu-miniapp-skills/'` because GitHub Pages serves a project site under
`/<repo>/`. If the site ever moves to a custom domain or the org root, change that base.

## Deploy

`.github/workflows/pages.yml` builds `website/dist` on every push touching `website/**` and deploys it with
`actions/deploy-pages`. Pages for this repository uses **build_type: workflow** (no `gh-pages` branch).
