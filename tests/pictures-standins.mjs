/**
 * Lets the drawing's colors, page and payload be tested before its parser is written. While `parseMarked` or
 * `pictureRule` is a stub, modules loaded through `entry` get a stand-in that knows only the fixtures. Once the
 * real one is there, they get that and this file does nothing. Remove it when phase 1 has landed.
 */
import { registerHooks } from 'node:module'
import { paintedPieScene, pieDrawings, pieTrees } from './pictures-fixtures.mjs'

const stub = (call) => {
  try {
    call()
  } catch (cause) {
    return cause.message === 'not implemented'
  }
  return false
}
const { parseMarked } = await import('../dist/picture/svg.js')
const { pictureRule } = await import('../dist/picture/input.js')

/** The trees of the drawings with authored colors, whose markup differs only in those roles. */
const painted = (tree) => ({
  ...tree,
  children: tree.children.map(function own(child) {
    if (typeof child === 'string') return child
    const { fill, stroke, ...rest } = child.attributes
    return {
      ...child,
      attributes: {
        ...rest,
        ...(fill && { fill: fill === 'fill1' ? 'own0' : fill }),
        ...(stroke && { stroke: child.name === 'circle' ? stroke : 'own1' }),
      },
      children: child.children.map(own),
    }
  }),
})
const { wide, compact } = paintedPieScene.layouts
const known = [
  [pieDrawings.wide, pieTrees.wide],
  [pieDrawings.phone, pieTrees.phone],
  [wide.picture.svg, painted(pieTrees.wide)],
  [compact.picture.svg, painted(pieTrees.phone)],
]
const script = (code) => 'data:text/javascript,' + encodeURIComponent(code)
const standIns = {
  ...(stub(() => parseMarked(pieDrawings.wide, 0)) && {
    '/dist/picture/svg.js': script(
      `const known = new Map(${JSON.stringify(known)})\nexport const parseMarked = (svg) => known.get(svg)`,
    ),
  }),
  ...(stub(() => pictureRule({}, '$')) && {
    '/dist/picture/input.js': script(
      `export const pictureRule = (raw) => structuredClone(raw)\nexport const checkPicture = () => {}`,
    ),
  }),
}
/** Whether anything is still replaced. */
export const standing = Object.keys(standIns).length > 0

if (standing)
  registerHooks({
    resolve(specifier, context, next) {
      const found = next(specifier, context)
      const name = Object.keys(standIns).find((path) => found.url.endsWith(path))
      return name ? { ...found, url: standIns[name], format: 'module' } : found
    },
  })

/** Loads a public entry, such as `render`. A test that imports one itself, at its top, gets the stubs. */
export const entry = (name) => import('relay-diagrams' + (name ? '/' + name : ''))
