/** Checks open Markdown documents independently of preview panels. */
import * as vscode from 'vscode'
import { compiler } from './compiler.mjs'
import { drawing } from './settings.mjs'

const { workspace, window } = vscode
const maxBytes = 2 * 1024 * 1024
const editDelay = 300

function span(doc, range) {
  return new vscode.Range(doc.positionAt(range?.start ?? 0), doc.positionAt(range?.end ?? 0))
}
function problem(doc, item) {
  const text = item.message + ' ' + item.repair
  const diagnostic = new vscode.Diagnostic(
    span(doc, item.range),
    text,
    item.severity === 'warning' ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error,
  )
  diagnostic.source = 'Relay'
  diagnostic.code = item.code
  if (item.related)
    diagnostic.relatedInformation = [
      new vscode.DiagnosticRelatedInformation(
        new vscode.Location(doc.uri, span(doc, item.related)),
        'Related source',
      ),
    ]
  return diagnostic
}

function eligible(doc) {
  return !doc.isClosed && doc.languageId === 'markdown' && ['file', 'untitled'].includes(doc.uri.scheme)
}

function hasDiagram(doc) {
  const text = doc.getText()
  if (text.length > maxBytes || Buffer.byteLength(text) > maxBytes) return false
  return /^[ \t>]*(?:(?:[-+*]|\d{1,9}[.)])[ \t>]+)*(?:`{3,}|~{3,})[ \t]*mermaid(?:\s|$)/m.test(text)
}

/** Keeps one check in flight, preferring the active editor whenever the worker becomes free. */
function checks(context, notice, collection, answers) {
  const jobs = compiler(context, notice)
  const waiting = new Set()
  let running = false
  let generation = 0

  async function next() {
    if (running || !waiting.size) return
    const active = window.activeTextEditor?.document
    const doc = waiting.has(active) ? active : waiting.values().next().value
    waiting.delete(doc)
    const ticket = { panel: 'problems', generation: ++generation, uri: doc.uri.toString(), version: doc.version }
    running = true
    try {
      const answer = await jobs.request(doc, ticket, { op: 'problems', width: drawing(doc).width })
      if (!answer || !eligible(doc) || doc.version !== ticket.version || waiting.has(doc)) return
      if (answer.error) throw new Error(answer.error, { cause: answer.cause })
      const diagnostics = answer.findings.map((item) => problem(doc, item))
      answers.set(doc, answer)
      collection.set(doc.uri, diagnostics)
    } catch (error) {
      notice(error)
    } finally {
      running = false
      void next()
    }
  }

  return {
    waiting,
    next,
    dispose() {
      waiting.clear()
      jobs.cancel()
    },
  }
}

/**
 * @param forget - Drops what is known about an older text. Its problems stay in the list until the next answer,
 * so the list doesn't blink while someone types.
 * @param remove - Takes the problems of a document out of the list.
 */
function watch(queue, forget, remove) {
  const timers = new Map()
  function clear(doc) {
    clearTimeout(timers.get(doc))
    timers.delete(doc)
    queue.waiting.delete(doc)
    forget(doc)
  }
  function closed(doc) {
    clear(doc)
    remove(doc)
  }
  function enqueue(doc) {
    timers.delete(doc)
    if (eligible(doc) && hasDiagram(doc)) queue.waiting.add(doc)
    else remove(doc)
  }
  function opened(doc) {
    enqueue(doc)
    void queue.next()
  }
  function changed({ document, contentChanges }) {
    if (!contentChanges.length) return
    clear(document)
    if (!eligible(document)) return
    timers.set(document, setTimeout(() => opened(document), editDelay))
  }
  function refresh(event) {
    for (const doc of workspace.textDocuments) {
      if (event && !event.affectsConfiguration('relay.columnWidth', doc.uri)) continue
      clear(doc)
      enqueue(doc)
    }
    void queue.next()
  }

  const subscriptions = [
    workspace.onDidOpenTextDocument(opened),
    workspace.onDidChangeTextDocument(changed),
    workspace.onDidCloseTextDocument(closed),
    workspace.onDidChangeConfiguration(refresh),
  ]
  refresh()
  return () => {
    for (const subscription of subscriptions) subscription.dispose()
    for (const timer of timers.values()) clearTimeout(timer)
  }
}

/** Publishes document diagnostics and keeps the matching findings available for Quick Fix. */
export function problems(context, notice) {
  const collection = vscode.languages.createDiagnosticCollection('relay')
  const answers = new Map()
  const queue = checks(context, notice, collection, answers)

  const stop = watch(queue, (doc) => answers.delete(doc), (doc) => collection.delete(doc.uri))
  return {
    findingsFor(doc) {
      const answer = answers.get(doc)
      if (eligible(doc) && answer?.ticket.version === doc.version) return answer
    },
    dispose() {
      stop()
      queue.dispose()
      answers.clear()
      collection.dispose()
    },
  }
}
