import { fromHtml } from 'hast-util-from-html'
import type { Paragraph, Root, RootContent } from 'mdast'
import type { Plugin } from 'unified'
import type { Diagnostic } from '../contract.js'
import { options, type PublishOptions } from './checks.js'
import { assemble, type PreparedRoot } from './prepare.js'

export type RemarkOptions = Omit<PublishOptions, 'host' | 'strict'>

/** Only Relay-generated markup enters this parser. User HTML stays with the site's existing policy. */
function replacement(root: PreparedRoot): Paragraph {
  const [node] = fromHtml(root.html, { fragment: true }).children
  if (node.type !== 'element' || !['section', 'figure'].includes(node.tagName))
    throw new Error('Relay generated an invalid root element.')
  const data = { hName: node.tagName, hProperties: node.properties, hChildren: node.children }
  return { type: 'paragraph', children: [], data: { ...data } }
}

/** @param skipped - What the parser left out of its offsets at the start: a byte order mark. */
function replaceFences(tree: Root, roots: PreparedRoot[], skipped: number) {
  const edits = new Map<number, Paragraph | null>()
  for (const root of roots)
    for (const [i, { fence }] of root.views.entries())
      if (!edits.has(fence.start - skipped)) edits.set(fence.start - skipped, i ? null : replacement(root))
  function visit(parent: { children: RootContent[] }) {
    const children: RootContent[] = []
    for (const child of parent.children) {
      const start = child.position?.start.offset
      if (child.type === 'code' && child.lang === 'mermaid' && start !== undefined && edits.has(start)) {
        const node = edits.get(start)
        if (node) children.push({ ...node, position: child.position })
        edits.delete(start)
      } else {
        if ('children' in child) visit(child)
        children.push(child)
      }
    }
    parent.children = children
  }
  visit(tree)
  return edits.size === 0
}

function location({ range }: Diagnostic) {
  if (!range) return
  const { line, column, start } = range
  return { line, column, offset: start }
}

/** Run before any Mermaid plugin. VFile retains the versioned report even when a build fails. */
export const remarkRelay: Plugin<[RemarkOptions?], Root> = function (input = {}) {
  return async (tree, file) => {
    const checked = options(input, true)
    if (!checked.ok) {
      const issue = checked.diagnostics[0]
      return file.fail(issue.message + ' ' + issue.repair, { ruleId: issue.code, source: 'relay' })
    }
    if ('host' in checked.value || 'strict' in checked.value)
      return file.fail('Invalid Relay options. Use instanceId, plain, theme, colors, mode, width or signal.')
    const result = await assemble(String(file), { ...checked.value, host: 'remark', strict: true })
    const diagnostics = result.ok ? result.value.diagnostics : result.diagnostics
    file.data.relay = result.ok
      ? result.value.report
      : {
          version: 1,
          status: 'invalid',
          valid: false,
          diagnostics: diagnostics.map(({ cause, ...item }) => item),
        }
    for (const d of diagnostics) {
      const message = d.message + ' ' + d.repair
      if (d.severity === 'error')
        file.fail(message, {
          place: location(d),
          source: 'relay',
          ruleId: d.code,
          cause: d.cause instanceof Error ? d.cause : undefined,
        })
      file.message(message, location(d), 'relay:' + d.code)
    }
    if (result.ok && !replaceFences(tree, result.value.roots, String(file).startsWith('\uFEFF') ? 1 : 0))
      file.fail('Selected fences changed before publication. Run remarkRelay before other code transforms.')
  }
}
