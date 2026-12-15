/** Read the effective CSS text size after all outer and nested SVG scales. */
export async function measure(drawing) {
  return drawing.evaluate((svg) => {
    function shown(text) {
      for (let el = text; el !== svg; el = el.parentElement) {
        const css = getComputedStyle(el)
        if (css.display === 'none' || css.visibility === 'hidden' || Number(css.opacity) === 0) return false
      }
      return text.getBoundingClientRect().width > 0
    }
    const round = (n) => Math.round(n * 100) / 100
    const { width, height, left, top } = svg.getBoundingClientRect()
    const labels = [...svg.querySelectorAll('text')].filter(shown).map((text) => {
      const style = getComputedStyle(text)
      const { c, d } = text.getScreenCTM()
      const scale = Math.hypot(c, d)
      const { x, y, right, bottom } = text.getBoundingClientRect()
      return {
        text: text.textContent,
        face: style.fontFamily,
        size: parseFloat(style.fontSize),
        scale: round(scale),
        effective: round(parseFloat(style.fontSize) * scale),
        x: round(x - left),
        y: round(y - top),
        clipped: x < left - 1 || right > left + width + 1 || y < top - 1 || bottom > top + height + 1,
      }
    })
    return {
      width: round(width),
      height: round(height),
      column: round((svg.closest('figure') ?? svg.parentElement).getBoundingClientRect().width),
      minimum: Math.min(...labels.map((row) => row.effective)),
      clipped: labels.filter((row) => row.clipped).map((row) => row.text),
      labels,
    }
  })
}

/** Capture at absolute page coordinates to keep a sticky masthead out of tall canvas crops. */
export async function capture(page, drawing, path) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  const clip = await drawing.evaluate((svg) => {
    const r = svg.getBoundingClientRect()
    return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }
  })
  await page.screenshot({ path, clip, fullPage: true })
}
