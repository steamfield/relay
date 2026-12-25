/** Mindmaps, from source to drawing and spoken description. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, webkit } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { ratio, toHex } from './palettes.mjs'
import { typeExamples, listOf, look, spoken } from './pictures-types-fixtures.mjs'
import { finding, refusal } from './source-findings.mjs'

const read = (source) => value(parse(source))
const dataOf = (source) => read(source).picture.data
const at = (source, range) => source.slice(range.start, range.end)
/** `count` lines, made from the numbers 1 and up. */
const lines = (count, line) => Array.from({ length: count }, (_, i) => line(i + 1)).join('\n')

// What they say

test(`the mindmap example gives its data and what Relay draws`, () => {
  const { source, view } = typeExamples.mindmap
  const { title, ...rest } = value(toView(read(source)))
  const { title: heading, ...expected } = view
  assert.deepEqual(rest, expected)
  // The mindmap's fixture has no title, and `toView` gives an untitled picture the name of its type.
  if (heading) assert.equal(title, heading)
})

test('title starts a topic in a mindmap, and only the front matter has a title', () => {
  const { title, picture } = read('---\ntitle: Our work\n---\nmindmap\n  title Hello\n    Selling')
  assert.equal(title, 'Our work')
  assert.deepEqual(picture.data.topics, [{ name: 'title Hello', depth: 0 }, { name: 'Selling', depth: 1 }])
  assert.match(picture.source, /^\s*mindmap\n  title Hello\n    Selling$/)
})

test('topics keep their words without brackets, Markdown marks and line breaks', () => {
  const source = `mindmap
  root)Our shop(
    "\`**Fast** delivery\`"
      ["\`*Every* day\`"]
    **Two** shops
    "Quoted"
    help["Answer<br>by phone"]`
  assert.deepEqual(dataOf(source), {
    kind: 'mindmap',
    topics: [
      { name: 'Our shop', depth: 0 },
      { name: 'Fast delivery', depth: 1 },
      { name: 'Every day', depth: 2 },
      { name: 'Two shops', depth: 1 },
      { name: '"Quoted"', depth: 1 },
      { name: 'Answer by phone', depth: 1 },
    ],
  })
})

// What an author hears

const secondTopic = (name) => [
  'E_SYNTAX', name, `A mindmap has one topic in the middle, and “${name}” is a second one.`, 'Indent it under the first.',
]
for (const [what, source, expected] of [
  ['a second topic at the same indent', 'mindmap\n  A\n  B', secondTopic('B')],
  ['a second topic further left', 'mindmap\n    A\n      B\n  C', secondTopic('C')],
  // Mermaid counts a tab as one blank, so this topic isn't further in than the first.
  ['a tab that looks like an indent', 'mindmap\n    A\n\t\tB', secondTopic('B')],
  ['a mindmap in the wrong capitals', 'Mindmap\n  A', [
    'E_SYNTAX', 'Mindmap', 'Expected mindmap.', 'Write mindmap in small letters.',
  ]],
  ['a command above a mindmap', '%%@relay 1\nmindmap\n  A', [
    'E_SYNTAX', '%%@relay 1', 'Command before the chart.', 'Put Relay commands after mindmap.',
  ]],
])
  test(`${what} is refused at its place`, () => assert.deepEqual(refusal(source), expected))

// The plan doesn't settle whether this is E_SYNTAX or E_UNSUPPORTED.
for (const [where, source] of [
  ['at the end of the text', 'mindmap'],
  ['above Relay’s commands', 'mindmap\n%%@relay 1\n%%@view work\n'],
])
  test('a mindmap without topics is refused at its header, ' + where, () => {
    assert.deepEqual(refusal(source).slice(1), [
      'mindmap', 'This mindmap has no topics.', 'Add a topic below it, such as Our shop.',
    ])
  })

for (const [what, source, token, message] of [
  ['an icon above every topic', 'mindmap\n  ::icon(fa fa-book)\n  A', '::icon(fa fa-book)',
    'An `::icon(…)` line decorates the node before it, and there is none here. Write it on the line after its node.'],
  ['a bracket that is never closed', 'mindmap\n  A\n    shop[Selling', '[',
    'Unclosed shape: the `[` has no closing `]`. Add `]` after its text.'],
])
  test(`${what} gets Mermaid’s own sentence`, () => {
    assert.deepEqual(refusal(source).slice(0, 3), ['E_SYNTAX', token, message])
  })

const icons = `mindmap
  Our shop
    Selling
    ::icon(fa fa-book)
    :::busy
    Packing`

test('an icon warns at the header, and neither it nor a class reaches the drawing', async () => {
  const { picture, warnings } = read(icons)
  assert.deepEqual(finding(icons, warnings), [
    'W_IGNORED', 'mindmap', 'Relay ignores icons in a mindmap.', 'Remove it, or keep it for Mermaid.',
  ])
  assert.deepEqual(picture.data.topics, [
    { name: 'Our shop', depth: 0 }, { name: 'Selling', depth: 1 }, { name: 'Packing', depth: 1 },
  ])
  assert.equal(picture.source.trim().replace(/\s+/g, ' '), 'mindmap Our shop Selling Packing')
  const { layouts } = value(await compile(icons))
  for (const { picture: { svg } } of Object.values(layouts)) {
    assert.match(svg, />Selling</)
    assert.doesNotMatch(svg, /fa-book|busy/)
  }
})

test('a class on a topic isn’t reported', () => {
  assert.deepEqual(read('mindmap\n  Our shop\n    Selling\n    :::busy').warnings, [])
})

/** One topic in the middle, and branches of one topic with three under it. */
const mindmapOf = (topics) =>
  'mindmap\n  Topic 1\n' + lines(topics - 1, (n) => (n % 4 === 1 ? '    ' : '      ') + `Topic ${n + 1}`)

for (const [things, most, sourceOf, last] of [
  ['topics', 60, mindmapOf, 'Topic 61'],
])
  test(`${most} ${things} fit, and one more is refused where it’s written`, () => {
    assert.deepEqual(read(sourceOf(most)).warnings, [])
    const [code, token, message, repair] = refusal(sourceOf(most + 1))
    assert.deepEqual([code, message, repair], [
      'E_LIMIT', `A diagram can have up to ${most} ${things}.`, 'Split the diagram.',
    ])
    // The plan leaves open whether the word or the colon in front of the name is underlined too.
    assert.match(token, new RegExp(`^(?:section |: )?${last}$`))
  })

for (const [what, sourceOf] of [
  ['topic', (name) => `mindmap\n  Our shop\n    ${name}`],
])
  test(`a ${what} can have 80 characters and not 81`, () => {
    const longest = 'x'.repeat(80)
    assert.ok(JSON.stringify(dataOf(sourceOf(longest))).includes(`"${longest}"`))
    const [code, token] = refusal(sourceOf(longest + 'x'))
    assert.equal(code, 'E_LIMIT')
    assert.ok(token.includes(longest + 'x'), token)
  })

// What a reader sees

const engines = { chromium, webkit }
const browsers = {}
before(() => Promise.all(Object.entries(engines).map(async ([name, engine]) => {
  browsers[name] = await engine.launch()
})))
after(() => Promise.all(Object.values(browsers).map((browser) => browser.close())))

const withoutBlanks = (names) => names.map((name) => name.replace(/\s/g, ''))
const isReadable = ({ texts }) => {
  assert.ok(texts.length)
  for (const { name, size } of texts) assert.ok(size >= 12, `${name} is ${size} px`)
}
/** The place of each of these names, which are there once. */
const placesOf = ({ texts }, names) => withoutBlanks(names).map((name) => {
  const found = texts.filter((text) => text.name === name)
  assert.equal(found.length, 1, name)
  return found[0]
})

const topicNames = typeExamples.mindmap.view.picture.data.topics.map(({ name }) => name)

test('a mindmap fits an article, with branches of 1.5 px', async (t) => {
  const drawn = await look(browsers, t, value(await compile(typeExamples.mindmap.source)))
  isReadable(drawn)
  assert.ok(drawn.width <= 1088)
  assert.deepEqual(drawn.texts.map(({ name }) => name).sort(), withoutBlanks(topicNames).sort())
  assert.deepEqual(drawn.branches, Array(12).fill('1.5px'))
})

test('a mindmap becomes a list on a phone, with readable text and branches of 1.5 px', async (t) => {
  const drawn = await look(browsers, t, value(await compile(typeExamples.mindmap.source)), { layout: 'compact' })
  assert.ok(drawn.width <= 328)
  isReadable(drawn)
  assert.deepEqual(drawn.texts.map(({ name }) => name).sort(), withoutBlanks(topicNames).sort())
  assert.deepEqual(drawn.branches, Array(12).fill('1.5px'))
})

for (const layout of ['wide', 'compact'])
  test(`all 60 topics can be read in the ${layout} drawing`, async (t) => {
    const drawn = await look(browsers, t, value(await compile(mindmapOf(60))), { layout })
    isReadable(drawn)
    placesOf(drawn, Array.from({ length: 60 }, (_, i) => `Topic ${i + 1}`))
    assert.deepEqual(drawn.branches, Array(59).fill('1.5px'))
  })

const wide = ['WMWMWM', 'WMWMWM WMWMWM WMWMWM WMWMWM', '東京の新しい店', '東京の新しい店と自転車の配達と電話の注文']
const wideWords = {
  mindmap: [`mindmap\n  ${wide[0]}\n` + lines(4, (n) => `    ${wide[n - 1]}\n      ${wide[4 - n]}`), 9],
}
for (const engine of Object.keys(engines))
  for (const [kind, [source, count]] of Object.entries(wideWords))
    for (const layout of ['wide', 'compact'])
      test(`wide letters and Japanese stay in their boxes in the ${layout} ${kind} in ${engine}`, async (t) => {
        const { texts } = await look(browsers, t, value(await compile(source)), { layout, engine })
        assert.equal(new Set(texts.map(({ box }) => [box.left, box.top].join(','))).size, count)
        const names = dataOf(source).topics.map(({ name }) => name)
        assert.equal(texts.map(text => text.name).join(''), withoutBlanks(names).join(''))
        for (const { name, box, left, right, top, bottom } of texts) {
          assert.ok(box, name + ' has no box')
          const over = Math.max(box.left - left, right - box.right, box.top - top, bottom - box.bottom)
          assert.ok(over <= 0, `${name} is ${over} px outside`)
        }
      })

// What they say in words

test('a mindmap is a list of its topics, each under the one it belongs to', async (t) => {
  assert.deepEqual(await listOf(browsers, t, typeExamples.mindmap.source), [
    ['Our shop', [
      ['Selling', ['Website', 'Two shops in town']],
      ['Packing', ['Check the stock', 'Pack within a day']],
      ['Delivery', ['Bikes in the city', 'Post for everywhere else']],
      ['Help', ['Returns within 30 days', 'Answer by phone']],
    ]],
  ])
})

for (const [kind, sentences] of [
  ['mindmap', 'What the shop does every day. Our shop. Selling: Website, Two shops in town. ' +
    'Packing: Check the stock, Pack within a day. Delivery: Bikes in the city, Post for everywhere else. ' +
    'Help: Returns within 30 days, Answer by phone.'],
])
  test(`a screen reader hears the ${kind} in sentences`, async (t) => {
    assert.equal(await spoken(browsers, t, typeExamples[kind].source), sentences)
  })

// An author's colors

const navy = '#0f3d5c'
/** Where `cScale1` is drawn, and a neighbor that keeps Relay's color. */
const colored = {
  mindmap: { own: ['Selling'], other: 'Packing', fills: { light: '#ffb0d5', dark: '#8c3768' } },
}

for (const [kind, { own, other, fills }] of Object.entries(colored))
  for (const [what, label, isKept] of [
    ['keeps text that can be read', '#ffe9a8', true],
    ['changes text that can’t be read and warns for both modes', '#123456', false],
    ['gets text that can be read when its author gives none', undefined, false],
  ])
    test(`an author’s cScale1 in a ${kind} ${what}`, async (t) => {
      const settings = `---\nconfig:\n  themeVariables:\n    cScale1: "${navy}"\n` +
        (label ? `    cScaleLabel1: "${label}"\n` : '') + '---\n'
      const markdown = '```mermaid\n' + settings + typeExamples[kind].source + '```\n'
      const { roots, diagnostics } = value(await prepareDocument(markdown))
      const isWarned = !!label && !isKept
      assert.deepEqual(diagnostics.map(({ code, range }) => [code, at(markdown, range)]),
        isWarned ? [['W_CONTRAST', `"${label}"`], ['W_CONTRAST', `"${label}"`]] : [])
      assert.deepEqual(diagnostics.map(({ message }) => /\b(?:light|dark)\b/.exec(message)[0]).sort(),
        isWarned ? ['dark', 'light'] : [])
      const [{ scene }] = roots[0].views
      for (const theme of ['light', 'dark']) {
        const page = await browsers.chromium.newPage()
        t.after(() => page.close())
        await page.setContent(value(renderSvg(scene, { theme })))
        const texts = await page.locator('[data-node="picture"] text').evaluateAll(labels => labels.map(label => ({
          name: label.textContent.replace(/\s/g, ''), fill: getComputedStyle(label).fill,
          box: { fill: getComputedStyle(label.previousElementSibling.previousElementSibling).fill },
        })))
        const drawn = { texts }
        for (const child of placesOf(drawn, ['Website', 'Two shops in town']))
          assert.equal(toHex(child.box.fill), navy, child.name)
        for (const { name, box, fill } of placesOf(drawn, own)) {
          assert.equal(toHex(box.fill), navy, name)
          if (isKept) assert.equal(toHex(fill), label, name)
          assert.ok(ratio(toHex(fill), navy) >= 4.5, `${name} in ${toHex(fill)}`)
        }
        const [neighbor] = placesOf(drawn, [other])
        assert.equal(toHex(neighbor.box.fill), fills[theme])
      }
    })

const draw = async (source) => value(await compile(source))
const figure = (scene) => value(renderFigure(scene, { instanceId: 'example' }))
const rows = (n, text) => Array.from({ length: n }, (_, i) => text + i).join('\n')

test('mindmap keeps the fixture’s labels and source positions', () => {
  const { source, view } = typeExamples.mindmap
  assert.deepEqual(read(source).picture, view.picture)
})

test('decorations disappear from the source and only icons warn', async () => {
  const source = 'mindmap\n Root\n  ::icon(fa fa-book)\n  :::blue\n    Read'
  const { picture, warnings } = read(source)
  assert.equal(picture.source, 'mindmap\n Root\n    Read')
  assert.deepEqual(warnings.map(({ code, message, range }) =>
    [code, message, source.slice(range.start, range.end)]),
  [['W_IGNORED', 'Relay ignores icons in a mindmap.', 'mindmap']])
  assert.doesNotMatch(figure(await draw(source)), /fa-book/)
})

test('a title is a topic, with Markdown, shapes and plain quotes under it', () => {
  const source = 'mindmap\n title Hello\n\t **Now**<br>open\n   "Shop"\n  a["`**Later**`"]'
  assert.deepEqual(read(source).picture.data.topics, [
    { name: 'title Hello', depth: 0 }, { name: 'Now open', depth: 1 },
    { name: '"Shop"', depth: 2 }, { name: 'Later', depth: 1 },
  ])
})

test('a comment ending at a Unicode line separator still separates topics', async () => {
  const scene = await draw('mindmap\nroot\n  a(b) %% c\u2028d\n  e')
  assert.match(value(renderSvg(scene)), /<desc [^>]*>root\. b\. d: e\.<\/desc>/)
})

for (const [what, source, code, token, message] of [
  ['a second root', 'mindmap\n A\n B', 'E_SYNTAX', 'B',
    'A mindmap has one topic in the middle, and “B” is a second one.'],
  ['a decoration before a topic', 'mindmap\n ::icon(book)', 'E_SYNTAX', '::icon(book)'],
  ['a bare header', 'mindmap', 'E_UNSUPPORTED', 'mindmap', 'This mindmap has no topics.'],
  ['a blank body', 'mindmap\n', 'E_UNSUPPORTED', 'mindmap', 'This mindmap has no topics.'],
  ['an overlong topic in a shape', 'mindmap\n id["' + 'x'.repeat(81) + '"]', 'E_LIMIT', 'x'.repeat(81)],
])
  test('points at ' + what, () => {
    const { diagnostics } = parse(source)
    assert.deepEqual(diagnostics.map((d) => [d.code, source.slice(d.range.start, d.range.end)]), [[code, token]])
    if (message) assert.equal(diagnostics[0].message, message)
  })

const fullMap = 'mindmap\nRoot\n' + rows(59, ' Topic ')
for (const [what, source, next] of [
  ['topics', fullMap, 'Topic 60'],
])
  test('accepts the limit and points to the first excess item across all ' + what, async () => {
    await draw(source)
    const over = source + '\n ' + next
    const { diagnostics } = parse(over)
    assert.deepEqual(diagnostics.map(({ code, range }) => [code, over.slice(range.start, range.end)]),
      [['E_LIMIT', next]])
  })

test('all 60 topics keep their branches at 1.5 pixels in both layouts', async () => {
  for (const { picture } of Object.values((await draw(fullMap)).layouts)) {
    assert.equal(picture.svg.match(/<text /g).length, 60)
    assert.equal(picture.svg.match(/<path [^>]*stroke-width="1\.5"/g).length, 59)
  }
})

test('the phone list keeps both sizes of text', async () => {
  const { wide, compact } = (await draw(typeExamples.mindmap.source)).layouts
  assert.ok(compact.width < wide.width)
  assert.match(wide.picture.svg, /font-size="15"/)
  assert.match(compact.picture.svg, /font-size="14"/)
})

for (const [kind, source, list, spoken] of [
  ['mindmap', 'mindmap\n Our shop\n  Selling\n   Web & app\n   Stores\n  Help',
    '<li>Our shop<ul><li>Selling<ul><li>Web &amp; app</li><li>Stores</li></ul></li><li>Help</li></ul></li>',
    'Our shop. Selling: Web &amp; app, Stores. Help.'],
])
  test(kind + ' gives the same groups in the disclosure and the spoken description', async () => {
    const scene = await draw(source)
    assert.ok(figure(scene).includes('<summary>See it as a list</summary><div><ul>' + list + '</ul></div>'))
    assert.ok(value(renderSvg(scene)).includes('<desc id="relay-desc">' + spoken + '</desc>'))
  })

test('a mindmap draws with Relay’s line below its header, and with blank lines and comments among its topics', async () => {
  const labels = async (source) => [...figure(await draw(source)).matchAll(/<text [^>]*>([^<]+)</g)].map(([, text]) => text)
  const plain = await labels('mindmap\n Root\n  Read\n  Write')
  assert.ok(plain.includes('Write'))
  assert.deepEqual(await labels('mindmap\n%%@relay 1\n Root\n  Read\n  Write'), plain)
  assert.deepEqual(await labels('mindmap\n Root\n  Read\n%% One\n%% Two\n  Write\n\n%%@relay 1'), plain)
})

test('mindmap keeps readable author text and replaces unreadable text', async () => {
  const source = 'mindmap\n Root\n  Leaf'
  for (const [color, expected] of [['#eeeeee', '#eeeeee'], ['#111111', '#ffffff']]) {
    const config = `---\nconfig:\n  themeVariables:\n    cScale1: "#000000"\n    cScaleLabel1: "${color}"\n---\n`
    const svg = value(renderSvg(await draw(config + source)))
    assert.ok(svg.includes('fill="#000000"'))
    assert.equal(/<text [^>]* fill="([^"]+)"[^>]*>Leaf</.exec(svg)[1], expected)
  }
})

for (const engine of [chromium, webkit])
  test('long words and Japanese stay inside their boxes in ' + engine.name(), async (t) => {
    const page = await browsers[engine.name()].newPage()
    t.after(() => page.close())
    const wide = 'WMWMWM'.repeat(13)
    const japanese = '日本語'.repeat(12)
    const source = `mindmap\n ${wide}\n  ${japanese}`
    await page.setContent(figure(await draw(source)))
    const texts = page.locator('[data-node="picture"] text')
    assert.equal((await texts.allTextContents()).join(''), (wide + japanese).repeat(2))
    assert.deepEqual(await texts.evaluateAll((labels) => labels.flatMap((label) => {
      let outline = label.previousElementSibling
      while (outline.localName === 'text') outline = outline.previousElementSibling
      const box = outline.getBoundingClientRect()
      const words = label.getBoundingClientRect()
      return words.left < box.left || words.right > box.right || words.top < box.top || words.bottom > box.bottom
        ? [label.textContent] : []
    })), [])
  })

test('code in a topic is drawn and said as plain words, with nothing in it read as markup', async () => {
  const source = 'mindmap\n root\n  Run `git *status*` now\n  An empty `` stays'
  assert.deepEqual(read(source).picture.data.topics.map(({ name }) => name),
    ['root', 'Run git *status* now', 'An empty `` stays'])
  const { layouts } = await draw(source)
  const words = layouts.wide.picture.svg.replace(/<\/text>/g, '\n').replace(/<[^>]*>/g, '')
  assert.match(words, /Run git \*status\* now/)
  assert.match(words, /An empty `` stays/)
})
