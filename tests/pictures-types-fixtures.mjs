/**
 * One example each of an XY chart, a mindmap, a timeline and a Git graph, in the forms the lanes hand each other: its
 * source, its view, the marked drawing at each width, what `parseMarked` makes of that, and the prepared scene.
 *
 * The drawings in `pictures/` came from Mermaid 13.0.0 with the tables in `src/picture/types/` and the options in
 * `drawnWith`. They are what `marked` makes of Mermaid's own SVG, before any `adjust`, so a lane that improves a
 * drawing gets something else than these. They are there to be read, painted and checked, not to compare with.
 */
import { readFileSync } from 'node:fs'
import { pieScene, pieView } from './pictures-fixtures.mjs'

const read = (name) => readFileSync(new URL('./pictures/' + name, import.meta.url), 'utf8')
const blanked = (text) => ' '.repeat(text.length)
/** What's left of a fence for Mermaid: no title and no command, and every token in its place. */
const drawnOf = (source) => source.replace(/title .*$/m, blanked).replace(/^%%@.*$/gm, blanked)
const commands = (path, summary) => `%%@relay 1\n%%@view ${path}\n%%@summary "${summary}"\n`

/** What drew each of them, wide and for a phone. */
export const drawnWith = {
  xychart: {
    wide: { config: { width: 720, height: 340, showDataLabel: true }, sizes: {} },
    phone: { config: { width: 328, height: 280 }, sizes: {} },
  },
  mindmap: {
    wide: { config: { maxNodeWidth: 200 }, sizes: { fontSize: 15 } },
    phone: { config: { maxNodeWidth: 120 }, sizes: { fontSize: 13 } },
  },
  timeline: {
    wide: { config: {}, sizes: { fontSize: 15 } },
    phone: { config: {}, sizes: { fontSize: 24 }, header: ['timeline', 'timeline TD'] },
  },
  gitGraph: {
    wide: { config: {}, sizes: { fontSize: 15 } },
    phone: { config: { rotateCommitLabel: false }, sizes: { fontSize: 15 }, header: ['gitGraph', 'gitGraph TB:'] },
  },
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const plotted = (values) => values.map((y, i) => ({ x: months[i], y }))
const orders = [180, 210, 260, 250, 340, 430]
const goal = [200, 240, 280, 320, 360, 400]
const xychart = `xychart
  title "Orders a day"
  x-axis [Jan, Feb, Mar, Apr, May, Jun]
  y-axis "Orders a day"
  bar "2027" [180, 210, 260, 250, 340, 430]
  line "Goal" [200, 240, 280, 320, 360, 400]
${commands('orders', 'Orders grew in the first half of the year.')}`

const mindmap = `mindmap
  root((Our shop))
    Selling
      Website
      Two shops in town
    Packing
      Check the stock
      Pack within a day
    Delivery
      Bikes in the city
      Post for everywhere else
    Help
      Returns within 30 days
      Answer by phone
${commands('work', 'What the shop does every day.')}`
const topics = [
  ['Our shop', 0],
  ['Selling', 1], ['Website', 2], ['Two shops in town', 2],
  ['Packing', 1], ['Check the stock', 2], ['Pack within a day', 2],
  ['Delivery', 1], ['Bikes in the city', 2], ['Post for everywhere else', 2],
  ['Help', 1], ['Returns within 30 days', 2], ['Answer by phone', 2],
].map(([name, depth]) => ({ name, depth }))

const timeline = `timeline
  title How the shop grew
  section First year
    2023 spring : One shop in town : Orders by phone
    2023 autumn : The website opens
  section Growing
    2024 spring : Delivery by bike the same day
    2024 autumn : A second shop : 1,000 orders a month
${commands('history', 'Two years from one shop to two.')}`

const gitGraph = `gitGraph
  commit id: "Start"
  commit id: "Basket"
  branch payments
  commit id: "Card form"
  commit id: "Refunds" tag: "Trial"
  checkout main
  commit msg: "Fix the totals"
  commit
  merge payments tag: "Version 1"
${commands('changes', 'How payments came into the shop.')}`

/** Each reader also adds to the source what Mermaid has to be told. See the briefs of phase 2. */
const written = {
  xychart: (source) => drawnOf(source) + '\ny-axis "Orders a day" -0.0005 --> 500',
  // Mermaid refuses a blank line below the header of a mindmap.
  mindmap: (source) => drawnOf(source).replace(/\n[ ]*(?=\n|$)/g, ''),
  timeline: drawnOf,
  gitGraph: (source) => drawnOf(source)
    .replace('msg: "Fix the totals"', '$& id:"Fix the totals"')
    .replace(/commit$/m, '$& id:" "'),
}

const example = (kind, name, source, [path, title, summary], data) => {
  const view = {
    ...pieView,
    path,
    title,
    summary,
    nodes: [{ ...pieView.nodes[0], label: name }],
    picture: { kind, source: written[kind](source), options: {}, own: [], data: { kind, ...data } },
  }
  const drawings = { wide: read(kind + '-wide.svg').trimEnd(), phone: read(kind + '-phone.svg').trimEnd() }
  const trees = { wide: JSON.parse(read(kind + '-wide.json')), phone: JSON.parse(read(kind + '-phone.json')) }
  const layoutOf = (layout, shown) => {
    const [, , width, height] = /viewBox="(\S+) (\S+) (\S+) (\S+)"/.exec(drawings[shown]).slice(1).map(Number)
    const { boxes: [box], ...around } = pieScene.layouts[layout]
    const size = { width, height }
    return {
      ...around, ...size, boxes: [{ ...box, w: width, h: height, lines: [name] }],
      picture: { svg: drawings[shown], ...size },
    }
  }
  const layouts = { wide: layoutOf('wide', 'wide'), compact: layoutOf('compact', 'phone') }
  return { source, view, drawings, trees, scene: { ...pieScene, ...view, layouts } }
}

/** By kind: the `source` an author writes, the `view`, its `drawings` and `trees`, and the `scene`. */
export const typeExamples = {
  xychart: example('xychart', 'Chart', xychart, ['orders', 'Orders a day', 'Orders grew in the first half of the year.'], {
    x: { title: '', names: months },
    y: { title: 'Orders a day' },
    series: [
      { type: 'bar', name: '2027', points: plotted(orders) },
      { type: 'line', name: 'Goal', points: plotted(goal) },
    ],
  }),
  mindmap: example('mindmap', 'Mindmap', mindmap, ['work', '', 'What the shop does every day.'], { topics }),
  timeline: example('timeline', 'Timeline', timeline, ['history', 'How the shop grew', 'Two years from one shop to two.'], {
    sections: [
      { name: 'First year', periods: [
        { name: '2023 spring', events: ['One shop in town', 'Orders by phone'] },
        { name: '2023 autumn', events: ['The website opens'] },
      ] },
      { name: 'Growing', periods: [
        { name: '2024 spring', events: ['Delivery by bike the same day'] },
        { name: '2024 autumn', events: ['A second shop', '1,000 orders a month'] },
      ] },
    ],
  }),
  gitGraph: example('gitGraph', 'Git graph', gitGraph, ['changes', '', 'How payments came into the shop.'], {
    branches: ['main', 'payments'],
    commits: [
      { id: 'Start', branch: 'main', tags: [] },
      { id: 'Basket', branch: 'main', tags: [] },
      { id: 'Card form', branch: 'payments', tags: [] },
      { id: 'Refunds', branch: 'payments', tags: ['Trial'] },
      { message: 'Fix the totals', branch: 'main', tags: [] },
      { branch: 'main', tags: [] },
      { branch: 'main', tags: ['Version 1'], merges: 'payments' },
    ],
  }),
}
