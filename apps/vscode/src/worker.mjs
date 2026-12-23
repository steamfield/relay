import { parentPort } from 'node:worker_threads'
import { partAt, renamePart, renderSheet } from 'relay-diagrams/author'
import { compileDocument } from 'relay-diagrams/markdown'
import { renderMarkdown } from 'relay-diagrams/reader'
import { validateDocument } from 'relay-diagrams/validate'
import { revised } from './protocol.mjs'

const reading = { instanceId: 'editor', plainFlowcharts: true }
const refusal = ({ message, repair }) => ({ refused: message + ' ' + repair })

async function preview({ text, theme, width }) {
  const result = await renderMarkdown(text, { ...reading, theme, width })
  if (!result.ok) return { findings: result.diagnostics.map(({ cause, ...item }) => item) }
  const { html, roots, report, document } = result.value
  const views = roots.map((root) =>
    root.views.map(({ range, scene }) => {
      const parsed = document.roots.flatMap((r) => r.views).find((v) => v.range.start === range.start)
      return { range, scene, declaration: parsed?.pathRange ?? range }
    }),
  )
  return { html, views, findings: report.diagnostics }
}

async function sheet({ text, theme, width }) {
  const result = await renderMarkdown(text, { ...reading, theme, width })
  if (!result.ok) return refusal(result.diagnostics[0])
  const { roots, report } = result.value
  const findings = report.diagnostics
  // With nothing drawn, the page would say the document has no diagrams, which is false if one is broken.
  if (!roots.length && findings.length) return { findings }
  const page = renderSheet(roots, { theme, column: width })
  return page.ok ? { page: page.value.html, findings } : refusal(page.diagnostics[0])
}

/** The part under the cursor. Nothing outside a diagram, so another extension can rename there. */
function part({ text, offset }) {
  const document = compileDocument(text)
  if (!document.ok) return refusal(document.diagnostics[0])
  const { root, view, id, range } = partAt(document.value, offset) ?? {}
  if (range) return { part: { root, view, id }, range }
  const inside = document.value.blocks.some(
    ({ range, disposition }) => disposition !== 'preserve' && range.start <= offset && offset <= range.end,
  )
  return inside ? { refused: 'Put the cursor on the ID of a part, such as orders in orders[Orders].' } : {}
}

function rename({ text, offset, next }) {
  const document = compileDocument(text)
  if (!document.ok) return refusal(document.diagnostics[0])
  const target = partAt(document.value, offset)
  if (!target) return { refused: 'Put the cursor on the ID of a part.' }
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
    const check = validateDocument(proposal, { plainFlowcharts: true })
    if (!check.ok || check.value.status !== 'valid') continue
    if (choice !== undefined) return
    choice = value
  }
  return choice
}

function repair({ text, items }) {
  return { choices: items.map((item) => repairChoice(text, item)) }
}

const jobs = { preview, sheet, part, rename, repair }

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
