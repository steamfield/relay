/** Checks a prepared picture: what it says, both drawings and the one part it's in. */
import type { Diagram } from '../contract.js'
import { pictureRule } from '../picture/input.js'
import { pictureNames } from '../picture/kinds.js'
import { heightAt, parseMarked } from '../picture/svg.js'
import { check, id, list, number, oneOf, record, type Rule } from './check.js'
import { geometryFields } from './geometry.js'
import { pictureLimits } from '../limits.js'
import { accessible, nodeFields, sceneFields, type SceneType } from './scene.js'

const { paint, href, self, ...fields } = nodeFields
const part = record({
  ...fields,
  label: oneOf(...Object.values(pictureNames)),
  shape: oneOf('square'),
  kind: oneOf('service'),
  subtitle: oneOf(''),
  status: oneOf(false),
  outside: oneOf(false),
  rows: list(id, 0),
  owners: list(id, 0),
  details: list(id, 0),
})
const extent = number(0.01, 65536, false)
/** The checker of the drawing reads its text, so this only makes sure that it is text. */
const drawing: Rule<string> = (raw, at) => {
  check(typeof raw === 'string', at)
  return raw
}
const geometry = record({
  ...geometryFields(pictureLimits),
  solves: oneOf(0),
  picture: record({ svg: drawing, width: extent, height: extent }),
})
// A picture has no part an author can color, so it never has a legend of them.
const { legend, ...sceneOnly } = sceneFields(pictureLimits, geometry, 'picture', part)

/** The part has the name of the kind, and its box is exactly the drawing in both layouts. */
function checkDrawings({ nodes, picture, layouts }: Diagram) {
  const { kind, own } = picture!
  check(nodes[0].label === pictureNames[kind], '$.nodes[0].label')
  for (const [layout, { width, height, boxes, picture: drawn }] of Object.entries(layouts)) {
    const at = '$.layouts.' + layout
    const [{ x, y, w, h, content }] = boxes
    check(drawn!.width === width && drawn!.height === height, at + '.picture')
    check(x === 0 && y === 0 && w === width && h === height && !content, at + '.boxes')
    const tree = parseMarked(drawn!.svg, own.length)
    check(tree, at + '.picture.svg', 'Unknown markup in a drawing.')
    const worded = [...drawn!.svg.matchAll(/"@text-own(\d+)"/g)]
    check(worded.every(([, i]) => own[Number(i)].use === 'line'), at + '.picture.svg', 'Only a line has words in its color.')
    check(height === heightAt(tree.viewBox, width), at + '.height')
  }
}

/** @throws If the picture or a drawing has anything Relay doesn't write. */
export const pictureScene: SceneType = {
  rule: record({ ...sceneOnly, type: oneOf('picture'), picture: pictureRule, accessible }),
  check: checkDrawings,
}
