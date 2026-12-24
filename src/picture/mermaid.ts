/** What Mermaid needs to draw. Only `draw.ts` loads this file, and only when a document has a picture. */
import { createMermaid } from '@mermaid-js/mermaid-base'
import { pie } from '@mermaid-js/diagram-pie'

/** Makes a Mermaid of our own, so a host's settings and a host's Mermaid are never touched. */
export async function load() {
  const mermaid = createMermaid()
  await mermaid.registerPlugins([pie])
  return mermaid
}
