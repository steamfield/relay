/** Leaves room for Relay's drawings in VS Code's own Markdown preview. `markdown-page.mjs` draws them there. */
import * as vscode from 'vscode'
import { join } from 'node:path'
import { drawing, drawingSettings } from './settings.mjs'

const { commands, workspace } = vscode
const settings = ['relay.markdownPreview.enabled', ...drawingSettings]
const isMermaid = ({ type, info }) => type === 'fence' && info.trim().split(/\s+/)[0] === 'mermaid'

/** Registers what makes an open preview stale, and returns the plugin VS Code asks the extension for. */
export function markdownPreview(context, notice) {
  let last
  function read(text) {
    if (last?.text !== text) last = { text, ...require(join(context.extensionPath, 'fences.cjs')).fences(text) }
    return last
  }
  context.subscriptions.push(
    workspace.onDidChangeConfiguration((event) => {
      if (settings.some((name) => event.affectsConfiguration(name)))
        commands.executeCommand('markdown.preview.refresh').then(undefined, notice)
    }),
  )
  return {
    extendMarkdownIt(md) {
      const { fence } = md.renderer.rules
      const escape = md.utils.escapeHtml
      // Only this rule sees the whole document. VS Code keeps its tokens, and renders them again without it.
      md.core.ruler.push('relay_document', ({ tokens, src }) => {
        for (const token of tokens) if (isMermaid(token)) token.meta = { ...token.meta, relay: src }
      })
      md.renderer.rules.fence = (tokens, index, options, env, renderer) => {
        const token = tokens[index]
        const text = token.meta?.relay
        const uri = env?.currentDocument
        const mermaid = () => fence(tokens, index, options, env, renderer)
        // Chat and release notes are rendered without a document, and have no script to draw with.
        if (!text || !uri || !workspace.getConfiguration('relay', uri).get('markdownPreview.enabled')) return mermaid()
        const { lines, key } = read(text)
        if (!lines.has(token.map[0] + 1)) return mermaid()
        const { width, theme, colors } = drawing({ uri })
        const request = JSON.stringify({ text, key, width, theme, colors })
        const source = env.relay ? '' : `<div hidden data-relay-document="${escape(request)}"></div>`
        env.relay = true
        const body = escape(token.content)
        return `${source}<div${renderer.renderAttrs(token)} data-relay-fence="${body}"><pre>${body}</pre></div>\n`
      }
      return md
    },
  }
}
