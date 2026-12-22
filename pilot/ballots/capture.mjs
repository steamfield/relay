/** Captures a single default drawing in the same article slot for every renderer. */
import { compile, renderFigure } from 'relay-diagrams'
import { renderMermaidSVG } from '../tools/node_modules/beautiful-mermaid/dist/index.js'

async function stock(page, source) {
  await page.addScriptTag({ path: 'pilot/tools/node_modules/mermaid/dist/mermaid.min.js' })
  return page.evaluate(async graph => {
    mermaid.initialize({ startOnLoad: false })
    return (await mermaid.render('drawing', graph)).svg
  }, source)
}

function unwrap(output) {
  if (output.ok) return output.value
  throw new Error(output.diagnostics.map(diagnostic => diagnostic.message).join(' '), { cause: output.diagnostics })
}

async function figure(page, source) {
  await page.addStyleTag({ path: 'dist/render/figure.css' })
  return unwrap(renderFigure(unwrap(await compile(source)), { instanceId: 'drawing' }))
}

/** Maps moderator labels to the three default renderers. */
export const renderers = {
  mermaid: stock,
  'beautiful-mermaid': (_, source) => renderMermaidSVG(source),
  relay: figure,
}

/**
 * Writes a 2x PNG of the drawing without captions or surrounding prose.
 * @throws {Error} When the renderer fails or its drawing cannot fit in the slot.
 */
export async function capture(browser, renderer, source, width, path) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 })
  try {
    await page.setContent(`<!doctype html><style>
      body { margin: 0 16px; background: white; font-family: Arial }
      main > svg { display: block; margin: auto; max-width: 100%; height: auto }
    </style><main></main>`)
    const markup = await renderers[renderer](page, source)
    await page.locator('main').evaluate((slot, html) => { slot.innerHTML = html }, markup)
    await page.evaluate(() => document.fonts.ready)
    const drawing = page.locator(renderer === 'relay' ? '.relay-map' : 'main')
    const bounds = await drawing.boundingBox()
    if (!bounds?.height || bounds.width !== width - 32 || await drawing.evaluate(el => el.scrollWidth > el.clientWidth)) {
      throw new Error(`Expected a visible drawing in a ${width - 32}px slot.`)
    }
    await drawing.screenshot({ path, animations: 'disabled' })
  } catch (cause) {
    throw new Error(`${renderer} failed to render ${path} at ${width}px`, { cause })
  } finally {
    await page.close()
  }
}
