import { render } from './render.js'

// Only the latest viewport matters. It can change while a root is being laid out.
let visible: { operation: number; roots: number[] } = { operation: 0, roots: [] }

// ELK also installs a message handler when loaded inside a Worker. Keep the
// reader protocol on this dedicated port and out of ELK's internal dispatcher.
self.addEventListener('message', async (event: MessageEvent) => {
  event.stopImmediatePropagation()
  const { operation, markdown, options, progressive } = event.data
  if (event.data.visible) {
    visible = { operation, roots: event.data.visible }
    return
  }
  const result = await render(
    markdown,
    options,
    progressive
      ? {
          outline: (html) => self.postMessage({ operation, html }),
          ready: (index, root) => self.postMessage({ operation, ready: { index, root } }),
          visible: () => (visible.operation === operation ? visible.roots : []),
        }
      : undefined,
  )
  self.postMessage({ operation, result })
})
