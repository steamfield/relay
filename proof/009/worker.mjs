/** Keep layout imports, graph solving and routing off the playback thread. */
import { prepare } from './prepare.mjs'
self.onmessage = async ({ data: { roots, widths } }) => {
  try {
    for (const width of widths) self.postMessage({ width, records: await prepare(roots, width) })
  } catch (error) {
    self.postMessage({ failure: error.message })
  }
}
