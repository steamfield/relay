/** Runs a feature's requests on a reusable worker thread. */
import { Worker } from 'node:worker_threads'
import { join } from 'node:path'
import { matches } from './protocol.mjs'

/** Cancels an interrupted solve and reuses the worker after a settled request. */
export function compiler(context, notice) {
  let worker, pending
  function cancel() {
    pending?.resolve(undefined)
    pending = undefined
    if (worker) void worker.terminate().catch(notice)
    worker = undefined
  }
  /** Run one of the worker's jobs on a document. A newer request resolves this one with nothing. */
  function request(doc, ticket, job, token) {
    if (pending) cancel()
    if (!worker) {
      const thread = (worker = new Worker(join(context.extensionPath, 'worker.cjs')))
      thread.on('message', (result) => {
        if (thread !== worker || !matches(pending?.ticket, result.ticket)) return
        pending.resolve(result)
        pending = undefined
      })
      function fail(error) {
        if (thread !== worker) return
        const task = pending
        pending = worker = undefined
        if (task) task.reject(error)
        else notice(error)
      }
      thread.on('error', fail)
      thread.on('messageerror', fail)
      thread.on('exit', (code) => fail(new Error('Relay compiler exited with code ' + code)))
    }
    let subscription
    return new Promise((resolve, reject) => {
      const task = (pending = { ticket, resolve, reject })
      subscription = token?.onCancellationRequested(() => {
        if (pending === task) cancel()
      })
      worker.postMessage({ ...job, ticket, text: doc.getText() })
    }).finally(() => subscription?.dispose())
  }
  return { request, cancel }
}
