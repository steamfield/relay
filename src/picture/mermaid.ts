/** What Mermaid needs to draw. Only `draw.ts` loads this file, and only when a document has a picture. */
import { createMermaid } from '@mermaid-js/mermaid-base'
import { gitGraph } from '@mermaid-js/diagram-gitgraph'
import { mindmap } from '@mermaid-js/diagram-mindmap'
import { pie } from '@mermaid-js/diagram-pie'
import { timeline } from '@mermaid-js/diagram-timeline'
import { xychart } from '@mermaid-js/diagram-xychart'

/** Makes a Mermaid of our own, so a host's settings and a host's Mermaid are never touched. */
export async function load() {
  const mermaid = createMermaid()
  await mermaid.registerPlugins([pie, xychart, mindmap, timeline, gitGraph])
  return mermaid
}
