import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { renderMarkdown, mountReader } from '@steamfield/relay/reader'
import { mountArticle } from '@steamfield/relay/bootstrap'
import { examples } from '../scripts/demo/examples.mjs'
import { webServer } from '../scripts/web/server.mjs'
import { value } from './fixtures.mjs'
const mixed = readFileSync('Examples/relay-walkthrough.md', 'utf8')
const bad = mixed.replace('worker -> provider', 'worker -> missing')
const plain = '~~~mermaid\nflowchart LR\na --> b\n~~~'
const oversized = '~~~mermaid\n' + 'flowchart LR\na --> b\n%%'.padEnd(32769, 'x') + '\n~~~'
const bundle = await build({
  stdin: {
    contents: "export * from '@steamfield/relay/reader'; export * from '@steamfield/relay/bootstrap'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'Relay',
  write: false,
})

async function harness(t, embed = false) {
  const server = webServer()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(5500)
  const requests = [],
    errors = []
  page.on('request', (req) => requests.push(new URL(req.url()).pathname))
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))
  const url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  if (embed) {
    await page.goto(url + 'embed.html')
    return { page, requests }
  }
  await page.route(url + 'test.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<main></main><aside></aside>' }),
  )
  await page.goto(url + 'test.html')
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.evaluate(() => {
    window.target = document.querySelector('main')
    window.reader = Relay.mountReader(target, {
      instanceId: 'proof',
      worker: () => new Worker('./worker.js', { type: 'module' }),
    }).value
    window.show = async (text, opts) => {
      const r = await reader.update(text, opts)
      return r.ok ? r.value.report.status : r.diagnostics[0].code
    }
  })
  return { page, requests }
}

test('reader rejects unknown policies and preserves literal content without active markup', async () => {
  for (const input of [null, '', false, '\ud800', {}])
    assert.equal((await renderMarkdown(input)).diagnostics[0].code, 'E_INPUT')
  for (const opts of [
    null,
    { mode: 'unknown' },
    { plain: 0 },
    { host: 'remark' },
    { strict: true },
  ])
    assert.equal((await renderMarkdown(mixed, opts)).diagnostics[0].code, 'E_INPUT')
  assert.equal(mountReader(null).diagnostics[0].code, 'E_INPUT')
  assert.equal(mountArticle(null).diagnostics[0].code, 'E_INPUT')
  const signal = AbortSignal.abort()
  assert.equal((await renderMarkdown(mixed, { signal })).diagnostics[0].code, 'E_CANCELLED')
  const source = [
    '# Notes',
    '<svg onload="alert(1)"><script>hello</script></svg>',
    '![Alt](https://example.org/image)',
    '[Local](../private.md) and [Remote](https://example.org/)',
    'a | b\n--|--\nx | y',
    '> - *First*',
    '~~~~md\n' + plain + '\n~~~~',
  ].join('\n\n')
  const { html, report } = (await renderMarkdown(source)).value
  assert.equal(report.status, 'none')
  assert.doesNotMatch(html, /<(?:img|svg|script|figure)|href="\.\./)
  assert.match(html, /&lt;svg.*&lt;script&gt;hello/)
  assert.match(html, /Alt[\s\S]*<span>Local<\/span>.*rel="noopener noreferrer"/)
  assert.match(html, /<table>[\s\S]*<td>y<\/td>[\s\S]*<blockquote>[\s\S]*<em>First<\/em>/)
  assert.match(html, /~~~mermaid/)
})

test('an oversized diagram shows its source and the reason, and the diagram after it is drawn', async () => {
  const { html, roots, report } = value(await renderMarkdown(oversized + '\n\n' + plain))
  assert.deepEqual([roots.length, report.status], [1, 'valid'])
  assert.deepEqual(report.diagnostics.map((d) => [d.code, d.severity, d.block]), [['E_LIMIT', 'warning', 1]])
  assert.match(html, /data-relay-error="0"[\s\S]*Block exceeds 32 KiB[\s\S]*data-relay-block="0"/)

  const marked = value(await renderMarkdown(oversized.replace('%%', '%%@relay 1\n%%') + '\n\n' + plain))
  assert.deepEqual([marked.roots.length, marked.report.status], [1, 'invalid'])
})

test('a precompiled site opens nested views without requesting an authoring module', async (t) => {
  const { page, requests } = await harness(t, true)
  await page.getByRole('button', { name: 'Explore Payments', exact: true }).first().click()
  assert.equal(await page.locator('[data-relay-active]').getAttribute('data-relay-path'), 'shop.payments')
  assert.deepEqual(requests.sort(), ['/relay/embed.html', '/relay/embed.js', '/relay/reader.css'])
})

test('prose and oversized input avoid layout, then two valid worker renders match the server', async (t) => {
  const { page, requests } = await harness(t)
  const show = (md) => page.evaluate((text) => show(text), md)
  assert.equal(await show('Notes\n\n![private](https://invalid.example/file.png)'), 'none')
  assert.equal(await show('x'.repeat(2097153)), 'E_LIMIT')
  assert.equal(await show(Array(51).fill(plain).join('\n')), 'E_LIMIT')
  assert.equal(await page.locator('main').innerText(), 'Notes\n\nprivate')
  assert.equal(await show(oversized), 'none')
  assert.match(await page.locator('main [data-relay-error]').innerText(), /Line 1 · Block exceeds 32 KiB/)
  assert.deepEqual(
    requests.filter((p) => p.includes('prepare') || p.includes('file.png')),
    [],
  )
  for (const md of [mixed, examples.shop]) {
    assert.equal(await show(md), 'valid')
    assert.equal(
      await page.evaluate(() => reader.article().html),
      (await renderMarkdown(md, { instanceId: 'proof' })).value.html,
    )
  }
  assert.ok(requests.some((p) => p.includes('worker-prepare')))
})

test('damaging and repairing the middle story leaves the other reader and the later player intact', async (t) => {
  const { page } = await harness(t)
  await page.evaluate(async (md) => {
    window.second = Relay.mountReader(document.querySelector('aside')).value
    await Promise.all([reader.update(md), second.update(md)])
    reader.current(2).player.select('saved')
  }, mixed)
  await page.locator('aside').getByRole('button', { name: 'Retry', exact: true }).click()
  const state = () =>
    page.evaluate(() => [
      reader.current(reader.article().roots.length - 2).player.snapshot().step,
      second.current(1).step,
      second.current(2).player.snapshot().poster,
    ])
  assert.deepEqual(await state(), ['saved', 'retry', true])
  for (const md of [bad, bad.replace('missing', 'missingX')]) {
    assert.equal(await page.evaluate((text) => show(text), md), 'invalid')
    assert.match(await page.locator('main [data-relay-error]').innerText(), /Line 26 · Unknown node missing/)
    assert.equal(
      await page.locator('main .relay-stale > strong').innerText(),
      'Previous version · Fix the source to update',
    )
    assert.deepEqual(await state(), ['saved', 'retry', true])
    const text = await page.locator('main').innerText()
    assert.match(text, /receipt\.delivered[\s\S]*Mailer → Provider: Receipt/)
  }
  assert.equal(await page.evaluate((text) => show(text), mixed), 'valid')
  assert.deepEqual(await state(), ['saved', 'retry', true])
  assert.equal(await page.locator('main .relay-stale').count(), 0)
})

test('a superseded completion, closed session or unrelated document cannot restore prior contents', async (t) => {
  const { page } = await harness(t)
  const result = await page.evaluate(async (md) => {
    const requests = []
    const session = Relay.mountReader(document.querySelector('aside'), {
      worker: () => ({
        postMessage({ operation }) {
          requests.push((article) => this.onmessage({ data: { operation, result: article } }))
        },
        terminate() {},
      }),
    }).value
    const old = session.update(md)
    const latest = session.update('Current', { documentId: 'new' })
    requests[1](await Relay.renderMarkdown('Current'))
    const newer = await latest
    requests[0](await Relay.renderMarkdown(md))
    const visible = document.querySelector('aside').textContent.trim()
    const obsolete = await old
    const queued = session.update('Another')
    session.destroy()
    session.destroy()
    requests[2](await Relay.renderMarkdown('Another'))
    const closed = await session.update('Too late')
    return [
      newer.value.report.status,
      visible,
      obsolete.diagnostics[0].code,
      (await queued).diagnostics[0].code,
      closed.diagnostics[0].code,
      document.querySelector('aside').textContent,
    ]
  }, mixed)
  assert.deepEqual(result, ['none', 'Current', 'E_CANCELLED', 'E_CANCELLED', 'E_LIFECYCLE', ''])
})

test('identical roots navigate independently, surviving a changed sibling and a failed child', async (t) => {
  const { page } = await harness(t)
  const result = await page.evaluate(async (md) => {
    await show(md)
    target.querySelector('[data-relay-block="1"] [aria-label="Explore Payments"]').click()
    const paths = () => [reader.current(0).path, reader.current(1).path]
    const initial = paths()
    const invalid = await show(md.replace('%%@view shop.orders', '%%@view shop.unknown'))
    const next = paths()
    const fresh = await show(md)
    const restored = paths()
    await show(md, { documentId: 'different' })
    return [initial, invalid, next, fresh, restored, paths()]
  }, examples.duo)
  const separate = ['shop', 'shop.payments']
  assert.deepEqual(result, [separate, 'invalid', separate, 'valid', separate, ['shop', 'shop']])
})

test('a broken precompiled payload leaves all static content available and can be remounted', async (t) => {
  const { page } = await harness(t)
  const result = await page.evaluate(async (md) => {
    target.innerHTML = (await Relay.renderMarkdown(md)).value.html
    const script = target.querySelector('script[data-relay-scene]')
    const json = script.textContent
    script.textContent = 'bad'
    const rejected = Relay.mountArticle(target)
    const staticText =
      target.innerText.includes('When delivery is delayed') && !target.querySelector('.relay-play')
    script.textContent = json
    const pass = Relay.mountArticle(target)
    const duplicate = Relay.mountArticle(target)
    pass.value.destroy()
    pass.value.destroy()
    return [
      rejected.diagnostics[0].code,
      staticText,
      pass.ok,
      duplicate.diagnostics[0].code,
      pass.value.current(),
      !!target.querySelector('.relay-play'),
    ]
  }, mixed)
  assert.deepEqual(result, ['E_PAYLOAD', true, true, 'E_LIFECYCLE', undefined, false])
})

test('detached mounts dismiss the outline outside the reader and keep the cursor and the step in sight on mode change', async (t) => {
  const { page } = await harness(t)
  // Reduced motion settles any scrubbed position, so scrub with motion on.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate((md) => show(md), examples.shop)
  const toggle = page.getByRole('button', { name: 'Views', exact: true })
  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
  await page.locator('main h1').click()
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
  await page.getByRole('button', { name: 'Paid', exact: true }).click()
  const result = await page.evaluate(async (md) => {
    const cursor = reader.current()
    cursor.player.seek(100)
    const before = reader.current().step
    await show(md, { mode: 'dark' })
    return [
      before,
      reader.current().step,
      reader.current().player.snapshot().time,
      reader.current().element.querySelector('figure').dataset.mode,
    ]
  }, examples.shop)
  // Before the first step finishes, there's no step for a link to open.
  assert.deepEqual(result, [undefined, undefined, 100, 'dark'])
})

const story = (name) => `\`\`\`mermaid
flowchart LR
  a[${name} shop] --> b[${name} bank]
%%@relay 1
%%@view ${name} "${name}"
%%@step paid "Paid"
%%@send a -> b "Pay"
%%@step kept "Kept"
%%@state b done "Kept"
\`\`\`
`

test('a story that plays on doesn’t take over, and a step on its own belongs to the diagram in use', async (t) => {
  const { page } = await harness(t)
  const result = await page.evaluate(async (md) => {
    await show(md, { step: 'paid' })
    const first = [reader.current().path, reader.current().step]
    await show(md, { path: 'west' })
    reader.current(0).player.select('kept')
    const second = [reader.current().path, reader.current().step, reader.current(0).step]
    await show(md, { step: 'kept' })
    return [first, second, [reader.current().path, reader.current().step]]
  }, story('east') + '\nText.\n\n' + story('west'))
  assert.deepEqual(result, [['east', 'paid'], ['west', undefined, 'kept'], ['west', 'kept']])
})

test('an explicit source block distinguishes identically named nested destinations', async (t) => {
  const { page } = await harness(t)
  const selected = await page.evaluate(async (markdown) => {
    const first = await show(markdown, { blockIndex: 5, path: 'shop.payments' })
    if (first !== 'valid') return first
    const initial = [reader.current(0).path, reader.current(1).path, reader.current().view.range.line]
    const again = await show(markdown, { blockIndex: 5, mode: 'dark' })
    return [initial, again, reader.current(0).path, reader.current(1).path, reader.current().view.range.line]
  }, examples.duo)
  const line = (await renderMarkdown(examples.duo)).value.document.blocks[5].range.line
  assert.deepEqual(selected, [['shop', 'shop.payments', line], 'valid', 'shop', 'shop.payments', line])
})

test('a part whose ID needs quotes opens by its path and stays open through an update', async (t) => {
  const { page } = await harness(t)
  const fence = (graph, view) => '```mermaid\nflowchart LR\n' + graph + '\n%%@relay 1\n%%@view ' + view + '\n```\n\n'
  const markdown = fence('web[Website] --> api.v2[New API]', 'shop "Shop"') + fence('web --> rules[Rules]', 'shop."api.v2"')
  const opened = await page.evaluate(
    async ([before, after]) => [
      await show(before, { path: 'shop.api%2Ev2' }),
      reader.current()?.path,
      await show(after),
      reader.current()?.path,
    ],
    [markdown, markdown.replace('[Rules]', '[Policy]')],
  )
  assert.deepEqual(opened, ['valid', 'shop.api%2Ev2', 'valid', 'shop.api%2Ev2'])
})

test('editing a single unnamed view restores the explicit step and pauses at its outcome', async (t) => {
  const { page } = await harness(t)
  await page.evaluate((md) => show(md, { blockIndex: 0 }), examples.foreman)
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  const actual = await page.evaluate(
    async (md) => {
      await show(md, { blockIndex: 0 })
      const current = reader.current()
      return [
        current.step,
        current.player.snapshot().time,
        current.view.scene.nodes.some((n) => n.label === 'Edited'),
      ]
    },
    examples.foreman.replace('[Claude Code]', '[Edited]'),
  )
  assert.deepEqual(actual, ['resume', 12300, true])
})

test('changing mode inside a nested view keeps Back, the sibling route and every selected outcome', async (t) => {
  const { page } = await harness(t)
  await page.evaluate((md) => show(md), examples.shop)
  const press = (name) => page.getByRole('button', { name, exact: true }).click()
  await press('Paid')
  await page.evaluate(() => reader.current().player.seek(4000))
  await page.getByRole('button', { name: 'Explore Payments', exact: true }).first().click()
  await page.getByRole('button', { name: 'Explore Retries', exact: true }).first().click()
  await press('Attempt')
  const state = () =>
    page.evaluate(() => {
      const { path, step, player, element } = reader.current()
      const mode = element.querySelector('figure').dataset.mode
      return [path, step, player?.snapshot().time, mode]
    })
  const retries = await state()
  await page.evaluate((md) => show(md, { mode: 'dark' }), examples.shop)
  assert.deepEqual(await state(), [...retries.slice(0, 3), 'dark'])

  await page.getByRole('button', { name: 'Views', exact: true }).click()
  await press('Orders')
  await page.evaluate((md) => show(md, { mode: 'light' }), examples.shop)
  const back = page.locator('.relay-path > button').first()
  const labels = []
  for (let i = 0; i < 3; i++) {
    labels.push(await back.getAttribute('aria-label'))
    await back.click()
  }
  assert.deepEqual(labels, ['Back to Retries', 'Back to Payments', 'Back to Shop'])
  assert.deepEqual(await state(), ['shop', 'pending', 4000, 'light'])
  assert.equal(await back.isHidden(), true)
})

test('visible diagrams compile first and a player used early carries into the finished article', async (t) => {
  const { page } = await harness(t)
  const count = 40
  const article = [examples.foreman, ...Array(count - 1).fill(plain + '\n\nText')].join('\n\n')
  const result = await page.evaluate(async (md) => {
    const order = []
    let first
    target.addEventListener('relay-progress', () => {
      const ready = [...target.querySelectorAll('[data-relay-block]')].map((el) => Number(el.dataset.relayBlock))
      order.push(ready.find((index) => !order.includes(index)))
      if (first) return
      first = target.querySelector('[data-relay-block="0"]')
      first.querySelector('.relay-steps [aria-label="Resume"]').click()
      target.querySelector('[data-relay-pending="39"]').scrollIntoView()
    })
    const status = await show(md)
    return {
      status,
      order,
      kept: target.querySelector('[data-relay-block="0"]') === first,
      step: reader.current(0).step,
      active: reader.current().element === first,
      pending: target.querySelectorAll('[data-relay-pending]').length,
      html: reader.article().html,
    }
  }, article)
  assert.equal(result.status, 'valid')
  assert.equal(result.order.length, count)
  assert.equal(result.order[0], 0)
  // A few roots finish before the browser reports the scroll. Finished figures then fill the
  // viewport and can push the last placeholders below it, so only compare against the middle.
  assert.ok(result.order.findIndex((i) => i >= 30) < result.order.indexOf(20), 'order ' + result.order)
  assert.deepEqual([result.kept, result.step, result.active, result.pending], [true, 'resume', true, 0])
  assert.equal(result.html, (await renderMarkdown(article, { instanceId: 'proof' })).value.html)
})

test('a delayed local renderer respects cancellation, destruction and a newer update', { timeout: 15000 }, async (t) => {
  const { page, requests } = await harness(t)
  const split = await build({
    stdin: { contents: "export { mountReader } from '@steamfield/relay/reader'", resolveDir: process.cwd() },
    bundle: true, format: 'esm', splitting: true, outdir: 'split', write: false,
  })
  const release = Promise.withResolvers()
  await page.route('**/split/*.js', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    if (name.startsWith('render-')) await release.promise
    const file = split.outputFiles.find((file) => file.path.endsWith('/' + name))
    await route.fulfill({ contentType: 'text/javascript', body: file.text })
  })
  await page.evaluate(async () => {
    const { mountReader } = await import('./split/stdin.js')
    const worker = mountReader(document.createElement('div'), {
      worker: () => new Worker('./worker.js', { type: 'module' }),
    }).value
    await worker.update('In a worker')
    worker.destroy()
    window.local = mountReader(document.querySelector('aside')).value
  })
  assert.deepEqual(requests.filter((path) => path.includes('/split/render-')), [])
  const loading = page.waitForRequest('**/split/render-*.js')
  await page.evaluate(() => {
    window.first = local.update('Cancelled')
  })
  await loading
  const codes = await page.evaluate(async () => {
    local.cancelPending()
    const cancelled = await first
    const destroyed = local.update('Destroyed')
    local.destroy()
    const closed = await destroyed
    const { mountReader } = await import('./split/stdin.js')
    const next = mountReader(document.querySelector('aside')).value
    const obsolete = next.update('Old')
    window.latest = next.update('Current')
    return [cancelled, closed, await obsolete].map((r) => r.diagnostics[0].code)
  })
  assert.deepEqual(codes, ['E_CANCELLED', 'E_CANCELLED', 'E_CANCELLED'])
  release.resolve()
  assert.equal(await page.evaluate(async () => (await latest).ok), true)
  assert.equal(await page.locator('aside').innerText(), 'Current')
})

test('the worker and explorer keep the team’s paper when a reader opens a part and returns', async (t) => {
  const { page } = await harness(t)
  await page.addStyleTag({ url: new URL('./reader.css', page.url()).href })
  await page.emulateMedia({ colorScheme: 'dark' })
  const shown = await page.evaluate(async (markdown) => {
    const session = Relay.mountReader(document.querySelector('aside'), {
      colors: { light: { paper: '#fffaf2' }, dark: { paper: '#1b1524' } },
      worker: () => new Worker('./worker.js', { type: 'module' }),
    }).value
    const paper = () => {
      const { element, player, path } = session.current()
      player.seek(350)
      const rect = element.querySelector('figure:not([data-relay-away]) .relay-map svg rect')
      return [path, getComputedStyle(rect).fill]
    }
    const visits = []
    for (const mode of ['light', 'dark', 'auto']) {
      const article = await session.update(markdown, { mode })
      if (!article.ok) return article.diagnostics
      visits.push(paper())
      session.current().element.querySelector('[aria-label="Explore Payments"]').click()
      visits.push(paper())
      session.current().element.querySelector('[aria-label="Back to Shop"]').click()
      visits.push(paper())
    }
    session.destroy()
    return visits
  }, examples.shop)
  const light = 'rgb(255, 250, 242)'
  const dark = 'rgb(27, 21, 36)'
  assert.deepEqual(shown, [
    ['shop', light], ['shop.payments', light], ['shop', light],
    ['shop', dark], ['shop.payments', dark], ['shop', dark],
    ['shop', dark], ['shop.payments', dark], ['shop', dark],
  ])
})

for (const name of ['the worker', 'the page'])
  test('an update redraws an unchanged diagram when only a named color changes, on ' + name, async (t) => {
    const { page } = await harness(t)
    const fills = await page.evaluate(async (inWorker) => {
      const colors = (light) => ({ swatches: { broken: { light, dark: '#803939' } } })
      const worker = inWorker ? { worker: () => new Worker('./worker.js', { type: 'module' }) } : {}
      const session = Relay.mountReader(document.querySelector('aside'), { colors: colors('#ffbbaa'), ...worker }).value
      const markdown = '```mermaid\nflowchart LR\na:::broken\n```'
      const fill = async (options) => {
        const { value } = await session.update(markdown, options)
        const own = document.querySelector('aside [data-fill="own"]')
        return [value.roots[0].views[0].scene.nodes[0].paint.fill.light, own.getAttribute('fill')]
      }
      return [await fill(), await fill({ colors: colors('#aabbcc') }), await fill()]
    }, name === 'the worker')
    assert.deepEqual(fills, ['#ffbbaa', '#aabbcc', '#ffbbaa'].map((color) => [color, color]))
  })

test('a palette in a hidden scene conflicts with the section before any view opens', async (t) => {
  const { page } = await harness(t)
  const colors = { light: { store: '#ffd6a5' } }
  const { html } = (await renderMarkdown(examples.shop, { colors })).value
  const result = await page.evaluate((html) => {
    target.innerHTML = html
    const index = JSON.parse(target.querySelector('[data-relay-index]').textContent)
    const script = [...target.querySelectorAll('[data-relay-scene]')].at(-1)
    script.textContent = JSON.stringify({ ...JSON.parse(script.textContent), palette: index.palette })
    const mounted = Relay.mountArticle(target)
    return [mounted.diagnostics?.[0].code, target.querySelectorAll('[data-relay-away]').length]
  }, html)
  assert.deepEqual(result, ['E_PAYLOAD', 0])
})
