/** The history an author wrote, its drawing and the same changes in words. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, prepare } from '@steamfield/relay'
import { parse } from '@steamfield/relay/source'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { open } from './gantt-page.mjs'
import { ratio, toHex } from './palettes.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const fixture = typeExamples.gitGraph
const read = source => value(parse(source)).picture

test('the payments history keeps authored names and gives only the drawing extra IDs', () => {
  const picture = read(fixture.source)
  assert.deepEqual(picture.data, {
    kind: 'gitGraph', branches: ['main', 'payments'],
    commits: [
      { id: 'Start', branch: 'main', tags: [] },
      { id: 'Basket', branch: 'main', tags: [] },
      { id: 'Card form', branch: 'payments', tags: [] },
      { id: 'Refunds', branch: 'payments', tags: ['Trial'] },
      { message: 'Fix the totals', branch: 'main', tags: [], parents: [1] },
      { branch: 'main', tags: [] },
      { merges: 'payments', branch: 'main', tags: ['Version 1'], parents: [5, 3] },
    ],
  })
  assert.equal(picture.source, `gitGraph
  commit id: "Start"
  commit id: "Basket"
  branch payments
  commit id: "Card form"
  commit id: "Refunds" tag: "Trial"
  checkout main
  commit msg: "Fix the totals" id:'5'
  commit id:'6'
  merge payments tag: "Version 1"
` + ' '.repeat(10) + '\n' + ' '.repeat(15) + '\n' + ' '.repeat(45) + '\n')
})

test('two Fix messages and two nameless commits keep separate places before a later authored Fix ID', async t => {
  const source = 'gitGraph\ncommit "Fix"\ncommit msg:"Fix"\ncommit\ncommit\ncommit id:"Fix" msg:"Later"'
  assert.equal(read(source).source, `gitGraph\ncommit "Fix" id:'1'\ncommit msg:"Fix" id:'2'\n` +
    `commit id:'3'\ncommit id:'4'\ncommit id:"Fix" msg:"Later"`)
  const scene = value(await compile(source))
  const page = await open(t, value(renderSvg(scene)), { scripts: false })
  const labels = await page.locator('svg text').allTextContents()
  assert.deepEqual(labels.map(word => word.trim()).sort(), ['Fix', 'Fix', 'Fix', 'main'])
})

test('a quoted branch and an empty branch precede the renamed main branch in drawing order', () => {
  const picture = read(`---
config:
  gitGraph:
    mainBranchName: trunk
    mainBranchOrder: 2
---
gitGraph
commit id:"Start"
branch "tax rules" order:1
commit "\`**Fix**\`<br>"
branch spare order:1
checkout trunk
commit id:"Undo" type:REVERSE`)
  assert.deepEqual(picture.options, { mainBranchName: 'trunk', mainBranchOrder: 2 })
  assert.deepEqual(picture.data, {
    kind: 'gitGraph', branches: ['tax rules', 'spare', 'trunk'],
    commits: [
      { id: 'Start', branch: 'trunk', tags: [] },
      { message: '`**Fix**`<br>', branch: 'tax rules', tags: [] },
      { id: 'Undo', branch: 'trunk', tags: [], reversed: true, parents: [0] },
    ],
  })
})

const copies = `gitGraph
commit id:"Start"
branch payments
commit id:"Card form"
checkout main
cherry-pick id:"Card form"`

test('a copy gets a readable tag only when the author left the tag out', () => {
  const tagged = '\ncherry-pick id:"Card form" tag:"Trial"\ncherry-pick id:"Card form" tag:""'
  const picture = read(copies + tagged)
  assert.equal(picture.source, copies + ` tag:'copy'` + tagged)
  assert.deepEqual(picture.data.commits.slice(2), [
    { branch: 'main', copies: 'Card form', tags: [], parents: [0, 1] },
    { branch: 'main', copies: 'Card form', tags: ['Trial'], parents: [2, 1] },
    { branch: 'main', copies: 'Card form', tags: [], parents: [3, 1] },
  ])
})

const merge = 'gitGraph\ncommit id:"A"\nbranch b\ncommit id:"B"\ncheckout main\nmerge b id:"M"\nbranch c'
const hundred = 'gitGraph' + '\ncommit'.repeat(100)
const twelve = 'gitGraph\ncommit' + Array.from({ length: 11 }, (_, i) => '\nbranch b' + (i + 1)).join('')
const long = 'x'.repeat(81)

test('100 commits are allowed', () => assert.equal(read(hundred).data.commits.length, 100))
test('12 branches including main are allowed and scroll on a phone', async () => {
  const scene = value(await compile(twelve))
  assert.equal(scene.picture.data.branches.length, 12)
  assert.ok(scene.layouts.compact.width > 328)
})

function finding(source, diagnostics, code, token) {
  assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
  const [note] = diagnostics
  assert.equal(note.code, code)
  const { start, end } = note.range
  const tokens = Array.isArray(token) ? token : [token]
  assert.ok(tokens.some(text => start === source.lastIndexOf(text) && end === start + text.length),
    JSON.stringify({ token, marked: source.slice(start, end), start, end }))
  assert.ok(note.message && note.repair)
  assert.doesNotMatch(note.message, /`/)
  return note
}

test('a repeated ID warns on its second use and only the replacement remains', () => {
  const source = 'gitGraph\ncommit id:"a"\ncommit id:"a" msg:"Last"'
  const { picture, warnings } = value(parse(source))
  const note = finding(source, warnings, 'W_IGNORED', '"a"')
  assert.match(note.message, /\ba\b/)
  assert.deepEqual(picture.data.commits, [{ id: 'a', message: 'Last', branch: 'main', tags: [] }])
})

for (const [source, code, token, message, repair] of [
  ['gitGraph', 'E_UNSUPPORTED', 'gitGraph', 'This Git graph has no commits.', 'Add commit id: "Start".'],
  ['gitGraph LR\ncommit', 'E_SYNTAX', 'R',
    'Expected :, got a line break; a direction takes a : after it, as gitGraph TB:.'],
  ['gitGraph\ncommit\ncheckout foo', 'E_REFERENCE', 'foo',
    'There is no branch foo to check out yet. Create it first with branch foo.'],
  ['gitGraph\ncommit\nmerge foo', 'E_REFERENCE', 'foo',
    'There is no branch foo to merge. Create it with branch foo and commit on it first.'],
  ['gitGraph\ncommit\nmerge main', 'E_SYNTAX', 'main',
    'Cannot merge main here: the head of the current branch main is a commit of main, ' +
    'so the branch would be merged into itself. Add a commit on main first.'],
  ['gitGraph\ncommit\ncherry-pick id:"X"', 'E_REFERENCE', '"X"',
    'There is no commit X to cherry-pick. Name the commit with id: where it is made, ' +
    'and cherry-pick it after that.'],
  [merge + '\ncherry-pick id:"M" parent:"Z"', 'E_REFERENCE', '"Z"',
    'Z is not a parent of M: parent: names one of A or B.'],
  [merge + '\ncherry-pick id:"M"', 'E_SYNTAX', '"M"',
    'M is a merge commit: say which of its parents to follow with parent:, e.g. cherry-pick id:"M" parent:"A".'],
  [hundred + '\ncommit', 'E_LIMIT', 'commit', 'A diagram can have up to 100 commits.', 'Split the diagram.'],
  [twelve + '\nbranch b12', 'E_LIMIT', ['branch b12', 'b12'],
    'A diagram can have up to 12 branches.', 'Split the diagram.'],
  [`gitGraph\ncommit id:"${long}"`, 'E_LIMIT', [long, `"${long}"`], 'Text exceeds 80 code points.', 'Shorten the text.'],
]) {
  test(message, () => {
    const parsed = parse(source)
    assert.equal(parsed.ok, false)
    const note = finding(source, parsed.diagnostics, code, token)
    assert.equal(note.message, message)
    if (repair) assert.equal(note.repair, repair)
  })
}

// A tilted label's screen rectangle includes empty corners. Check for a gap along either box's axes.
function overlaps(elements) {
  function separated(a, b) {
    const { x, y, width, height } = a.getBBox()
    const other = b.getBBox()
    const intoA = a.getScreenCTM().inverse().multiply(b.getScreenCTM())
    const corners = [other.x, other.x + other.width].flatMap(u =>
      [other.y, other.y + other.height].map(v => new DOMPoint(u, v).matrixTransform(intoA)))
    return corners.every(p => p.x <= x) || corners.every(p => p.x >= x + width) ||
      corners.every(p => p.y <= y) || corners.every(p => p.y >= y + height)
  }
  const collisions = []
  for (const [i, a] of elements.entries())
    for (const b of elements.slice(i + 1))
      if (!separated(a, b) && !separated(b, a))
        collisions.push([a.textContent || a.getBBox().x, b.textContent || b.getBBox().x])
  return collisions
}

const history = ['Basket', 'Card form', 'Fix the totals', 'Refunds', 'Start', 'Trial', 'Version 1', 'main', 'payments']
const neighbors = 'gitGraph LR:\ncommit id:"Start" tag:"Release 1"\ncommit id:"Basket" tag:"Release 2"'
for (const [name, source, layout, direction, words] of [
  ['across', fixture.source, 'wide', 'LR', history],
  ['as directed', fixture.source.replace('gitGraph', 'gitGraph LR:'), 'wide', 'LR', history],
  ['down', fixture.source.replace('gitGraph', 'gitGraph TB:'), 'wide', 'TB', history],
  ['up', fixture.source.replace('gitGraph', 'gitGraph BT:'), 'wide', 'BT', history],
  ['on a phone', fixture.source, 'compact', 'TB', history],
  ['with neighboring tags', neighbors, 'wide', 'TB', ['Basket', 'Release 1', 'Release 2', 'Start', 'main']],
]) {
  test(`labels, tags and branch names stay apart ${name} (${direction})`, async t => {
    const scene = source === fixture.source ? value(await prepare(fixture.view)) : value(await compile(source))
    const { width, height, picture } = scene.layouts[layout]
    assert.deepEqual([picture.width, picture.height], [width, height])
    const column = layout === 'compact' ? 328 : 1088
    assert.ok(width > 0 && width <= column && height > 0)
    const page = await open(t, value(renderSvg(scene, { layout })), { column, scripts: false })
    const drawing = page.locator('svg [data-node="picture"]')
    const labels = drawing.locator('text')
    assert.deepEqual((await labels.allTextContents()).sort(), words)
    assert.deepEqual(await labels.evaluateAll(overlaps), [])
    const grounds = drawing.locator('rect, polygon')
    assert.equal(await grounds.count(), words.length)
    assert.deepEqual(await grounds.evaluateAll(overlaps), [])
    const positions = await labels.evaluateAll(nodes => nodes.map(node => {
      const { a, b } = node.getScreenCTM()
      const { x, y } = node.getBoundingClientRect()
      return [node.textContent, { x, y, level: b === 0 && a > 0,
        size: parseFloat(getComputedStyle(node).fontSize) * Math.hypot(a, b) }]
    }))
    for (const [word, { level, size }] of positions) {
      assert.ok(size >= 12, word + ' at ' + size + ' px')
      if (layout === 'compact') assert.ok(level, word)
    }
    const { Start, Basket } = Object.fromEntries(positions)
    const dx = Basket.x - Start.x
    const dy = Basket.y - Start.y
    assert.equal(Math.abs(dx) > Math.abs(dy) ? 'LR' : dy > 0 ? 'TB' : 'BT', direction)
  })
}

test('the ordered list and spoken sentences name the branch, tag, merge and unnamed commit', async t => {
  const scene = fixture.scene
  const page = await open(t, value(renderFigure(scene, { instanceId: 'changes' })), { scripts: false })
  const details = page.locator('figcaption details.relay-numbers')
  assert.equal(await details.locator('summary').innerText(), 'See it as a list')
  await details.locator('summary').click()
  assert.deepEqual(await details.locator('ol > li').allInnerTexts(), [
    'Start, on main', 'Basket, on main', 'Card form, on payments', 'Refunds, on payments, tagged Trial',
    'Fix the totals, on main', 'Commit 6, on main', 'payments merged into main, tagged Version 1',
  ])
  await page.setContent(value(renderSvg(scene)))
  assert.equal(await page.locator('svg > desc').textContent(),
    'How payments came into the shop. Start, on main. Basket, on main. Card form, on payments. ' +
    'Refunds, on payments, tagged Trial. Fix the totals, on main. Commit 6, on main. ' +
    'payments merged into main, tagged Version 1.')
})

test('the list explains a copy and an undone commit with both an ID and a message', async t => {
  const scene = value(await compile(copies + '\ncommit id:"a1" msg:"Fix the totals" type:REVERSE'))
  const page = await open(t, value(renderFigure(scene, { instanceId: 'copies' })), { scripts: false })
  assert.deepEqual(await page.locator('figcaption ol > li').allTextContents(), [
    'Start, on main', 'Card form, on payments', 'Card form copied to main', 'a1: Fix the totals, on main, undone',
  ])
})

test('branch and tag colors stay in dark mode and change with warnings on light paper', async t => {
  const settings = '---\nconfig:\n  themeVariables:\n    git1: "#ffdd88"\n    tagLabelColor: "#ffffff"\n---\n'
  const markdown = '```mermaid\n' + settings + fixture.source + '```\n'
  const { roots, diagnostics } = value(await prepareDocument(markdown, { strict: true }))
  assert.deepEqual(diagnostics.map(({ code, message, range }) =>
    [code, markdown.slice(range.start, range.end), message]), [
    ['W_CONTRAST', '"#ffdd88"',
      'Relay replaced line color #ffdd88 in the light still drawing because it was hard to see.'],
    ['W_CONTRAST', '"#ffffff"',
      'Relay replaced text color #ffffff in the light still drawing because it was hard to see.'],
  ])
  const scene = roots[0].views[0].scene
  const page = await open(t, value(renderSvg(scene, { theme: 'dark' })), { scripts: false })
  const branch = page.locator('svg path')
  const tag = page.locator('svg text').filter({ hasText: 'Trial' })
  const strokes = async () => (await branch.evaluateAll(paths => paths.map(p => getComputedStyle(p).stroke))).map(toHex)
  const fill = async () => toHex(await tag.evaluate(text => getComputedStyle(text).fill))
  assert.ok((await strokes()).includes('#ffdd88'))
  assert.equal(await fill(), '#ffffff')
  await page.setContent(value(renderSvg(scene)))
  const colors = new Set(await strokes())
  assert.equal(colors.size, 2)
  assert.ok(colors.delete('#36443e'))
  assert.ok(ratio([...colors][0], '#ffffff') >= 3)
  assert.equal(await fill(), '#121816')
})
