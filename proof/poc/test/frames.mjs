/** Drag the real HTML slider to an exact cursor, including between animation frames. */
export async function seek(page, ms) {
  await page.locator('#time').evaluate((input, time) => {
    input.value = time
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, ms)
}

/** Advance only the browser clock. Run every pending animation callback once per frame. */
export async function manualFrames(page) {
  await page.evaluate(() => {
    const queue = new Map()
    let now = 0,
      next = 0
    performance.now = () => now
    window.requestAnimationFrame = (callback) => {
      queue.set(++next, callback)
      return next
    }
    window.cancelAnimationFrame = (id) => queue.delete(id)
    window.advance = (delta) => {
      if (delta === null) return queue.size
      now += delta
      for (const [id, callback] of [...queue]) {
        if (queue.delete(id)) callback(now)
      }
      return queue.size
    }
  })
  return (...deltas) => page.evaluate((steps) => steps.map((delta) => window.advance(delta)), deltas)
}
