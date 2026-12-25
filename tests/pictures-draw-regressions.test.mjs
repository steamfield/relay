/** How Relay draws a pie, and what its parser of marked drawings lets through. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { marked } from '../dist/picture/marks.js'
import { dataRule } from '../dist/picture/data.js'
import { relayDrawing } from '../dist/picture/draw.js'
import { parseMarked } from '../dist/picture/svg.js'
import { paintedPieScene, pieDrawings, pieLayouts, pieTrees, pieView, shiftedDrawing } from './pictures-fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const graph = typeExamples.gitGraph.view
const script = (code) => 'data:text/javascript,' + encodeURIComponent(code)
/** Modules that are replaced when they load, by the end of their address. */
const replaced = new Map()
registerHooks({
  resolve(specifier, context, next) {
    const found = next(specifier, context)
    const replacement = [...replaced].find(([path]) => found.url.endsWith(path))
    return replacement ? { ...found, url: replacement[1](found.url), format: 'module' } : found
  },
})
const { compile, prepare } = await import('@steamfield/relay')
const { layout } = await import('@steamfield/relay/layout')

const drawingFile = '/dist/picture/mermaid.js'
/** Puts code around the real Mermaid's `render`, which it can call as `render(source, config)`. */
const renderWith = (body) =>
  replaced.set(drawingFile, (url) =>
    script(`import { load as real } from ${JSON.stringify(url + '?real')}
      export async function load() {
        const mermaid = await real()
        let down = 0
        const render = (source, config) => mermaid.render('p', source, { config })
        return { render: async (id, source, { config }) => { ${body} } }
      }`))

const summary = (result) => (result.ok ? result.value : result.diagnostics.map(({ code, message }) => ({ code, message })))

/** What runs in a thread of its own, where Mermaid hasn't loaded yet. */
const jobs = {
  draws: () => layout(pieView, 720),
  async 'loads again'() {
    replaced.set(drawingFile, () => 'file:///missing/drawing.js')
    const failed = await layout(graph, 720)
    replaced.delete(drawingFile)
    return { failed: summary(failed), later: (await layout(graph, 720)).ok }
  },
  async 'borrows the wide drawing'() {
    renderWith(`if (source.startsWith('gitGraph TB')) throw new Error('No room')
      return render(source, config)`)
    return summary(await prepare(graph, 720))
  },
  async 'has nothing to borrow'() {
    renderWith(`if (source.startsWith('gitGraph TB') && ++down > 1) throw new Error('No room')
      const drawn = await render(source, config)
      return { ...drawn, svg: drawn.svg.replace('font-size="15"', 'font-size="11"') }`)
    return summary(await prepare(graph, 720))
  },
  async 'is over a limit of Mermaid'() {
    renderWith(`throw Object.assign(new Error('Too much'), { code: 'LIMIT' })`)
    return summary(await layout(graph, 720))
  },
  async 'is too large'() {
    renderWith(`const drawn = await render(source, config)
      return { ...drawn, svg: drawn.svg.replace('</svg>', '<g/>'.repeat(66_000) + '</svg>') }`)
    return summary(await layout(graph, 720))
  },
  async 'has something new'() {
    renderWith(`const drawn = await render(source, config)
      return { ...drawn, svg: drawn.svg.replace('</svg>', '<image href="x"/></svg>') }`)
    return summary(await layout(graph, 720))
  },
}

async function inThread(job) {
  const worker = new Worker(new URL(import.meta.url), { workerData: job })
  try {
    const [answer] = await once(worker, 'message')
    return answer
  } finally {
    await worker.terminate()
  }
}

const withPicture = (changes) => ({ ...pieView, picture: { ...pieView.picture, ...changes } })
const withSlices = (names) =>
  withPicture({
    source: 'pie showData\n' + names.map((name, i) => `  "${name}" : ${i + 1}`).join('\n'),
    data: { kind: 'pie', slices: names.map((name, i) => ({ name, value: i + 1 })) },
  })
const drawn = async (view, width) => {
  const result = await layout(view, width)
  assert.ok(result.ok, JSON.stringify(result.diagnostics))
  return result.value
}
/** The smallest text as it's shown. */
const smallest = ({ picture: { svg, width } }) => {
  const natural = Number(/viewBox="\S+ \S+ (\d+)/.exec(svg)[1])
  return (Math.min(...[...svg.matchAll(/font-size="([\d.]+)"/g)].map(([, size]) => Number(size))) * width) / natural
}
/** The words of the legend, a line for each entry. */
const legend = ({ picture: { svg } }) =>
  [...svg.matchAll(/<text [^>]*text-anchor="start"[^>]*>(.*?)<\/text>/g)].map(([, words]) => words)
const swatches = ({ picture: { svg } }) => [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)"[^>]*fill="@face"/g)].map(([, x, y]) => [+x, +y])
const refusal = async (view, width = 720) => {
  const result = await layout(view, width)
  assert.equal(result.ok, false)
  const [{ code, message, repair }] = result.diagnostics
  return { code, message, repair }
}

if (isMainThread) defineTests()
else parentPort.postMessage(await jobs[workerData]())

function defineTests() {
  test('a pie has its legend beside it at its own size in a wide column', async () => {
    assert.deepEqual(await drawn(pieView, 720), pieLayouts.wide)
    assert.deepEqual(await drawn(pieView, 1088), pieLayouts.wide)
  })

  test('a prepared pie has a drawing for the page and one for a phone', async () => {
    const result = await prepare(pieView, 720)
    assert.ok(result.ok, JSON.stringify(result.diagnostics))
    assert.deepEqual(result.value.layouts, pieLayouts)
  })

  test('a pie that is too wide for its column with a legend beside it gets the legend below', async () => {
    const drawing = await drawn(withSlices(['A'.repeat(20), 'B']), 480)
    assert.deepEqual(swatches(drawing).map(([, y]) => y), [272, 312])
    assert.ok(smallest(drawing) >= 12)
    assert.ok(drawing.width <= 480)
  })

  test('a pie that fits in no arrangement keeps its size and scrolls', async () => {
    const view = withPicture({ data: {
      kind: 'pie', showsValues: true, slices: [{ name: 'W'.repeat(60), value: Number.MAX_VALUE }],
    } })
    const drawing = await drawn(view, 288)
    assert.ok(drawing.width > 288)
    assert.equal(smallest(drawing), 14)
    assert.equal(drawing.picture.width, drawing.width)
  })

  test('longer names wrap without shrinking on a phone', async () => {
    const result = await prepare(withSlices(['A label of some length, that needs more room to', 'B']), 720)
    assert.ok(result.ok, JSON.stringify(result.diagnostics))
    const { compact } = result.value.layouts
    assert.match(compact.picture.svg, /font-size="15"/)
    assert.ok(compact.width <= 328)
    assert.ok(smallest(compact) >= 12)
  })

  test('a left key moves below when the column is too narrow', async () => {
    const view = withPicture({ options: { legendPosition: 'left' } })
    const article = await drawn(view, 328)
    assert.deepEqual(swatches(article).map(([, y]) => y), [272, 312, 352, 392])
    assert.equal(swatches(await drawn(view, 720))[0][0], 4)
    const result = await prepare(view, 720)
    assert.ok(result.ok, JSON.stringify(result.diagnostics))
    assert.deepEqual(result.value.layouts.compact, pieLayouts.compact)
  })

  test('a half-radius hole keeps the authored outline width', async () => {
    const { picture } = await drawn(withPicture({ options: { donutHole: 0.5, pieStrokeWidth: 4 } }), 720)
    assert.match(picture.svg, /A56,56/)
    assert.match(picture.svg, /<path [^>]*stroke-width="4"/)
    assert.doesNotMatch(picture.svg, /<path [^>]*stroke-width="1\.25"/)
  })

  test('an author’s colors are roles of their own', async () => {
    const drawing = await drawn(withPicture({ own: paintedPieScene.picture.own }), 720)
    assert.deepEqual(drawing, paintedPieScene.layouts.wide)
  })

  test('an author’s color that is also a marker stays the author’s', async () => {
    const [slice] = paintedPieScene.picture.own
    const { picture } = await drawn(withPicture({ own: [{ ...slice, name: 'pie2', color: '#0b0001' }] }), 720)
    const slices = [...picture.svg.matchAll(/<path [^>]*fill="(@(?:fill|own)\d+)"/g)].map(([, role]) => role)
    assert.deepEqual(slices, ['@fill1', '@own0', '@fill3', '@fill4'])
    assert.doesNotMatch(picture.svg, /#/)
  })

  const percentages = ({ picture: { svg } }) => [...svg.matchAll(/>([\d.]+%)<\/text>/g)].map(([, words]) => words)
  const withValues = (values) => {
    const view = withSlices(values.map((_, i) => 'Slice ' + i))
    const slices = values.map((value, i) => ({ name: 'Slice ' + i, value }))
    const source = 'pie showData\n' + slices.map(({ name, value }) => `  "${name}" : ${value}`).join('\n')
    return { ...view, picture: { ...view.picture, source, data: { kind: 'pie', slices } } }
  }

  test('percentages without room move to the key', async () => {
    for (const width of [328, 720]) {
      const drawing = await drawn(withValues([1, 1, 98]), width)
      assert.deepEqual(percentages(drawing), ['98%'])
      assert.deepEqual(legend(drawing), ['Slice 0 1%', 'Slice 1 1%', 'Slice 2'])
    }
  })

  test('a wide emoji name wraps without losing a character', async () => {
    const drawing = await drawn(withSlices(['😀'.repeat(40), 'B']), 720)
    assert.equal(legend(drawing).join(''), '😀'.repeat(40) + 'B')
    assert.ok(drawing.width <= 720)
  })

  test('a name on three lines takes the room of its longest', async () => {
    const drawing = await drawn(withSlices([Array(3).fill('W'.repeat(12)).join('\n'), 'B']), 1088)
    const one = await drawn(withSlices(['W'.repeat(16), 'B']), 1088)
    assert.ok(drawing.width <= one.width)
    assert.equal(legend(drawing).length, 4)
  })

  test('percentages with room between them all stay', async () => {
    assert.equal(percentages(await drawn(withValues(Array(6).fill(1)), 720)).length, 6)
    const crowded = await drawn(withValues(Array(24).fill(1)), 720)
    assert.deepEqual(percentages(crowded), [])
    assert.ok(legend(crowded).every(row => row.endsWith(' 4%')))
  })

  test('changing a view during its drawing changes nothing', async () => {
    const view = structuredClone(pieView)
    const drawing = layout(view, 720)
    view.picture.source = 'pie\n "Later" : 1'
    view.picture.data.slices = [{ name: 'Later', value: 1 }]
    view.nodes[0].label = 'Later'
    const result = await drawing
    assert.ok(result.ok, JSON.stringify(result.diagnostics))
    assert.deepEqual(result.value, pieLayouts.wide)
  })

  test('a source is counted in bytes', async () => {
    const source = pieView.picture.source + '\n%% '
    const filled = (bytes) => source + 'é'.repeat((bytes - Buffer.byteLength(source)) >> 1)
    await drawn(withPicture({ source: filled(32_768) }), 720)
    assert.equal((await refusal(withPicture({ source: filled(32_770) }))).code, 'E_LIMIT')
  })

  test('hostile labels come out as text', async () => {
    const labels = [
      '<script>alert(1)</script>',
      '</text></svg>',
      '<img src=x onerror=alert(1)>',
      '[x](javascript:alert(1))',
      'url(https://example.com/a)',
    ]
    const view = withSlices(labels)
    for (const slice of view.picture.data.slices) slice.value = 1
    const drawing = await drawn(view, 1088)
    assert.deepEqual(legend(drawing), [
      '&lt;script&gt;alert(1)&lt;/script&gt;',
      '&lt;/text&gt;&lt;/svg&gt;',
      '&lt;img src=x onerror=alert(1)&gt;',
      '[x](javascript:alert(1))',
      'url(https://example.com/a)',
    ])
    assert.doesNotMatch(drawing.picture.svg, /<(?:a|script|img|style)\b| (?:href|style|class|id|data-[\w-]+)=/)
  })

  test('a link, raised text and struck text keep only their words', async () => {
    const source = 'pie\n"`[Docs](https://example.com)`":1\n"H<sub>2</sub>O":2\n"<s>old</s><u>new</u>":3'
    const scene = await compile(source)
    assert.ok(scene.ok, JSON.stringify(scene.diagnostics))
    const drawing = scene.value.layouts.wide
    assert.deepEqual(legend(drawing), ['Docs', 'H2O', 'oldnew'])
    assert.doesNotMatch(drawing.picture.svg, /<a|href| dy=|text-decoration/)
  })

  test('a canvas in the host doesn’t change the drawing', async (t) => {
    globalThis.OffscreenCanvas = class {
      getContext = () => ({ measureText: (text) => ({ width: 40 * text.length }) })
    }
    t.after(() => delete globalThis.OffscreenCanvas)
    assert.deepEqual(await drawn(pieView, 720), pieLayouts.wide)
  })

  test('a worker thread draws the same bytes', async () => {
    assert.deepEqual((await inThread('draws')).value, pieLayouts.wide)
  })

  const invalid = {
    code: 'E_LAYOUT',
    message: 'Invalid picture for layout.',
    repair: 'Use a resolved Relay view and its measured state inventory.',
  }
  const [slice, edge] = paintedPieScene.picture.own
  const legendText = { ...slice, name: 'pieLegendTextColor', use: 'text', on: 'paper' }
  const refused = {
    'front matter': { source: '---\nconfig:\n  fontFamily: serif\n  pie:\n    useWidth: 100\n---\npie\n "A" : 1' },
    'front matter under a comment': { source: '\ufeff\n%% note\n  ---\ntitle: x\n  ---\npie\n "A" : 1' },
    'a directive': { source: 'pie\n%%{init: {"themeCSS": "x"}}%%\n "A" : 1' },
    'a directive after a slice': { source: 'pie\n "A" : 1 %%{\n wrap }%%' },
    'an unknown kind': { kind: 'journey' },
    'a kind that isn’t the data’s': { kind: 'mindmap' },
    'data of another kind': { data: { kind: 'mindmap', topics: [] } },
    'an unknown option': { options: { themeCSS: 'x' } },
    'an option of the wrong kind': { options: { donutHole: '0.5' } },
    'an option out of range': { options: { donutHole: 0.91 } },
    'an unknown choice': { options: { legendPosition: 'middle' } },
    'a color that isn’t one': { own: [{ ...slice, color: 'url(x)' }] },
    'an unknown variable': { own: [{ ...slice, name: 'pie13' }] },
    'a variable Relay sets itself': { own: [{ ...slice, name: 'pieTitleTextColor' }] },
    'a color used another way': { own: [{ ...slice, use: 'line' }] },
    'colors out of order': { own: [edge, slice] },
    'a color given twice': { own: [slice, slice] },
    'text on nothing': { own: [{ ...legendText, on: undefined }] },
    'text on a color that isn’t there': { own: [{ ...legendText, on: 'own1' }] },
    'a negative slice': { data: { kind: 'pie', slices: [{ name: 'A', value: -1 }] } },
    'an unknown field': { themeCSS: 'x' },
  }
  for (const [what, changes] of Object.entries(refused))
    test('layout refuses ' + what, async () => {
      assert.deepEqual(await refusal(withPicture(changes)), invalid)
    })

  test('prepare refuses settings in a picture’s source too', async () => {
    const result = await prepare(withPicture(refused['a directive']))
    assert.equal(result.ok, false)
    assert.deepEqual(result.diagnostics.map(({ code, message }) => [code, message]), [['E_LAYOUT', invalid.message]])
  })

  test('text can be on another color its author gave', async () => {
    const { picture } = await drawn(withPicture({ own: [slice, { ...legendText, on: 'own0' }] }), 720)
    assert.match(picture.svg, /<text [^>]*fill="@own1"/)
  })

  test('a picture’s one part has its name and opens nothing', async () => {
    const [part] = pieView.nodes
    assert.deepEqual(await refusal({ ...pieView, nodes: [{ ...part, id: 'chart' }] }), invalid)
    assert.deepEqual(await refusal({ ...pieView, nodes: [{ ...part, inside: { type: 'flowchart', count: 1 } }] }), invalid)
  })

  test('24 slices are drawn, and one more is over the limit', async () => {
    const names = Array.from({ length: 25 }, (_, i) => 'Slice ' + i)
    assert.equal(legend(await drawn(withSlices(names.slice(1)), 1088)).length, 24)
    assert.deepEqual(await refusal(withSlices(names)), {
      code: 'E_LIMIT',
      message: 'A diagram can have up to 24 slices.',
      repair: 'Split the diagram.',
    })
  })

  test('a width no column has is refused', async () => {
    assert.equal((await refusal(pieView, 100)).message, 'The article width is outside the supported range.')
  })

  test('a source that no longer parses says so and keeps Mermaid’s error', async () => {
    const result = await layout({ ...graph, picture: { ...graph.picture, source: 'gitGraph\ninvalid' } }, 720)
    const [{ code, message, repair, cause }] = result.diagnostics
    assert.deepEqual(
      [code, message, repair],
      ['E_LAYOUT', 'Relay couldn’t draw this Git graph.', 'Check it in Mermaid, or report this.'],
    )
    assert.equal(cause.code, 'SYNTAX')
  })

  test('a drawing file that didn’t load is asked for again', async () => {
    assert.deepEqual(await inThread('loads again'), {
      failed: [{ code: 'E_RUNTIME', message: 'The code that draws charts didn’t load.' }],
      later: true,
    })
  })

  test('a phone borrows the wide drawing when its own fails', async () => {
    const { layouts } = await inThread('borrows the wide drawing')
    assert.deepEqual(layouts.compact, layouts.wide)
    assert.ok(layouts.wide.width > 328)
  })

  test('a phone doesn’t borrow a drawing with text under 12 px', async () => {
    const failed = [{ code: 'E_LAYOUT', message: 'Relay couldn’t draw this Git graph.' }]
    assert.deepEqual(await inThread('has nothing to borrow'), failed)
  })

  test('a drawing over a limit is E_LIMIT, whoever counts', async () => {
    const tooLarge = [{ code: 'E_LIMIT', message: 'This drawing is too large.' }]
    assert.deepEqual(await inThread('is over a limit of Mermaid'), tooLarge)
    assert.deepEqual(await inThread('is too large'), tooLarge)
  })

  test('one of Relay’s own drawings says whether it’s too large or wrong, and why', () => {
    const drawn = (inside) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${inside}</svg>`
      return () => relayDrawing(() => ({ svg, width: 10, height: 10 }), pieView.picture, { width: 720, mode: 'wide' })
    }
    const problem = (inside) => {
      try {
        drawn(inside)()
      } catch ({ code, message, repair, cause }) {
        return { code, message, repair, cause: cause?.message }
      }
    }
    assert.equal(problem('<g/>'.repeat(5000)), undefined)
    assert.equal(problem('<g/>'.repeat(5001)).code, 'E_LIMIT')
    assert.equal(problem(`<text>${'x'.repeat(256 * 1024)}</text>`).code, 'E_LIMIT')
    assert.deepEqual(problem('<image/>'), {
      // `layout` adds E_LAYOUT to an error without a code.
      code: undefined, message: 'Relay couldn’t draw this pie chart.', repair: 'Report this.',
      cause: 'The marked drawing reader refused the markup.',
    })
  })

  test('an element Relay doesn’t know is a failure to draw', async () => {
    const failed = [{ code: 'E_LAYOUT', message: 'Relay couldn’t draw this Git graph.' }]
    assert.deepEqual(await inThread('has something new'), failed)
  })

  test('Mermaid’s own colors, elements, attributes and markup are named when they are refused', () => {
    const refusals = {
      '<svg><image/></svg>': /unknown element, <image>/,
      '<svg><g filter="x"/></svg>': /<g> with an unknown attribute, filter/,
      '<svg><g fill="#123456"/></svg>': /fill="#123456"/,
      '<svg><!-- x --></svg>': /can’t read/,
    }
    for (const [svg, message] of Object.entries(refusals)) assert.throws(() => marked(svg, new Map()), message)
  })

  test('the parser reads the fixtures', () => {
    assert.deepEqual(parseMarked(pieDrawings.wide, 0), pieTrees.wide)
    assert.deepEqual(parseMarked(pieDrawings.phone, 0), pieTrees.phone)
    assert.deepEqual(parseMarked(shiftedDrawing, 0), {
      viewBox: { x: -10, y: 40, width: 200, height: 100 },
      attributes: { 'font-family': 'system-ui, sans-serif', 'font-size': '16' },
      children: [
        {
          name: 'rect',
          attributes: {
            x: '-10', y: '40', width: '200', height: '100', fill: 'fill1', stroke: 'stroke', 'stroke-width': '1.25',
          },
          children: [],
        },
        {
          name: 'text',
          attributes: { x: '90', y: '95', fill: 'ink', 'text-anchor': 'middle' },
          children: ['Late & lost'],
        },
      ],
    })
  })

  const chart = (y, type = 'bar', x = {}) => ({
    kind: 'xychart', x: { title: '', ...x }, y: { title: '', ...y },
    series: [{ type, name: '', points: [{ x: '1', y: 5 }] }],
  })
  const history = (...parents) => ({
    kind: 'gitGraph', branches: ['main'],
    commits: parents.map((own) => ({ branch: 'main', tags: [], ...(own && { parents: own }) })),
  })
  const charts = {
    'a range with its value at the end': [chart({ range: [0, 5] }), true],
    'a line on a falling range': [chart({ range: [9, 0] }, 'line'), true],
    'a range with equal ends': [chart({ range: [5, 5] })],
    'a bar on a falling range': [chart({ range: [9, 0] })],
    'a value over the range': [chart({ range: [0, 4] })],
    'a value under a falling range': [chart({ range: [9, 6] }, 'line')],
    'an axis with names and numbers': [chart({}, 'bar', { names: ['1'], range: [0, 1] })],
    'a second root and a merge': [history(undefined, [], [1, 0]), true],
    'parents of the first commit': [history([])],
    'a commit that follows itself': [history(undefined, [1])],
    'a commit that follows a later one': [history(undefined, [2], undefined)],
    'the same parent twice': [history(undefined, undefined, [0, 0])],
  }
  for (const [what, [data, isAllowed = false]] of Object.entries(charts))
    test(`the data rule ${isAllowed ? 'takes' : 'refuses'} ${what}`, () => {
      const read = () => dataRule(data.kind)(data, 'data')
      if (isAllowed) assert.deepEqual(read(), data)
      else assert.throws(read, { name: 'Error' })
    })

  const root = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">'
  const around = (inside) => root + inside + '</svg>'
  const reads = (inside, own = 0) => parseMarked(around(inside), own) !== undefined

  test('the parser takes every form the five types are drawn in', () => {
    // Collected from Mermaid's 74 documentation examples of these types.
    for (const inside of [
      '',
      '<g transform="translate(-34.92,31.13) rotate(-45,0,-2)"><text transform="rotate(0)">a</text></g>',
      '<path transform="scale(1.05,1.05)" d="M60,-2L60,68A20,20 0 0,0 80,88C1,2 3,4 5,6Q1,2 3,4Z" stroke-linecap="round"/>',
      '<line x1="1" x2="2" y1="3" y2="4" stroke-dasharray="5, 5"/><line stroke-dasharray="2"/>',
      '<polygon points="19.6,10 155.2,10 164.8,29.2" fill="transparent" stroke="none"/>',
      '<text xml:space="preserve" dominant-baseline="text-before-edge" font-weight="600">a</text>',
      '<text>a<tspan x="1" font-weight="bold" font-style="italic"> </tspan></text>',
      '<rect rx="5" ry="4" fill="@fill12" stroke="@line8"/><circle cx="0" fill="@on-fill1" stroke="@on-line8"/>',
      '<text fill="@on-face">a</text>',
    ])
      assert.ok(reads(inside), inside)
  })

  test('character codes are read once', () => {
    const [{ children }] = parseMarked(around('<text>&amp;lt;b&gt; &quot;&apos;</text>'), 0).children
    assert.deepEqual(children, ['&lt;b> "\''])
  })

  test('a color its author gave has to be there', () => {
    for (const role of ['own1', 'on-own1', 'text-own1']) {
      assert.ok(reads(`<g fill="@${role}"/>`, 2), role)
      assert.ok(!reads(`<g fill="@${role}"/>`, 1), role)
    }
    assert.ok(!reads('<g fill="@own01"/>', 2))
  })

  const refusedForms = {
    'an unknown element': '<image/>',
    'a script': '<script>x</script>',
    'a link': '<a><text>x</text></a>',
    'an element in capitals': '<G/>',
    'an unknown attribute': '<g onclick="x"/>',
    'a style': '<g style="fill:red"/>',
    'an attribute of the prototype': '<g constructor="x"/>',
    'a real color': '<g fill="#ff0000"/>',
    'a color by name': '<g fill="red"/>',
    'a link as a color': '<g fill="url(#a)"/>',
    'an unknown role': '<g fill="@fill13"/>',
    'words on a ground, which have no color of their own': '<g fill="@on-ground1"/>',
    'a role with more after it': '<g fill="@fill1;x"/>',
    'a role with a line after it': '<g fill="@fill1\n"/>',
    'an entity in an attribute': '<g fill="&#64;fill1"/>',
    'an unknown entity': '<text>&nbsp;</text>',
    'a character code': '<text>&#60;</text>',
    'a bare ampersand': '<text>a & b</text>',
    'a comment': '<!-- x -->',
    'CDATA': '<text><![CDATA[x]]></text>',
    'an instruction': '<?x y?>',
    'tags that cross': '<g><text>a</g></text>',
    'a tag that never closes': '<g>',
    'a closing tag too many': '</g>',
    'a shape in a shape': '<rect><rect/></rect>',
    'a shape in text': '<text><rect/></text>',
    'a tspan outside text': '<tspan>a</tspan>',
    'text outside text': 'a',
    'text in a group': '<g>a</g>',
    'space between elements': '<g/> <g/>',
    'a repeated attribute': '<g fill="@ink" fill="@ink"/>',
    'an unquoted value': '<g fill=@ink/>',
    'single quotes': "<g fill='@ink'/>",
    'an attribute without a value': '<g fill/>',
    'attributes without space': '<g fill="@ink"stroke="@ink"/>',
    'an unknown transform': '<g transform="matrix(1,0,0,1,0,0)"/>',
    'a transform that is cut short': '<g transform="translate(1"/>',
    'too many transforms': `<g transform="${Array(5).fill('scale(1)').join(' ')}"/>`,
    'an infinite number': '<rect x="Infinity"/>',
    'a number with an exponent': '<rect x="1e999"/>',
    'a number that is too long': '<rect x="1234567"/>',
    'a number that isn’t one': '<rect x="NaN"/>',
    'a negative size': '<rect width="-1"/>',
    'a percentage': '<rect width="100%"/>',
    'a path with something else': '<path d="M0,0 url(x)"/>',
    'a path with half a point': '<path d="M0"/>',
    'another font': '<text font-family="serif">a</text>',
    'a control character': '<text>\u0001</text>',
    'half a character': '<text>\ud800</text>',
  }
  for (const [what, inside] of Object.entries(refusedForms))
    test('the parser refuses ' + what, () => assert.equal(parseMarked(around(inside), 0), undefined))

  const refusedRoots = {
    'a second root': root + '</svg>' + root + '</svg>',
    'something before the root': ' ' + root + '</svg>',
    'something after the root': root + '</svg>\n',
    'a root in the root': root + root + '</svg></svg>',
    'a root that closed itself': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>',
    'another root': '<g></g>',
    'no namespace': '<svg viewBox="0 0 10 10"></svg>',
    'another namespace': '<svg xmlns="http://www.w3.org/1999/xhtml" viewBox="0 0 10 10"></svg>',
    'no view box': '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    'an empty view box': root.replace('10 10', '0 10') + '</svg>',
    'a view box that is too large': root.replace('10 10', '65537 10') + '</svg>',
    'a size on the root': root.replace('>', ' width="100%">') + '</svg>',
    'a place on the root': root.replace('>', ' transform="scale(2)">') + '</svg>',
    'nothing': '',
    'something that isn’t text': { toString: () => root + '</svg>' },
  }
  for (const [what, svg] of Object.entries(refusedRoots))
    test('the parser refuses ' + what, () => assert.equal(parseMarked(svg, 0), undefined))

  test('the parser has limits for depth, elements and bytes', () => {
    const nested = (depth) => '<g>'.repeat(depth) + '</g>'.repeat(depth)
    assert.ok(reads(nested(19)))
    assert.ok(!reads(nested(20)))
    assert.ok(reads('<g/>'.repeat(5000)))
    assert.ok(!reads('<g/>'.repeat(5001)))
    // é is two bytes, so a count of characters would let this through.
    const room = 256 * 1024 - around('<text></text>').length
    const filled = 'é'.repeat(room / 2) + 'a'.repeat(room % 2)
    assert.ok(reads(`<text>${filled}</text>`))
    assert.ok(!reads(`<text>${filled}a</text>`))
  })

  test('hostile input of the full length takes no longer than reading it', () => {
    // A timeout on the test cannot interrupt a synchronous regular expression.
    const read = execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { parseMarked } from './dist/picture/svg.js'
      const around = (inside) => ${JSON.stringify(root)} + inside + '</svg>'
      const full = (piece) => piece.repeat(Math.floor((256 * 1024 - 300) / piece.length))
      const hostile = [
        '<path d="' + full('M1,1') + '!"/>',
        '<path d="' + full('A1,1 1 0,1 1,1') + '!"/>',
        '<path d="' + full('1') + '"/>',
        '<polygon points="' + full('1,1 ') + '"/>',
        '<g transform="' + full('scale(1) ') + '"/>',
        '<g fill="' + full('a'),
        '<g' + full(' a="b"'),
        '<text>' + full('&') + '</text>',
        full('<g>'),
        full('</g>'),
        full('<'),
        full(' '),
      ]
      console.log(JSON.stringify(hostile.map((inside) => parseMarked(around(inside), 0) === undefined)))
    `], { encoding: 'utf8', timeout: 20_000, killSignal: 'SIGKILL' })
    assert.deepEqual(JSON.parse(read), Array(12).fill(true))
  })
}
