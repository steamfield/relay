/** Mindmaps and timelines, from an author's source to the boxes and lists a reader gets. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium, webkit } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const read = (source) => value(parse(source))
const draw = async (source) => value(await compile(source))
const figure = (scene) => value(renderFigure(scene, { instanceId: 'example' }))
const rows = (n, text) => Array.from({ length: n }, (_, i) => text + i).join('\n')

for (const kind of ['mindmap', 'timeline'])
  test(kind + ' keeps the fixture’s labels and source positions', () => {
    const { source, view } = typeExamples[kind]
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

test('a period above the first section stands alone, even beside the header', () => {
  const source = 'timeline XY\n section Empty\n section Now\n "Jan" : a :: b\n : **x** : "`**y**`"'
  assert.deepEqual(read(source).picture.data.sections, [
    { name: '', periods: [{ name: 'XY', events: [] }] },
    { name: 'Empty', periods: [] },
    { name: 'Now', periods: [{ name: '"Jan"', events: ['a :', 'b', '**x**', 'y'] }] },
  ])
})

for (const [what, source, code, token, message] of [
  ['a second root', 'mindmap\n A\n B', 'E_SYNTAX', 'B',
    'A mindmap has one topic in the middle, and “B” is a second one.'],
  ['a decoration before a topic', 'mindmap\n ::icon(book)', 'E_SYNTAX', '::icon(book)'],
  ['a bare header', 'mindmap', 'E_UNSUPPORTED', 'mindmap', 'This mindmap has no topics.'],
  ['a blank body', 'mindmap\n', 'E_UNSUPPORTED', 'mindmap', 'This mindmap has no topics.'],
  ['a title alone', 'timeline\n title Year', 'E_UNSUPPORTED', 'timeline', 'This timeline has no periods.'],
  ['an event before a period', 'timeline\n : First', 'E_SYNTAX', ': First',
    'An event needs a time period before it: write it as `<period> : <event>`, e.g. `2002 : LinkedIn`.'],
  ['an overlong topic in a shape', 'mindmap\n id["' + 'x'.repeat(81) + '"]', 'E_LIMIT', 'x'.repeat(81)],
  ['an overlong event', 'timeline\n Day : ' + 'x'.repeat(81), 'E_LIMIT', 'x'.repeat(81)],
])
  test('points at ' + what, () => {
    const { diagnostics } = parse(source)
    assert.deepEqual(diagnostics.map((d) => [d.code, source.slice(d.range.start, d.range.end)]), [[code, token]])
    if (message) assert.equal(diagnostics[0].message, message)
  })

const fullMap = 'mindmap\nRoot\n' + rows(59, ' Topic ')
for (const [what, source, next] of [
  ['topics', fullMap, 'Topic 60'],
  ['sections', 'timeline\n' + rows(20, 'section Part ') + '\nNow', 'section More'],
  ['periods', 'timeline\nsection A\nOne\nsection B\nTwo\nsection C\n' + rows(38, 'Day '), 'Last'],
  ['events', 'timeline\nOne : Start\nTwo\n' + rows(119, ': Order '), ': Last'],
])
  test('accepts the limit and points to the first excess item across all ' + what, async () => {
    await draw(source)
    const over = source + '\n ' + next
    const { diagnostics } = parse(over)
    assert.deepEqual(diagnostics.map(({ code, range }) => [code, over.slice(range.start, range.end)]),
      [['E_LIMIT', next]])
  })

test('all 60 topics keep their branches at two pixels in both layouts', async () => {
  for (const { picture } of Object.values((await draw(fullMap)).layouts)) {
    assert.equal(picture.svg.match(/<text /g).length, 60)
    assert.equal(picture.svg.match(/<path [^>]*stroke-width="2"/g).length, 59)
  }
})

test('the phone map scrolls at a readable size', async () => {
  const { wide, compact } = (await draw(typeExamples.mindmap.source)).layouts
  assert.deepEqual([wide.width, compact.width], [779, 690])
  assert.match(wide.picture.svg, /font-size="15"/)
  assert.match(compact.picture.svg, /font-size="13"/)
})

test('LR stays in the header when the phone turns time downward', async () => {
  const { picture, layouts } = await draw('timeline LR\n Jan : First')
  assert.equal(layouts.compact.width, 328)
  assert.match(layouts.compact.picture.svg, /viewBox="40 8 610 /)
  assert.equal(picture.source, 'timeline LR\n Jan : First')
  assert.deepEqual(picture.data.sections, [{ name: '', periods: [{ name: 'Jan', events: ['First'] }] }])
  assert.deepEqual([...layouts.compact.picture.svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]),
    ['Jan', 'First'])
})

for (const [direction, count, width] of [['LR', 6, 1088], ['LR', 7, 250], ['TD', 6, 250]])
  test(`${direction} with ${count} periods and no events reads ${width === 250 ? 'down' : 'across'}`, async () => {
    const { wide, compact } = (await draw('timeline ' + direction + '\n' + rows(count, 'Day '))).layouts
    assert.deepEqual([wide.width, compact.width], [width, 250])
    assert.match(compact.picture.svg, /font-size="24"/)
  })

const twoLines = 'timeline\n Jan : X<br>Y : Last\n Feb'
test('both baselines straddle the center of the rounded event box', async () => {
  const { svg } = (await draw(twoLines)).layouts.wide.picture
  assert.match(svg, /<rect x="50" y="250" width="190" height="63.3" rx="5"/)
  assert.match(svg, /y="278.275">X<\/tspan><tspan x="145" y="295.525">Y/)
})

test('only time has an arrow across and the only dashed line ends at the last event', async () => {
  const { wide, compact } = (await draw(twoLines)).layouts
  assert.equal(wide.picture.svg.match(/<path /g).length, 1)
  assert.match(wide.picture.svg, /<line x1="40" y1="166.05" x2="440" y2="166.05"[^>]*\/><path /)
  assert.equal(wide.picture.svg.match(/stroke-dasharray=/g).length, 1)
  assert.match(wide.picture.svg, /<line x1="145" y1="116.05" x2="145" y2="323.3"/)
  assert.equal(compact.picture.svg.match(/<path /g).length, 3)
})

for (const [kind, source, list, spoken] of [
  ['mindmap', 'mindmap\n Our shop\n  Selling\n   Web & app\n   Stores\n  Help',
    '<li>Our shop<ul><li>Selling<ul><li>Web &amp; app</li><li>Stores</li></ul></li><li>Help</li></ul></li>',
    'Our shop. Selling: Web &amp; app, Stores. Help.'],
  ['timeline', 'timeline\n Before\n section Year<br>one\n Jan<br>1 : Web<br>orders : Stores',
    '<li>Before</li><li>Year one<ul><li>Jan 1<ul><li>Web orders</li><li>Stores</li></ul></li></ul></li>',
    'Before. Year one. Jan 1: Web orders, Stores.'],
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

test('a timeline too long to go across reads down a wide page in the same text size as a short one', async () => {
  const drawn = async (periods) => (await draw('timeline\n' + rows(periods, ' Period '))).layouts.wide
  const [short, long] = [await drawn(3), await drawn(9)]
  assert.ok(long.height > long.width)
  const sizeOf = ({ picture }) => /<svg [^>]*font-size="([\d.]+)"/.exec(picture.svg)[1]
  assert.equal(sizeOf(long), sizeOf(short))
})

for (const source of ['mindmap\n Root\n  Leaf', 'timeline\n Before\n Now : Leaf'])
  test(source.split('\n')[0] + ' keeps readable author text and replaces unreadable text', async () => {
    for (const [color, expected] of [['#eeeeee', '#eeeeee'], ['#111111', '#ffffff']]) {
      const config = `---\nconfig:\n  themeVariables:\n    cScale1: "#000000"\n    cScaleLabel1: "${color}"\n---\n`
      const svg = value(renderSvg(await draw(config + source)))
      assert.ok(svg.includes('fill="#000000"'))
      assert.equal(/<text [^>]* fill="([^"]+)"[^>]*>Leaf</.exec(svg)[1], expected)
    }
  })

for (const engine of [chromium, webkit])
  test('long words and Japanese stay inside their boxes in ' + engine.name(), async (t) => {
    const browser = await engine.launch()
    t.after(() => browser.close())
    const page = await browser.newPage()
    const wide = 'WMWMWM'.repeat(13)
    const japanese = '日本語'.repeat(12)
    const sources = [`mindmap\n ${wide}\n  ${japanese}`, `timeline\n ${japanese} : ${wide}\n ${'f'.repeat(80)} : Done`]
    for (const source of sources) {
      await page.setContent(figure(await draw(source)))
      const texts = page.locator('.face text')
      assert.equal(await texts.count(), source.startsWith('mindmap') ? 4 : 8)
      assert.deepEqual(await texts.evaluateAll((labels) => labels.flatMap((label) => {
        const box = label.previousElementSibling.getBoundingClientRect()
        const words = label.getBoundingClientRect()
        return words.left < box.left || words.right > box.right || words.top < box.top || words.bottom > box.bottom
          ? [label.textContent] : []
      })), [])
    }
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
