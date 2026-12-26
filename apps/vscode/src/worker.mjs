/** Compile editor requests away from the extension thread. */
import { parentPort } from 'node:worker_threads'
import { completionsAt, explainAt, partAt, renamePart, renderSheet } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { validateDocument } from '@steamfield/relay/validate'
import { parse } from '@steamfield/relay/source'
import { prose } from '../../../dist/reader/prose.mjs'
import { cursorTarget, revised } from './protocol.mjs'

const reading = { instanceId: 'editor', plain: 'warn' }
const refusal = ({ message, repair }) => ({ refused: message + ' ' + repair })

const aboutColors = ({ location }) => !!location?.startsWith('colors')
/** Says which setting a problem with the colors comes from. */
const named = (item) => (aboutColors(item) ? { ...item, message: 'Check relay.colors. ' + item.message } : item)

/** An invalid setting belongs to the editor. The document can still be drawn in Relay's colors. */
async function withColors(colors, draw) {
  const result = await draw(colors)
  if (result.ok || !aboutColors(result.diagnostics[0])) return { result, warnings: [] }
  const { message, repair, location, code } = result.diagnostics[0]
  const warning = named({ code, location, severity: 'warning', message, repair })
  return { result: await draw(undefined), warnings: [warning] }
}

/** Keep unsupported Mermaid types beside their source, out of the editor's Problems list. */
function previewHtml({ document, roots, diagnostics, html }, theme) {
  const notes = []
  for (const [index, block] of document.blocks.entries()) {
    if (block.disposition !== 'preserve') continue
    const problem = parse(block.body).diagnostics?.[0]
    if (problem?.code !== 'E_UNSUPPORTED') continue
    notes.push({ ...problem, block: index + 1, range: block.range })
  }
  if (!notes.length) return html
  const palette = roots[0]?.views[0].scene.palette
  return prose(document, roots, [...diagnostics, ...notes], { theme, palette })
}

async function problems({ text, width }) {
  const prepared = await prepareDocument(text, { plain: 'warn', width })
  if (prepared.ok) return { findings: prepared.value.report.diagnostics }
  return { findings: prepared.diagnostics.map(({ cause, ...item }) => item) }
}

async function preview({ text, theme, width, colors }) {
  const { result, warnings } = await withColors(colors, (colors) =>
    renderMarkdown(text, { ...reading, theme, width, colors }),
  )
  if (!result.ok) return { findings: result.diagnostics.map(({ cause, ...item }) => item) }
  const { roots, report, document } = result.value
  const html = previewHtml(result.value, theme)
  const views = roots.map((root) =>
    root.views.map(({ range, scene }) => {
      const parsed = document.roots.flatMap((r) => r.views).find((v) => v.range.start === range.start)
      return { range, scene, declaration: parsed?.pathRange ?? range }
    }),
  )
  return { html, views, findings: [...warnings, ...report.diagnostics.map(named)] }
}

async function sheet({ text, theme, width, colors }) {
  const result = await renderMarkdown(text, { ...reading, theme, width })
  if (!result.ok) return refusal(result.diagnostics[0])
  const { roots, report } = result.value
  const findings = report.diagnostics
  // With nothing drawn, the page would say the document has no diagrams, which is false if one is broken.
  if (!roots.length && findings.length) return { findings }
  const { result: page, warnings } = await withColors(colors, (colors) =>
    renderSheet(roots, { theme, column: width, colors }),
  )
  if (!page.ok) return refusal(page.diagnostics[0])
  return { page: page.value.html, findings: [...warnings, ...page.value.warnings.map(named), ...findings] }
}

function missingId(document, offset, partHint) {
  const views = document.roots.map((root) => root.views)
  if (cursorTarget({ views }, offset)?.type === 'gantt')
    return { refused: 'Put the cursor on the ID of a task, such as move in Move :move, 5d.' }
  return { refused: partHint }
}

/** The part under the cursor. Nothing outside a diagram, so another extension can rename there. */
function part({ text, offset }) {
  const document = compileDocument(text, { mode: 'warn' })
  if (!document.ok) return refusal(document.diagnostics[0])
  const { root, view, id, range } = partAt(document.value, offset) ?? {}
  if (range) return { part: { root, view, id }, range }
  const inside = document.value.blocks.some(
    ({ range, disposition }) => disposition !== 'preserve' && range.start <= offset && offset <= range.end,
  )
  if (!inside) return {}
  const hint = 'Put the cursor on the ID of a part, such as orders in orders[Orders].'
  return missingId(document.value, offset, hint)
}

function rename({ text, offset, next }) {
  const document = compileDocument(text, { mode: 'warn' })
  if (!document.ok) return refusal(document.diagnostics[0])
  const target = partAt(document.value, offset)
  if (!target) return missingId(document.value, offset, 'Put the cursor on the ID of a part.')
  const renamed = renamePart(document.value, target, next)
  return renamed.ok ? { edits: renamed.value.edits } : refusal(renamed.diagnostics[0])
}

/** Recheck the complete proposal. Never choose between valid alternatives. */
function repairChoice(text, item) {
  if (!item?.expected?.length || item.expected.length > 12 || text.length > 131072) return
  let choice
  for (const value of item.expected) {
    const proposal = revised(text, item, value)
    if (!proposal) continue
    const check = validateDocument(proposal, { plain: 'warn' })
    if (!check.ok || check.value.status !== 'valid') continue
    if (choice !== undefined) return
    choice = value
  }
  return choice
}

function repair({ text, items }) {
  return { choices: items.map((item) => repairChoice(text, item)) }
}

const complete = ({ text, offset }) => ({ items: completionsAt(text, offset) })
const explain = ({ text, offset }) => ({ explanation: explainAt(text, offset) })

const jobs = { problems, preview, sheet, part, rename, repair, complete, explain }

// Each worker belongs to a single panel or feature. Never run the layout engine on VS Code's extension thread.
parentPort.on('message', async ({ op, ticket, ...input }) => {
  try {
    parentPort.postMessage({ ticket, ...(await jobs[op](input)) })
  } catch (error) {
    parentPort.postMessage({
      ticket,
      error: 'Relay could not read this Markdown. Try again.',
      cause: String(error),
    })
  }
})
