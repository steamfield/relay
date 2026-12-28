/** Charts follow the look. */
import { follows, read } from './look-fixtures.mjs'

await follows('pie', read('Examples/pie.md'))
await follows('xychart', read('Examples/xychart.md'))
await follows('mindmap', read('Examples/mindmap.md'))
await follows('timeline', read('Examples/timeline.md'))
await follows('gitGraph', read('Examples/git-graph.md'))
