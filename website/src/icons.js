// 官网图标与缩略图的唯一数据源。
//
// 为什么用纯数据而不是直接写 JSX：官网自检脚本（Node）要 import 同一份数据来统计
// 图标数量、核对每个分区都有图形，React 侧只负责把数据渲染成 <svg>。两边共享一份
// 事实，避免「页面上加了图标、自检里另抄一遍」的漂移。
//
// 形状约定：
//   - 线条图标（ICONS）：统一 24×24 视口，根节点 fill=none / stroke=currentColor，
//     形状只需要 d / cx / cy / r / x / y / width / height / rx / x1..y2；
//   - 缩略图（THUMBS）：80×56 视口，颜色全部走 cls（className），由 CSS 变量适配明暗主题，
//     见 styles.css 里的 .g-* 规则。
// 所有内容均为内联 SVG，页面零外部图片 / 字体 / 脚本请求。

/**
 * @typedef {{ t: string, cls?: string } & Record<string, string | number>} Shape
 * @typedef {{ viewBox: string, shapes: Shape[] }} Art
 */

const p = (d) => ({ t: 'path', d })
const c = (cx, cy, r, extra) => ({ t: 'circle', cx, cy, r, ...extra })
const r = (x, y, width, height, extra) => ({ t: 'rect', x, y, width, height, ...extra })
const l = (x1, y1, x2, y2) => ({ t: 'line', x1, y1, x2, y2 })

export const FALLBACK_ICON = 'sparkle'

/** 线条图标：24×24，1.8 描边，适合 16–28px 显示。 */
/** @type {Record<string, Art>} */
export const ICONS = {
  /* ---- 分区标题图标 ---- */
  sparkle: {
    viewBox: '0 0 24 24',
    shapes: [p('M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z'), p('M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z')]
  },
  layers: {
    viewBox: '0 0 24 24',
    shapes: [p('M12 3l9 5-9 5-9-5z'), p('M3 12.5l9 5 9-5'), p('M3 17l9 5 9-5')]
  },
  scale: {
    viewBox: '0 0 24 24',
    shapes: [l(12, 4, 12, 20), l(7, 20, 17, 20), l(4, 8, 20, 8), p('M4 8l-2.5 4.5h5z'), p('M20 8l-2.5 4.5h5z'), c(12, 6, 1.6)]
  },
  wrench: {
    viewBox: '0 0 24 24',
    shapes: [p('M14.7 6.3a4.6 4.6 0 00-6 6.1L3 18.1V21h2.9l5.7-5.7a4.6 4.6 0 006.1-6l-3 3-2.1-2.1z'), c(15.4, 8.6, 1.4, { fill: 'none' })]
  },
  seal: {
    viewBox: '0 0 24 24',
    shapes: [c(12, 12, 8.5), p('M8.4 12.2l2.5 2.5 4.7-5.2'), p('M12 3.5l1.6 1.1 1.9-.1.7 1.8'), p('M20.6 12l1.1 1.6-.1 1.9')]
  },
  grid: {
    viewBox: '0 0 24 24',
    shapes: [r(4, 4, 7, 7, { rx: 1.5 }), r(13, 4, 7, 7, { rx: 1.5 }), r(4, 13, 7, 7, { rx: 1.5 }), r(13, 13, 7, 7, { rx: 1.5 })]
  },
  bookOpen: {
    viewBox: '0 0 24 24',
    shapes: [p('M12 6.2C10 4.6 7.6 4 5 4v13c2.6 0 5 .6 7 2.2'), p('M12 6.2C14 4.6 16.4 4 19 4v13c-2.6 0-5 .6-7 2.2'), l(12, 6.2, 12, 19.2)]
  },

  /* ---- 核心能力卡 ---- */
  shield: {
    viewBox: '0 0 24 24',
    shapes: [p('M12 3l7 3v6c0 4.2-2.8 7.6-7 9-4.2-1.4-7-4.8-7-9V6z'), p('M9 12l2 2 4-4')]
  },
  package: {
    viewBox: '0 0 24 24',
    shapes: [p('M12 3l8 4.5v9L12 21l-8-4.5v-9z'), p('M4 7.5l8 4.5 8-4.5'), l(12, 12, 12, 21)]
  },
  terminal: {
    viewBox: '0 0 24 24',
    shapes: [r(3, 4, 18, 16, { rx: 2 }), p('M7 9l3 3-3 3'), l(13, 15, 17, 15)]
  },
  check: {
    viewBox: '0 0 24 24',
    shapes: [p('M4 12l5 5L20 6')]
  },
  compass: {
    viewBox: '0 0 24 24',
    shapes: [c(12, 12, 9), p('M15 9l-2 4-4 2 2-4z')]
  },
  refresh: {
    viewBox: '0 0 24 24',
    shapes: [p('M20 12a8 8 0 1 1-2.3-5.6'), p('M20 4v5h-5')]
  },

  /* ---- 指标卡 ---- */
  doc: {
    viewBox: '0 0 24 24',
    shapes: [p('M7 3h7l4 4v14H7z'), p('M14 3v4h4'), l(10, 12, 17, 12), l(10, 16, 15, 16)]
  },
  blocks: {
    viewBox: '0 0 24 24',
    shapes: [r(4, 4, 7, 7, { rx: 1 }), r(13, 4, 7, 7, { rx: 1 }), r(8.5, 13, 7, 7, { rx: 1 })]
  },
  play: {
    viewBox: '0 0 24 24',
    shapes: [c(12, 12, 9), p('M10 9l6 3-6 3z')]
  },
  puzzle: {
    viewBox: '0 0 24 24',
    shapes: [p('M4 4h6v4a2 2 0 104 0v-4h6v6h-4a2 2 0 100 4h4v6h-6v-4a2 2 0 10-4 0v4H4z')]
  },
  plug: {
    viewBox: '0 0 24 24',
    shapes: [l(9, 3, 9, 7), l(15, 3, 15, 7), p('M6 8h12v3a6 6 0 01-12 0z'), l(12, 17, 12, 21)]
  },
  gauge: {
    viewBox: '0 0 24 24',
    shapes: [p('M4 17a8 8 0 1116 0'), p('M12 17l4.2-6.2'), c(12, 17, 1.4)]
  },

  /* ---- 硬规则 ---- */
  wifiOff: {
    viewBox: '0 0 24 24',
    shapes: [p('M5 9a10 10 0 0114 0'), p('M8 13a6 6 0 017.5.2'), c(12, 17.2, 1), l(3, 3, 21, 21)]
  },
  fileCode: {
    viewBox: '0 0 24 24',
    shapes: [p('M7 3h7l4 4v14H7z'), p('M14 3v4h4'), p('M12 17l-2-2 2-2'), p('M15 13l2 2-2 2')]
  },
  ban: {
    viewBox: '0 0 24 24',
    shapes: [c(12, 12, 9), l(5.6, 5.6, 18.4, 18.4)]
  },
  folder: {
    viewBox: '0 0 24 24',
    shapes: [p('M4 6h5l2 2h9v11H4z'), l(4, 6, 4, 19)]
  },
  scanLayers: {
    viewBox: '0 0 24 24',
    shapes: [c(10.5, 10.5, 5.5), l(14.5, 14.5, 19.5, 19.5), p('M7.5 10.5l3 3 3.5-4')]
  },
  dbOff: {
    viewBox: '0 0 24 24',
    shapes: [p('M4 7c0-2 3.6-3.5 8-3.5S20 5 20 7s-3.6 3.5-8 3.5S4 9 4 7z'), p('M4 7v6c0 2 3.6 3.5 8 3.5'), p('M4 13v6c0 2 3.6 3.5 8 3.5'), l(17, 15, 21, 19), l(21, 15, 17, 19)]
  },

  /* ---- 工具链 ---- */
  plus: {
    viewBox: '0 0 24 24',
    shapes: [l(12, 4, 12, 20), l(4, 12, 20, 12), p('M18 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z')]
  },
  server: {
    viewBox: '0 0 24 24',
    shapes: [r(3, 4, 18, 6, { rx: 2 }), r(3, 14, 18, 6, { rx: 2 }), c(7, 7, 1), c(7, 17, 1), l(11, 7, 17, 7), l(11, 17, 17, 17)]
  },
  eye: {
    viewBox: '0 0 24 24',
    shapes: [p('M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z'), c(12, 12, 3)]
  },
  clipboardCheck: {
    viewBox: '0 0 24 24',
    shapes: [r(5, 5, 14, 16, { rx: 2 }), r(9, 3, 6, 4, { rx: 1.2 }), p('M9 13l2 2 4-4.2')]
  },
  archive: {
    viewBox: '0 0 24 24',
    shapes: [r(3, 4, 18, 5, { rx: 1.5 }), r(5, 11, 14, 9, { rx: 1.5 }), l(10, 15, 14, 15)]
  },
  sync: {
    viewBox: '0 0 24 24',
    shapes: [p('M20 12a8 8 0 01-13.7 5.7'), p('M4 12a8 8 0 0113.7-5.7'), p('M6.3 17.7L4 20'), p('M17.7 6.3L20 4')]
  },
  beaker: {
    viewBox: '0 0 24 24',
    shapes: [l(9, 3, 15, 3), p('M10 3v6l-4.8 8.6a2.4 2.4 0 002.1 3.4h9.4a2.4 2.4 0 002.1-3.4L14 9V3'), l(7.2, 15, 16.8, 15)]
  },
  cpu: {
    viewBox: '0 0 24 24',
    shapes: [r(6, 6, 12, 12, { rx: 2 }), r(9.5, 9.5, 5, 5, { rx: 1 }), l(9, 3, 9, 6), l(15, 3, 15, 6), l(9, 18, 9, 21), l(15, 18, 15, 21), l(3, 9, 6, 9), l(3, 15, 6, 15), l(18, 9, 21, 9), l(18, 15, 21, 15)]
  },
  cycle: {
    viewBox: '0 0 24 24',
    shapes: [p('M4 12a8 8 0 0113.2-5.7'), p('M20 12a8 8 0 01-13.2 5.7'), p('M17.5 3.5v3.3h-3.3'), p('M6.5 20.5v-3.3h3.3')]
  },

  /* ---- 选型矩阵 / 命令 / 信息条 ---- */
  image: {
    viewBox: '0 0 24 24',
    shapes: [r(3, 4, 18, 16, { rx: 2 }), c(8.5, 9.5, 1.6), p('M21 16l-5-5-9 9')]
  },
  db: {
    viewBox: '0 0 24 24',
    shapes: [p('M4 7c0-2 3.6-3.5 8-3.5S20 5 20 7s-3.6 3.5-8 3.5S4 9 4 7z'), p('M4 7v5c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5V7'), p('M4 12v5c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5v-5')]
  },
  loader: {
    viewBox: '0 0 24 24',
    shapes: [c(12, 12, 8.5), p('M12 7v5.5l3.5 2')]
  },
  layout: {
    viewBox: '0 0 24 24',
    shapes: [r(3, 4, 18, 16, { rx: 2 }), l(3, 9.5, 21, 9.5), l(9.5, 9.5, 9.5, 20)]
  },
  component: {
    viewBox: '0 0 24 24',
    shapes: [p('M12 3l3 3-3 3-3-3z'), p('M12 15l3 3-3 3-3-3z'), p('M3 12l3-3 3 3-3 3z'), p('M15 12l3-3 3 3-3 3z')]
  },
  atom: {
    viewBox: '0 0 24 24',
    shapes: [c(12, 12, 2.2), { t: 'ellipse', cx: 12, cy: 12, rx: 9.5, ry: 4, fill: 'none' }, { t: 'ellipse', cx: 12, cy: 12, rx: 9.5, ry: 4, transform: 'rotate(60 12 12)', fill: 'none' }, { t: 'ellipse', cx: 12, cy: 12, rx: 9.5, ry: 4, transform: 'rotate(-60 12 12)', fill: 'none' }]
  },
  box: {
    viewBox: '0 0 24 24',
    shapes: [p('M12 3l8 4.5v9L12 21l-8-4.5v-9z'), p('M4 7.5l8 4.5 8-4.5'), p('M8 5.3l8 4.5v9')]
  },
  tag: {
    viewBox: '0 0 24 24',
    shapes: [p('M3 12V4h8l9 9-8 8z'), c(7.5, 8.5, 1.4)]
  },
  download: {
    viewBox: '0 0 24 24',
    shapes: [l(12, 4, 12, 15), p('M7 10l5 5 5-5'), p('M4 19h16')]
  }
}

/**
 * 模板缩略图：80×56 手绘示意图，颜色走 .g-* 类（跟随明暗主题）。
 * 键名与 content.ts 里 scaffolds 的 thumb 字段一一对应。
 */
/** @type {Record<string, Art>} */
export const THUMBS = {
  starter: {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 8, y: 6, width: 64, height: 44, rx: 4, cls: 'g-line' },
      { t: 'rect', x: 8, y: 6, width: 64, height: 9, rx: 4, cls: 'g-soft' },
      { t: 'circle', cx: 14, cy: 10.5, r: 1.6, cls: 'g-accent' },
      { t: 'circle', cx: 19, cy: 10.5, r: 1.6, cls: 'g-muted' },
      { t: 'rect', x: 15, y: 20, width: 26, height: 3.2, rx: 1.6, cls: 'g-muted' },
      { t: 'rect', x: 15, y: 27, width: 42, height: 2.4, rx: 1.2, cls: 'g-soft' },
      { t: 'rect', x: 15, y: 31.5, width: 34, height: 2.4, rx: 1.2, cls: 'g-soft' },
      { t: 'rect', x: 15, y: 38, width: 22, height: 7, rx: 3.5, cls: 'g-accent' }
    ]
  },
  'canvas-poster': {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 10, y: 6, width: 60, height: 44, rx: 4, cls: 'g-line' },
      { t: 'rect', x: 16, y: 11, width: 48, height: 34, rx: 2, cls: 'g-accent' },
      { t: 'circle', cx: 54, cy: 20, r: 6, cls: 'g-accent-2' },
      { t: 'path', d: 'M16 34l14-12 12 10 8-6 8 8v1H16z', cls: 'g-soft' },
      { t: 'rect', x: 22, y: 17, width: 18, height: 2.6, rx: 1.3, cls: 'g-soft' },
      { t: 'rect', x: 22, y: 22, width: 12, height: 2.2, rx: 1.1, cls: 'g-accent-2' }
    ]
  },
  'todo-storage': {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 8, y: 6, width: 64, height: 44, rx: 4, cls: 'g-line' },
      { t: 'rect', x: 14, y: 12, width: 6, height: 6, rx: 1.5, cls: 'g-accent' },
      { t: 'path', d: 'M15.5 15l1.8 1.8 3-3.4', cls: 'g-check' },
      { t: 'rect', x: 24, y: 13.5, width: 38, height: 2.6, rx: 1.3, cls: 'g-muted' },
      { t: 'rect', x: 14, y: 24, width: 6, height: 6, rx: 1.5, cls: 'g-line' },
      { t: 'rect', x: 24, y: 25.5, width: 30, height: 2.6, rx: 1.3, cls: 'g-soft' },
      { t: 'rect', x: 14, y: 36, width: 6, height: 6, rx: 1.5, cls: 'g-line' },
      { t: 'rect', x: 24, y: 37.5, width: 42, height: 2.6, rx: 1.3, cls: 'g-soft' }
    ]
  },
  'api-playground': {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 10, y: 8, width: 28, height: 18, rx: 3, cls: 'g-line' },
      { t: 'rect', x: 42, y: 8, width: 28, height: 18, rx: 3, cls: 'g-line' },
      { t: 'rect', x: 10, y: 30, width: 28, height: 18, rx: 3, cls: 'g-line' },
      { t: 'rect', x: 42, y: 30, width: 28, height: 18, rx: 3, cls: 'g-line' },
      { t: 'circle', cx: 17, cy: 15, r: 2.2, cls: 'g-accent' },
      { t: 'circle', cx: 49, cy: 15, r: 2.2, cls: 'g-ok' },
      { t: 'circle', cx: 17, cy: 37, r: 2.2, cls: 'g-muted' },
      { t: 'circle', cx: 49, cy: 37, r: 2.2, cls: 'g-accent-2' },
      { t: 'rect', x: 22, y: 13.5, width: 12, height: 2.2, rx: 1.1, cls: 'g-soft' },
      { t: 'rect', x: 54, y: 13.5, width: 12, height: 2.2, rx: 1.1, cls: 'g-soft' },
      { t: 'rect', x: 22, y: 35.5, width: 12, height: 2.2, rx: 1.1, cls: 'g-soft' },
      { t: 'rect', x: 54, y: 35.5, width: 12, height: 2.2, rx: 1.1, cls: 'g-soft' }
    ]
  },
  'webgl-lite': {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 8, y: 6, width: 64, height: 44, rx: 4, cls: 'g-line' },
      { t: 'path', d: 'M18 38l16-22 16 22z', cls: 'g-accent' },
      { t: 'path', d: 'M34 16l14 22h16z', cls: 'g-accent-2' },
      { t: 'path', d: 'M18 38l30-22M48 16l14 22M34 38l14-22', cls: 'g-soft' },
      { t: 'circle', cx: 18, cy: 38, r: 2, cls: 'g-soft' },
      { t: 'circle', cx: 34, cy: 16, r: 2, cls: 'g-soft' },
      { t: 'circle', cx: 48, cy: 16, r: 2, cls: 'g-soft' },
      { t: 'circle', cx: 64, cy: 38, r: 2, cls: 'g-soft' }
    ]
  },
  'vite-starter': {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 10, y: 6, width: 60, height: 44, rx: 4, cls: 'g-line' },
      { t: 'path', d: 'M30 12h20l-9 13h7l-15 19 4-14h-8z', cls: 'g-accent' },
      { t: 'rect', x: 22, y: 46, width: 16, height: 2.2, rx: 1.1, cls: 'g-soft' },
      { t: 'rect', x: 42, y: 46, width: 16, height: 2.2, rx: 1.1, cls: 'g-soft' }
    ]
  },
  'vue-starter': {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 10, y: 6, width: 60, height: 44, rx: 4, cls: 'g-line' },
      { t: 'path', d: 'M20 15h12l8 12 8-12h12L40 41z', cls: 'g-accent' },
      { t: 'path', d: 'M26 15h8l6 9 6-9h8L40 35z', cls: 'g-accent-2' },
      { t: 'circle', cx: 24, cy: 44, r: 1.8, cls: 'g-muted' },
      { t: 'circle', cx: 31, cy: 44, r: 1.8, cls: 'g-muted' },
      { t: 'circle', cx: 38, cy: 44, r: 1.8, cls: 'g-muted' }
    ]
  },
  'react-starter': {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 10, y: 6, width: 60, height: 44, rx: 4, cls: 'g-line' },
      { t: 'ellipse', cx: 40, cy: 28, rx: 20, ry: 7.5, cls: 'g-accent-soft-orbit' },
      { t: 'ellipse', cx: 40, cy: 28, rx: 20, ry: 7.5, cls: 'g-accent-soft-orbit', transform: 'rotate(60 40 28)' },
      { t: 'ellipse', cx: 40, cy: 28, rx: 20, ry: 7.5, cls: 'g-accent-soft-orbit', transform: 'rotate(-60 40 28)' },
      { t: 'circle', cx: 40, cy: 28, r: 3, cls: 'g-accent' }
    ]
  },
  'three-scene': {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 10, y: 6, width: 60, height: 44, rx: 4, cls: 'g-line' },
      { t: 'path', d: 'M40 12l13 7.5v15L40 42l-13-7.5v-15z', cls: 'g-accent' },
      { t: 'path', d: 'M40 12v15M40 27l13-7.5M40 27l-13-7.5M40 27l13 7.5M40 27l-13 7.5', cls: 'g-soft' },
      { t: 'circle', cx: 22, cy: 14, r: 1.8, cls: 'g-accent-2' },
      { t: 'circle', cx: 60, cy: 40, r: 1.8, cls: 'g-ok' }
    ]
  },
  demos: {
    viewBox: '0 0 80 56',
    shapes: [
      { t: 'rect', x: 10, y: 6, width: 60, height: 44, rx: 4, cls: 'g-line' },
      { t: 'circle', cx: 40, cy: 28, r: 17, cls: 'g-line' },
      { t: 'path', d: 'M40 11L54 20v16L40 45 26 36V20z', cls: 'g-accent' },
      { t: 'path', d: 'M40 11v34M26 20l28 0M26 36l28 0', cls: 'g-soft' },
      { t: 'path', d: 'M40 28l9-5-9 12-9-12z', cls: 'g-accent-2' },
      { t: 'circle', cx: 40, cy: 28, r: 2.4, cls: 'g-soft' }
    ]
  }
}

/** 分区 → 图标，供页面与自检共用，避免两处各写一份。 */
export const SECTION_ICONS = {
  pains: 'compass',
  audience: 'eye',
  recipes: 'terminal',
  workflow: 'sync',
  features: 'sparkle',
  scaffolds: 'layers',
  matrix: 'compass',
  flow: 'cycle',
  commands: 'terminal',
  rules: 'scale',
  scripts: 'wrench',
  regress: 'seal',
  stats: 'grid'
}

export const iconNames = Object.keys(ICONS)
export const thumbNames = Object.keys(THUMBS)
