/**
 * The checks every theme has to pass, whatever it looks like. `checkTheme('press')` in a test file runs all of them.
 *
 * A drawing in a theme is held against the same drawing in Relay's own look, and against the pixels Chromium shows.
 * Only checks that measure a drawing need the browser. The combination tests use the SVG alone.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { after, test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scenesOf } from './look-fixtures.mjs'
import { documents, ownFill, ownLine } from './theme-documents.mjs'
import { inPage, measure, measureFigure, walk } from './theme-page.mjs'

const css = ['figure', 'interactive']
  .map((name) => readFileSync(new URL(import.meta.resolve(`@steamfield/relay/${name}.css`)), 'utf8')).join('\n')

const free = []
const waiting = []
let browser, opening
async function openBrowser() {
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
}
after(() => browser?.close())

/** Runs work on the next free page. */
async function onPage(work) {
  await (opening ??= openBrowser())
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

const label = (theme) => typeof theme === 'string' ? theme : JSON.stringify(theme)

/** What a renderer takes to draw in a theme. Relay's own look is what it draws without one. */
const optionsFor = (theme) => theme === 'switchboard' ? {} : { theme }

/** Draws one document in a theme and in Relay's own look: every view, step, width and mode. */
async function draw(theme, document) {
  const scenes = await scenesOf(document.markdown)
  const fences = document.markdown.match(/^```mermaid$/gm).length
  assert.ok(scenes.length >= fences, `${document.name} doesn’t draw all its diagrams`)
  return scenes.flatMap((scene) => {
    const steps = [undefined, ...(scene.story?.steps ?? []).map(({ id }) => id)]
    return ['light', 'dark'].flatMap((mode) => ['wide', 'compact'].flatMap((layout) => steps.map((step) => ({
      theme, document, scene, mode, layout, step,
      own: value(renderSvg(scene, { layout, mode, step })),
      svg: value(renderSvg(scene, { layout, mode, step, ...optionsFor(theme) })),
    }))))
  })
}

const drawn = new Map()
/** Returns the drawings of a theme, of all documents or the ones named. It draws each document once. */
export async function drawingsOf(theme, names = documents.map(({ name }) => name)) {
  const made = documents.filter(({ name }) => names.includes(name)).map((document) => {
    const key = JSON.stringify(theme) + ' ' + document.name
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
  return `${label(theme)}, ${document.name}${view}, ${mode}, ${layout}${step ? ', step ' + step : ''}, ${part}: ${problem}`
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

/** Compares what a legend shows. A chart's own legend only names its colors, which repeat in every look. */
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
    const html = drawing.figure ?? value(renderFigure(scene, { instanceId: 'checked', ...optionsFor(theme) }))
    await page.setViewportSize({ width: layout === 'wide' ? 1152 : 390, height: 900 })
    await page.emulateMedia({ colorScheme: mode, forcedColors: 'active', media: 'screen' })
    await page.evaluate((html) => { document.querySelector('main').innerHTML = html }, html)
    const look = async () => {
      const picture = (await page.screenshot({ fullPage: true })).toString('base64')
      return page.evaluate(measureFigure, { picture, inParts: true })
    }
    let problems = await look()
    // On a busy machine a picture can be taken before the page is painted. A line that is really hidden stays hidden.
    if (problems.length) problems = await look()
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
    const html = value(renderFigure(scene, { instanceId: 'played', mode, ...optionsFor(theme) }))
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
 * A problem in every look, for its list of known ones: an author's color behind a box or a `rect` is kept clear of
 * words and links, but not of the lines around it.
 */
export const linesOnAuthorsGround = /, blocks, .*, (Shop|a path): only \d+% of a line can be seen \(border\)$/

/**
 * Registers one test for each check, for a theme by its name.
 *
 * @param known - Problems a theme already has, as patterns by the name of the check. One that is gone fails too, so
 * the list never outlives them.
 */
export function checkTheme(theme, known = {}) {
  for (const [name, find] of Object.entries(checks)) test(`${label(theme)}: ${name}`, async () => {
    const problems = await find(await drawingsOf(theme))
    const expected = known[name] ?? []
    const others = problems.filter((problem) => !expected.some((pattern) => pattern.test(problem)))
    assert.equal(others.length, 0, [`${others.length} problems`, ...others.slice(0, 40)].join('\n'))
    const gone = expected.filter((pattern) => !problems.some((problem) => pattern.test(problem)))
    assert.deepEqual(gone, [], 'gone from the drawings')
  })
}
