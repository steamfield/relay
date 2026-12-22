/** Draws ordered Mermaid flowcharts in Chromium and reads back the graph Mermaid itself parsed. */
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { link } from './account.mjs'

const library = join(import.meta.dirname, '../../tools/node_modules/mermaid/dist/mermaid.min.js')

/** Runs in the page, where Mermaid can measure text. */
async function renderInPage(source) {
  const { db } = await mermaid.mermaidAPI.getDiagramFromText(source)
  const graph = {
    vertices: [...db.getVertices().values()].map(({ id, text }) => ({ id, text })),
    groups: db.getSubGraphs().map(({ title, nodes }) => ({ title, nodes })),
    edges: db.getEdges().map(({ start, end, type, text, step }) => ({ start, end, type, text, step })),
  }
  const { svg } = await mermaid.render('drawing', source)
  return { graph, svg }
}

function accountOf({ vertices, groups, edges }) {
  return {
    participants: Object.fromEntries(vertices.map(({ id, text }) => [id, text])),
    groups: Object.fromEntries(groups.map(({ title, nodes }) => [title, nodes])),
    links: edges.map(({ start, end }) => link(start, end)),
    transfers: edges.map(({ start, end, type, text, step }) => ({
      turn: step, from: start, to: end, label: text, refused: type === 'arrow_cross',
    })),
  }
}

/**
 * Starts Mermaid with its default settings.
 * @throws {Error} When Chromium does not start or Mermaid is not installed.
 */
export async function openMermaid() {
  const browser = await chromium.launch()
  let page
  try {
    page = await browser.newPage()
    await page.addScriptTag({ path: library })
    await page.evaluate(() => mermaid.initialize({ startOnLoad: false }))
  } catch (cause) {
    await browser.close()
    throw new Error(`Cannot load Mermaid from ${library}. Run npm run pilot:tools.`, { cause })
  }
  return {
    /** Draws one mermaid.mmd and returns its figure and account. */
    async draw({ story, source }) {
      try {
        const { graph, svg } = await page.evaluate(renderInPage, source)
        return { figure: `<div class="drawing">${svg}</div>`, account: accountOf(graph) }
      } catch (cause) {
        throw new Error(`Story ${story}: mermaid.mmd failed. ${cause.message}`, { cause })
      }
    },
    close: () => browser.close(),
  }
}
