/**
 * The pie of research-archive:mocks/032/chart-pie.html in every form the lanes hand each other: its source, its view, the marked
 * drawing at each width, what a parser makes of that, and the whole prepared scene.
 *
 * The drawings in `pictures/` came from Mermaid 13.0.0 with the variables of `src/picture/kinds.ts`. The wide one
 * has its legend beside it and text of 17, the phone's has it below and text of 18.
 */
import { readFileSync } from 'node:fs'
import phoneTree from './pictures/pie-phone.json' with { type: 'json' }
import wideTree from './pictures/pie-wide.json' with { type: 'json' }

const read = (name) => readFileSync(new URL('./' + name, import.meta.url), 'utf8')

/** The fence's body, as an author writes it. */
export const pieSource = `pie showData
  title Why customers call
  "Late parcel" : 42
  "Wrong size" : 27
  "Card declined" : 19
  "Something else" : 12
%%@relay 1
%%@view calls
%%@summary "Why people called this month."
`
/** What Mermaid gets: every title and command is blanked, so each token keeps its place. */
export const pieDrawn = pieSource
  .replace('title Why customers call', (title) => ' '.repeat(title.length))
  .replace(/^%%@.*$/gm, (command) => ' '.repeat(command.length))

/** The view as `toView` returns it. Layout takes it as it is. */
export const pieView = {
  type: 'picture',
  path: 'calls',
  title: 'Why customers call',
  summary: 'Why people called this month.',
  direction: 'LR',
  nodes: [
    {
      id: 'picture',
      label: 'Pie chart',
      shape: 'square',
      group: null,
      kind: 'service',
      subtitle: '',
      rows: [],
      outside: false,
      inside: null,
      status: false,
      owners: [],
      details: [],
    },
  ],
  edges: [],
  groups: [],
  story: null,
  picture: {
    kind: 'pie',
    source: pieDrawn,
    options: {},
    own: [],
    data: {
      kind: 'pie',
      showsValues: true,
      slices: [
        { name: 'Late parcel', value: 42 },
        { name: 'Wrong size', value: 27 },
        { name: 'Card declined', value: 19 },
        { name: 'Something else', value: 12 },
      ],
    },
  },
}

/** The marked drawing at each width, as `marked` returns it. */
export const pieDrawings = {
  wide: read('pictures/pie-wide.svg').trimEnd(),
  phone: read('pictures/pie-phone.svg').trimEnd(),
}
/** What `parseMarked` returns for each. */
export const pieTrees = { wide: wideTree, phone: phoneTree }

/** The geometry around a drawing: one box as large as the drawing, with the name of the part as its line. */
const around = (svg, width, height) => ({
  width,
  height,
  solves: 0,
  boxes: [
    { id: 'picture', x: 0, y: 0, w: width, h: height, titleY: 0, lines: ['Pie chart'], subtitle: [], detailY: 0, details: [], rows: [] },
  ],
  groups: [],
  routes: [],
  picture: { svg, width, height },
})
/** The two drawings as layout returns them. The phone's is 490 × 538, and shown at 328 wide. */
export const pieLayouts = {
  wide: around(pieDrawings.wide, 663, 450),
  compact: around(pieDrawings.phone, 328, 360),
}
/** The scene that is drawn and checked. */
export const pieScene = {
  ...pieView,
  version: 1,
  metrics: 'system-1',
  layouts: pieLayouts,
  focus: [],
  transcript: [],
}

/** The same scene with colors its author gave a slice and every edge. Both are on one path, `@own0` and `@own1`. */
export const paintedPieScene = {
  ...pieScene,
  picture: {
    ...pieScene.picture,
    own: [
      { name: 'pie1', color: '#0f3d5c', use: 'ground', range: { start: 0, end: 7, line: 1, column: 1, endColumn: 8 } },
      { name: 'pieStrokeColor', color: '#b00020', use: 'line', range: { start: 8, end: 15, line: 1, column: 9, endColumn: 16 } },
    ],
  },
  layouts: Object.fromEntries(
    Object.entries(pieLayouts).map(([layout, { picture, ...geometry }]) => {
      const svg = picture.svg.replaceAll('"@fill1"', '"@own0"').replaceAll(/(<(?:path|rect)[^>]*stroke=)"@stroke"/g, '$1"@own1"')
      return [layout, { ...geometry, picture: { ...picture, svg } }]
    }),
  ),
}

/** A drawing whose view box doesn’t start at 0 and has a font size on its root, as a timeline and a Git graph do. */
export const shiftedDrawing =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 40 200 100" font-family="system-ui, sans-serif" font-size="16">' +
  '<rect x="-10" y="40" width="200" height="100" fill="@fill1" stroke="@stroke" stroke-width="1.25"/>' +
  '<text x="90" y="95" fill="@ink" text-anchor="middle">Late &amp; lost</text></svg>'

/**
 * The examples of a page of Mermaid's documentation. Most are in `mermaid-example` fences, which Relay leaves to the
 * host, so a test takes them from here and asks for the number it expects.
 *
 * @param {string} name - Such as `pie`, for `mermaid/pie-docs.md`.
 */
export const docsExamples = (name) =>
  [...read(`mermaid/${name}-docs.md`).matchAll(/^```mermaid(?:-example)?\n([\s\S]*?)^```$/gm)].map(([, source], i) => ({
    id: 'docs example ' + (i + 1),
    source,
  }))
