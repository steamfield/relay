/**
 * The checks every theme has to pass, whatever it looks like. `checkTheme('press')` in a test file runs all of them.
 *
 * A drawing in a theme is held against the same drawing in Relay's own look, and against the pixels Chromium shows.
 * Importing this file starts one browser with a few pages, and closes them when the tests are done.
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { basename } from 'node:path'
import { after, before, test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { themes } from '../dist/theme/themes.js'
import { cases, value } from './fixtures.mjs'
import { fence, read, scenesOf } from './look-fixtures.mjs'
import { order, source as regions } from './state-play-fixtures.mjs'
import { source as conversation } from './sequence-play-fixtures.mjs'

const css = ['figure', 'interactive']
  .map((name) => readFileSync(new URL(import.meta.resolve(`@steamfield/relay/${name}.css`)), 'utf8')).join('\n')
const ownFill = '#f6d58a'
const ownLine = '#c2417c'
const painted = `classDef mine fill:${ownFill},stroke:${ownLine}`

/** Links between any two of 19 parts, so a phone gets them as close together as they come. */
const crowd = ['flowchart LR', ...Array.from({ length: 19 }, (_, i) => `p${i}[Service ${i}]`),
  ...Array.from({ length: 40 }, (_, i) => `p${i % 19} -->|sends| p${(i * 5 + 1 + Math.floor(i / 19)) % 19}`)].join('\n')

/**
 * What every theme draws. `mine` are the parts with an author's color. `pairs` are two parts or links that mean
 * two things, and `turns` one that means something else after the first step named than after the second.
 */
const documents = [
  { name: 'parts', mine: ['paid'], pairs: [['till', 'frame'], ['till', 'round'], ['round', 'pill'], ['till', 'drawer'],
    ['till>stock', 'till>frame']], markdown: fence(`flowchart LR
  subgraph shop [Shop]
    subgraph desk [Front desk]
      till[Till]
      frame[[Till]]
    end
    stock[(Stock)]
    jobs[Print jobs]
  end
  till ==> stock
  till --> frame -.-> jobs --> round(Till) --> pill([Till])
  stock --> drawer[Till] --> paid[Paid]:::mine
  pill --> ask{Paid?} --x ring(((End)))
  ask --o files@{ shape: docs, label: "Pages" } --> bank[Bank]
  door[Front door] --> till
  why@{ shape: note, label: "Kept for 30 days" } -.- files
  hex{{Prepare}} --> lean[/Input/] --> queue@{ shape: das, label: "Queue" } --> doc@{ shape: doc, label: "Receipt" }
  ${painted}
  %%@relay 1
  %%@view shop "Shop"
  %%@legend mine "Paid by card"
  %%@kind jobs worker
  %%@kind door gateway
  %%@kind bank external`) + '\n' + fence(`flowchart LR
  stock --> count[Count] --> drawer2[Drawer]
  %%@relay 1
  %%@view shop.drawer`) },
  { name: 'story', pairs: [['open', 'lock', 'take'], ['plain', 'lock', 'take']], markdown: fence(`flowchart LR
  plain[Name] --> lock[Name]
  plain --> open[Name] --> board[Orders]
  board --> work[Worker]
  board --> store[(Store)]
  %%@relay 1
  %%@view top "Shop"
  %%@kind work worker
  %%@rows board work store
  %%@step take "Name takes the lock"
  %%@send plain -> lock "Lock"
  %%@owner lock plain
  %%@step wait "The worker waits for the store"
  %%@send board -> store "Ask" blocked
  %%@state work waiting "For the store"
  %%@state store failed
  %%@step free "It lets go"
  %%@owner lock -
  %%@send board -> work "Go on" attention
  %%@state work done`) + '\n' + fence(`flowchart LR
  desk[Desk] --> shelf[Shelf]
  %%@relay 1
  %%@view top.open`) },
  { name: 'locks', markdown: fence(cases.rr) },
  { name: 'sequence', turns: [['checkout>payments', 'charge', 'answer']], markdown: fence(conversation) },
  { name: 'blocks', markdown: fence(`sequenceDiagram
  autonumber
  box lightblue Shop
  actor buyer as Buyer
  participant shop as Shop
  end
  participant jobs@{ "type": "queue", "alias": "Jobs" }
  participant files@{ "type": "database", "alias": "Files" }
  buyer->>+shop: Order
  loop Every hour
    shop-)jobs: Print
    rect lavender
      jobs->>files: Save
      files--xjobs: Full
    end
  end
  shop->>shop: Check
  Note over buyer,shop: Both wait
  shop-->>-buyer: Done`) },
  { name: 'state', mine: ['paid'], markdown: fence(`stateDiagram-v2
  [*] --> placed
  state check <<choice>>
  placed --> check
  check --> paid : approved
  check --> Shipping
  state Shipping {
    [*] --> moving
    moving --> door
    --
    [*] --> due
  }
  Shipping --> [*]
  note right of placed : Not paid yet
  ${painted}
  class paid mine
  %%@relay 1
  %%@legend mine "Paid by card"`) },
  { name: 'order', turns: [['paid', 'pay', 'pack'], ['Shipping', 'pack', 'deliver']], markdown: fence(order) },
  { name: 'regions', turns: [['placed', 'place', 'prepare']], markdown: fence(regions) },
  { name: 'er', mine: ['invoice'], markdown: fence(`erDiagram
  subgraph sales["Sales"]
    customer["Customer"] {
      int id PK
      string email UK
    }
    orders["Order"] {
      int id PK
      int customer_id FK
    }
  end
  customer ||--o{ orders : places
  orders ||..|{ parcel : "is sent as"
  invoice }|--o| orders : bills
  ${painted}
  class invoice mine
  %%@relay 1
  %%@legend mine "Paid by card"`) },
  { name: 'class', mine: ['Zebra'], markdown: fence(`classDiagram
  Animal <|-- Duck
  Animal <|-- Fish
  Animal <|-- Zebra
  Duck --* Pond
  Fish ..> Pond : lives in
  Animal : +int age
  Animal : +isMammal() bool
  class Duck {
    -String beak
    +swim()
  }
  note for Duck "It can fly"
  ${painted}
  cssClass "Zebra" mine
  %%@relay 1
  %%@legend mine "Not in the pond"`) },
  { name: 'gantt', pairs: [['rest', 'urgent'], ['rest', 'now']], markdown: fence(`gantt
  dateFormat YYYY-MM-DD
  excludes weekends
  section Payments
  Retry :done, old, 2027-01-04, 5d
  Move :active, now, after old, 10d
  Test :crit, urgent, after now, 5d
  Tell :rest, after now, 5d
  Open :milestone, after urgent, 0d`) },
  { name: 'pie', markdown: fence(`---
config:
  pie:
    donutHole: 0.5
  themeVariables:
    pie1: "${ownFill}"
---
pie showData
  "Late" : 42
  "Wrong size" : 27
  "Declined" : 19
  "Other" : 12`) },
  { name: 'gitGraph', markdown: fence(`gitGraph
  commit id: "Start"
  branch gifts
  commit id: "Wrap" type: HIGHLIGHT
  checkout main
  commit id: "Fee" type: REVERSE
  merge gifts tag: "Live"
  branch later
  cherry-pick id: "Wrap"`) },
  { name: 'crowd', markdown: fence(crowd) },
  // The other charts are here too, and a plan whose sections close on a phone.
  ...readdirSync(new URL('../Examples', import.meta.url))
    .map((file) => ({ name: file, markdown: read('Examples/' + file) })),
]

const free = []
const waiting = []
let browser
before(async () => {
  browser = await chromium.launch()
  const bundle = await build({
    stdin: {
      contents: `import { mount, loadPlayers } from '@steamfield/relay/player'\nwindow.relay = { mount, loadPlayers }`,
      resolveDir: process.cwd(),
    },
    bundle: true, write: false, splitting: true, format: 'esm', outdir: 'out', chunkNames: '[name]-[hash]',
  })
  const files = new Map(bundle.outputFiles.map((file) => ['/' + basename(file.path), file.text]))
  const body = `<!doctype html><meta charset="utf-8">
    <style>body{margin:16px}#pair>*{position:absolute;top:0;left:0}${css}</style>
    <main></main><div id="pair"></div>
    <script>${inPage.join('\n')}</script><script type="module" src="/stdin.js"></script>`
  for (let i = 0; i < 6; i++) {
    const page = await browser.newPage({ deviceScaleFactor: 2, reducedMotion: 'reduce' })
    await page.route('https://relay.test/**', (route) => {
      const { pathname } = new URL(route.request().url())
      return route.fulfill(pathname === '/' ? { contentType: 'text/html', body }
        : { contentType: 'text/javascript', body: files.get(pathname) ?? '' })
    })
    await page.goto('https://relay.test/')
    await page.waitForFunction(() => window.relay)
    free.push(page)
  }
})
after(() => browser?.close())

/** Runs work on the next free page. */
async function onPage(work) {
  const page = free.pop() ?? await new Promise((resolve) => waiting.push(resolve))
  try {
    return await work(page)
  } finally {
    await page.evaluate(() => { for (const host of document.querySelectorAll('main, #pair')) host.replaceChildren() })
    const next = waiting.shift()
    if (next) next(page)
    else free.push(page)
  }
}

/** What a renderer takes to draw a scene in a theme. Relay's own look is no look at all. */
function dressed(theme, scene) {
  const { look, colors } = themes[theme]
  return theme === 'switchboard' ? [scene, {}] : [{ ...scene, look }, { colors }]
}

/* These run in the page. They only use each other, because the page gets them as text. */

/** Who an element belongs to, in the words of a failure. */
function nameOf(element) {
  const of = element.closest('[data-node],[data-group],[data-route],[data-terminal]')
  if (of) return of.dataset.node ?? of.dataset.group ?? of.dataset.route ?? of.dataset.terminal
  if (element.closest('[data-legend]')) return 'the legend'
  return element.textContent ? `“${element.textContent}”` : 'a ' + element.tagName
}

/** Draws a changed copy of a drawing at twice its size, and returns its pixels as numbers. */
async function photograph(svg, change = () => {}) {
  const copy = svg.cloneNode(true)
  change(copy)
  const image = new Image()
  image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(copy))
  await image.decode()
  return pixelsOf(image, svg.width.baseVal.value * 2, svg.height.baseVal.value * 2)
}

function pixelsOf(image, width, height) {
  const canvas = new OffscreenCanvas(Math.ceil(width), Math.ceil(height))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0, width, height)
  const colors = new Uint32Array(context.getImageData(0, 0, canvas.width, canvas.height).data.buffer)
  /** The color at a place in the drawing's own pixels, blue first. Outside the drawing it's undefined. */
  const at = (x, y) => {
    const [column, row] = [Math.floor(x * 2), Math.floor(y * 2)]
    return column < 0 || row < 0 || column >= canvas.width || row >= canvas.height
      ? undefined : colors[row * canvas.width + column] & 0xffffff
  }
  return { colors, width: canvas.width, at }
}

function luminance(color) {
  const known = (luminance.known ??= new Map())
  if (!known.has(color)) {
    const [r, g, b] = [color & 255, (color >> 8) & 255, (color >> 16) & 255].map((byte) =>
      byte <= 10 ? byte / 255 / 12.92 : ((byte / 255 + 0.055) / 1.055) ** 2.4)
    known.set(color, 0.2126 * r + 0.7152 * g + 0.0722 * b)
  }
  return known.get(color)
}

function contrastOf(a, b) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Reads `rgb(…)` or `#rrggbb` as the number a pixel of it has. */
function colorOf(written) {
  const [r, g, b] = written.startsWith('#')
    ? [1, 3, 5].map((at) => parseInt(written.slice(at, at + 2), 16)) : written.match(/[\d.]+/g).map(Number)
  return r | (g << 8) | (b << 16)
}
const hexOf = (color) => '#' + [0, 8, 16].map((by) => ((color >> by) & 255).toString(16).padStart(2, '0')).join('')

/** Points along an outline, with the direction across it. */
function along(shape, gap) {
  const length = shape.getTotalLength()
  const matrix = shape.getScreenCTM()
  const place = (at) => shape.getPointAtLength(at).matrixTransform(matrix)
  const count = Math.max(8, Math.ceil(length / gap))
  return Array.from({ length: count }, (_, i) => {
    const at = ((i + 0.5) / count) * length
    const [{ x, y }, a, b] = [place(at), place(Math.max(0, at - 0.5)), place(Math.min(length, at + 0.5))]
    const size = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return { x, y, across: [(a.y - b.y) / size, (b.x - a.x) / size] }
  })
}

/**
 * Tells whether something drawn later in the same drawing is on top of a line at a place. The color and the
 * outline of a part are drawn after its face, and belong to it.
 */
function isUnder(line, { x, y }) {
  const root = line.closest('svg')
  const top = document.elementFromPoint(x, y)
  if (!top || top === line || top === root || !root.contains(top)) return false
  if (line.matches('.face') && top.parentNode === line.parentNode) return false
  return !!(line.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING)
}

/**
 * How much of a line can be seen: the share of its length where something within 4 px stands out 3 to 1.
 * Where Relay draws words or something else over it, it doesn't count.
 */
function visible(line, shot, words) {
  // Across the very end of a link lies the outline of the part it meets.
  const ends = line.closest('[data-route]') ? [0, line.getTotalLength()]
    .map((at) => line.getPointAtLength(at).matrixTransform(line.getScreenCTM())) : []
  const isAtEnd = ({ x, y }) => ends.some((end) => Math.hypot(end.x - x, end.y - y) < 3)
  const isOnWord = ({ x, y }) => words.some(({ left, right, top, bottom }) =>
    x > left - 4 && x < right + 4 && y > top - 4 && y < bottom + 4)
  const points = along(line, 5).filter((point) => shot.at(point.x, point.y) !== undefined &&
    !isUnder(line, point) && !isAtEnd(point) && !isOnWord(point))
  if (!points.length) return 1
  const seen = points.filter(({ x, y, across: [dx, dy] }) => {
    const near = []
    for (let by = -4; by <= 4; by += 0.5) near.push(shot.at(x + dx * by, y + dy * by))
    const lights = near.filter((color) => color !== undefined).map(luminance)
    return (Math.max(...lights) + 0.05) / (Math.min(...lights) + 0.05) >= 3
  }).length
  // On a short link a single place, where its arrow begins, would be a sixth of it.
  return seen > 1 && seen === points.length - 1 ? 1 : seen / points.length
}

/** Tells whether enough of a line is there. A dashed one has gaps, and its dashes can fall between two points. */
function isSeen(line, share) {
  const dashes = line.closest('[stroke-dasharray]')?.getAttribute('stroke-dasharray').split(' ').map(Number)
  return share >= (dashes ? 0.65 * dashes[0] / (dashes[0] + dashes[1]) : 0.85)
}

/** Where each word, part, turn and end of a link is. */
function placesIn(svg) {
  const round = ({ x, y }) => [x, y].map((n) => Math.round(n * 100) / 100).join(' ')
  const spot = (element, x, y) => round(new DOMPoint(x, y).matrixTransform(element.getScreenCTM()))
  return {
    word: [...svg.querySelectorAll('text')].map((text) =>
      [nameOf(text), text.textContent, spot(text, Number(text.getAttribute('x')), Number(text.getAttribute('y')))]),
    part: [...svg.querySelectorAll('[data-node]')].map((part) => {
      const face = part.querySelector('.face')
      const { x, y, width, height } = face?.getBBox() ?? new DOMRect()
      const corners = [spot(face ?? part, x, y), spot(face ?? part, x + width, y + height)]
      return [nameOf(part), 'its outline', corners.join(' ')]
    }),
    link: [...svg.querySelectorAll('[data-route] path')].map((path) => {
      const turns = [...path.getAttribute('d').matchAll(/Q([\d.-]+ [\d.-]+)/g)].map(([, turn]) => turn)
      return [nameOf(path), 'its turns', turns.join(', ')]
    }),
    end: [...svg.querySelectorAll('[data-terminal] [transform^=translate]')].map((mark) =>
      [nameOf(mark), 'its end', mark.getAttribute('transform').match(/-?[\d.]+/g).slice(0, 2).join(' ')]),
  }
}

/** Compares where everything is. An end can move with a print, but only as far as `slack`. */
function movedIn(svg, own, slack) {
  const [now, usual] = [placesIn(svg), placesIn(own)]
  const near = (a, b) => Math.hypot(...a.split(' ').map((n, i) => n - b.split(' ')[i])) <= slack
  return Object.keys(usual).flatMap((kind) => now[kind].length !== usual[kind].length
    ? [['the drawing', `${now[kind].length} of kind ${kind}, not ${usual[kind].length}`]]
    : usual[kind].flatMap(([name, what, place], i) => {
      const [, said, at] = now[kind][i]
      const isSame = said === what && (at === place || (kind === 'end' && near(at, place)))
      return isSame ? [] : [[name, `${said} at ${at}, not ${what} at ${place}`]]
    }))
}

/** Finds ends of links that touch neither the outline of a part nor the print beside it. */
function looseEnds(svg, own, shot, links) {
  const outlines = new Map()
  const outlineOf = (id) => {
    if (!outlines.has(id)) {
      const name = CSS.escape(id)
      const part = own.querySelector(`[data-node="${name}"], [data-group="${name}"]`)
      // A stack has the outlines of its sheets too.
      const lines = [...part.querySelectorAll('.face, [data-stroke]:not(text)')].filter((line) => line.getTotalLength)
      outlines.set(id, lines.flatMap((line) => along(line, 1)))
    }
    return outlines.get(id)
  }
  return [...svg.querySelectorAll('[data-terminal] [transform^=translate]')].flatMap((mark) => {
    const key = nameOf(mark)
    const points = links[key].flatMap(outlineOf)
    if (!points.length) return []
    const [x, y] = mark.getAttribute('transform').match(/-?[\d.]+/g).map(Number)
    const distance = (point) => Math.hypot(point.x - x, point.y - y)
    const nearest = points.reduce((best, point) => distance(point) < distance(best) ? point : best)
    const gap = distance(nearest)
    if (gap <= 1.2) return []
    // A print reaches right or down. Look beside the link, because the link itself crosses the gap.
    const [dx, dy] = [(x - nearest.x) / gap, (y - nearest.y) / gap]
    const beyond = shot.at(x + dx * 5 + dy * 7, y + dy * 5 + dx * 7)
    let print = 0, all = 0
    for (let out = 1; out < gap; out += 0.5) for (const side of [-9, -7, -5, 5, 7, 9]) {
      all++
      if (shot.at(nearest.x + dx * out + dy * side, nearest.y + dy * out + dx * side) !== beyond) print++
    }
    return gap < 10 && print / all >= 0.2 ? [] : [[key, `an end is ${gap.toFixed(1)} px from its part`]]
  })
}

/**
 * Reads what is behind each word: every color within 1 px of its letters, and how much of it there is.
 * The outline of a group can run through a word in any look, so what is on one doesn't count.
 */
async function behindWords(svg, bare, groups) {
  const isOnLine = (x, y) => groups.some(({ left, right, top, bottom }) =>
    x > left - 2 && x < right + 2 && y > top - 2 && y < bottom + 2 &&
    !(x > left + 2 && x < right - 2 && y > top + 2 && y < bottom - 2))
  const words = [...svg.querySelectorAll('text, tspan[fill]')].map((word) => ({ word, behind: new Map(), all: 0 }))
  words.forEach(({ word }, i) => { word.dataset.word = i + 1 })
  const letters = await photograph(svg, (copy) => {
    copy.setAttribute('visibility', 'hidden')
    for (const text of copy.querySelectorAll('text')) {
      text.setAttribute('visibility', 'visible')
      text.removeAttribute('stroke')
    }
    for (const word of copy.querySelectorAll('[data-word]'))
      word.setAttribute('fill', '#' + (Number(word.dataset.word) * 64).toString(16).padStart(6, '0'))
  })
  const { width, colors } = letters
  for (const [i, pixel] of colors.entries()) {
    if (pixel >>> 24 !== 255) continue
    const number = ((pixel & 255) << 16 | (pixel & 0xff00) | (pixel >> 16) & 255) / 64
    const word = words[number - 1]
    if (!word || isOnLine((i % width) / 2, Math.floor(i / width) / 2)) continue
    for (const by of [0, -2, 2, -2 * width, 2 * width]) {
      const color = bare.colors[i + by] & 0xffffff
      word.behind.set(color, (word.behind.get(color) ?? 0) + 1)
      word.all++
    }
  }
  return words
}

/** Says which words can't be read against what is behind them. A few stray pixels at the edge of a line don't count. */
function faintWords(words) {
  return words.flatMap(({ word, behind, all }) => {
    if (!all) return [[nameOf(word), `“${word.textContent}” isn’t drawn`]]
    const ink = colorOf(getComputedStyle(word).fill)
    const faint = [...behind].filter(([color]) => contrastOf(ink, color) < 4.5)
    if (faint.reduce((sum, [, count]) => sum + count, 0) <= all * 0.02) return []
    const [worst] = faint.reduce((a, b) => b[1] > a[1] ? b : a)
    const contrast = contrastOf(ink, worst).toFixed(2)
    return [[nameOf(word), `“${word.textContent}” is ${contrast}:1, ${hexOf(ink)} on ${hexOf(worst)}`]]
  })
}

/** Finds words, marks and parts that something else is on top of. */
function coveredIn(svg, isMap) {
  const problems = []
  const top = (x, y) => document.elementFromPoint(x, y)
  for (const text of svg.querySelectorAll('text')) {
    const { left, width, top: y, height } = text.getBoundingClientRect()
    if ([0.1, 0.5, 0.9].some((share) => !text.contains(top(left + width * share, y + height / 2))))
      problems.push([nameOf(text), `something covers “${text.textContent}”`])
  }
  for (const mark of svg.querySelectorAll('[data-terminal] :is(path, circle)')) {
    const { x, y, width, height } = mark.getBBox()
    const middle = getComputedStyle(mark).fill === 'none'
      ? mark.getPointAtLength(mark.getTotalLength() / 4) : new DOMPoint(x + width / 2, y + height / 2)
    const at = middle.matrixTransform(mark.getScreenCTM())
    if (!mark.closest('[data-terminal]').contains(top(at.x, at.y)))
      problems.push([nameOf(mark), 'something covers its end'])
  }
  for (const face of isMap ? svg.querySelectorAll('[data-node] .face') : []) {
    const { left, top: y, width, height } = face.getBoundingClientRect()
    const part = face.closest('[data-node]')
    // The arrow that ends on a bar where states meet can be wider than the bar.
    const isBar = Math.min(width, height) < 10
    const isClear = (element) => part.contains(element) || (isBar && element?.closest('[data-terminal]'))
    if ([[0.5, 0.5], [0.3, 0.3], [0.7, 0.7]].some(([a, b]) => !isClear(top(left + width * a, y + height * b))))
      problems.push([nameOf(part), 'something covers it'])
  }
  return problems
}

/** Reads the colors at a spot row by row, for comparing two of them later. `isUpright` reads it column by column. */
function patchOf(shot, { x, y, w, h, isUpright = false }) {
  const colors = []
  for (let row = 0; row < h; row += 0.5) for (let column = 0; column < w; column += 0.5)
    colors.push((isUpright ? shot.at(x + row, y + column) : shot.at(x + column, y + row)) ?? shot.at(0, 0))
  return colors
}

/** The sample at the start of each entry of a legend, without its words. */
function samplesIn(svg, shot) {
  return [...svg.querySelectorAll('[data-legend] > g')].map((entry) => {
    const { e: x, f: y } = entry.getScreenCTM()
    const words = [...entry.querySelectorAll('text')].filter((text) =>
      Number(text.getAttribute('x')) >= 20 && !text.hasAttribute('text-anchor'))
    const room = Math.min(38, Math.min(...words.map((text) => Number(text.getAttribute('x')))) - 2)
    const colors = patchOf(shot, { x: x - 3, y: y - 4, w: 41, h: 30 })
    const paper = shot.at(0, 0)
    return {
      name: words.map((text) => text.textContent).join(' '),
      patch: colors.map((color, i) => (i % 82) / 2 < room + 3 ? color : paper),
    }
  })
}

/** Measures one drawing in a theme, with the same one in Relay's own look under it. */
async function measure({ theme, usual, links, mine, spots, slack, isMap, isStill }) {
  const pair = document.querySelector('#pair')
  pair.innerHTML = usual + theme
  const [own, svg] = pair.children
  const boxes = [...own.querySelectorAll('text')].map((text) => text.getBoundingClientRect())
  const bare = await photograph(svg, (copy) => {
    for (const word of copy.querySelectorAll('text, tspan')) word.setAttribute('fill', 'none')
  })
  const groups = [...own.querySelectorAll('[data-group] > rect, [data-group] > .shell > rect')]
    .map((line) => line.getBoundingClientRect())
  const words = await behindWords(svg, bare, groups)
  // The band of color under a line of a chart has the line itself to be seen by.
  const lines = [...own.querySelectorAll('[data-stroke]:not(text, g.face [data-stroke=own])')].filter((line) =>
    line.getTotalLength && !/hatch|quiet|paper/i.test(line.dataset.stroke) &&
    Number(line.getAttribute('stroke-width') ?? 1) >= 1)
  const samples = svg.querySelector('[data-legend]') ? samplesIn(svg, await photograph(svg)) : []
  const place = movedIn(svg, own, slack)
  const ends = links ? looseEnds(svg, own, bare, links) : []
  const covered = coveredIn(svg, isMap)
  const weights = Object.fromEntries([...svg.querySelectorAll('[data-route] path')].map((path) =>
    [nameOf(path), Number(path.getAttribute('stroke-width'))]))
  // What is on top of a line is a question about Relay's own drawing.
  svg.style.display = 'none'
  const mineIn = (id) => own.querySelector(`[data-node="${CSS.escape(id)}"] .face`)
  const painted = mine.filter(({ id }) => mineIn(id))
  const said = {
    place, ends, covered, words: faintWords(words),
    lines: lines.flatMap((line) => {
      const share = visible(line, bare, boxes)
      const seen = `only ${Math.round(share * 100)}% of a line can be seen (${line.dataset.stroke})`
      return isSeen(line, share) ? [] : [[nameOf(line), seen]]
    }),
    mine: painted.flatMap(({ id, fill, line }) => {
      const [flat, ink] = [colorOf(fill), colorOf(line)]
      const spotted = words.filter(({ word }) => isStill && nameOf(word) === id && !word.closest('[data-legend]'))
        .filter(({ behind, all }) => (behind.get(flat) ?? 0) < all * 0.99)
        .map(({ word }) => [id, `“${word.textContent}” isn’t on the author’s flat ${fill}`])
      const points = along(mineIn(id), 6)
      const drawn = points.filter(({ x, y, across: [dx, dy] }) =>
        [-3, -2, -1, -0.5, 0, 0.5, 1, 2, 3].some((by) => bare.at(x + dx * by, y + dy * by) === ink))
      return drawn.length >= points.length * 0.7 ? spotted
        : [...spotted, [id, `the author’s line ${line} isn’t around it`]]
    }),
    ids: [...svg.querySelectorAll('[id]:not(#relay-title, #relay-desc)')]
      .map(({ id }) => ['the drawing', `a new ID, ${id}`]),
  }
  const patches = Object.fromEntries(Object.entries(spots).map(([name, spot]) => [name, patchOf(bare, spot)]))
  return { said, weights, samples, patches }
}

/** Shows a page's figure as a reader with forced colors or a printer gets it. */
async function measureFigure({ picture, inParts }) {
  const main = document.querySelector('main')
  const drawings = [...main.querySelectorAll('.relay-map svg')].filter((svg) => svg.clientWidth)
  const problems = []
  if (inParts) for (const text of drawings.flatMap((svg) => [...svg.querySelectorAll('[data-node] text')])) {
    const part = text.closest('[data-node]')
    const face = part.querySelector('.face')
    // A bar where states meet has its words beside it, and the face of a chart is the whole drawing.
    if (!face || face.tagName === 'g' || face.getBBox().width < 40) continue
    const [inner, outer] = [text.getBoundingClientRect(), face.getBoundingClientRect()]
    if (inner.left < outer.left - 1 || inner.right > outer.right + 1 ||
      inner.top < outer.top - 1 || inner.bottom > outer.bottom + 1)
      problems.push([nameOf(text), `“${text.textContent}” is outside its part`])
  }
  if (picture) {
    const image = new Image()
    image.src = 'data:image/png;base64,' + picture
    await image.decode()
    const shot = pixelsOf(image, image.naturalWidth, image.naturalHeight)
    // A wide drawing scrolls on a phone, and only what is in the window can be seen.
    const shown = main.querySelector('.relay-map').getBoundingClientRect()
    const inWindow = { ...shot, at: (x, y) => x > shown.left + 4 && x < shown.right - 4 ? shot.at(x, y) : undefined }
    const words = [...main.querySelectorAll('.relay-map text')].map((text) => text.getBoundingClientRect())
    const lines = drawings.flatMap((svg) => [
      ...svg.querySelectorAll('[data-node] .face:not(g), [data-route] path'),
      ...[...svg.querySelectorAll('[data-group]')]
        .map((group) => group.querySelector('.face') ?? group.querySelector('rect')),
    ]).filter(Boolean)
    for (const line of lines) {
      // The face of a task is its whole row, which has no outline.
      if (line.closest('[data-task]') || line.matches('.face[fill=none]:not([stroke]):not(.shell *)')) continue
      const share = visible(line, inWindow, words)
      const outline = line.parentElement.querySelector(':scope > [stroke-dasharray]') ?? line
      if (!isSeen(outline, share))
        problems.push([nameOf(line), `only ${Math.round(share * 100)}% of its line can be seen`])
    }
  }
  return problems
}

/** Plays a figure to its end step by step, and back again. Returns the markup of its map at each step, both ways. */
async function walk(html, times) {
  const main = document.querySelector('main')
  main.innerHTML = html
  const loaded = await relay.loadPlayers(main)
  const mounted = relay.mount(main.querySelector('figure'))
  if (!loaded.ok || !mounted.ok) throw new Error(JSON.stringify([loaded, mounted]))
  const at = (time) => {
    const went = mounted.value.seek(time)
    if (!went.ok) throw new Error(JSON.stringify(went.diagnostics))
    return main.querySelector('.relay-map').innerHTML
  }
  const there = times.map(at)
  const back = times.toReversed().map(at).toReversed()
  mounted.value.destroy()
  return { there, back }
}

const inPage = [nameOf, photograph, pixelsOf, luminance, contrastOf, colorOf, `const hexOf = ${hexOf}`, along,
  isUnder, visible, isSeen, placesIn, movedIn, looseEnds, behindWords, faintWords, coveredIn, patchOf, samplesIn]

/* The rest runs in Node. */

/** Draws one document in a theme and in Relay's own look: every view, step, width and mode. */
async function draw(theme, document) {
  const scenes = await scenesOf(document.markdown)
  const fences = document.markdown.match(/^```mermaid$/gm).length
  assert.ok(scenes.length >= fences, `${document.name} doesn’t draw all its diagrams`)
  return scenes.flatMap((scene) => {
    const [worn, options] = dressed(theme, scene)
    const steps = [undefined, ...(scene.story?.steps ?? []).map(({ id }) => id)]
    return ['light', 'dark'].flatMap((mode) => ['wide', 'compact'].flatMap((layout) => steps.map((step) => ({
      theme, document, scene, mode, layout, step,
      own: value(renderSvg(scene, { layout, mode, step })),
      svg: value(renderSvg(worn, { layout, mode, step, ...options })),
    }))))
  })
}

const drawn = new Map()
/** Returns the drawings of a theme, of all documents or the ones named. It draws each document once. */
export async function drawingsOf(theme, names = documents.map(({ name }) => name)) {
  const made = documents.filter(({ name }) => names.includes(name)).map((document) => {
    const key = theme + ' ' + document.name
    if (!drawn.has(key)) drawn.set(key, draw(theme, document))
    return drawn.get(key)
  })
  return (await Promise.all(made)).flat()
}

/** Where to look for each part or link that a document compares. Every spot is the top left corner of an outline. */
function spotsIn({ document: { pairs = [], turns = [] }, scene, layout }) {
  const { boxes, groups, routes, plan } = scene.layouts[layout]
  const names = new Set([...pairs.flatMap(([a, b]) => [a, b]), ...turns.map(([name]) => name)])
  const spotOf = (name) => {
    const route = routes.find(({ key }) => key === name)
    if (route) {
      const [a, b] = route.points
      const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2]
      return a.y === b.y ? { x: x - 2, y: y - 6, w: 4, h: 12 } : { x: x - 6, y: y - 2, w: 4, h: 12, isUpright: true }
    }
    const task = plan && plan.rows[scene.nodes.findIndex(({ id }) => id === name)]?.bar
    const at = task ?? [...boxes, ...groups].find(({ id }) => id === name)
    // Icons and words start 14 px from the edge. The bars of a plan are equally high, and a print can be below one.
    return at && { x: at.x - 4, y: at.y - 4, w: 15, h: task ? at.h + 8 : Math.min(at.h, 36) }
  }
  return Object.fromEntries([...names].map((name) => [name, spotOf(name)]).filter(([, spot]) => spot))
}

const measured = new WeakMap()
/** Measures a drawing once, whichever check asks first. */
function measurementOf(drawing) {
  if (!measured.has(drawing)) measured.set(drawing, onPage(async (page) => {
    const { scene, svg, own, layout, document } = drawing
    const isFlow = scene.type !== 'sequence' && !scene.picture && !scene.plan
    const input = {
      theme: svg, usual: own, spots: spotsIn(drawing), isMap: !scene.picture && !scene.plan, isStill: !scene.story,
      links: isFlow ? Object.fromEntries(scene.edges.map(({ id, from, to }) => [id, [from, to]])) : null,
      mine: (document.mine ?? []).map((id) => ({ id, fill: ownFill, line: ownLine })),
      // The end of a link moves off the print under a current state. A larger mark moves a little along its message.
      slack: scene.type === 'state' ? 7 : 4,
    }
    const { width, height } = scene.layouts[layout]
    await page.setViewportSize({ width: Math.ceil(width) + 20, height: Math.ceil(height) + 400 })
    return page.evaluate(measure, input)
  }))
  return measured.get(drawing)
}

/** Says where a problem is: the theme, the diagram, the mode, the width, the step and the part. */
function report({ theme, document, scene, mode, layout, step }, [part, problem]) {
  const view = scene.path === 'diagram' ? '' : ' ' + scene.path
  return `${theme}, ${document.name}${view}, ${mode}, ${layout}${step ? ', step ' + step : ''}, ${part}: ${problem}`
}

/** A check that looks at one drawing at a time, from what the page measured. */
const each = (find) => async (drawings) => (await Promise.all(drawings.map(async (drawing) =>
  find(await measurementOf(drawing), drawing).map((problem) => report(drawing, problem))))).flat()

/** Two links that run side by side leave at least this much between them, in pixels. */
const leastGap = 1.5

function touching({ weights }, { scene, layout }) {
  const stretches = scene.layouts[layout].routes.flatMap(({ key, points }) =>
    points.slice(1).map((end, i) => ({ key, start: points[i], end })))
  const run = ({ start, end }, axis) => [Math.min(start[axis], end[axis]), Math.max(start[axis], end[axis])]
  return stretches.flatMap((a, i) => stretches.slice(i + 1).flatMap((b) => ['xy', 'yx'].flatMap(([along, across]) => {
    const isStraight = ({ start, end }) => start[across] === end[across] && start[along] !== end[along]
    if (a.key === b.key || !isStraight(a) || !isStraight(b)) return []
    const [[from, to], [next, last]] = [run(a, along), run(b, along)]
    if (Math.min(to, last) <= Math.max(from, next)) return []
    const gap = Math.abs(a.start[across] - b.start[across]) - (weights[a.key] + weights[b.key]) / 2
    return gap >= leastGap ? [] : [[a.key, `${gap.toFixed(1)} px from ${b.key}, which runs beside it`]]
  })))
}

/** How light a color looks, from 0 to 100. */
function lightness(color) {
  const [r, g, b] = [color & 255, (color >> 8) & 255, color >> 16].map((byte) =>
    byte <= 10 ? byte / 255 / 12.92 : ((byte / 255 + 0.055) / 1.055) ** 2.4)
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return light > 0.008856 ? 116 * Math.cbrt(light) - 16 : 903.3 * light
}

/**
 * How much two patches differ in gray, as the pixels that would have to turn from black to white. Two grays
 * closer than 5 of 100 look the same side by side.
 */
function difference(a, b) {
  const steps = a.map((color, i) => color === b[i] ? 0 : Math.abs(lightness(color) - lightness(b[i])))
  return steps.reduce((sum, step) => sum + (step < 5 ? 0 : step), 0) / 100 / 4
}

const leastBetween = { samples: 5, parts: 6, links: 1 }

async function alikeSamples(drawings) {
  const { theme } = drawings[0]
  const plain = new Map()
  for (const drawing of await drawingsOf(theme, ['parts']))
    for (const { name, patch } of (await measurementOf(drawing)).samples)
      if (name === 'does work') plain.set(drawing.mode, patch)
  return each(({ samples }, { mode }) => {
    const hasPlain = samples.some(({ name }) => name === 'does work')
    const others = hasPlain ? samples : [...samples, { name: 'a plain part', patch: plain.get(mode) }]
    return samples.flatMap(({ name, patch }, i) => others.slice(i + 1).flatMap((other) => {
      const apart = difference(patch, other.patch)
      return apart >= leastBetween.samples ? []
        : [['the legend', `“${name}” looks like “${other.name}” in gray (${apart.toFixed(1)})`]]
    }))
  })(drawings)
}

/** Compares two spots of one drawing. A pair with a step only means two things at that step. */
const alikePairs = each(({ patches }, { document: { pairs = [] }, step }) => pairs.flatMap(([a, b, at]) => {
  if (!patches[a] || !patches[b] || (at && at !== step)) return []
  const size = Math.min(patches[a].length, patches[b].length)
  const apart = difference(patches[a].slice(0, size), patches[b].slice(0, size))
  return apart >= leastBetween[a.includes('>') ? 'links' : 'parts'] ? []
    : [[a, `it looks like ${b} (${apart.toFixed(1)})`]]
}))

/** Compares one spot at two steps. */
async function alikeSteps(drawings) {
  const problems = []
  for (const drawing of drawings) for (const [name, now, later] of drawing.document.turns ?? []) {
    if (drawing.step !== now) continue
    const { scene, mode, layout } = drawing
    const other = drawings.find((one) =>
      one.scene === scene && one.mode === mode && one.layout === layout && one.step === later)
    const [here, there] = await Promise.all([drawing, other].map(measurementOf))
    const apart = difference(here.patches[name], there.patches[name])
    if (apart < leastBetween[name.includes('>') ? 'links' : 'parts'])
      problems.push(report(drawing, [name, `it looks as it does at rest (${apart.toFixed(1)})`]))
  }
  return problems
}

/** Finds a figure's lines that forced colors hide, and words that leave their part on screen or on paper. */
async function lostOnPage(drawings) {
  const stills = drawings.filter(({ step }) => !step)
  return (await Promise.all(stills.map((drawing) => onPage(async (page) => {
    const { theme, scene, mode, layout } = drawing
    const [worn, options] = dressed(theme, scene)
    const html = drawing.figure ?? value(renderFigure(worn, { instanceId: 'checked', ...options }))
    await page.setViewportSize({ width: layout === 'wide' ? 1152 : 390, height: 900 })
    await page.emulateMedia({ colorScheme: mode, forcedColors: 'active', media: 'screen' })
    await page.evaluate((html) => { document.querySelector('main').innerHTML = html }, html)
    const picture = (await page.screenshot({ fullPage: true })).toString('base64')
    const problems = await page.evaluate(measureFigure, { picture, inParts: true })
    await page.emulateMedia({ colorScheme: mode, forcedColors: 'none', media: 'print' })
    const printed = await page.evaluate(measureFigure, { inParts: true })
    await page.emulateMedia({ colorScheme: null, forcedColors: 'none', media: 'screen' })
    return [...problems.map(([part, problem]) => [part, problem + ' with forced colors']),
      ...printed.map(([part, problem]) => [part, problem + ' in print'])].map((problem) => report(drawing, problem))
  })))).flat()
}

/** Finds steps that look different when a reader comes back to them. */
async function changedOnReturn(drawings) {
  const played = drawings.filter(({ scene, step }) => scene.story && !step)
  return (await Promise.all(played.map((drawing) => onPage(async (page) => {
    const { theme, scene, mode, layout } = drawing
    const [worn, options] = dressed(theme, scene)
    const html = value(renderFigure(worn, { instanceId: 'played', mode, ...options }))
    await page.setViewportSize({ width: layout === 'wide' ? 1152 : 390, height: 900 })
    const { steps } = scene.story
    const { there, back } = await (drawing.walked ?? ((go) => go()))(() =>
      page.evaluate(`(${walk})(${JSON.stringify(html)}, ${JSON.stringify(steps.map(({ settleAt }) => settleAt))})`))
    return steps.flatMap(({ id }, i) => there[i] === back[i] ? []
      : [report({ ...drawing, step: id }, ['the drawing', 'going back to this step draws it differently'])])
  })))).flat()
}

/** Each check by what holds when it passes. It takes drawings and returns a line for each problem. */
export const checks = {
  'every word, part and link is where Relay’s own look has it': each(({ said }) => said.place),
  'links side by side have a gap, and every end meets its part': each((found, drawing) =>
    [...touching(found, drawing), ...found.said.ends]),
  'every word and line can be read against what is behind it': each(({ said }) => [...said.words, ...said.lines]),
  'the samples of a legend differ in gray': alikeSamples,
  'parts and links that mean two things look like two things': alikePairs,
  'an author’s colors stay whole': each(({ said }) => said.mine),
  'what is current looks different from the same thing at rest': alikeSteps,
  'nothing covers a word, an end of a link or a part': each(({ said }) => said.covered),
  'forced colors, paper and a missing font lose nothing': lostOnPage,
  'going back to a step draws it as going forward did': changedOnReturn,
  'a drawing has no ID of its own and is at most twice as large': each(({ said }, { svg, own }) => {
    const times = gzipSync(svg).length / gzipSync(own).length
    return times <= 2 ? said.ids : [...said.ids, ['the drawing', `${times.toFixed(2)} times as large as Relay’s own`]]
  }),
}

/**
 * Registers one test for each check, for a theme by its name.
 *
 * @param known - Problems a theme already has, as patterns by the name of the check. One that is gone fails too, so
 * the list never outlives them.
 */
export function checkTheme(theme, known = {}) {
  for (const [name, find] of Object.entries(checks)) test(`${theme}: ${name}`, async () => {
    const problems = await find(await drawingsOf(theme))
    const expected = known[name] ?? []
    const others = problems.filter((problem) => !expected.some((pattern) => pattern.test(problem)))
    assert.equal(others.length, 0, [`${others.length} problems`, ...others.slice(0, 40)].join('\n'))
    const gone = expected.filter((pattern) => !problems.some((problem) => pattern.test(problem)))
    assert.deepEqual(gone, [], 'gone from the drawings')
  })
}
