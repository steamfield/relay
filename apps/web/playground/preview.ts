/** Keep the last drawing on screen while a reader with new colors prepares the same draft. */
import { mountReader, type Reader, type Update } from '../../../dist/reader/session.js'
import type { Colors } from '../../../dist/color/roles.js'

function restore(reader: Reader, previous: ReturnType<Reader['current']>) {
  const current = reader.current()
  if (!current?.player || !previous || current.path !== previous.path) return
  const { step, player } = previous
  if (step && current.player.select(step).ok) {
    // The player paints the step. The reader remembers it for export on relay-select.
    current.element.dispatchEvent(new CustomEvent('relay-select', { detail: { step } }))
  }
  const cursor = player?.snapshot()
  if (cursor && !cursor.poster && !cursor.step) current.player.seek(cursor.time)
}

/** Reuse the reader for text and theme edits. Colors are a mount option, so they need a fresh reader. */
export function preview(article: HTMLElement, worker: () => Worker) {
  let reader: Reader | undefined
  let loading: Reader | undefined
  let applied: Colors | undefined

  async function update(source: string, options: Update, colors: Colors) {
    if (reader && applied === colors) return reader.update(source, options)
    const container = document.createElement('div')
    const mounted = mountReader(container, {
      instanceId: 'playground', plain: true, worker,
      colors: Object.keys(colors).length ? colors : undefined,
    })
    if (!mounted.ok) return mounted
    const next = mounted.value
    loading = next
    if (!reader) article.replaceChildren(container)
    const documentBefore = reader?.article()?.document
    const previous = documentBefore?.markdown === source ? reader?.current() : undefined
    if (previous && documentBefore && !options.path && options.blockIndex === undefined) {
      options.blockIndex = documentBefore.blocks.findIndex(
        (block) => block.range.start === previous.view.range.start,
      )
    }
    const result = await next.update(source, options)
    if (loading === next) loading = undefined
    if (!result.ok) {
      next.destroy()
      return result
    }
    restore(next, previous)
    reader?.destroy()
    reader = next
    applied = colors
    if (!article.contains(container)) article.replaceChildren(container)
    return result
  }

  return {
    update,
    current: (index?: number) => reader?.current(index),
    cancelPending() {
      loading?.destroy()
      reader?.cancelPending()
    },
    destroy() {
      loading?.destroy()
      reader?.destroy()
    },
  }
}
