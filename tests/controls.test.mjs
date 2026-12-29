import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { cases, value } from './fixtures.mjs'

let browser, script
before(async () => {
  browser = await chromium.launch()
  const built = await build({
    entryPoints: ['dist/player/controls.js'],
    bundle: true,
    write: false,
    globalName: 'Relay',
  })
  script = built.outputFiles[0].text
})
after(() => browser.close())

// Supply exact browser frame and visibility events. The shared gate and all UI are real.
async function stage(t, name, options = {}, visible = true) {
  const page = await browser.newPage()
  page.setDefaultTimeout(2500)
  t.after(() => page.close())
  await page.setContent('<div class="relay-controls"></div>')
  await page.addStyleTag({ path: 'src/player/controls.css' })
  await page.addScriptTag({ content: script })
  const diagram = value(await compile(cases[name]))
  await page.evaluate(
    ({ diagram, options, visible }) => {
      const queue = new Map()
      let clock = 0,
        id = 0
      window.requestAnimationFrame = (f) => {
        queue.set(++id, f)
        return id
      }
      window.cancelAnimationFrame = (id) => queue.delete(id)
      window.tick = (ms) => {
        clock += ms
        for (const [id, f] of [...queue]) if (queue.delete(id)) f(clock)
      }
      window.advance = (ms) => {
        tick(0)
        for (let i = 0; i < ms; i += 100) tick(Math.min(100, ms - i))
      }
      window.IntersectionObserver = class {
        constructor(callback) {
          this.callback = callback
        }
        observe(target) {
          window.inView = (isIntersecting) => this.callback([{ target, isIntersecting }])
        }
        disconnect() {}
      }
      const host = document.querySelector('.relay-controls')
      window.attach = () =>
        Relay.controls(
          host,
          diagram,
          (frame) => {
            window.painted = frame
          },
          options,
        )
      window.player = attach()
      inView(visible)
      window.tab = (hidden) => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          value: hidden ? 'hidden' : 'visible',
        })
        document.dispatchEvent(new Event('visibilitychange'))
      }
    },
    { diagram, options, visible },
  )
  return page
}
const status = (page) =>
  page.evaluate(() => [
    player.snapshot().time,
    document.querySelector('.relay-play').innerText,
    document.querySelector('[aria-current=step]').textContent,
    painted.flights.map((f) => f.from + '>' + f.to),
  ])
const press = (page, name) => page.getByRole('button', { name, exact: true }).press('Enter')

test('step buttons replay three deliveries, yield to another step and continue at the arrival', async (t) => {
  const page = await stage(t, 'shop')
  assert.deepEqual(await status(page), [0, 'Play from start', 'Pending', []])
  await press(page, 'Paid')
  assert.deepEqual(await status(page), [6400, 'Pause', 'Paid', ['payments>bank']])
  await page.evaluate(() => advance(1400))
  assert.deepEqual(await status(page), [7800, 'Pause', 'Paid', ['payments>orders']])
  await page.evaluate(() => {
    advance(695)
    tick(45)
  })
  assert.deepEqual(await status(page), [8500, 'Continue', 'Paid', []])
  await page.evaluate(() => advance(3000))
  assert.deepEqual(await status(page), [8500, 'Continue', 'Paid', []])
  await press(page, 'Paid')
  await page.evaluate(() => advance(330))
  assert.deepEqual(await status(page), [6730, 'Pause', 'Paid', ['payments>bank']])
  await press(page, 'Charge')
  await page.evaluate(() => advance(700))
  assert.deepEqual(await status(page), [700, 'Continue', 'Charge', []])
  await press(page, 'Continue')
  await page.evaluate(() => advance(2500))
  assert.deepEqual(await status(page), [3200, 'Pause', 'Pending', ['payments>bank']])
})

test('a preview shows the time of the moment it draws, and still plays from the start', async (t) => {
  const page = await stage(t, 'shop')
  const slider = page.getByRole('slider', { name: 'Playback time' })
  const clock = page.locator('output')
  assert.equal(await clock.textContent(), '3.90 / 10.00 s')
  assert.equal(await slider.inputValue(), '3900')
  await press(page, 'Play from start')
  await page.evaluate(() => advance(300))
  assert.equal(await clock.textContent(), '0.30 / 10.00 s')
})

test('Foreman keyboard selection reaches each outcome and keeps focus through completion', async (t) => {
  const page = await stage(t, 'foreman')
  await press(page, 'Held')
  assert.equal(await page.evaluate(() => painted.t), 6400)
  await page.evaluate(() => advance(1400))
  assert.deepEqual(await status(page), [7800, 'Continue', 'Held', []])
  assert.deepEqual(
    await page.evaluate(() => ['commands', 'consoleJob', 'checks'].map((id) => painted.facts[id].state)),
    ['waiting', 'running', 'running'],
  )
  await press(page, 'Next step')
  assert.equal(await page.evaluate(() => painted.t), 10900)
  await page.evaluate(() => advance(700))
  assert.deepEqual(await page.evaluate(() => [painted.facts.commands.state, painted.facts.board.detail]), [
    'waiting',
    'Answer received',
  ])
  await page.evaluate(() => advance(700))
  assert.deepEqual(await status(page), [12300, 'Continue', 'Resume', []])
  await press(page, 'Continue')
  await page.evaluate(() => advance(2599))
  assert.deepEqual(await status(page), [14899, 'Pause', 'Resume', []])
  await page.evaluate(() => tick(1))
  assert.deepEqual(await status(page), [14900, 'Replay', 'Resume', []])
  assert.equal(await page.evaluate(() => document.activeElement.innerText), 'Replay')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Restart')
  await press(page, 'Replay')
  assert.equal(await page.evaluate(() => painted.t), 0)
  await press(page, 'Pause')
  assert.equal(await page.evaluate(() => document.activeElement.innerText), 'Continue')
})

test('reduced motion settles once, transfers focus and cancels future play intent', async (t) => {
  const page = await stage(t, 'shop', { loop: true })
  await press(page, 'Paid')
  await page.getByRole('button', { name: 'Pause' }).focus()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.relay-play').waitFor({ state: 'hidden' })
  assert.deepEqual(
    await page.evaluate(() => [document.activeElement.textContent, painted.t, painted.facts.orders.state]),
    ['Paid', 8500, 'done'],
  )
  await press(page, 'Previous step')
  assert.equal(await page.evaluate(() => painted.t), 3900)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('.relay-play').waitFor()
  await page.evaluate(() => advance(1000))
  assert.deepEqual(await status(page), [3900, 'Continue', 'Pending', []])
  await press(page, 'Continue')
  await page.evaluate(() => advance(9500))
  assert.deepEqual(await status(page), [10000, 'Replay', 'Paid', []])
})

test('visible-start does not override inspection and a late command cannot move a new mount', async (t) => {
  const page = await stage(t, 'shop', { autoplay: true }, false)
  await page.evaluate(() => {
    player.select('paid')
    inView(true)
    advance(3000)
  })
  assert.deepEqual(await status(page), [8500, 'Continue', 'Paid', []])
  const errors = await page.evaluate(() =>
    [player.select('unknown'), player.select(null), player.seek(Infinity), player.seek('0')].map(
      (r) => r.diagnostics[0].code,
    ),
  )
  assert.deepEqual(errors, ['E_REFERENCE', 'E_INPUT', 'E_INPUT', 'E_INPUT'])
  assert.deepEqual(await status(page), [8500, 'Continue', 'Paid', []])
  await press(page, 'Paid')
  await page.evaluate(() => advance(810))
  await page.getByRole('button', { name: /Payments → Card provider/ }).press('Enter')
  await page.evaluate(() => advance(1500))
  assert.deepEqual(await status(page), [7100, 'Continue', 'Paid', ['bank>payments']])
  const stale = await page.evaluate(() => {
    const old = player
    old.play()
    old.destroy()
    old.destroy()
    window.player = attach()
    const result = [old.replay(), old.seek(350), old.pause(), old.select('paid'), old.play()]
    advance(1000)
    return result.map((r) => r.diagnostics[0].code)
  })
  assert.deepEqual(stale, Array(5).fill('E_LIFECYCLE'))
  assert.deepEqual(await status(page), [0, 'Play from start', 'Pending', []])
})

test('a visible stall is capped, hidden gaps are ignored and a manual pause cancels loop restart', async (t) => {
  const page = await stage(t, 'checkout', { autoplay: true, loop: true })
  await page.evaluate(() => {
    advance(200)
    tick(250)
  })
  assert.deepEqual(await status(page), [300, 'Pause', 'Submit', ['app>api']])
  await page.evaluate(() => {
    inView(false)
    advance(550)
    inView(true)
    tick(450)
  })
  assert.deepEqual(await status(page), [300, 'Pause', 'Submit', ['app>api']])
  await page.evaluate(() => {
    player.seek(450)
    player.play()
    advance(9150)
    advance(2999)
  })
  assert.deepEqual(await status(page), [9600, 'Pause', 'Saved', []])
  await page.evaluate(() => {
    tab(true)
    advance(3200)
    tab(false)
    tick(500)
  })
  assert.deepEqual(await status(page), [9600, 'Pause', 'Saved', []])
  await page.evaluate(() => tick(1))
  assert.deepEqual(await status(page), [0, 'Pause', 'Submit', ['app>api']])
  await page.evaluate(() => {
    advance(9700)
    player.pause()
    tab(true)
    tab(false)
    advance(3100)
  })
  assert.deepEqual(await status(page), [9600, 'Replay', 'Saved', []])
})

test('a narrow figure keeps the blocked delivery in view without moving the page', async (t) => {
  const page = await stage(t, 'billing')
  await page.setViewportSize({ width: 360, height: 640 })
  await page.addStyleTag({
    content: 'body { margin:16px; container:relay / inline-size; font-family:system-ui }',
  })
  await page.evaluate(() => {
    player.select('miss')
    player.select('error')
  })
  const result = await page.getByRole('button', { name: /Audit service → Receipt service/ }).evaluate((el) => {
    const bounds = el.getBoundingClientRect()
    return [
      el.innerText.split('\n'),
      document.elementFromPoint(bounds.x + 10, bounds.bottom - 4)?.closest('button') === el,
      window.scrollY,
    ]
  })
  assert.deepEqual(result, [
    ['Audit service → Receipt service · Busy', 'Blocked · Receipt service waiting'],
    true,
    0,
  ])
})

test('flowchart receipts reserve space before the later deliveries depart', async (t) => {
  const page = await stage(t, 'shop')
  const heights = await page.locator('.relay-deliveries').evaluate((list) => {
    list.style.width = '192px'
    return [6400, 7100, 7800, 8500].map((time) => {
      player.seek(time)
      return list.offsetHeight
    })
  })
  assert.equal(new Set(heights).size, 1, heights.join(', '))
})

test('a chosen step stays selected during its run, then replay, pause and completion follow the clock', async (t) => {
  const page = await stage(t, 'shop')
  await page.evaluate(() => {
    document.addEventListener('relay-select', ({ detail }) => { window.lastStep = detail.step })
  })
  const selected = () => page.evaluate(() => window.lastStep)
  await press(page, 'Charge')
  await page.evaluate(() => advance(300))
  assert.equal(await selected(), 'charge')
  await press(page, 'Restart')
  assert.equal(await selected(), null)
  await page.evaluate(() => {
    advance(3500)
    window.lastStep = undefined
  })
  await press(page, 'Pause')
  assert.equal(await selected(), 'charge')
  await press(page, 'Continue')
  await page.evaluate(() => {
    advance(6400)
    window.lastStep = undefined
    advance(100)
  })
  assert.equal(await selected(), 'paid')
})
