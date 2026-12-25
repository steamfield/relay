/** Checks the paths, marks and captions in a resolved Git history. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layoutPicture } from '../dist/picture/draw.js'
import { parseMarked } from '../dist/picture/svg.js'
import { wordsWidth } from '../dist/picture/drawing/measure.js'
import { largest } from './pictures/limits.ts'
import { value } from './fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

test('a phone borrows the wide history when wrapping the tags exceeds the drawing limit', async () => {
  const source = 'gitGraph\ncommit' + (' tag:"' + 'W'.repeat(52) + '"').repeat(400)
  const scene = value(await compile(source))
  assert.throws(() => layoutPicture(scene, 328, 'phone'), { code: 'E_LIMIT' })
  assert.deepEqual(scene.layouts.compact.picture, scene.layouts.wide.picture)
})

const main = 'main'
const dev = 'dev'
const change = (branch, id, extra) => ({ branch, tags: [], ...(id && { id }), ...extra })
const history = [
  change(main, 'Start'), change(main, 'Fix'), change(dev, 'Try', { parents: [0] }),
  change(main, undefined, { parents: [1, 2], merges: dev }),
]

async function draw(commits = history, options = {}, width = 720, mode = 'wide', direction) {
  const view = typeExamples.gitGraph.view
  const branches = [...new Set(commits.map(c => c.branch))]
  const data = { kind: 'gitGraph', branches, commits, ...(direction && { direction }) }
  const picture = { ...view.picture, data, options }
  const { geometry } = await layoutPicture({ ...view, picture }, width, mode)
  const { svg } = geometry.picture
  const { children } = parseMarked(svg, 0)
  const shapes = name => children.filter(c => c.name === name).map(c => c.attributes)
  const dots = shapes('circle').filter(c => c.fill === 'face' && c.r === '9').map(c => [+c.cx, +c.cy])
  const tracks = shapes('path').filter(p => p['stroke-width'] === '2').map(p => p.d)
  const words = new Map(children.filter(c => c.name === 'text').map(c => [c.children[0], c.attributes]))
  return { svg, dots, tracks, words, shapes }
}

test('a fork starts at its parent even after another change on main', async () => {
  const { dots, tracks } = await draw()
  assert.ok(tracks.some(d => d.startsWith('M' + dots[0] + 'L' + dots[0][0] + ',') && d.endsWith('L' + dots[2])))
})

test('the merge arrow points into the receiving commit across, down and up', async () => {
  for (const direction of [undefined, 'TB', 'BT']) {
    const { dots, shapes } = await draw(history, {}, 720, 'wide', direction)
    const [x, y] = dots[3]
    const arrow = shapes('path').find(p => p.fill === 'stroke')
    assert.equal(arrow.transform, direction ? `translate(${x + 10},${y}) rotate(180)` :
      `translate(${x},${y + 10}) rotate(-90)`)
  }
})

test('the first label sits above the fork and the next lane reads below its dots', async () => {
  const { dots, words } = await draw()
  assert.ok(+words.get('Start').y < dots[0][1] - 9)
  assert.ok(+words.get('Try').y > dots[2][1] + 9)
})

test('only the merge has a second ring', async () => {
  const { dots, shapes } = await draw()
  const rings = shapes('circle').filter(c => c.r === '5')
  assert.deepEqual(rings.map(c => [+c.cx, +c.cy]), [dots[3]])
})

test('parallel changes share a column and two roots have no connecting track', async () => {
  const { dots } = await draw(history, { parallelCommits: true })
  assert.equal(dots[1][0], dots[2][0])
  const roots = [history[0], change(dev, 'Another', { parents: [] })]
  assert.deepEqual((await draw(roots, { showBranches: false })).tracks, [])
})

test('hidden names and labels leave tracks, dots and versions', async () => {
  const commits = [...history, change(main, 'End', { tags: ['Live'] })]
  for (const mode of ['wide', 'phone']) {
    const { words, tracks, dots, shapes } = await draw(commits, { showBranches: false, showCommitLabel: false }, 328, mode)
    assert.deepEqual([...words.keys()], ['Live'])
    assert.ok(tracks.length)
    assert.equal(dots.length, commits.length)
    assert.equal(shapes('rect').length, 0)
  }
})

test('close labels turn unless the author keeps them level', async () => {
  const commits = Array.from({ length: 7 }, (_, i) => change(main, 'Version number ' + i))
  const { svg } = await draw(commits, {}, 620)
  assert.match(svg, /rotate\(-45,/)
  const { dots } = await draw(commits, { rotateCommitLabel: false }, 620)
  assert.equal(dots[0][0], dots[1][0])
})

test('a phone wraps eighty letters at 160 pixels and names an unlabeled merge', async () => {
  const commits = [...history, change(main, 'W'.repeat(80))]
  const { shapes, words } = await draw(commits, {}, 328, 'phone')
  assert.equal(words.get('Merge dev').fill, 'muted')
  const lines = shapes('text').filter(t => t.fill === 'ink')
  assert.ok(lines.length > 5)
  for (const word of words.keys()) assert.ok(wordsWidth(word, 13) <= 160)
})

test('a nested fork, immediate merge and repeat merge keep both returns', async () => {
  const source = 'gitGraph\ncommit\nbranch a\ncommit\nbranch b\ncommit\ncheckout a\nmerge b\n' +
    'checkout b\ncommit\ncheckout a\nmerge b'
  const { layouts } = value(await compile(source))
  for (const { picture } of Object.values(layouts))
    assert.equal(picture.svg.match(/r="5"/g).length, 3)
})

test('a thousand tags on one change exceed the drawing budget', async () => {
  const result = await compile('gitGraph\ncommit' + ' tag:"v"'.repeat(1000))
  assert.equal(result.diagnostics[0].code, 'E_LIMIT')
  assert.equal(result.diagnostics[0].message, 'This drawing is too large.')
})

test('the key explains only marks the reader sees', async () => {
  const { svg } = await draw()
  assert.match(svg, />a saved change</)
  assert.match(svg, />brings a branch in</)
  assert.doesNotMatch(svg, /a named version|marked by the author|undoes a change|copied from another branch/)
  const source = 'gitGraph\ncommit type:HIGHLIGHT\nbranch dev\ncommit id:"Test" type:REVERSE\n' +
    'checkout main\ncherry-pick id:"Test" tag:"v1"'
  const graph = value(await compile(source)).layouts.wide.picture.svg
  for (const entry of ['marked by the author', 'undoes a change', 'copied from another branch', 'a named version'])
    assert.ok(graph.includes('>' + entry + '<'))
  assert.match(graph, /stroke-width="1.5" stroke-dasharray="2 4"/)
})

test('each author color reaches its branch, label or tag', async () => {
  const themeVariables = {
    git0: '#9988dd', gitBranchLabel0: '#112233', git7: '#008899', gitBranchLabel7: '#abcdef',
    commitLabelBackground: '#eeeeee', commitLabelColor: '#111111',
    tagLabelBackground: '#dddddd', tagLabelColor: '#222222', tagLabelBorder: '#333333',
  }
  const branches = Array.from({ length: 7 }, (_, i) => 'branch b' + i + '\ncommit').join('\n')
  const scene = value(await compile(`%%{init: ${JSON.stringify({ themeVariables })}}%%
gitGraph
commit id:"First" tag:"v1"
${branches}`))
  const { own } = scene.picture
  const { svg } = scene.layouts.wide.picture
  for (const name of Object.keys(themeVariables)) {
    const index = own.findIndex(color => color.name === name)
    assert.ok(index >= 0, name)
    assert.ok(svg.includes('"@own' + index + '"'), name)
  }
})

test('a branch without a commit has a plate but no track and main stays dark when last', async () => {
  const source = '%%{init: {"gitGraph":{"mainBranchOrder":3}}}%%\ngitGraph\ncommit\nbranch spare order:1'
  const { layouts } = value(await compile(source))
  const { svg } = layouts.wide.picture
  assert.match(svg, /fill="@onPlate"[^>]*>main</)
  assert.match(svg, />spare</)
  assert.doesNotMatch(svg, /stroke="@fill1"/)
})

test('a narrow article can keep a short history across while a phone runs down', async () => {
  const commits = history.slice(0, 2)
  const article = await draw(commits, {}, 328)
  const phone = await draw(commits, {}, 328, 'phone')
  assert.ok(article.dots[0][0] < article.dots[1][0])
  assert.equal(phone.dots[1][1] - phone.dots[0][1], 42)
})

test('the longest permitted history on twelve branches still fits the drawing budget', async () => {
  const { layouts } = value(await compile(largest.gitGraph))
  for (const { picture } of Object.values(layouts)) {
    const { children } = parseMarked(picture.svg, 0)
    assert.equal(children.filter(c => c.name === 'polygon').length, 100)
    assert.equal(children.filter(c => c.name === 'circle' && c.attributes.r === '9').length, 300)
  }
})

test('a tag on an unnamed commit stays by its dot when distant labels turn', async () => {
  const commits = [change(main, undefined, { tags: ['v1'] })]
  for (let i = 0; i < 7; i++) commits.push(change(main, 'Version number ' + i))
  const { svg, dots, words } = await draw(commits, {}, 620)
  assert.match(svg, /rotate\(-45,/)
  assert.ok(dots[0][1] - Number(words.get('v1').y) < 35)
})

test('vertical labels share their left edge even when the reader has a narrower font', async () => {
  const { words } = await draw(history, {}, 328, 'phone')
  const labels = ['Start', 'Fix', 'Try', 'Merge dev'].map(text => words.get(text))
  assert.ok(labels.every(label => label['text-anchor'] === 'start' && label.x === labels[0].x))
})
