/** Every type of diagram inside every other, from the source to the page a reader opens. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeIndex } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { types } from './diagram-types.mjs'
import { value } from './fixtures.mjs'

/** A diagram with its settings written under the Relay line, wherever the type puts that. */
const withSettings = (source, ...settings) =>
  source.replace('%%@relay 1\n', ['%%@relay 1', ...settings, ''].join('\n'))
const fence = (source, ...settings) => '```mermaid\n' + withSettings(source, ...settings) + '```\n'

const pairs = types.filter(({ outside }) => outside).flatMap((outer) =>
  types.flatMap((inner) => {
    const { source, ...ids } = outer.outside
    const borrows = outer.lends !== false && inner.borrows !== false
    const pair = { ...ids, outer, inner, borrows, words: borrows ? inner.words : inner.alone }
    const title = `a ${inner.type} inside a ${outer.type}`
    const root = '%%@view shop "Shop"'
    const shares = inner.shares.includes(outer.type)
    const same = borrows ? ['%%@same shelf shop.' + ids.elsewhere] : []
    if (borrows && !shares) same.push(`%%@same ${ids.neighbor} shop.${ids.neighbor}`)
    // The opened part has no place in a diagram that doesn't share its parts.
    const body = inner.inside(shares ? ids : { ...ids, opens: 'clerk' })
    const markdown = [fence(source, root), fence(body, '%%@view shop.' + ids.opens, ...same)].join('\n')
    const cases = [{ ...pair, title: title + ' in separate fences', markdown }]
    if (ids.named) {
      const embed = `mermaid ${ids.opens}["${ids.name}"] {\n${withSettings(body, ...same)}}\n`
      // The host gets its own settings first, because the body has a Relay line too.
      const host = withSettings(source, root)
        .replace(ids.named, ids.opens)
        .replace('%%@relay', embed + '%%@relay')
      cases.push({ ...pair, title: title + ' in one fence', markdown: fence(host) })
    }
    return cases
  }),
)

const publish = async (markdown) => {
  const { roots, diagnostics } = value(await prepareDocument(markdown, { strict: true }))
  assert.deepEqual(diagnostics, [])
  assert.equal(roots.length, 1)
  return roots[0]
}
const indexOf = ({ html }) => value(decodeIndex(/data-relay-index>([^<]+)/.exec(html)[1]))
/** A flowchart leaves its type out. */
const typeOf = ({ type = 'flowchart' }) => type

let browser, code
before(async () => {
  browser = await chromium.launch()
  const bundle = await build({
    entryPoints: ['dist/explorer/index.js'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'relay',
  })
  code = bundle.outputFiles[0].text
})
after(() => browser?.close())

async function openPage(t, html) {
  const css = ['figure', 'interactive']
    .map((id) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + id + '.css')), 'utf8'))
    .join('\n')
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.setContent('<style>' + css + '</style>' + html)
  await page.addScriptTag({ content: code })
  /** Starts the explorer over, at an address when there is one. */
  const mount = (options) =>
    page.evaluate((options) => {
      window.explorer?.destroy()
      const mounted = relay.mountExplorer(document.querySelector('section'), options)
      if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
      window.explorer = mounted.value
    }, options)
  await mount({})
  return {
    page,
    errors,
    mount,
    press: (name) => page.getByRole('button', { name, exact: true }).locator('visible=true').first().click(),
    /** The address of the open view, and the titles of the figures in sight, without the steps in their transcripts. */
    place: async () => [
      await page.evaluate(() => explorer.current()),
      ...(await page.locator('figure:visible figcaption > strong').allTextContents()),
    ],
    focused: () => page.evaluate(() => document.activeElement.getAttribute('aria-label')),
  }
}

for (const { title, markdown, outer, inner, opens, name, neighbor, elsewhere, borrows, words } of pairs) {
  test(title + ' is published with what it is and how much it holds', async () => {
    const root = await publish(markdown)
    const { views } = indexOf(root)
    assert.deepEqual(
      views.map((view) => [view.path, view.title, typeOf(view)]),
      [
        ['shop', 'Shop', outer.type],
        ['shop.' + opens, name, inner.type],
      ],
    )
    const openers = views[0].nodes.filter(({ inside }) => inside)
    assert.deepEqual(
      openers.map(({ id, inside }) => [id, inside.type, inside.count]),
      [[opens, inner.type, inner.count ?? parseInt(words)]],
    )
    if (inner.parts) assert.deepEqual(views[1].nodes.map(({ id }) => id), inner.parts)
    else assert.equal(views[1].nodes.find(({ id }) => id === neighbor).outside, borrows)
  })

  test(title + ' opens by a click, by its address, and goes back to the part', async (t) => {
    const { page, errors, mount, press, place, focused } = await openPage(t, (await publish(markdown)).html)
    const opener = page.locator(`[data-node="${opens}"]:visible`)
    assert.ok((await opener.textContent()).includes(words), await opener.textContent())
    for (const width of inner.visible ? [1120, 360] : [1120]) {
      if (width !== page.viewportSize().width) await page.setViewportSize({ width, height: 800 })
      await press('Explore ' + name)
      assert.deepEqual(await place(), ['shop.' + opens, name])
      if (inner.visible)
        await page.locator('svg:visible').getByText(inner.visible, { exact: true }).first().waitFor()
      await press('Back to Shop')
      assert.deepEqual([await place(), await focused()], [['shop', 'Shop'], 'Explore ' + name])
    }
    await mount({ path: 'shop.' + opens })
    assert.deepEqual(await place(), ['shop.' + opens, name])
    await press('Back to Shop')
    assert.deepEqual(await place(), ['shop', 'Shop'])
    assert.deepEqual(errors, [])
  })

  test(title + ' follows a new name for the opened part in both diagrams', async () => {
    const { markdown: renamed } = value(
      renamePart(value(compileDocument(markdown)), { root: 0, view: 'shop', id: opens }, 'counter'),
    )
    assert.equal(renamed, markdown.replace(new RegExp(`\\b${opens}\\b`, 'g'), 'counter'))
    assert.equal(indexOf(await publish(renamed)).views[1].path, 'shop.counter')
  })

  if (!borrows) continue
  test(title + ' can borrow a part, which keeps the path of its original', async () => {
    const { nodes } = indexOf(await publish(markdown)).views[1]
    const { outside, same } = nodes.find(({ id }) => id === 'shelf')
    assert.deepEqual([outside, same], [true, 'shop.' + elsewhere])
  })
}

const chain = [
  fence(
    'flowchart LR\ncheckout[Checkout] --> payments[Payments] --> bank[Card provider]\n%%@relay 1\n',
    '%%@view shop "Shop"',
  ),
  fence(
    `sequenceDiagram
%%@relay 1
participant fraud as Fraud check
checkout->>payments: Pay for order
payments->>fraud: Is this card safe?
fraud-->>payments: Yes
payments->>bank: Charge $42
`,
    '%%@view shop.payments',
  ),
  fence(
    'flowchart LR\npayments --> rules[Rules] --> score[Score]\n%%@relay 1\n',
    '%%@view shop.payments.fraud',
  ),
].join('\n')

test('a flowchart in a sequence in a flowchart opens one level at a time and by its address', async (t) => {
  const root = await publish(chain)
  assert.deepEqual(
    indexOf(root).views.map((view) => [
      view.path,
      typeOf(view),
      view.nodes.filter(({ inside }) => inside).map(({ id, inside }) => [id, inside.type, inside.count]),
    ]),
    [
      ['shop', 'flowchart', [['payments', 'sequence', 4]]],
      ['shop.payments', 'sequence', [['fraud', 'flowchart', 2]]],
      ['shop.payments.fraud', 'flowchart', []],
    ],
  )
  const { errors, mount, press, place, focused } = await openPage(t, root.html)
  await press('Explore Payments')
  await press('Explore Fraud check')
  assert.deepEqual(await place(), ['shop.payments.fraud', 'Fraud check'])
  await press('Back to Payments')
  assert.deepEqual([await place(), await focused()], [['shop.payments', 'Payments'], 'Explore Fraud check'])
  await press('Back to Shop')
  assert.deepEqual([await place(), await focused()], [['shop', 'Shop'], 'Explore Payments'])
  await mount({ path: 'shop.payments.fraud' })
  assert.deepEqual(await place(), ['shop.payments.fraud', 'Fraud check'])
  await press('Back to Payments')
  assert.deepEqual(await place(), ['shop.payments', 'Payments'])
  assert.deepEqual(errors, [])
})

test('a box in a sequence opens and says how much is in it, as a group does', async (t) => {
  const outer = 'sequenceDiagram\n%%@relay 1\nbox Backend\nparticipant api\nend\nweb->>api: Order\n'
  const inner = 'flowchart LR\nqueue --> worker\n%%@relay 1\n'
  const markdown = [fence(outer, '%%@view shop "Shop"'), fence(inner, '%%@view shop.Backend')].join('\n')
  const root = await publish(markdown)
  const { page, errors, press, place, focused } = await openPage(t, root.html)
  assert.ok((await page.locator('[data-group="Backend"]:visible').textContent()).includes('2 inside'))
  await press('Explore Backend')
  assert.deepEqual(await place(), ['shop.Backend', 'Backend'])
  await press('Back to Shop')
  assert.deepEqual([await place(), await focused()], [['shop', 'Shop'], 'Explore Backend'])
  assert.deepEqual(errors, [])
})
