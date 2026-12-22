import { render } from './render.js'

// ELK also installs a message handler when loaded inside a Worker. Keep the
// reader protocol on this dedicated port and out of ELK's internal dispatcher.
self.addEventListener('message', async (event: MessageEvent) => {
  event.stopImmediatePropagation()
  const { operation, markdown, options } = event.data
  const result = await render(markdown, options, (html) => self.postMessage({ operation, html }))
  self.postMessage({ operation, result })
})
