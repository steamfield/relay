/** What a drawing can learn from a compiled picture without reading its source. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { value } from './fixtures.mjs'

const pictureOf = async (source) => value(await compile(source)).picture.data

test('showData asks for values beside the slice names', async () => {
  assert.deepEqual(await pictureOf('pie showData\n"Orders": 4'), {
    kind: 'pie', showsValues: true, slices: [{ name: 'Orders', value: 4 }],
  })
  assert.deepEqual(await pictureOf('pie\n"Orders": 4'), {
    kind: 'pie', slices: [{ name: 'Orders', value: 4 }],
  })
})

test('only TD asks for time to run down the page', async () => {
  assert.deepEqual(await pictureOf('timeline TD\nMay'), {
    kind: 'timeline', runsDown: true, sections: [{ name: '', periods: [{ name: 'May', events: [] }] }],
  })
  assert.deepEqual(await pictureOf('timeline LR\nMay'), {
    kind: 'timeline', sections: [{ name: '', periods: [{ name: 'May', events: [] }] }],
  })
})

const horizontal = '---\nconfig:\n  xyChart:\n    chartOrientation: horizontal\n---\n'
const directive = '%%{init: {"xyChart":{"chartOrientation":"horizontal"}}}%%\n'

for (const [where, settings] of [['front matter', horizontal], ['a directive', directive]])
  test('the header overrides ' + where + ' and implicit ranges stay absent', async () => {
    assert.deepEqual(await pictureOf(settings + 'xychart\nx-axis [A, B]\nbar [2, 3]'), {
      kind: 'xychart', isLying: true, x: { title: '', names: ['A', 'B'] }, y: { title: '' },
      series: [{ type: 'bar', name: '', points: [{ x: 'A', y: 2 }, { x: 'B', y: 3 }] }],
    })
    assert.deepEqual(await pictureOf(settings + 'xychart vertical\nx-axis [A, B]\nbar [2, 3]'), {
      kind: 'xychart', x: { title: '', names: ['A', 'B'] }, y: { title: '' },
      series: [{ type: 'bar', name: '', points: [{ x: 'A', y: 2 }, { x: 'B', y: 3 }] }],
    })
  })

test('bars turn a falling range around and keep zero exact', async () => {
  assert.deepEqual(await pictureOf('xychart horizontal\nx-axis 2 --> 6\ny-axis 10 --> 0\nbar [3, 8]'), {
    kind: 'xychart', isLying: true, x: { title: '', range: [2, 6] }, y: { title: '', range: [0, 10] },
    series: [{ type: 'bar', name: '', points: [{ x: '2', y: 3 }, { x: '6', y: 8 }] }],
  })
})

test('a falling line axis extends at both ends to include every value', async () => {
  assert.deepEqual(await pictureOf('xychart\nx-axis [A, B]\ny-axis 5 --> 1\nline [-2, 8]'), {
    kind: 'xychart', x: { title: '', names: ['A', 'B'] }, y: { title: '', range: [8, -2] },
    series: [{ type: 'line', name: '', points: [{ x: 'A', y: -2 }, { x: 'B', y: 8 }] }],
  })
})

test('a fork keeps its starting commit across checkouts, a copy and a merge', async () => {
  assert.deepEqual(await pictureOf(`gitGraph TB:
commit type:HIGHLIGHT
branch dev
checkout main
commit
checkout dev
commit id:"Fix"
checkout main
commit
cherry-pick id:"Fix"
merge dev type:HIGHLIGHT`), {
    kind: 'gitGraph', direction: 'TB', branches: ['main', 'dev'], commits: [
      { branch: 'main', tags: [], highlighted: true },
      { branch: 'main', tags: [] },
      { branch: 'dev', id: 'Fix', tags: [], parents: [0] },
      { branch: 'main', tags: [], parents: [1] },
      { branch: 'main', tags: [], copies: 'Fix', parents: [3, 2] },
      { branch: 'main', tags: [], merges: 'dev', parents: [4, 2], highlighted: true },
    ],
  })
})

test('a second root explicitly follows no commit', async () => {
  assert.deepEqual(await pictureOf('gitGraph BT:\nbranch dev\ncommit\ncheckout main\ncommit'), {
    kind: 'gitGraph', direction: 'BT', branches: ['main', 'dev'], commits: [
      { branch: 'dev', tags: [] }, { branch: 'main', tags: [], parents: [] },
    ],
  })
})

test('merging an unchanged branch brings in its starting commit', async () => {
  assert.deepEqual(await pictureOf('gitGraph\ncommit\nbranch dev\ncheckout main\ncommit\nmerge dev'), {
    kind: 'gitGraph', branches: ['main', 'dev'], commits: [
      { branch: 'main', tags: [] }, { branch: 'main', tags: [] },
      { branch: 'main', tags: [], merges: 'dev', parents: [1, 0] },
    ],
  })
})

test('a repeated ID leaves only drawn commits in the parent positions', async () => {
  assert.deepEqual(await pictureOf(`gitGraph
commit
commit id:"A"
branch dev
commit
checkout main
commit
commit id:"A"
merge dev`), {
    kind: 'gitGraph', branches: ['main', 'dev'], commits: [
      { branch: 'main', tags: [] }, { branch: 'dev', tags: [], parents: [] },
      { branch: 'main', tags: [], parents: [0] }, { branch: 'main', id: 'A', tags: [] },
      { branch: 'main', tags: [], merges: 'dev', parents: [3, 1] },
    ],
  })
})
