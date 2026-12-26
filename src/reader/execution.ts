/** Renders a document in a worker, or on the page without one. A newer run replaces the one before. */
import { failure, type Result } from '../contract.js'
import type { CheckedOptions } from '../publish/options.js'
import type { Article, Pending } from './render.js'

/** What a run that was replaced answers. */
export const obsolete = () =>
  failure('E_CANCELLED', 'A newer operation replaced this render.', 'Use the current document.')

/** Runs one render at a time. `stop` also ends the worker, and the next run starts another. */
export function execution(factory?: () => Worker) {
  let worker: Worker | undefined
  let operation = 0
  let cancel: (() => void) | undefined
  let visible: readonly number[] = []
  function stop() {
    operation++
    cancel?.()
    cancel = undefined
    worker?.terminate()
    worker = undefined
  }
  function run(
    markdown: string,
    opts: CheckedOptions,
    pending?: Omit<Pending, 'visible'>,
  ): Promise<Result<Article>> {
    if (cancel) stop()
    const token = ++operation
    visible = []
    return new Promise((resolve) => {
      const abort = new AbortController()
      cancel = () => {
        abort.abort()
        resolve(obsolete())
      }
      const done = (result: Result<Article>) => {
        if (token !== operation) return
        cancel = undefined
        if (worker) worker.onmessage = worker.onerror = worker.onmessageerror = null
        resolve(result)
      }
      const error = (cause: unknown) => {
        if (token !== operation) return
        done(
          failure(
            'E_RUNTIME',
            'Local diagram rendering failed.',
            'Retry the document or reload the reader.',
            { cause },
          ),
        )
        stop()
      }
      try {
        if (!factory) {
          import('./render.js')
            .then(({ render }) => {
              if (token !== operation) return obsolete()
              return render(
                markdown,
                { ...opts, signal: abort.signal },
                pending && { ...pending, visible: () => visible },
              )
            })
            .then(done, error)
          return
        }
        worker ??= factory()
        worker.onmessage = ({ data }) => {
          if (token !== operation || data?.operation !== token) return
          if (typeof data.html === 'string') pending?.outline(data.html)
          else if (data.ready) pending?.ready(data.ready.index, data.ready.root)
          else if (typeof data.result?.ok === 'boolean') done(data.result)
          else error(Error('Invalid reader response'))
        }
        worker.onerror = worker.onmessageerror = error
        worker.postMessage({ operation: token, markdown, options: opts, progressive: !!pending })
      } catch (cause) {
        error(cause)
      }
    })
  }
  return {
    run,
    stop,
    /** Compile what the reader can see before the rest of the article. */
    prefer(roots: readonly number[]) {
      visible = roots
      if (cancel) worker?.postMessage({ operation, visible: roots })
    },
    interrupt() {
      if (cancel) stop()
    },
  }
}
