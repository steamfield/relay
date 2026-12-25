/** Holds the documents to the limits, settings and messages they give for the charts Mermaid draws. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure } from '@steamfield/relay'
import { prepareDocument } from '@steamfield/relay/publish'
import { document, value } from './fixtures.mjs'

const lines = (count, line) => Array.from({ length: count }, (_, i) => line(i)).join('\n')
const list = (count, item) => '[' + Array.from({ length: count }, (_, i) => item(i)).join(', ') + ']'

const slices = (count) => 'pie\n' + lines(count, (i) => `"s${i}" : 1`)
const series = (count) => 'xychart\n' + lines(count, () => 'line [1, 2]')
const values = (count) => 'xychart\nline ' + list(count, (i) => i + 1)
const names = (count) => `xychart\nx-axis ${list(count, (i) => 'n' + i)}\nline [1]`
const topics = (count) => 'mindmap\n  root\n' + lines(count - 1, (i) => `    t${i}`)
const sections = (count) => 'timeline\n' + lines(count, (i) => `section s${i}\np${i} : e`)
const periods = (count) => 'timeline\n' + lines(count, (i) => `p${i} : e`)
const events = (count) => 'timeline\np0 : e0\n' + lines(count - 1, (i) => `: e${i + 1}`)
const commits = (count) => 'gitGraph\n' + lines(count, () => 'commit')
const branches = (count) => 'gitGraph\ncommit\n' + lines(count - 1, (i) => `branch b${i}\ncommit`)

/** What each document says a chart can hold, and the charts that hold it, in the order of the numbers. */
const stated = {
  'docs/author-guide': [
    /A pie can have (\d+) slices, an XY chart (\d+) series of (\d+) values, a mindmap (\d+) topics, a timeline (\d+) periods and a Git graph (\d+) commits\./,
    [slices, series, values, topics, periods, commits],
  ],
  'docs/limits': [
    new RegExp(
      [
        '\\| Pie chart \\| (\\d+) slices \\|',
        '\\| XY chart \\| (\\d+) series of (\\d+) values, and (\\d+) names on an axis \\|',
        '\\| Mindmap \\| (\\d+) topics \\|',
        '\\| Timeline \\| (\\d+) sections, (\\d+) periods and (\\d+) events \\|',
        '\\| Git graph \\| (\\d+) commits and (\\d+) branches \\|',
      ].join('\\n'),
    ),
    [slices, series, values, names, topics, sections, periods, events, commits, branches],
  ],
  Language: [
    /A pie can have (\d+) slices\. An XY chart can have (\d+) series, with (\d+) values each, and (\d+) names on an axis\. A mindmap can have (\d+) topics\. A timeline can have (\d+) sections, (\d+) periods and (\d+) events\. A Git graph can have (\d+) commits and (\d+) branches\./,
    [slices, series, values, names, topics, sections, periods, events, commits, branches],
  ],
}

/** Every finding of one chart. */
async function findings(source) {
  return value(await prepareDocument('```mermaid\n' + source + '\n```\n', { plain: true })).diagnostics
}
const errors = async (source) =>
  (await findings(source)).map(({ code }) => code).filter((code) => code.startsWith('E_'))

for (const [name, [sentence, sources]] of Object.entries(stated))
  test('a chart can hold what ' + name + '.md says, and no more', async () => {
    const numbers = sentence.exec(document(name))?.slice(1).map(Number)
    assert.equal(numbers?.length, sources.length, 'the sentence with the limits')
    for (const [i, source] of sources.entries()) {
      assert.deepEqual(await errors(source(numbers[i])), [], `${source.name}: ${numbers[i]} fit`)
      assert.deepEqual(await errors(source(numbers[i] + 1)), ['E_LIMIT'], `${source.name}: one more doesn't`)
    }
  })

const language = document('Language')
const body = {
  pie: 'pie\n"a" : 1', xyChart: 'xychart\nbar [1, 2]', mindmap: 'mindmap\n  a\n    b',
  timeline: 'timeline\n2027 : a', gitGraph: 'gitGraph\ncommit id: "a"',
}
const init = (settings, source) => `%%{init: ${JSON.stringify(settings)}}%%\n${source}`
const ignored = async (settings, type) =>
  (await findings(init(settings, body[type]))).filter(({ code }) => code === 'W_IGNORED').map(({ message }) => message)

/** For each type: every setting Language.md names, with a value it allows and one it doesn't. */
const settings = {
  pie: {
    textPosition: [1, 1.1], donutHole: [0.9, 1], highlightSlice: ['a', 3], legendPosition: ['center', 'middle'],
  },
  xyChart: {
    showDataLabel: [false, 'no'], showDataLabelOutsideBar: [true, 1], chartOrientation: ['horizontal', 'down'],
    width: [2000, 2001], height: [200, 199],
  },
  mindmap: { colorBy: ['depth', 'size'], maxNodeWidth: [120, 119] },
  timeline: { disableMulticolor: [true, 'yes'] },
  gitGraph: {
    showBranches: [false, 0], showCommitLabel: [false, 0], rotateCommitLabel: [false, 0], parallelCommits: [true, 1],
    mainBranchName: ['trunk', 1], mainBranchOrder: [100, 101],
  },
}

for (const [type, options] of Object.entries(settings))
  test('Relay takes the ' + type + ' settings Language.md lists, within the range it gives', async () => {
    const row = new RegExp('^\\| `' + type + '` \\| (.*) \\|$', 'm').exec(language)?.[1] ?? ''
    for (const [name, [allowed, refused]] of Object.entries(options)) {
      assert.ok(row.includes('`' + name + '`'), name + ' is in the table')
      assert.deepEqual(await ignored({ [type]: { [name]: allowed } }, type), [], name)
      assert.deepEqual(
        await ignored({ [type]: { [name]: refused } }, type), [`Relay ignores these settings: ${name}.`],
      )
    }
  })

/** The first and last of each run of colors, and every color that stands alone. */
const colors = {
  'Pie': ['pie', ['pie1', 'pie12', 'pieStrokeColor', 'pieOuterStrokeColor', 'pieLegendTextColor']],
  'XY chart, inside `xyChart`': [
    'xyChart', ['plotColorPalette', 'xAxisTitleColor', 'xAxisLabelColor', 'xAxisLineColor', 'xAxisTickColor'],
  ],
  'Mindmap': ['mindmap', ['git0', 'gitBranchLabel0', 'cScale1', 'cScale11', 'cScaleLabel1', 'cScaleLabel11']],
  'Timeline': ['timeline', ['cScale0', 'cScale11', 'cScaleLabel0', 'cScaleLabel11', 'lineColor']],
  'Git graph': ['gitGraph', [
    'git0', 'git7', 'gitBranchLabel0', 'gitBranchLabel7', 'commitLabelColor', 'commitLabelBackground',
    'tagLabelColor', 'tagLabelBackground', 'tagLabelBorder',
  ]],
}

for (const [row, [type, variables]] of Object.entries(colors))
  test('Relay takes the colors Language.md lists for a ' + type, async () => {
    const written = language.split('\n').find((line) => line.startsWith(`| ${row} | \``)) ?? ''
    for (const name of variables) {
      assert.ok(written.includes('`' + name + '`'), name + ' is in the table')
      const own = { [name]: '#777777' }
      assert.deepEqual(await ignored({ themeVariables: type === 'xyChart' ? { xyChart: own } : own }, type), [], name)
    }
  })

test('the front matter in Language.md lays the bars on their side and makes them pink', async () => {
  const [, frontMatter] = /^```yaml\n([\s\S]*?)^```$/m.exec(language)
  const { roots, diagnostics } = value(
    await prepareDocument('```mermaid\n' + frontMatter + body.xyChart + '\n```\n', { plain: true }),
  )
  assert.deepEqual(diagnostics, [])
  const { options, own } = roots[0].views[0].scene.picture
  assert.deepEqual(options, { chartOrientation: 'horizontal' })
  assert.deepEqual(own.map(({ color }) => color), ['#f4a6a0'])
  assert.match(roots[0].html, /--own:#f4a6a0;--own-dark:#f4a6a0/)
})

for (const [code, sentence, source] of [
  ['E_UNSUPPORTED', 'This pie chart has no slices.', 'pie'],
  ['E_UNSUPPORTED', 'Every slice of this pie chart is 0.', 'pie\n"a" : 0'],
  ['E_SYNTAX', 'A slice can’t be less than 0.', 'pie\n"a" : -1'],
  ['E_SYNTAX', 'This chart has nothing to draw.', 'xychart\nx-axis [a, b]'],
  ['E_SYNTAX', 'This axis starts and ends at 5.', 'xychart\ny-axis 5 --> 5\nbar [1]'],
  ['E_SYNTAX', 'A mindmap has one topic in the middle, and “Delivery” is a second one.', 'mindmap\n  Orders\n  Delivery'],
  ['W_IGNORED', '“Goal” has 5 values for 6 names.', 'xychart\nx-axis [a, b, c, d, e, f]\nline "Goal" [1, 2, 3, 4, 5]'],
  ['W_IGNORED', 'Mermaid places “Goal” before it reads this axis.', 'xychart\nline "Goal" [1, 2]\nx-axis [a, b]'],
  ['E_UNSUPPORTED', 'Nothing happens in this diagram, so it has no steps.', body.pie + '\n%%@relay 1\n%%@step a "A"'],
])
  test('Relay says what Language.md quotes: ' + sentence, async () => {
    assert.ok(language.includes('“' + sentence), 'the sentence is in Language.md')
    assert.deepEqual((await findings(source)).map(({ code, message }) => [code, message]), [[code, sentence]])
  })

test('a chart’s text follows the page’s variables, and only `colors` changes its fills', async () => {
  const colors = document('docs/colors').replace(/\s+/g, ' ')
  assert.match(colors, /CSS variables itself.*fills aren't worked out again\. To change those, pass `colors`\./)
  const diagram = value(await compile('pie\n"a" : 1'))
  // The first path is the white face, and the one that is moved has the slice's color.
  const slice = (html) => /<path [^>]*translate[^>]*>/.exec(html)[0]
  const figure = (options) => value(renderFigure(diagram, { instanceId: 'chart', ...options }))
  const relay = figure()
  // A token follows the page's stylesheet, and `own` is a fixed pair.
  assert.match(relay, /<text [^>]*data-fill="ink"/)
  assert.match(slice(relay), /data-fill="own" style="--own:#8b9dff;--own-dark:#4d59b8"/)
  const teams = figure({ colors: { light: { gateway: '#ffaa00' }, dark: { gateway: '#663300' } } })
  assert.match(slice(teams), /data-fill="own" style="--own:#ffaa00;--own-dark:#663300"/)
})
