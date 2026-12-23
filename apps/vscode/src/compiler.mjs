import { Worker } from 'node:worker_threads'
import { join } from 'node:path'
import { matches } from './protocol.mjs'

// An interrupted solve never queues behind another document. Reuse the worker only after it settles.
export function compiler(context, notice) {
  let worker, pending
  function cancel() {
    pending?.resolve(undefined)
    pending = undefined
    if (worker) void worker.terminate().catch(notice)
    worker = undefined
  }
  /** Run one of the worker's jobs on a document. A newer request resolves this one with nothing. */
  function request(doc, ticket, job) {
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
        pending?.reject(error)
        pending = worker = undefined
      }
      thread.on('error', fail)
      thread.on('messageerror', fail)
      thread.on('exit', (code) => fail(new Error('Relay compiler exited with code ' + code)))
    }
    return new Promise((resolve, reject) => {
      pending = { ticket, resolve, reject }
      worker.postMessage({ ...job, ticket, text: doc.getText() })
    })
  }
  return { request, cancel }
}
