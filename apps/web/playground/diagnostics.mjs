import { editorRange, markerRepair, normalize } from './source.mjs'
import { button } from './ui.mjs'

export function diagnostics(ui, draft, { copy, jump, repair, compiler }) {
  const { issues } = ui
  const { report, raw } = draft
  const findings = report.diagnostics.filter((item) => !item.location?.startsWith('colors.'))
  issues.replaceChildren()
  issues.hidden = findings.length === 0 && report?.status !== 'none'
  if (issues.hidden) return
  if (!findings.length) issues.append(report.message)
  const text = normalize(raw)
  for (const item of findings) {
    const box = document.createElement('div')
    const offset = editorRange(draft, item.range)
    const related = editorRange(draft, item.related)
    if (offset) {
      const line = text.slice(0, offset.start).split('\n').length
      const start = text.lastIndexOf('\n', offset.start - 1) + 1
      const column = offset.start - start
      box.append(button('Line ' + line + ', column ' + (column + 1), () => jump(offset)))
      const excerpt = document.createElement('pre')
      const left = Math.max(0, column - 48)
      const lineText = text.slice(start, start + column + 96).split('\n')[0]
      excerpt.textContent =
        lineText.slice(left) + '\n' + lineText.slice(left, column).replace(/[^\t]/g, ' ') + '^'
      box.append(excerpt)
    }
    box.append(item.message + ' ' + item.repair)
    if (related) box.append(button('Related location', () => jump(related)))
    if (item.expected?.length && !item.repair.includes(item.expected.join(', ')))
      box.append(' Expected ' + item.expected.slice(0, 10).join(', ') + '.')
    const suggestion = markerRepair(compiler, draft, item)
    if (suggestion)
      box.append(button('Insert %%@relay 1 before ' + suggestion.expected, () => repair(suggestion)))
    issues.append(box)
  }
  issues.append(button('Copy diagnostic JSON', () => copy(JSON.stringify(report, null, 2))))
}
