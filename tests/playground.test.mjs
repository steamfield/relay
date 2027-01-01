/** Source editing, preview selection and exports in Playground. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import { webServer } from '../scripts/web/server.mjs'
import { examples } from '../scripts/demo/examples.mjs'
import { decodeLink, destinationOf } from '@steamfield/relay/link'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderSvg } from '@steamfield/relay/render'
import { loadCompiler, copyText, scope, proposal, preserveLines } from '../apps/web/playground/source.mjs'
import { chooseExample } from './examples-menu.mjs'

const server = webServer()
let browser, url
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  browser = await chromium.launch()
})
after(async () => {
  server.close()
  await browser?.close()
})

async function app(t, width = 1280, hold = false) {
  const page = await browser.newPage({
    viewport: { width, height: 820 },
    permissions: ['clipboard-write', 'clipboard-read'],
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(7500)
  if (hold) {
    const request = page.waitForRequest('**/markdown-*.js')
    const release = Promise.withResolvers()
    await page.route('**/markdown-*.js', async (route) => {
      if (await release.promise) await route.continue()
      else await route.abort()
    }, { times: 1 })
    await page.goto(url)
    await request
    return { page, release: release.resolve }
  }
  await page.goto(url)
  const get = (name) => page.locator('[data-pg=' + name + ']')
  const wait = (state) =>
    page.locator('.pg-foot [data-state=' + (state || 'ready') + ']').waitFor({ state: 'attached' })
  await wait()
  const put = async (source, state) => {
    await get('input').fill(source)
    await wait(state)
  }
  const copied = async (name) => {
    await get(name).click()
    await page.locator('[data-pg=notice]').waitFor()
    return page.evaluate(() => navigator.clipboard.readText())
  }
  return { page, get, wait, put, copied }
}

test('a scoped change preserves surrounding bytes, quote indentation, tilde delimiters and CRLF', async () => {
  const compiler = (await loadCompiler()).value
  const pair = '> ~~~mermaid\r\n> flowchart LR\r\n>   a --> b\r\n> ~~~'
  const source = 'A 🌱\r\n\r\n' + pair + '\r\n\r\n' + pair + '\r\nDone.\r\n'
  const scoped = scope(compileDocument(source).value, 1)
  assert.equal(
    proposal(compiler, 'flowchart LR\n  a --> z', scoped).value.source,
    'A 🌱\r\n\r\n' + pair + '\r\n\r\n' + pair.replace('a --> b', 'a --> z') + '\r\nDone.\r\n',
  )
  assert.equal(proposal(compiler, 'flowchart LR\n~~~\nstolen', scoped).ok, false)
  assert.equal(
    preserveLines(source, source.replaceAll('\r', '').replace('Done', 'Updated')),
    source.replace('Done', 'Updated'),
  )
  const literal = '~~~md\n' + examples.checkout + '\n~~~'
  for (const input of [literal, 'flowchart LR\nA --> B\n\nThis is prose.', 'Text\n' + examples.shop])
    assert.deepEqual(proposal(compiler, input).value, { kind: 'Markdown', source: input, prefix: '' })
})

test('portable system copy retains original spacing and detached child needs its parent', async () => {
  const markdown = examples.shop.replaceAll('\n', '\r\n')
  const article = (await prepareDocument(markdown, { instanceId: 'shop' })).value
  const { value: compiler } = await loadCompiler()
  article.document = compileDocument(markdown).value
  const [root] = article.roots
  const view = root.views.find((v) => v.scene.path === 'shop.payments.retry')
  const system = copyText(compiler, article, { root, view }, true)
  assert.equal(system, markdown.slice(markdown.indexOf('```mermaid'), markdown.lastIndexOf('```') + 3))
  assert.deepEqual(
    compileDocument(system).value.roots[0].views.map((v) => v.path),
    root.views.map((v) => v.scene.path),
  )
  const detached = copyText(compiler, article, { root, view }, false)
  assert.equal(detached, markdown.slice(view.range.start, view.range.end))
  assert.equal(compileDocument(detached).value.diagnostics[0].code, 'E_REFERENCE')
})

test('bare graph exports a portable single fence, marker is idempotent and literal samples remain code', async (t) => {
  const { page, get, put, copied } = await app(t)
  const body = 'flowchart LR\n  a[Cart] --> b[Pay]'
  const expected = '```mermaid\n' + body + '\n%%@relay 1\n```'
  await put(body)
  assert.equal(await copied('copy'), expected)
  assert.equal(await get('input').inputValue(), body)
  await put(expected)
  assert.equal(await copied('copy'), expected)
  await put('~~~~md\n' + expected + '\n~~~~')
  assert.equal(
    await get('article')
      .innerText()
      .then((t) => t.trim()),
    expected,
  )
  assert.equal(await get('svg').isDisabled(), true)
  assert.equal(new URL(page.url()).hash, '')
})

test('Foreman exports the renamed selected outcome after playback advances and offers offline explanation', async (t) => {
  const { page, get, put, wait } = await app(t)
  await chooseExample(page, 'foreman')
  await wait()
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  const renamed = examples.foreman.replace('site-commands', 'site-inbox')
  await put(renamed)
  assert.match(await get('still').innerText(), /resume · light/)
  assert.equal(await page.locator('.pg-article .relay-play').innerText(), 'Continue')
  await page.locator('.pg-article .relay-play').click()
  await page.waitForFunction(
    () => document.querySelector('.pg-article input[type=range]').valueAsNumber > 12400,
  )
  const [file] = await Promise.all([page.waitForEvent('download'), get('svg').click()])
  const scene = (await prepareDocument(renamed)).value.roots[0].views[0].scene
  const layout = file.suggestedFilename().includes('compact') ? 'compact' : 'wide'
  assert.equal(
    await readFile(await file.path(), 'utf8'),
    renderSvg(scene, { step: 'resume', mode: 'light', layout }).value,
  )
  await page.context().setOffline(true)
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: null }))
  await get('explain').click()
  const explanation = await get('manual').inputValue()
  assert.match(explanation, /Claude Code → Foreman daemon · Answer/)
  assert.match(explanation, /Foreman daemon → site-inbox · Resume/)
  for (const step of scene.transcript) assert.ok(explanation.includes(step.outcome))
})

test('a Playground SVG download uses the dark background selected in the preview', async (t) => {
  const { page, get } = await app(t)
  await page.getByRole('button', { name: 'Dark mode' }).click()
  await get('article').locator('figure[data-mode=dark]').first().waitFor()
  const [file] = await Promise.all([page.waitForEvent('download'), get('svg').click()])
  assert.match(await readFile(await file.path(), 'utf8'), /fill="#141b19" data-fill="paper"/)
})

test('blocked exports, exact source jumps, agent report and a verified repair survive another edit', async (t) => {
  const { page, get, put, wait } = await app(t)
  await put(examples.foreman)
  const wrong = examples.foreman.replace('%%@state commands', '%%@state missing')
  await put(wrong, 'error')
  assert.equal(await get('svg').isDisabled(), true)
  assert.match(await get('article').innerText(), /Previous version/)
  await get('issues')
    .getByRole('button', { name: /^Line / })
    .first()
    .click()
  assert.equal(await get('input').evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd)), 'missing')
  await get('issues').getByRole('button', { name: 'Copy diagnostic JSON' }).click()
  await get('notice').waitFor()
  const report = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))
  assert.equal(report.status, 'invalid')
  assert.equal(report.diagnostics[0].actual, 'missing')
  await put(examples.foreman.replace('  %%@relay 1\n', ''), 'error')
  await get('issues')
    .getByRole('button', { name: /Insert %%@relay/ })
    .click()
  await wait()
  assert.equal(await get('input').inputValue(), examples.foreman)
  assert.equal(await get('svg').isDisabled(), false)
  assert.equal(await get('issues').isVisible(), false)
})

test('phone panel switch preserves editor selection and an explicit nested edit only changes its fence', async (t) => {
  const { page, get, wait } = await app(t, 360)
  await chooseExample(page, 'shop')
  await wait()
  await get('previewTab').click()
  await page.getByRole('button', { name: 'Explore Payments', exact: true }).click()
  await get('single')
    .getByText(/Requires parent/)
    .waitFor()
  await get('edit').click()
  await wait()
  const expected = compileDocument(examples.shop).value.blocks.find((b) =>
    b.body.includes('%%@view shop.payments\n'),
  )
  const body = await get('input').inputValue()
  assert.equal(body, expected.body)
  await get('input').fill(body.replace('Charge API', 'Card API'))
  await wait()
  await get('input').evaluate((e) => e.setSelectionRange(8, 12))
  await get('previewTab').click()
  assert.match(await get('still').innerText(), /shop.payments/)
  await get('sourceTab').click()
  assert.deepEqual(
    await get('input').evaluate((e) => [e.selectionStart, e.selectionEnd, e === document.activeElement]),
    [8, 12, true],
  )
  await get('apply').click()
  await wait()
  await get('sourceTab').click()
  assert.equal(await get('input').inputValue(), examples.shop.replace('Charge API', 'Card API'))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
})

test('a second invalid edit retains only the paused prior visual until repair', async (t) => {
  const { get, put } = await app(t)
  await put(examples.foreman)
  for (const name of ['broken', 'changed']) {
    await put(examples.foreman.replace('%%@state commands', '%%@state ' + name), 'error')
    assert.match(await get('article').innerText(), /Previous version/)
    assert.equal(await get('article').locator('.relay-stale [inert]').isVisible(), true)
    assert.equal(await get('copy').isDisabled(), true)
    assert.equal(await get('svg').isDisabled(), true)
  }
  await put(examples.foreman)
  assert.doesNotMatch(await get('article').innerText(), /Previous version/)
  assert.equal(await get('svg').isEnabled(), true)
})

test('Contents targets the second matching fence and Apply changes only that occurrence', async (t) => {
  const { page, get, wait, put } = await app(t)
  const fence = '```mermaid\nflowchart LR\na[Left] --> b[Right]\n```'
  const doc = '# A\n\n' + fence + '\n\n# B\n\n' + fence + '\n'
  await put(doc)
  await get('jump').selectOption({ label: 'Line 10 · diagram' })
  await get('edit').click()
  await wait()
  await put('flowchart LR\na[Left] --> b[Updated]')
  await get('apply').click()
  await wait()
  assert.equal(
    await get('input').inputValue(),
    '# A\n\n' + fence + '\n\n# B\n\n' + fence.replace('Right', 'Updated') + '\n',
  )
})

test('a scoped repair fixes one of two broken fences, preserving the unrelated error', async (t) => {
  const { page, get, wait } = await app(t)
  const source =
    examples.foreman.replace('  %%@relay 1\n', '') +
    '\n\n' +
    examples.foreman.replace('%%@state commands', '%%@state missing')
  await page
    .locator('#file')
    .setInputFiles({ name: 'errors.md', mimeType: 'text/markdown', buffer: Buffer.from(source) })
  await page.locator('#issues').getByRole('button', { name: 'Edit diagram' }).first().click()
  await wait('error')
  assert.doesNotMatch(await get('issues').innerText(), /Unknown node missing/)
  await get('issues')
    .getByRole('button', { name: /Insert %%@relay/ })
    .click()
  await wait()
  await get('apply').click()
  await page.getByText('errors.md · Edited', { exact: true }).waitFor()
  assert.match(await page.locator('#issues').innerText(), /Unknown node missing/)
  assert.doesNotMatch(await page.locator('#issues').innerText(), /Relay command without a marker/)
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download revised Markdown' }).click(),
  ])
  assert.equal(
    await readFile(await file.path(), 'utf8'),
    examples.foreman + '\n\n' + examples.foreman.replace('%%@state commands', '%%@state missing'),
  )
})

test('opening the second identical nested system targets its own Payments view', async (t) => {
  const { page, get, wait } = await app(t)
  const source = examples.shop + '\n\n' + examples.shop
  await page
    .locator('#file')
    .setInputFiles({ name: 'twins.md', mimeType: 'text/markdown', buffer: Buffer.from(source) })
  await page.getByText('twins.md', { exact: true }).waitFor()
  await page.locator('#article').getByRole('button', { name: 'Explore Payments', exact: true }).nth(1).click()
  await page.locator('#article .read-source button').nth(1).click()
  await wait()
  assert.match(await get('input').inputValue(), /%%@view shop.payments\n/)
  assert.match(await get('still').innerText(), /shop.payments/)
  const displayed = await get('article')
    .locator('[data-relay-block]')
    .evaluateAll((elements) => elements.map((el) => el.querySelector('.relay-crumbs strong')?.textContent))
  assert.deepEqual(displayed, ['Shop', 'Payments'])
})

test('rr and Billing announce the actual responsive SVG variant before export', async (t) => {
  const { page, get, wait } = await app(t)
  for (const key of ['rr', 'billing']) {
    await chooseExample(page, key)
    await wait()
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    const layout = await get('article')
      .locator('.relay-map svg[data-layout]:visible')
      .first()
      .getAttribute('data-layout')
    const still = await get('still').innerText()
    const [file] = await Promise.all([page.waitForEvent('download'), get('svg').click()])
    assert.equal(still.split(' · ').at(-1), layout)
    assert.ok(file.suggestedFilename().endsWith('-' + layout + '.svg'))
  }
})

test('an unsupported bare graph still downloads as fenced Markdown and cannot replace a scoped diagram', async (t) => {
  const { page, get, put, wait } = await app(t)
  const unsupported = 'flowchart LR\na[<img src=x>] --> b'
  await get('edit').click()
  await wait()
  await put(unsupported, 'error')
  assert.equal(await get('apply').isDisabled(), true)
  page.once('dialog', (d) => d.accept())
  await get('cancel').click()
  await wait()
  await put(unsupported)
  assert.equal(await get('svg').isDisabled(), true)
  const [file] = await Promise.all([page.waitForEvent('download'), get('save').click()])
  assert.equal(await readFile(await file.path(), 'utf8'), '```mermaid\n' + unsupported + '\n```')
})

test('a mode change during a scoped edit stays on the visible sibling view', async (t) => {
  const { page, wait, get } = await app(t)
  const press = (name) => page.locator('.pg-article').getByRole('button', { name, exact: true }).first().click()
  await press('Explore Payments')
  await press('Explore Retries')
  await get('edit').click()
  await wait()
  await press('Attempt')
  await press('Views')
  await press('Orders')
  const state = () =>
    page.evaluate(() => [
      document.querySelector('.pg-article [data-relay-active]').dataset.relayPath,
      document.querySelector('.pg-article .relay-path > button').getAttribute('aria-label'),
      /%%@view shop.payments.retry\b/.test(document.querySelector('[data-pg=input]').value),
    ])
  const before = await state()
  assert.deepEqual(before, ['shop.orders', 'Back to Retries', true])
  await page.locator('#theme').click()
  await page.locator('.pg-article figure[data-mode=dark]').first().waitFor({ state: 'attached' })
  await wait()
  assert.deepEqual(await state(), before)
})

test('typing and changing mode during the first compiler load shows only the latest draft', async (t) => {
  const { page, release } = await app(t, 1280, true)
  // Hold the final keystroke's debounce until the earlier mode update settles.
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
  await chooseExample(page, 'foreman')
  const editor = page.getByLabel('Diagram source')
  await editor.fill('flowchart LR\na[Before] --> b[After]')
  await page.locator('#theme').click()
  const latest = 'flowchart LR\na[Latest] --> b[Draft]'
  await editor.fill(latest)
  release(true)
  await page.locator('#theme:enabled').waitFor()
  assert.equal(await page.locator('.pg-article').textContent(), '')
  await page.clock.resume()
  await page.locator('.pg-foot [data-state=ready]').waitFor()
  assert.equal(await editor.inputValue(), latest)
  assert.match(await page.locator('.pg-article').innerText(), /Latest/)
  assert.equal(await page.locator('.pg-article figure').getAttribute('data-mode'), 'dark')
})

test('a failed compiler load leaves the draft editable and explains how to retry', async (t) => {
  const { page, release } = await app(t, 360, true)
  const editor = page.getByLabel('Diagram source')
  const draft = await editor.inputValue()
  release(false)
  await page.locator('.pg-foot [data-state=error]').waitFor()
  assert.match(await page.locator('.pg-issues').innerText(), /reload the page to retry/)
  assert.equal(await editor.inputValue(), draft)
  assert.ok(await editor.isEditable())
  await page.reload()
  await page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  assert.equal(await editor.inputValue(), draft)
})

test('pasted flowcharts accept Mermaid headers, front matter and directives', async () => {
  const compiler = (await loadCompiler()).value
  for (const raw of [
    'flowchart\na --> b',
    '---\ntitle: Delivery\n---\ngraph LR\na --> b',
    '%%{init: {}}%%\nflowchart TD\na --> b',
    'flowchart LR; a --> b',
  ]) {
    assert.deepEqual(proposal(compiler, raw).value, {
      kind: 'Graph', source: '```mermaid\n' + raw + '\n```', prefix: '```mermaid\n',
    }, raw)
  }
})

test('a diagram Relay can’t draw is still a graph, and prose about one is not', async () => {
  const compiler = (await loadCompiler()).value
  const kind = (raw) => proposal(compiler, raw).value.kind
  for (const raw of [
    'flowchart LR\n  a --> b\n  click --> n',
    'flowchart LR\nsubgraph one\na\nend',
    '---\ntitle: Pay\n---\n%% note\ngraph TD\na[Start',
    'classDiagram',
  ])
    assert.equal(kind(raw), 'Graph', raw)
  for (const raw of [
    'graph theory is fun',
    'Flowchart LR\nis how you start one',
    '# Pay\n\nflowchart LR',
    'flowchart LR\na --> b\n\n[Docs](https://example.org)',
    'class starts at nine',
    'state of the art\n\nThe order is paid --> shipped.',
  ])
    assert.equal(kind(raw), 'Markdown', raw)
})

for (const [type, lines] of [
  ['state', ['stateDiagram-v2', '  [*] --> placed', '  state Shipping {', '    packing', '  }']],
  ['ER', ['erDiagram', '  buyer ||--o{ parcel : receives', '  parcel {', '    int weight', '  }']],
  ['class', ['classDiagram', '  class Order {', '    +total() Money', '  }']],
]) {
  test('a pasted ' + type + ' diagram with CRLF copies with CRLF and Relay’s line at its end', async () => {
    const { value: compiler } = await loadCompiler()
    const draft = proposal(compiler, lines.join('\r\n')).value
    assert.equal(draft.kind, 'Graph')
    const document = compileDocument(draft.source, { mode: 'plain' }).value
    const [root] = document.roots
    assert.equal(
      copyText(compiler, { document }, { root, view: root.views[0] }, false),
      ['```mermaid', ...lines, '%%@relay 1', '```'].join('\r\n'),
    )
  })

  test('editing the ' + type + ' diagram inside a part offers and changes only its own lines', async () => {
    const { value: compiler } = await loadCompiler()
    const inner = lines.map((line) => '    ' + line + '\n').join('')
    const outside = (body) =>
      '```mermaid\nflowchart LR\n  web --> desk\n  mermaid desk["Desk"] {\n' + body +
      '  }\n  %%@relay 1\n  %%@view shop "Shop"\n```\n'
    const target = scope(compileDocument(outside(inner)).value, 0, 'shop.desk')
    assert.equal(target.body.trimEnd(), inner.trimEnd())
    const next = target.body.replace(/packing|weight|total/, 'changed')
    const expected = outside(inner.replace(/packing|weight|total/, 'changed'))
    assert.equal(proposal(compiler, next, target).value.source, expected)
  })
}

for (const lines of [
  ['pie', '  "Dogs" : 5'],
  ['xychart', '  bar [1, 2]'],
  ['mindmap', '  Shop', '    Orders'],
  ['timeline', '  2027 : Opened'],
  ['gitGraph', '  commit'],
])
  test('a pasted ' + lines[0] + ' copies with Relay’s line at its end', async () => {
    const { value: compiler } = await loadCompiler()
    const draft = proposal(compiler, lines.join('\n')).value
    const document = compileDocument(draft.source, { mode: 'plain' }).value
    const [root] = document.roots
    assert.equal(
      copyText(compiler, { document }, { root, view: root.views[0] }, false),
      ['```mermaid', ...lines, '%%@relay 1', '```'].join('\n'),
    )
  })

test('a color edit keeps the step of every diagram, not just the last one used', async (t) => {
  const { page, put, wait, get } = await app(t)
  const fence = (name) =>
    ['```mermaid', 'flowchart LR', 'a --> b', '%%@relay 1', `%%@view ${name} "${name}"`, '%%@step one "First"', '%%@send a -> b', '%%@step two "Second"', '%%@send b -> a', '```', ''].join('\n')
  await put(fence('left') + '\nSome prose.\n\n' + fence('right'))
  const blocks = get('article').locator('[data-relay-block]')
  await blocks.nth(0).getByRole('button', { name: 'Next step' }).click()
  await blocks.nth(1).getByRole('button', { name: 'Next step' }).click()
  await blocks.nth(1).getByRole('button', { name: 'Previous step' }).click()
  const steps = () => blocks.evaluateAll((all) => all.map((block) => /Step \d of \d/.exec(block.innerText)?.[0]))
  const before = await steps()
  assert.equal(before[0], 'Step 2 of 2')
  await page.getByRole('button', { name: 'Colors', exact: true }).click()
  await page.getByRole('textbox', { name: 'Background', exact: true }).fill('#eef0ff')
  await wait()
  assert.equal(await blocks.first().locator('svg[data-layout]:visible [data-fill=paper]').first().getAttribute('fill'), '#eef0ff')
  assert.deepEqual(await steps(), before)
})

test('a color edit keeps the open step and puts the same background in the SVG', async (t) => {
  const { page, get, wait } = await app(t)
  const press = (name) => page.getByRole('button', { name, exact: true }).first().click()
  await press('Explore Payments')
  await press('Explore Retries')
  await press('Attempt')
  await press('Colors')
  const paper = page.getByRole('textbox', { name: 'Background', exact: true })
  await paper.fill('papayawhip')
  await wait()
  assert.match(await get('still').innerText(), /shop.payments.retry · attempt · light/)
  const background = get('article').locator('svg[data-layout]:visible [data-fill=paper]').first()
  assert.equal(await background.getAttribute('fill'), '#ffefd5')
  await paper.fill('#fe')
  assert.equal(await paper.getAttribute('aria-invalid'), 'true')
  assert.equal(await background.getAttribute('fill'), '#ffefd5')
  const [file] = await Promise.all([page.waitForEvent('download'), get('svg').click()])
  assert.match(await readFile(await file.path(), 'utf8'), /fill="#ffefd5" data-fill="paper"/)
})

test('phone colors warn beside the field and copy only chosen options across modes', async (t) => {
  const { page, wait, get } = await app(t, 390)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('Colors').press('Enter')
  const text = page.getByRole('textbox', { name: 'Text', exact: true })
  await text.fill('#fafafa')
  await wait()
  const warning = await text.getAttribute('aria-describedby')
  assert.match(await page.locator('#' + warning).innerText(), /contrast/i)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await button('Dark').press('Space')
  await page.getByLabel('Pick Background', { exact: true }).fill('#201932')
  await wait()
  await button('Copy as options').click()
  await get('notice').waitFor()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.match(copied, /^colors: /)
  const colors = JSON.parse(copied.slice('colors: '.length))
  assert.deepEqual(colors, { light: { ink: '#fafafa' }, dark: { paper: '#201932' } })
  const published = await prepareDocument(examples.checkout, { colors, plain: true })
  assert.ok(published.ok)
  assert.equal(published.value.roots[0].views[0].scene.palette.dark.paper, '#201932')
  await button('Preview').click()
  assert.match(await get('still').innerText(), / · dark · /)
})

test('saved colors survive reload, reset to Relay and can be restored', async (t) => {
  const { page, get, wait } = await app(t)
  const press = (name) => page.getByRole('button', { name, exact: true }).click()
  await press('Colors')
  const paper = page.getByRole('textbox', { name: 'Background', exact: true })
  const original = await paper.inputValue()
  await paper.fill('#eef0ff')
  await page.reload()
  await wait()
  await press('Colors')
  assert.equal(await paper.inputValue(), '#eef0ff')
  const background = get('article').locator('svg[data-layout]:visible [data-fill=paper]').first()
  assert.equal(await background.getAttribute('fill'), '#eef0ff')
  await press('Relay’s colors')
  await wait()
  assert.equal(await paper.inputValue(), original)
  assert.equal(await background.getAttribute('fill'), original)
  await press('Undo')
  await wait()
  assert.equal(await background.getAttribute('fill'), '#eef0ff')
})

test('the export and explanation spell a quoted view name as written', async (t) => {
  const { get, put, copied } = await app(t)
  await put('flowchart LR\na --> b\n%%@relay 1\n%%@view "shop.v2" "Shop"')
  assert.match(await get('still').innerText(), /^"shop\.v2" · /)
  assert.match(await copied('explain'), /^"shop\.v2"\n/)
})

test('a view inside a part shares its parent’s fence when a link counts diagrams', async (t) => {
  const { page, put, get, copied } = await app(t)
  await put([
    '```mermaid', 'architecture-beta', '  service db(database)[Database]', '```',
    '```mermaid', 'flowchart LR', '  cart --> pay', '  mermaid pay["Payments"] {',
    '    flowchart LR', '    a --> b', '  }', '  %%@relay 1', '  %%@view shop "Shop"', '```',
  ].join('\n'))
  await page.getByRole('button', { name: 'Explore Payments' }).click()
  const address = await copied('link')
  assert.deepEqual(destinationOf(new URL(address).hash), { fence: 1, view: 'shop.pay' })
  assert.equal(await get('notice').innerText(),
    'Link copied. It opens on Payments. It holds 1 of 2 diagrams. Left out: architecture-beta on line 1.')
})

test('Download Markdown saves an unfinished bare graph without adding a fence', async (t) => {
  const { page, get, put } = await app(t)
  const unfinished = 'flowchart LR\na --> b[(c)\n%%@relay 1'
  await put(unfinished, 'error')
  assert.ok(await get('save').isEnabled())
  const [file] = await Promise.all([page.waitForEvent('download'), get('save').click()])
  assert.equal(await readFile(await file.path(), 'utf8'), unfinished)
  await put('', 'error')
  assert.ok(await get('save').isDisabled())
})

test('a plan task takes both Copy link and Download SVG to the diagram it changes', async (t) => {
  const { page, get, put, copied } = await app(t)
  await put(await readFile(new URL('fixtures/complex-systems/rollout.md', import.meta.url), 'utf8'))
  await get('article').locator('figure[data-type=gantt] a[data-task=keys]:visible').first().click()
  const address = await copied('link')
  assert.deepEqual(destinationOf(new URL(address).hash), { fence: 3, view: 'commerce.db' })
  const [file] = await Promise.all([page.waitForEvent('download'), get('svg').click()])
  assert.match(file.suggestedFilename(), /^commerce\.db-poster-/)
})

test('the notice counts an undrawn fence that the link still holds', async (t) => {
  const { get, put, copied } = await app(t)
  const kept = '```mermaid\nflowchart LR\na[<img src=x>] --> b\n```\n'
  const shown = '```mermaid\nflowchart LR\na --> b\n```\n'
  await put(kept + shown + '```mermaid\nC4Context\n```\n')
  const hash = new URL(await copied('link')).hash
  assert.equal((await decodeLink(hash)).value, kept + '\n' + shown)
  assert.equal(destinationOf(hash).fence, 2)
  assert.equal(await get('notice').innerText(),
    'Link copied. It holds 2 of 3 diagrams. Left out: C4Context on line 9.')
})
