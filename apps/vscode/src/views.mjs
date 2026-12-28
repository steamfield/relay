/** Every diagram of one document on a single page, beside the editor. */
import * as vscode from 'vscode'
import { basename } from 'node:path'
import { compiler } from './compiler.mjs'
import { drawing, onDrawingChange } from './settings.mjs'

const { window, workspace } = vscode
const policy = (source) => `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src ${source}">`

const escaped = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const blank = (body) => `<!doctype html><html lang="en"><head></head><body>${body}</body></html>`
const message = (text) => blank(`<p role="status">${escaped(text)}</p>`)

/** What to fix in the document, for above its drawings. */
function problems(findings) {
  const items = findings.map(
    ({ range, message, repair }) =>
      `<li>${range ? 'Line ' + range.line + ': ' : ''}${escaped(message + ' ' + repair)}</li>`,
  )
  return items.length ? `<ul aria-label="Problems">${items.join('')}</ul>` : ''
}

/** Relay's page has no script of its own, and the webview allows none. */
function contents({ page, findings, refused, error }) {
  if (!findings) return message(refused ?? error)
  if (!page) return blank(problems(findings))
  return page.replace('<body>', () => '<body>' + problems(findings))
}

/** Opens the page for a document. `closed` runs when the person closes it. */
export function allViews(context, notice, closed) {
  const panel = window.createWebviewPanel('relay.allViews', 'Relay Views', vscode.ViewColumn.Beside, {
    enableScripts: false,
    localResourceRoots: [],
  })
  const show = (html) => {
    panel.webview.html = html.replace('<head>', '<head>' + policy(panel.webview.cspSource))
  }
  const jobs = compiler(context, notice)
  let doc,
    timer,
    generation = 0

  async function draw() {
    const ticket = { panel: 'views', generation: ++generation, uri: doc.uri.toString(), version: doc.version }
    const result = await jobs.request(doc, ticket, { op: 'sheet', ...drawing(doc) })
    if (!result || ticket.generation !== generation) return
    if (result.error) console.error('Relay views failed', result.cause)
    show(contents(result))
  }
  function redraw(delay = 0) {
    clearTimeout(timer)
    timer = setTimeout(() => draw().catch(notice), delay)
  }

  const subscriptions = [
    // Reopening a closed file gives it a new document, and later edits arrive on that one.
    workspace.onDidOpenTextDocument((next) => {
      if (next.uri.toString() !== doc?.uri.toString()) return
      doc = next
      redraw()
    }),
    workspace.onDidChangeTextDocument((event) => {
      if (event.document === doc && event.contentChanges.length) redraw(300)
    }),
    ...onDrawingChange(
      () => doc,
      () => redraw(),
    ),
    panel.onDidDispose(() => {
      clearTimeout(timer)
      generation++
      jobs.cancel()
      for (const subscription of subscriptions) subscription.dispose()
      closed()
    }),
  ]
  return {
    panel,
    open(next) {
      if (next !== doc) show(message('Drawing every diagram…'))
      doc = next
      panel.title = 'Views · ' + basename(doc.fileName)
      panel.reveal(undefined, true)
      redraw()
    },
  }
}
