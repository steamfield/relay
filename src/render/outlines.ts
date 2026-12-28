/** The SVG outlines that follow the same dimensions as the link ends in outline.ts. */
import type { Inner } from './print.js'
import type { Part } from '../contract.js'
import { frame, slopeWidth } from '../outline.js'

/** Returns the outer path and any second line inside it. Rectangles use SVG's own rounding. */
export function paths(shape: Part['shape'], w: number, h: number, r: number) {
  const s = slopeWidth
  switch (shape) {
    case 'diamond':
      return { face: `M0 ${h / 2}L${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}Z` }
    case 'cylinder':
      return {
        face: `M0 7C0 -2 ${w} -2 ${w} 7V${h - 7}c0 9 -${w} 9 -${w} 0Z`,
        inner: `M0 7c0 9 ${w} 9 ${w} 0`,
      }
    case 'pipe':
      return {
        face: `M7 0H${w - 7}c9 0 9 ${h} 0 ${h}H7c-9 0 -9 -${h} 0 -${h}Z`,
        inner: `M${w - 7} 0c-9 0 -9 ${h} 0 ${h}`,
      }
    case 'slanted':
      return { face: `M${s} 0H${w}L${w - s} ${h}H0Z` }
    case 'hexagon':
      return { face: `M${s} 0H${w - s}L${w} ${h / 2}L${w - s} ${h}H${s}L0 ${h / 2}Z` }
    case 'document':
      return {
        face: `M0 ${r}q0 ${-r} ${r} ${-r}H${w - r}q${r} 0 ${r} ${r}V${h - 6}C${w * 0.72} ${h - 18} ${w * 0.32} ${h + 10} 0 ${h - 4}Z`,
      }
  }
}

/** A framed rectangle and an end point have a complete second outline. */
export function second(shape: Part['shape'], w: number, h: number): Inner | undefined {
  if (shape !== 'ring' && shape !== 'framed') return
  const radius = shape === 'ring' ? h / 2 - frame : 2
  return {
    kind: 'outline', tag: 'rect', dashed: false,
    geometry: `x="${frame}" y="${frame}" width="${w - 2 * frame}" height="${h - 2 * frame}" rx="${radius}"`,
  }
}
