/** Compile editor requests away from the extension thread. */
import { parentPort } from 'node:worker_threads'
import { completionsAt, explainAt, partAt, renamePart, renderSheet } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { validateDocument } from '@steamfield/relay/validate'
import { parse } from '@steamfield/relay/source'
import { prose } from '../../../dist/reader/prose.mjs'
import { drawWith, settingOf } from './look.mjs'
import { cursorTarget, revised } from './protocol.mjs'
import { withFonts } from './sheet-fonts.mjs'

const reading = { instanceId: 'editor', plain: 'warn' }
const refusal = ({ message, repair }) => ({ refused: message + ' ' + repair })

/** Says which setting a problem comes from. */
function named(item) {
  const setting = settingOf(item)
  return setting ? { ...item, message: `Check relay.${setting}. ${item.message}` } : item
}

/** A setting that was left out, as a warning above the drawing. */
function refusedSetting({ code, location, message, repair }) {
  // For `dark`, Relay says how to set the mode. Here the mode is the editor's own.
  const text = location === 'theme'
    ? { message: 'Relay has no theme with this name.', repair: repair.slice(repair.indexOf('Choose')) }
    : { message, repair }
  return named({ code, location, severity: 'warning', ...text })
}

/** Keep unsupported Mermaid types beside their source, out of the editor's Problems list. */
function previewHtml({ document, roots, diagnostics, html }, mode) {
  const notes = []
  for (const [index, block] of document.blocks.entries()) {
    if (block.disposition !== 'preserve') continue
    const problem = parse(block.body).diagnostics?.[0]
    if (problem?.code !== 'E_UNSUPPORTED') continue
    notes.push({ ...problem, block: index + 1, range: block.range })
  }
  if (!notes.length) return html
  const palette = roots[0]?.views[0].scene.palette
  return prose(document, roots, [...diagnostics, ...notes], { mode, palette })
}

async function problems({ text, width }) {
  const prepared = await prepareDocument(text, { plain: 'warn', width })
  if (prepared.ok) return { findings: prepared.value.report.diagnostics }
  return { findings: prepared.diagnostics.map(({ cause, ...item }) => item) }
}

async function preview({ text, mode, width, theme, colors }) {
  const { result, refused } = await drawWith({ theme, colors }, (look) =>
    renderMarkdown(text, { ...reading, mode, width, ...look }),
  )
  if (!result.ok) return { findings: result.diagnostics.map(({ cause, ...item }) => item) }
  const { roots, report, document } = result.value
  const html = previewHtml(result.value, mode)
  const views = roots.map((root) =>
    root.views.map(({ range, scene }) => {
      const parsed = document.roots.flatMap((r) => r.views).find((v) => v.range.start === range.start)
      return { range, scene, declaration: parsed?.pathRange ?? range }
    }),
  )
  return { html, views, findings: [...refused.map(refusedSetting), ...report.diagnostics.map(named)] }
}

async function sheet({ text, mode, width, theme, colors }) {
  const result = await renderMarkdown(text, { ...reading, mode, width })
  if (!result.ok) return refusal(result.diagnostics[0])
  const { roots, report } = result.value
  const findings = report.diagnostics
  // With nothing drawn, the page would say the document has no diagrams, which is false if one is broken.
  if (!roots.length && findings.length) return { findings }
  const { result: page, refused } = await drawWith({ theme, colors }, (look) =>
    renderSheet(roots, { mode, column: width, ...look }),
  )
  if (!page.ok) return refusal(page.diagnostics[0])
  const settings = [...refused.map(refusedSetting), ...page.value.warnings.map(named)]
  return { page: withFonts(page.value.html), findings: [...settings, ...findings] }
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
