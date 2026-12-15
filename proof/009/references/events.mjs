/** Exercise the articles' own step controls and Relay's settled outcomes. */
import assert from 'node:assert/strict'
import { capture, measure } from './measure.mjs'

const actions = {
  rr: [
    ['release', /Agent 2 gets/, 0, 7700],
    ['retry', /Agent 2 gets/, 750, 11600],
  ],
  foreman: [
    ['answer', /Answer and resume/, 0, 11600],
    ['delivered', /Answer and resume/, 1350, 12300],
  ],
}

async function switchOn(page, svg) {
  await svg.scrollIntoViewIfNeeded()
  const controls = svg.locator('xpath=ancestor::figure').locator('xpath=..')
  await page.clock.install({ time: new Date(2026, 0, 1, 0, 0, 0) })
  await page.clock.pauseAt(new Date(2026, 0, 1, 0, 0, 1))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.runFor(200)
  await controls.getByRole('button').first().waitFor()
  return (pattern) => controls.getByRole('button', { name: pattern }).evaluate((button) => button.click())
}

function verify(labels, name, phase, site) {
  const text = labels.map((l) => l.text).join('|')
  if (name === 'rr') {
    const free = labels.filter((l) => /free/i.test(l.text)).length
    assert.equal(free, phase === 'release' ? 3 : 2)
    if (phase === 'retry') assert.match(text, site ? /m4-mini\|[^|]*Agent 2/ : /Locked by Agent 2/)
  } else {
    assert.match(text, /site-console\|running/i)
    assert.match(text, /site-e2e\|running/i)
    if (site || phase === 'delivered') assert.match(text, /site-commands\|running/i)
    else assert.match(text, /site-commands\|waiting/i)
  }
}

/** Keep the landing canvas onscreen while operating the below-fold controls. */
export async function events(page, svg, name, site, filename) {
  const click = site && (await switchOn(page, svg))
  const observed = []
  for (const [phase, step, advance, time] of actions[name]) {
    if (site) {
      await svg.evaluate(
        (target) =>
          new Promise((resolve, reject) => {
            const limit = setTimeout(() => {
              observer.disconnect()
              reject(new Error('Canvas remained off screen'))
            }, 4000)
            const observer = new IntersectionObserver((entries) => {
              if (!entries.some((e) => e.isIntersecting)) return
              clearTimeout(limit)
              observer.disconnect()
              resolve()
            })
            observer.observe(target)
            target.scrollIntoView({ block: 'center', behavior: 'instant' })
          }),
      )
      await click(step)
      if (name === 'foreman' && advance) await click(/^Play$/)
      if (advance) await page.clock.runFor(advance)
    } else {
      await page.locator('#time').evaluate((control, ms) => {
        control.value = ms
        control.dispatchEvent(new Event('input', { bubbles: true }))
      }, time)
    }
    const frame = await measure(svg)
    verify(frame.labels, name, phase, site)
    const image = filename(phase)
    await capture(page, svg, image)
    observed.push({ phase, action: site ? step.source : 'seek', ...(site ? { advance } : { time }), ...frame })
  }
  return observed
}
