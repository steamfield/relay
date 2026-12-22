import { parentPort } from 'node:worker_threads'
import { renderMarkdown } from 'relay-diagrams/reader'

// The worker belongs to a single editor panel. Never run the layout engine on VS Code's extension thread.
parentPort.on('message', async ({ ticket, text, theme }) => {
  try {
    const result = await renderMarkdown(text, { instanceId: 'editor', plainFlowcharts: true, theme })
    if (!result.ok) {
      parentPort.postMessage({ ticket, findings: result.diagnostics.map(({ cause, ...item }) => item) })
      return
    }
    const { html, roots, report, document } = result.value
    const views = roots.map((root) =>
      root.views.map(({ range, scene }) => {
        const parsed = document.roots.flatMap((r) => r.views).find((v) => v.range.start === range.start)
        return { range, scene, declaration: parsed?.pathRange ?? range }
      }),
    )
    parentPort.postMessage({ ticket, html, views, findings: report.diagnostics })
  } catch (error) {
    parentPort.postMessage({
      ticket,
      error: 'Could not prepare the Markdown preview. Reopen the panel to retry.',
      cause: String(error),
    })
  }
})
