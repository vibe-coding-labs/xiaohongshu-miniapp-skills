#!/usr/bin/env node
// vite build 之后，把入口 HTML 复制到 dist/，并把脚本/样式引用改成构建产物。
// Vite 库模式不处理 index.html，所以这一步由模板自己完成。
// 用法：node scripts/copy-html.mjs（在模板根目录执行；也可从 npm run build 调用）
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

const template = await readFile(join(ROOT, 'index.html'), 'utf8')

let html = template
  .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '<script src="./app.js"></script>')
  .replace(/<link[^>]*rel="stylesheet"[^>]*>/g, '<link rel="stylesheet" href="./style.css">')

// 若 Vite 没有产出 style.css（未引入 CSS），去掉引用避免 404
let cssExists = false
try {
  await readFile(join(ROOT, 'dist', 'style.css'))
  cssExists = true
} catch {
  cssExists = false
}
if (cssExists) {
  // 模板里没有 link 占位时，在 </head> 前插入构建出的样式表
  if (!/rel="stylesheet"/.test(html)) {
    html = html.replace('</head>', '  <link rel="stylesheet" href="./style.css">\n</head>')
  }
} else {
  html = html.replace(/<link[^>]*rel="stylesheet"[^>]*>/g, '')
}

await mkdir(join(ROOT, 'dist'), { recursive: true })
await writeFile(join(ROOT, 'dist', 'index.html'), html)
await mkdir(join(ROOT, 'dist', 'assets'), { recursive: true })
