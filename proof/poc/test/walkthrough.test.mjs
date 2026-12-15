/** Exercise the author and reader surfaces together on both target viewports. */
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { examples } from '../examples.mjs'
import { stage, choose, seek, manualFrames, duringRender } from './stage.mjs'

let env
before(async () => {
  env = await stage()
})
after(() => env.close())

async function open(t, width = 1120) {
  const page = await env.browser.newPage({ viewport: { width, height: width === 360 ? 640 : 850 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(env.url)
  await page.locator('#drawing svg').waitFor()
  return page
}

async function submit(page, source, success = true) {
  await page.locator('#source').fill(source)
  await page.locator('#render').click()
  await page.locator(success ? '#drawing svg' : '#failure').waitFor()
}

async function legible(page, width) {
  const problems = await page.evaluate((width) => {
    const svg = document.querySelector('#drawing svg')
    const bounds = svg.getBoundingClientRect(),
      issues = []
    if (document.documentElement.scrollWidth > width) issues.push('horizontal overflow')
    if (width === 360 && bounds.width !== 328) issues.push('slot ' + bounds.width)
    const all = [...svg.querySelectorAll('text')].filter((el) => el.textContent)
    for (const el of all) {
      const r = el.getBoundingClientRect()
      const container = el.closest('[data-node]')?.querySelector('rect')?.getBoundingClientRect() ?? bounds
      if (
        r.left < container.left ||
        r.right > container.right ||
        r.top < container.top ||
        r.bottom > container.bottom
      )
        issues.push('clipped ' + el.textContent)
      if (parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM().a < 11.999)
        issues.push('small ' + el.textContent)
      for (const other of all.slice(all.indexOf(el) + 1)) {
        const b = other.getBoundingClientRect()
        if (
          Math.min(b.right, r.right) - Math.max(b.left, r.left) > 1 &&
          Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > 1
        )
          issues.push('overlap ' + el.textContent + ' / ' + other.textContent)
      }
    }
    return issues
  }, width)
  assert.deepEqual(problems, [])
}

const ids = (page, selector, attr) =>
  page.locator(selector).evaluateAll((all, key) => all.map((el) => el.dataset[key]), attr)
const state = (page) =>
  page.locator('[data-node]').evaluateAll((nodes) => nodes.map((node) => [node.dataset.node, node.dataset.state]))
const point = (page) =>
  page.locator('[data-packet]').evaluate((el) => [el.dataset.packet, el.getAttribute('cx'), el.getAttribute('cy')])

for (const width of [1120, 360]) {
  test('Foreman holds only one row until delivery, at ' + width, async (t) => {
    const p = await open(t, width)
    assert.equal(await p.locator('#time').inputValue(), '7800')
    await legible(p, width)
    const advance = await manualFrames(p)
    await p.locator('#play').click()
    assert.equal(await p.locator('#time').inputValue(), '0')
    assert.deepEqual(await ids(p, '[data-packet]', 'packet'), ['lead>board'])
    assert.deepEqual(await advance(250), [1])
    assert.equal(await p.locator('#time').inputValue(), '100')
    await p.getByRole('button', { name: 'Pause', exact: true }).click()
    assert.equal(await p.locator('#play').innerText(), 'Continue')
    await seek(p, 3550)
    assert.deepEqual(await ids(p, '[data-packet]', 'packet'), [
      'board>consoleJob',
      'board>commands',
      'board>checks',
    ])
    const positions = () =>
      p.locator('[data-node]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('transform')))
    const initial = await positions()
    for (const [ms, waiting, board] of [
      [7100, true, 'Question held'],
      [7800, true, 'Question held'],
      [11600, true, 'Answer received'],
      [12300, false, 'Three worktrees'],
    ]) {
      await seek(p, ms)
      assert.deepEqual(
        await state(p),
        ['lead', 'board', 'consoleJob', 'commands', 'checks'].map((id) => [
          id,
          waiting && id === 'commands' ? 'waiting' : 'running',
        ]),
      )
      assert.ok((await p.locator('[data-node=board]').textContent()).includes(board))
      assert.deepEqual(await p.locator('[data-node=board] [data-state]').allTextContents(), [
        'site-consoleRunning',
        'site-commands' + (waiting ? 'Waiting' : 'Running'),
        'site-e2eRunning',
      ])
      assert.deepEqual(await positions(), initial)
      await legible(p, width)
    }
    await p.locator('#steps button').filter({ hasText: 'Held' }).click()
    assert.equal(await p.locator('#time').inputValue(), '7800')
    await p.locator('#steps button').filter({ hasText: 'Resume' }).click()
    assert.equal(await p.locator('#time').inputValue(), '12300')
  })

  test('renamed worker, extra plain leaf and readable edited caption at ' + width, async (t) => {
    const p = await open(t, width)
    const name = 'Analytics processing team'
    await submit(
      p,
      examples.foreman
        .replaceAll('site-commands', name)
        .replace('Foreman holds one question while site-console', name + ' waits while site-console'),
    )
    assert.match(await p.locator('#caption').innerText(), /^Analytics processing team waits/)
    for (const id of ['board', 'commands']) {
      const label = await p.locator('[data-node=' + id + ']').textContent()
      assert.ok(label.replaceAll(' ', '').includes(name.replaceAll(' ', '')), label)
    }
    await legible(p, width)
    await choose(p, 'plain')
    assert.equal(await p.locator('#player').isVisible(), false)
    assert.deepEqual(await ids(p, '[data-route]', 'route'), [
      'lead>board',
      'board>consoleJob',
      'board>commands',
      'board>checks',
    ])
    await legible(p, width)
    await submit(p, examples.plain.replace('\n```', '\n  board --> docs[Documentation]\n```'))
    assert.deepEqual(await ids(p, '[data-route]', 'route'), [
      'lead>board',
      'board>consoleJob',
      'board>commands',
      'board>checks',
      'board>docs',
    ])
    assert.equal(await p.locator('[data-node=docs]').textContent(), 'Documentation')
    await legible(p, width)
  })

  test('Back keeps the exact halfway charge, then Continue delivers once at ' + width, async (t) => {
    const p = await open(t, width)
    await choose(p, 'shop')
    await legible(p, width)
    const advance = await manualFrames(p)
    await p.locator('#play').click()
    assert.deepEqual(await advance(100, 100, 100, 50), [1, 1, 1, 1])
    assert.equal(await p.locator('#time').inputValue(), '350')
    const before = await point(p)
    await p.getByRole('button', { name: /Open Payments/ }).click()
    assert.deepEqual(await p.locator('[data-node]').allTextContents(), [
      'Orders',
      'Charge API',
      'Card provider',
      'Retries',
    ])
    await legible(p, width)
    assert.deepEqual(await advance(null, 100, 100, 100, 100), [0, 0, 0, 0, 0])
    await p.locator('#back').click()
    assert.deepEqual(await advance(100), [0])
    assert.deepEqual(await point(p), before)
    assert.equal(await p.locator('#time').inputValue(), '350')
    assert.equal(await p.locator('#play').innerText(), 'Continue')
    const frames = await p.evaluate(() => {
      document.getElementById('play').click()
      return [100, 100, 100, 49, 1, 1, 99].map((delta) => {
        const pending = window.advance(delta)
        return [
          document.getElementById('time').value,
          document.querySelector('[data-node=payments]').dataset.state,
          !!document.querySelector('[data-packet]'),
          pending,
        ]
      })
    })
    assert.deepEqual(
      frames,
      [450, 550, 650, 699, 700, 701, 800].map((t) => [String(t), t < 700 ? 'idle' : 'running', t < 700, 1]),
    )
  })
}

test('error replaces playback and repair restores one working story without evaluating HTML', async (t) => {
  const p = await open(t)
  const advance = await manualFrames(p)
  await p.locator('#play').click()
  assert.deepEqual(await advance(100), [1])
  const broken = examples.foreman.replace('send lead -> board', 'send lead -> typo')
  await submit(p, broken, false)
  assert.deepEqual(await advance(null, 100, 100), [0, 0, 0])
  assert.equal(await p.locator('#source').inputValue(), broken)
  assert.equal(await p.locator('#drawing').innerHTML(), '')
  assert.match(await p.locator('#failure').innerText(), /Line \d+, column \d+\. Unknown node typo\. Use one of:/)
  await submit(p, '<script>document.title="bad"</script>\n\n' + examples.foreman)
  assert.equal(await p.title(), 'Relay · Diagram playground')
  assert.deepEqual(await p.locator('#steps button').allTextContents(), ['Start', 'Assign', 'Held', 'Resume'])
  assert.equal(await p.locator('#play').innerText(), 'Play from start')
})

test('phone reflow preserves the selected frame and Back destination', async (t) => {
  const p = await open(t)
  await choose(p, 'shop')
  await seek(p, 350)
  await p.locator('[data-node=payments]').click()
  await p.locator('#phone').click()
  await p.locator('svg[width="328"] [data-node=api]').waitFor()
  await p.locator('#back').click()
  assert.equal(await p.locator('#time').inputValue(), '350')
  assert.equal(await p.locator('#play').innerText(), 'Continue')
  await p.locator('#desktop').click()
  await p.locator('#drawing svg:not([width="328"])').waitFor()
  assert.equal(await p.locator('#time').inputValue(), '350')
})

test('a delayed response cannot overwrite a newer rendered edit', async (t) => {
  const p = await open(t)
  await duringRender(p, () => submit(p, examples.plain))
  assert.equal(await p.locator('#player').isVisible(), false)
  assert.equal(await p.locator('#source').inputValue(), examples.plain)
})

test('editing during a pending render discards the response without submitting the draft', async (t) => {
  const p = await open(t)
  await duringRender(p, () => p.locator('#source').fill(examples.shop))
  assert.equal(await p.locator('#drawing').innerHTML(), '')
  assert.equal(await p.locator('#state').textContent(), 'Edited · Render to update')
  await p.locator('#source').press('Control+Enter')
  await p.locator('[data-node=payments]').waitFor()
  assert.equal(await p.locator('#source').inputValue(), examples.shop)
})

test('each quoted delivery can be inspected before the next hop arrives', async (t) => {
  const p = await open(t)
  await p.locator('#steps button').filter({ hasText: 'Resume' }).click()
  await p.getByRole('button', { name: /Claude Code → Foreman daemon · Answer/ }).click()
  assert.equal(await p.locator('#time').inputValue(), '11600')
  assert.equal(await p.locator('[data-node=commands]').getAttribute('data-state'), 'waiting')
  await p.getByRole('button', { name: /Foreman daemon → site-commands · Resume/ }).click()
  assert.equal(await p.locator('#time').inputValue(), '12300')
  assert.equal(await p.locator('[data-node=commands]').getAttribute('data-state'), 'running')
})

test('a static board mirrors its neighbors at idle without showing a player', async (t) => {
  const p = await open(t)
  await submit(p, examples.foreman.split('  %%@poster')[0] + '```')
  assert.deepEqual(await p.locator('[data-node=board] [data-state]').allTextContents(), [
    'site-consoleIdle',
    'site-commandsIdle',
    'site-e2eIdle',
  ])
  assert.equal(await p.locator('#player').isVisible(), false)
})

test('a failed examples request leaves a manually rendered story in place', async (t) => {
  const page = await env.browser.newPage()
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  const gate = Promise.withResolvers()
  await page.route('**/examples', async (route) => {
    await gate.promise
    await route.fulfill({ status: 503, body: 'unavailable' })
  })
  try {
    await Promise.all([page.waitForRequest('**/examples'), page.goto(env.url, { waitUntil: 'commit' })])
    await submit(page, examples.shop)
    const response = page.waitForResponse('**/examples')
    gate.resolve()
    await response
    await page.getByRole('status').filter({ hasText: 'Examples unavailable' }).waitFor()
    assert.equal(await page.locator('#preview').isVisible(), true)
    assert.equal(await page.locator('#time').inputValue(), '3900')
  } finally {
    gate.resolve()
  }
})

test('editing and clearing before the examples arrive preserves the original Foreman choice', async (t) => {
  const page = await env.browser.newPage()
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  const gate = Promise.withResolvers()
  await page.route('**/examples', async (route) => {
    await gate.promise
    await route.continue()
  })
  try {
    await Promise.all([page.waitForRequest('**/examples'), page.goto(env.url, { waitUntil: 'commit' })])
    await page.locator('#source').fill('work in progress')
    await page.locator('#source').fill('')
    const ready = page.waitForResponse('**/examples')
    gate.resolve()
    await ready
    await page.locator('[data-example=foreman]:enabled').waitFor()
    assert.equal(await page.locator('#source').inputValue(), '')
    await page.locator('[data-example=foreman]').click()
    assert.equal(await page.locator('#source').inputValue(), examples.foreman)
  } finally {
    gate.resolve()
  }
})
