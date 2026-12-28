/** Relay's own print: flat color out of register with its outline. */
import { fill, stroke } from '../plates.js'
import type { Print, Shape } from '../print.js'

function outlineOf({ line }: Shape, dashed = true) {
  const weight = line.weight === undefined ? '' : ` stroke-width="${line.weight}"`
  const dash = dashed && line.dash ? ` stroke-dasharray="${line.dash}"` : ''
  return stroke(line.color) + weight + dash + (line.extra ? ' ' + line.extra : '')
}

function shell(shape: Shape) {
  const { tag, geometry, by, color, face, edge } = shape
  const line = outlineOf(shape)
  if (!color) {
    return face
      ? `<${tag} class="face" ${fill(face)} ${line} ${geometry}/>`
      : `<${tag} fill="none" ${line} ${geometry}/>`
  }
  const back = `<${tag} class="face" ${face ? fill(face) : 'fill="none"'} ${geometry}/>`
  const slab = `<${tag} class="slab" transform="translate(${by} ${by})" ${fill(color)} ${geometry}/>`
  return `<g class="shell">${edge ? slab + back : back + slab}<${tag} fill="none" ${line} ${geometry}/></g>`
}

export const offset: Print = {
  draw(shape) {
    const { inner } = shape
    if (!inner) return shell(shape)
    return shell(shape) + `<${inner.tag} fill="none" ${outlineOf(shape, inner.dashed)} ${inner.geometry}/>`
  },
  layer: ({ write }) => write(),
  reach: (by) => by,
  frame: () => ({}),
}
