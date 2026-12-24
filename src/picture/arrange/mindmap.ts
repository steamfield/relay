/** How a mindmap is drawn: how wide its topics are, and thinner branches than Mermaid's. */
import type { Arrange, Arrangement } from '../arrangement.js'
import { fitBoxLabel } from './box-label.js'

/**
 * Gives every branch the same weight, including those next to the root.
 * @throws {Error} If Mermaid changed the shape or stroke of a branch.
 */
function thinBranches(svg: string) {
  const topics = svg.match(/<g class="mindmap-node /g)?.length
  let edges = 0
  const drawing = svg.replace(/<path [^>]* class="edge [^>]*\/>/g, (path) => {
    if (!/ stroke-width="[\d.]+"/.test(path)) throw new Error('Missing mindmap branch width.')
    edges++
    return path.replace(/ stroke-width="[\d.]+"/, ' stroke-width="2"')
  })
  if (edges + 1 !== topics) throw new Error('Missing mindmap topics or branches.')
  return drawing
}

const topicsAt = (fontSize: number, maxNodeWidth: number): Arrangement => ({
  sizes: { fontSize }, options: { maxNodeWidth },
  adjust: (svg) => thinBranches(svg).replace(
    /<g class="mindmap-node [^>]*>.*?<\/g>/gs, (group) => fitBoxLabel(group, fontSize),
  ),
})

/** Tries narrower topics before letting a wide map scroll. */
export const arrangeMindmap: Arrange = ({ options }, mode) => {
  if (mode === 'phone') return [topicsAt(13, 120)]
  const width = Number(options.maxNodeWidth ?? 200)
  return width === 120 ? [topicsAt(15, width)] : [topicsAt(15, width), topicsAt(15, 120)]
}
