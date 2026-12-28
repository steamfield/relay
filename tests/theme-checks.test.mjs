/** Every theme passes the same checks, and each check finds the mistakes it is there for. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderFigure } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { checks, checkTheme, drawingsOf, linesOnAuthorsGround } from './theme-checks.mjs'

const [places, links, contrast, legend, pairs, authored, current, covered, page, steps, size] = Object.keys(checks)

checkTheme('switchboard', {
  [contrast]: [
    // The fold of a note is 2.6:1 on a dark page. How much of it there is depends on the width of the words.
    /, dark, .*: only (2[05]|3\d|4[0-5])% of a line can be seen \(border\)$/,
    linesOnAuthorsGround,
    // On a dark page a pale color of an author's comes too close to the light outline around it.
    /^switchboard, colors\.md, dark, .*, (payments|stock): only 5\d% of a line can be seen \(stroke\)$/,
    /^switchboard, pie, dark, .*, picture: only \d+% of a line can be seen \(stroke\)$/,
  ],
})

/** Finds one drawing in Relay's own look: a view of a document, light and wide unless it says otherwise. */
async function drawingOf(name, { path = '', mode = 'light', layout = 'wide', step } = {}) {
  const found = (await drawingsOf('switchboard', [name])).find((drawing) => drawing.scene.path.endsWith(path) &&
    drawing.mode === mode && drawing.layout === layout && drawing.step === step)
  assert.ok(found, name)
  return found
}

/** Changes the markup of one part or link, from its own name to the next one like it. */
const inside = (attribute, id, change) => (svg) => {
  const from = svg.indexOf(`data-${attribute}="${id}"`)
  assert.ok(from >= 0, id)
  const next = svg.indexOf(`data-${attribute}="`, from + 1)
  const to = next < 0 ? svg.length : next
  return svg.slice(0, from) + change(svg.slice(from, to)) + svg.slice(to)
}
const swap = (from, to) => (markup) => markup.replace(from, to)
const atEnd = (markup) => (svg) => svg.replace(/<\/svg>$/, markup + '</svg>')
/** Draws a white square over a place that a pattern finds, at the end of the drawing. */
const cover = (place, from, size) => (svg) => {
  const [, x, y] = place.exec(svg)
  const [left, top] = [Number(x) + from, Number(y) + from]
  return atEnd(`<rect x="${left}" y="${top}" width="${size}" height="${size}" fill="#ffffff"/>`)(svg)
}

/** Swaps the sample of one entry in a legend for another. */
const sampleAs = (words, other) => (svg) => {
  const sampleOf = (name) => new RegExp(`<g transform="[^"]*">((?:(?!<text).)*)<text [^>]*>${name}</text>`).exec(svg)
  const [entry, sample] = sampleOf(words)
  return svg.replace(entry, entry.replace(sample, other.startsWith('<') ? other : sampleOf(other)[1]))
}

for (const [mistake, check, where, change, problem] of [
  ['a moved word', places, ['parts', { path: 'shop' }],
    inside('node', 'stock', swap(/<text x="(\d+)/, (_, x) => `<text x="${Number(x) + 3}`)),
    /, stock: Stock at .*, not Stock at /],
  ['a moved part', places, ['parts', { path: 'shop', layout: 'compact' }],
    inside('node', 'till', swap(/translate\((\d+)/, (_, x) => `translate(${Number(x) + 2}`)), /, till: its outline at /],
  ['a link that turns somewhere else', places, ['order', { mode: 'dark' }],
    swap(/(<g data-route="check>refunded".*?Q)(\d+)/, (_, before, x) => before + (Number(x) + 4)),
    /, check>refunded: its turns at /],
  ['a straight link that starts too late', places, ['parts', { path: 'shop' }],
    inside('route', 'door>till', swap(/ d="M(\d+) (\d+)/, (_, x, y) => ` d="M${x} ${Number(y) + 8}`)),
    /, door>till: its start at /],
  ['a link whose group moved', places, ['parts', { path: 'shop' }],
    inside('route', 'door>till', swap('">', '" transform="translate(6 0)">')), /, door>till: its start at /],
  ['an arrow whose group moved', places, ['parts', { path: 'shop' }],
    inside('terminal', 'door>till', swap('" ', '" transform="translate(6 0)" ')), /, door>till: its end at /],
  ['links of 9 px', links, ['class', { layout: 'compact' }],
    (svg) => svg.replace(/(<g data-route="[^"]*"><path [^>]*stroke-width=")[\d.]+/g, '$19'),
    /, Animal>\w+: -1\.0 px from Animal>\w+, /],
  ['an arrow that stops before its part', links, ['parts', { path: 'shop' }],
    inside('terminal', 'door>till', swap(/translate\((\d+) (\d+)\)/, (_, x, y) => `translate(${x} ${y - 6})`)),
    /, door>till: an end is 6\.0 px from its part$/],
  ['gray words on dots', contrast, ['parts', { path: 'shop', mode: 'dark' }],
    inside('node', 'till', (part) => part.replace('<g transform="translate(0 0)"',
      [19, 24, 29].map((y) => `<path d="M6 ${y}H70" stroke="#6b7a74" stroke-width="4" ` +
        'stroke-linecap="round" stroke-dasharray="0 5.5"/>').join('') + '$&')
      .replace(/(<text [^>]*fill=")#\w+/, '$1#96a8a1')), /, till: “Till” is \d\.\d\d:1, #96a8a1 on #6b7a74$/],
  ['a part without an outline', contrast, ['parts', { path: 'shop' }],
    inside('node', 'till', swap(/ stroke="[^"]*"/, '')), /, till: only 0% of a line can be seen \(stroke\)$/],
  ['a link too pale to see', contrast, ['blocks', { layout: 'compact' }],
    inside('route', 'buyer>shop', swap(/ stroke="[^"]*"/, ' stroke="#d0d6d3"')),
    /, buyer>shop: only \d+% of a line can be seen/],
  ['two samples alike', legend, ['parts', { path: 'shop' }], sampleAs('keeps data', 'background work'),
    /, the legend: “(keeps data|background work)” looks like “(keeps data|background work)” in gray \(0\.0\)$/],
  ['a sample that only its hue tells from a plain part', legend, ['state', { mode: 'dark' }],
    sampleAs('Paid by card', '<rect fill="#2b2438" stroke="#a9bbb2" stroke-width="1.25" width="30" height="20" rx="3"/>'),
    /, the legend: “Paid by card” looks like “a plain part” in gray \(\d\.\d\)$/],
  ['a framed part without its second line', pairs, ['parts', { path: 'shop' }],
    inside('node', 'frame', swap(/<rect [^>]*x="5" y="5"[^>]*>/, '')), /, till: it looks like frame \(0\.0\)$/],
  ['a main link as thin as the others', pairs, ['parts', { path: 'shop', layout: 'compact' }],
    inside('route', 'till>stock', (link) => link.replace(/stroke="[^"]*"/, 'stroke="#36443e"')
      .replace('stroke-width="2"', 'stroke-width="1.5"')),
    /, till>stock: it looks like till>frame /],
  ['a critical task like any other', pairs, ['gantt', { mode: 'dark' }],
    (svg) => svg.replaceAll('stroke-width="3"', 'stroke-width="1.25"'),
    /, rest: it looks like urgent /],
  ['an author’s color in dots', authored, ['parts', { path: 'shop' }],
    inside('node', 'paid', swap(/<g transform="translate\(0 0\)"/, '<path d="M6 24H90" stroke="#ffffff" stroke-width="3" ' +
      'stroke-linecap="round" stroke-dasharray="0 5.5"/>$&')),
    /, paid: “Paid” isn’t on the author’s flat #f6d58a$/],
  ['an author’s line in another color', authored, ['class', { layout: 'compact', mode: 'dark' }],
    inside('node', 'Zebra', (part) => part.replaceAll('stroke="#c2417c"', 'stroke="#a9bbb2"')),
    /, Zebra: the author’s line #c2417c isn’t around it$/],
  ['something over an arrow', covered, ['parts', { path: 'shop' }],
    cover(/data-terminal="door>till".*?translate\((\d+) (\d+)\)/, -7, 14), /, door>till: something covers its end$/],
  ['something over a part and its words', covered, ['parts', { path: 'shop' }],
    cover(/data-node="bank".*?translate\((\d+) (\d+)\)/, 6, 60), /, bank: something covers “Bank”$/],
  ['a new ID', size, ['pie'], atEnd('<g id="dots"/>'), /, the drawing: a new ID, dots$/],
  ['a drawing three times as large', size, ['er'],
    (svg) => {
      const noise = Array.from({ length: svg.length / 4 }, (_, i) => 'L' + ((i * 7919 * i) % 9973))
      return atEnd(`<path fill="none" d="${noise.join(' ')}"/>`)(svg)
    },
    /, the drawing: \d\.\d\d times as large as Relay’s own$/],
]) test(`${mistake}: found, with the place it is in`, async () => {
  const drawing = await drawingOf(...where)
  const svg = change(drawing.svg.replaceAll('&gt;', '>')).replace(/(data-(?:route|terminal)="[^"]*)>/g, '$1&gt;')
  assert.notEqual(svg, drawing.svg)
  const found = await checks[check]([{ ...drawing, svg }])
  const { mode, layout } = drawing
  assert.ok(found.some((line) => problem.test(line)), found.join('\n') || 'nothing found')
  for (const line of found) assert.match(line, new RegExp(`^switchboard, ${where[0]}[^,]*, ${mode}, ${layout}, `))
})

test('a current state drawn as it is at rest: found, with its step', async () => {
  const drawings = await drawingsOf('switchboard', ['order'])
  const at = (step) => drawings.find((drawing) =>
    drawing.step === step && drawing.mode === 'light' && drawing.layout === 'wide')
  const found = await checks[current]([{ ...at('pay'), svg: at('pack').svg }, at('pack'), at('deliver')])
  assert.deepEqual(found, ['switchboard, order, light, wide, step pay, paid: it looks as it does at rest (0.0)'])
})

test('on a page, a hidden outline and a word outside its part: found, on screen and in print', async () => {
  const drawing = await drawingOf('parts', { path: 'shop' })
  const html = value(renderFigure(drawing.scene, { instanceId: 'checked' }))
  const figure = [
    inside('node', 'round', swap(/ stroke="[^"]*" data-stroke="[^"]*"/, '')),
    inside('node', 'pill', swap(/<text x="\d+/, '<text x="300')),
  ].reduce((markup, change) => change(markup), html.slice(html.indexOf('data-layout="wide"')))
  const found = await checks[page]([{ ...drawing, figure: html.slice(0, html.indexOf('data-layout="wide"')) + figure }])
  assert.deepEqual(found.map((line) => line.replace(/only \d% /, 'none ')), [
    'switchboard, parts shop, light, wide, pill: “Till” is outside its part with forced colors',
    'switchboard, parts shop, light, wide, round: none of its line can be seen with forced colors',
    'switchboard, parts shop, light, wide, pill: “Till” is outside its part in print',
  ])
})

test('on a page, a drawing that is hidden: found, on screen and in print', async () => {
  const drawing = await drawingOf('parts', { path: 'shop' })
  const html = value(renderFigure(drawing.scene, { instanceId: 'checked' }))
  for (const hidden of ['display:none', 'visibility:hidden', 'opacity:0']) {
    const figure = `<style>.relay-map svg{${hidden}!important}</style>${html}`
    assert.deepEqual(await checks[page]([{ ...drawing, figure }]), ['with forced colors', 'in print'].map((where) =>
      `switchboard, parts shop, light, wide, the drawing: it can’t be seen ${where}`), hidden)
  }
})

test('on a page, a part with dots and no outline: found with forced colors, which hide the dots', async () => {
  const drawing = (await drawingsOf('press', ['parts'])).find(({ scene, mode, layout, step }) =>
    scene.path.endsWith('shop') && mode === 'light' && layout === 'wide' && !step)
  const html = value(renderFigure(drawing.scene, { instanceId: 'checked', theme: 'press' }))
  const from = html.indexOf('data-layout="wide"')
  const figure = html.slice(0, from) +
    inside('node', 'stock', swap(/(<\w+ fill="none") stroke="[^"]*" data-stroke="stroke"/, '$1'))(html.slice(from))
  assert.notEqual(figure, html)
  assert.deepEqual(await checks[page]([drawing]), [])
  const found = await checks[page]([{ ...drawing, figure }])
  assert.deepEqual(found.map((line) => line.replace(/only \d% /, 'none ')),
    ['press, parts shop, light, wide, stock: none of its line can be seen with forced colors'])
})

test('a step that a reader comes back to and that looks different: found', async () => {
  const drawing = await drawingOf('story', { path: 'top', layout: 'compact' })
  const walked = async (walk) => {
    const { there, back } = await walk()
    return { there, back: back.with(1, back[1].replace('data-state="waiting"', 'data-state="idle"')) }
  }
  assert.deepEqual(await checks[steps]([{ ...drawing, walked }]),
    ['switchboard, story top, light, compact, step wait, the drawing: going back to this step draws it differently'])
})
