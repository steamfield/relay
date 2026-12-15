/** Review regressions against the same compiled views and browser as the demo. */
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { stage, visit } from './stage.mjs'
import { prepare } from '../prepare.mjs'
import { examples } from '../examples.mjs'
import { compileDocument } from '../source/document.mjs'
let env
before(async () => {
  env = await stage()
})
after(() => env.close())
test('fixed fan-in and fan-out ports stay within the actual face', async () => {
  const links = ['a', 'b', 'c', 'd', 'e'].map((id) => 'source --> ' + id + ' --> target')
  const { roots } = compileDocument('flowchart LR\n' + links.join('\n'), { mode: 'direct' })
  const [{ geometry }] = await prepare(roots, 1088)
  for (const id of ['source', 'target']) {
    const box = geometry.boxes.find((b) => b.id === id)
    const points = geometry.routes
      .filter((r) => r.key.split('>').includes(id))
      .map((r) => r.points.at(id === 'source' ? 0 : -1))
    const edge = box.x + (id === 'source' ? box.w : 0)
    assert.deepEqual(
      points.map((p) => [p.x, p.y - box.y]),
      [0, 1, 2, 3, 4].map((i) => [edge, box.h / 2 + (i - 2) * 16]),
    )
    assert.ok(points.every((p) => p.y >= box.y + 8 && p.y <= box.y + box.h - 8))
  }
})
test('unplaceable route labels in child views point into the submitted Markdown', async () => {
  const { roots } = compileDocument(
    'Intro\n\n' + examples.shop.replace('|Timeout|', '|' + 'W'.repeat(40) + '|'),
  )
  const records = await prepare(roots, 288)
  assert.deepEqual(records[1].error, {
    message: 'The label on api>retry has no clear space.',
    repair: 'Shorten the label or widen the preview.',
    line: 38,
    column: 11,
  })
})
for (const width of [320, 360]) {
  test('the complete failure outcome is visible in the sticky phone controls at ' + width, async (t) => {
    const page = await visit(env, t, 'billing', width)
    const outcome = await page
      .locator('#messages .outcome')
      .last()
      .evaluate((el) => {
        const b = el.getBoundingClientRect(),
          port = el.closest('#messages').getBoundingClientRect()
        return {
          text: el.innerText,
          visible: b.top >= port.top - 1 && b.bottom <= port.bottom + 1 && b.bottom <= innerHeight,
        }
      })
    assert.deepEqual(outcome, { text: 'Blocked · Receipt service waiting', visible: true })
  })
}
test('dark mode keeps waiting and held details contrasting on amber', async (t) => {
  const page = await visit(env, t, 'foreman')
  await page.emulateMedia({ colorScheme: 'dark' })
  const ink = await page
    .locator('.board .row[data-state=waiting],.board .detail')
    .evaluateAll((groups) =>
      groups.map((el) => [
        getComputedStyle(el.querySelector('rect')).fill,
        getComputedStyle(el.querySelector('text')).color,
      ]),
    )
  assert.deepEqual(ink, Array(2).fill(['rgb(244, 183, 64)', 'rgb(18, 24, 22)']))
})
test('a phone reader can explore the blocked endpoint directly at the timeout', async (t) => {
  const page = await visit(env, t, 'shop', 360)
  const jump = page.locator('#jump')
  assert.equal(await jump.isVisible(), true)
  assert.equal(await jump.innerText(), 'Explore Payments')
  assert.ok((await jump.boundingBox()).y < 640)
  await jump.click()
  assert.equal(await page.locator('relay-figure').getAttribute('data-path'), 'shop.payments')
  await page.locator('#back').click()
  assert.equal(await page.locator('#time').inputValue(), '3900')
})
test('a gateway has a contrasting face, and external services have hatch strokes', async (t) => {
  const page = await visit(env, t, 'platform')
  assert.equal(
    await page.locator('[data-node=gateway] .face').evaluate((el) => getComputedStyle(el).fill),
    'rgb(18, 24, 22)',
  )
  assert.equal(await page.locator('[data-node=payments] .hatch').isVisible(), true)
})

test('an earlier replacement character cannot mask a later raw NUL', () => {
  for (const host of ['markdown-it', 'remark']) {
    const { diagnostics } = compileDocument(
      '```mermaid\nflowchart LR\na[�]\na --> b[A\0B]\n%%@relay 1\n```',
      {
        host,
      },
    )
    assert.deepEqual(
      diagnostics.map((d) => [d.code, d.line, d.column]),
      [['E_SYNTAX', 4, 10]],
    )
  }
})
test('secondary decision text stays inside the sloping outline', async (t) => {
  const page = await visit(env, t, 'shop')
  await page
    .locator('#source')
    .fill('```mermaid\nflowchart LR\na{Ready?} --> b[Next]\n%%@relay 1\n%%@subtitle a "Pending"\n```')
  await page.locator('#render').click()
  const inside = await page.locator('[data-node=a] .subtitle').evaluate((el) => {
    const rect = el.getBoundingClientRect(),
      face = el.closest('[data-node]').querySelector('.face').getBoundingClientRect()
    return [rect.left, rect.right].every((x) =>
      [rect.top, rect.bottom].every(
        (y) =>
          Math.abs((x - face.left) / face.width - 0.5) + Math.abs((y - face.top) / face.height - 0.5) < 0.5,
      ),
    )
  })
  assert.equal(inside, true)
})
test('a silent link definition breaks the view run in both hosts', () => {
  const source = examples.shop.replace(
    '\n```\n\n```mermaid',
    '\n```\n\n[ref]: https://example.org\n\n```mermaid',
  )
  for (const host of ['markdown-it', 'remark']) {
    const { roots } = compileDocument(source, { host })
    assert.deepEqual(
      roots[0].views.map((v) => v.path),
      ['shop'],
    )
  }
})

test('a reciprocal pair marks the preferred ownership direction until release', async (t) => {
  const page = await visit(env, t, 'rr')
  await page
    .locator('#source')
    .fill(
      [
        '```mermaid',
        'flowchart LR',
        'a --> b',
        'b --> a',
        '%%@relay 1',
        '%%@step hold "Acquired"',
        '%%@owner b a',
        '%%@step free "Released"',
        '%%@owner b -',
        '```',
      ].join('\n'),
    )
  await page.locator('#render').click()
  await page.locator('[data-node=b]').waitFor()
  const held = () =>
    page.locator('[data-route].held').evaluateAll((routes) => routes.map((r) => r.dataset.route))
  assert.deepEqual(await held(), ['a>b'])
  await page.locator('#steps button').last().click()
  assert.deepEqual(await held(), [])
})

test('a reply too long for its slot cannot inherit the forward label', async (t) => {
  const page = await visit(env, t, 'shop')
  await page.locator('#source').fill(examples.shop.replace('"Paid"', '"Payment confirmed"'))
  await page.locator('#render').click()
  await page.locator('#steps button').last().click()
  await page.locator('#position').filter({ hasText: 'Paused' }).waitFor()
  const route = page.locator('[data-route="orders>payments"]')
  assert.doesNotMatch(await route.textContent(), /Charge/)
  assert.match(await page.locator('#messages').innerText(), /Payment confirmed/)
  await page.locator('#steps button').first().click()
  assert.equal(await route.textContent(), 'Charge')
})

test('Archive shows a lock while the writer is done and removes it on the refused audit', async (t) => {
  const page = await visit(env, t, 'billing')
  await page.locator('#messages button').first().click()
  const lock = page.locator('[data-node=archive] .lock')
  assert.equal(await lock.isVisible(), true)
  assert.equal(await page.locator('[data-node=archive]').getAttribute('data-state'), 'done')
  await page.locator('#messages button').last().click()
  assert.equal(await lock.isVisible(), false)
  assert.equal(await page.locator('[data-node=archive] .ownership').textContent(), 'Free')
})
for (const hidden of [false, true]) {
  test(
    'motion preference preserves inspected Retry in a ' + (hidden ? 'hidden' : 'mounted') + ' parent',
    async (t) => {
      const page = await visit(env, t, 'shop')
      await page.locator('#steps button').last().click()
      await page.locator('#messages button').first().click()
      if (hidden) await page.locator('[data-node=payments]').click()
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      )
      if (hidden) await page.locator('#back').click()
      await page.locator('#play').waitFor({ state: 'hidden' })
      assert.equal(await page.locator('#time').inputValue(), '7100')
      assert.equal(await page.locator('[data-node=orders]').getAttribute('data-state'), 'waiting')
    },
  )
}

test('a discarded entrance never announces a visit', async (t) => {
  const page = await visit(env, t, 'shop')
  const speech = await page.locator('relay-figure').evaluate(async (host) => {
    const scope = host.shadowRoot,
      log = []
    new MutationObserver((changes) => {
      for (const change of changes) log.push(change.addedNodes[0]?.textContent)
    }).observe(scope.querySelector('#announce'), { childList: true })
    scope.querySelector('[data-node=payments]').dispatchEvent(new MouseEvent('click'))
    scope.querySelector('#explore').click()
    scope.querySelector('[data-go="shop.orders"]').click()
    await Promise.all(
      scope
        .querySelector('#drawing')
        .getAnimations()
        .map((a) => a.finished),
    )
    await new Promise((done) => requestAnimationFrame(done))
    return log
  })
  assert.deepEqual(speech, ['Orders inside Shop'])
})

test('a short decision reserves space for its running state at all four widths', async () => {
  const { roots } = compileDocument(
    'flowchart LR\na --> b{OK?}\n%%@relay 1\n%%@step check "Check"\n%%@state b running',
    { mode: 'direct' },
  )
  for (const width of [1088, 688, 328, 288]) {
    const [record] = await prepare(roots, width)
    assert.equal(record.error, undefined)
    const box = record.geometry.boxes.find((b) => b.id === 'b')
    assert.ok(box.content.w >= 120 && box.w <= width)
  }
})

test('the decision releases its lock when the owner leaves', async (t) => {
  const page = await visit(env, t, 'rr')
  await page
    .locator('#source')
    .fill(
      [
        '```mermaid',
        'flowchart LR',
        'a --> b{OK?}',
        '%%@relay 1',
        '%%@step hold "Acquired"',
        '%%@owner b a',
        '%%@step free "Released"',
        '%%@owner b -',
        '```',
      ].join('\n'),
    )
  await page.locator('#render').click()
  const part = page.locator('[data-node=b]')
  await part.waitFor()
  const state = async () => [
    await part.locator('.lock').isVisible(),
    (await part.locator('.ownership').textContent()).replaceAll(' ', ''),
  ]
  assert.deepEqual(await state(), [true, 'Lockedbya'])
  await page.locator('#steps button').last().click()
  assert.deepEqual(await state(), [false, 'Free'])
})

test('an openable gateway keeps a dark face on hover while running', async (t) => {
  const page = await visit(env, t, 'shop')
  await page
    .locator('#source')
    .fill(examples.shop.replace('%%@poster pending', '%%@kind payments gateway\n  %%@poster charge'))
  await page.locator('#render').click()
  const part = page.locator('[data-kind=gateway][data-node=payments][data-state=running]')
  await part.hover({ timeout: 4000 })
  assert.deepEqual(
    await part.evaluate((el) => ['.face', '.name'].map((s) => getComputedStyle(el.querySelector(s)).fill)),
    ['rgb(18, 24, 22)', 'rgb(255, 255, 255)'],
  )
})
