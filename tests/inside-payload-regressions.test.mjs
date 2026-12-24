/** Smaller ways a page can disagree about what a view opens, and opening a group from its name. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { decodeIndex, encodeIndex, validateScene } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderFigure } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene as nested } from './nested-fixtures.mjs'
import { scene as sequence } from './sequence-fixtures.mjs'

function changed(original, change) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}

function refused(result) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
  assert.equal(result.diagnostics[0].cause, undefined)
}

const still = changed(nested, (s) => {
  Object.assign(s, { story: null, focus: [], transcript: [], path: 'shop.system' })
  for (const layout of Object.values(s.layouts)) delete layout.routes[0].messages
})
const opened = changed(sequence, (s) => (s.path = 'shop.payments'))
const boxed = changed(sequence, (s) => {
  s.nodes[0].group = 'front'
  s.nodes[2].group = 'back'
  s.groups = [
    { id: 'front', label: 'Storefront', nodes: ['checkout'], inside: null },
    { id: 'back', label: 'Bank', nodes: ['bank'], inside: null },
  ]
  for (const layout of Object.values(s.layouts))
    layout.groups = [
      { id: 'front', x: 2, y: 1, w: 105, h: 300, headingX: 4, headingY: 12, headingWidth: 90 },
      { id: 'back', x: 222, y: 1, w: 105, h: 300, headingX: 224, headingY: 12, headingWidth: 90 },
    ]
})

for (const [name, original, change] of [
  ['self in a flowchart', still, (s) => (s.nodes[0].self = true)],
  ['self in a sequence that nothing opens', opened, (s) => Object.assign(s, { path: 'shop' }).nodes[1].self = true],
  ['a direction on a box of a sequence', boxed, (s) => (s.groups[0].direction = 'TB')],
  ['a message that ends on a box', boxed, (s) => (s.edges[3].to = 'front')],
  ['a group whose only group is empty', still, (s) => {
    const [outer, inner] = s.groups
    for (const node of s.nodes) node.group = null
    outer.nodes = inner.nodes = []
  }],
])
  test('a scene refuses ' + name, () => {
    value(validateScene(original))
    refused(validateScene(changed(original, change)))
  })

test('only a part can hold a resource, even when a link to its group is there', () => {
  const held = changed(nested, (s) => (s.nodes[0].owners = ['backend']))
  const { diagnostics } = validateScene(held)
  assert.deepEqual(diagnostics.map((d) => d.location), ['$.nodes[0]'])
})

const part = (id, inside = null, more = {}) => ({ id, inside, outside: false, ...more })
const link = (from, to) => ({ id: from + '>' + to, from, to })

test('a borrowed part names its original and not the copy in the sequence it opens', () => {
  const views = [
    { path: 'store', title: 'Store', nodes: [part('payments', { type: 'sequence', count: 1 }), part('desk', { type: 'flowchart', count: 1 })], edges: [] },
    {
      path: 'store.payments', title: 'Payments', type: 'sequence',
      nodes: [part('payments', null, { self: true }), part('bank')], edges: [link('payments', 'bank')],
    },
    { path: 'store.desk', title: 'Desk', nodes: [part('agent'), part('payments', null, { outside: true, same: 'store.payments' })], edges: [] },
  ]
  const index = {
    version: 1, scope: 'store',
    views: views.map((view, i) => ({ figureId: 'store-v' + i, groups: [], ...view })),
  }
  assert.deepEqual(value(decodeIndex(value(encodeIndex(index)))), index)
  refused(encodeIndex(changed(index, (i) => (i.views[2].nodes[1].same = 'store.payments.payments'))))
})

const ledger = changed(still, (s) => {
  Object.assign(s, { title: 'Inside', groups: [], edges: [] })
  s.nodes = [{ ...s.nodes[0], id: 'ledger', label: 'Ledger' }]
  for (const layout of Object.values(s.layouts)) {
    Object.assign(layout, { groups: [], routes: [] })
    layout.boxes = [{ ...layout.boxes[0], id: 'ledger', lines: ['Ledger'] }]
  }
})

/** A page with the figures of a view and of the ledger it opens, before the explorer starts. */
async function openPage(t, root, group) {
  const views = [
    changed(root, (s) => Object.assign(s, { path: 'store', title: 'Store' })),
    changed(ledger, (s) => (s.path = 'store.' + group)),
  ]
  const index = {
    version: 1,
    scope: 'store',
    views: views.map(({ type, path, title, nodes, groups, edges }, i) => ({
      figureId: 'store-v' + i, ...(type && { type }), path, title,
      nodes: nodes.map(({ id, inside, outside }) => ({ id, inside, outside })),
      groups: groups.map(({ id, nodes, parent, inside }) => ({ id, nodes, ...(parent && { parent }), inside })),
      edges: edges.map(({ id, from, to }) => ({ id, from, to })),
    })),
  }
  const figures = views.map((view, i) => value(renderFigure(view, { instanceId: 'store-v' + i }))).join('')
  const data = '<script type="application/json" data-relay-index>' + value(encodeIndex(index)) + '</script>'
  return openHtml(t, '<section data-relay-root="store">' + figures + data + '</section>')
}

/** A published run in a browser, before the explorer starts. */
async function openHtml(t, html) {
  const css = ['figure', 'interactive']
    .map((id) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + id + '.css')), 'utf8'))
    .join('\n')
  const bundle = await build({
    entryPoints: ['@steamfield/relay/explorer'], bundle: true, write: false, format: 'iife', globalName: 'relay',
  })
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.setContent('<style>' + css + '</style>' + html)
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const start = () => page.evaluate(() => {
    const result = relay.mountExplorer(document.querySelector('[data-relay-root]'))
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
    window.explorer = result.value
  })
  return { page, start, current: () => page.evaluate(() => explorer.current()) }
}

const openBox = changed(boxed, (s) => (s.groups[0].inside = { type: 'flowchart', count: 1 }))

test('a box named in the legend opens from the first line of its entry', async (t) => {
  const { page, start, current } = await openPage(t, openBox, 'front')
  await page.evaluate(() => {
    for (const box of document.querySelectorAll('[data-group="front"]')) {
      const [first, second] = ['Storefront · 1', 'inside'].map((words, i) => {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'text')
        line.setAttribute('x', '10')
        line.setAttribute('y', String(200 + 16 * i))
        line.textContent = words
        return line
      })
      box.replaceChildren(first, second)
      box.parentElement.append(box)
    }
  })
  await start()
  const button = page.getByRole('button', { name: 'Explore Inside' })
  const line = await page.getByText('Storefront · 1', { exact: true }).filter({ visible: true }).boundingBox()
  const target = await button.boundingBox()
  assert.ok(Math.abs(target.x - line.x) < 1 && Math.abs(target.width - line.width) < 1)
  assert.ok(Math.abs(target.y + target.height / 2 - line.y - line.height / 2) < 1)
  await button.click()
  assert.equal(await current(), 'store.front')
  await page.getByRole('button', { name: 'Back to Store' }).click()
  assert.ok(await button.evaluate((el) => el === document.activeElement))
})

test('a box without a name leaves the rest of its run usable', async (t) => {
  const unnamed = changed(boxed, (s) => {
    s.groups[0].label = ''
    for (const { groups } of Object.values(s.layouts)) groups[0].headingWidth = 0
    s.nodes[1].inside = { type: 'flowchart', count: 1 }
    s.layouts.wide.boxes[1].h = 76
    s.layouts.wide.sequence.lines[1].top = 90
  })
  const { page, start, current } = await openPage(t, unnamed, 'payments')
  // Small names don't have room for these words in this fixture.
  await page.evaluate(() => {
    const small = document.querySelector('[data-layout="compact"] [data-node="payments"]')
    if (!small.textContent.includes('1 inside')) small.querySelector('text').textContent = 'Payments 1 inside'
  })
  await start()
  await page.getByRole('button', { name: 'Explore Inside' }).click()
  assert.equal(await current(), 'store.payments')
})

test('on a phone, a send to a group that opens offers to explore it', async (t) => {
  const root = changed(nested, (s) => (s.groups[0].inside = { type: 'flowchart', count: 1 }))
  const { page, start, current } = await openPage(t, root, 'backend')
  await page.setViewportSize({ width: 390, height: 844 })
  await start()
  await page.getByRole('button', { name: 'Explore Backend' }).click()
  assert.equal(await current(), 'store.backend')
})

const long = 'Customer Authentication and Account Management'
const people = ['app', 'login', 'accounts', 'mail', 'audit', 'bank']
const scrolling = `\`\`\`mermaid
sequenceDiagram
%%@relay 1
%%@view shop "Shop"
box ${long}
participant login
end
${people.slice(1).map((id, i) => people[i] + '->>' + id + ': Go').join('\n')}
\`\`\`

\`\`\`mermaid
flowchart LR
form --> check
%%@relay 1
%%@view shop."${long}"
\`\`\`
`

test('a box named in the pinned legend of a phone opens, and its button follows a scroll', async (t) => {
  const { html } = value(await prepareDocument(scrolling)).roots[0]
  const { page, start, current } = await openHtml(t, html)
  await page.setViewportSize({ width: 390, height: 844 })
  await start()
  const button = page.locator('.relay-enter:visible')
  const line = page.locator('[data-layout="compact"] [data-group] text').first()
  const gap = async () => Math.abs((await button.boundingBox()).x - (await line.boundingBox()).x)
  assert.ok((await gap()) < 1)
  await page.evaluate(() => (document.querySelector('.relay-map').scrollLeft = 200))
  await page.waitForFunction(() => {
    const words = document.querySelector('[data-layout="compact"] [data-group] text').getBoundingClientRect()
    return Math.abs(document.querySelector('.relay-enter:not([hidden])').getBoundingClientRect().x - words.x) < 1
  })
  await button.click()
  assert.equal(await current(), 'shop.' + encodeURIComponent(long))
})

const cloud = `\`\`\`mermaid
flowchart LR
app[App] --> door[Front door] --> shop
subgraph cloud[Our cloud]
subgraph cluster[Shop cluster]
shop[Shop] --> orders[(Orders)]
end
end
orders --> mail[Mail] & bank[Bank] & ledger[Ledger] & audit[Audit]
%%@relay 1
%%@view system "System"
%%@step save "The shop saves the order"
%%@send shop -> orders "Order"
\`\`\`

\`\`\`mermaid
flowchart LR
form --> check
%%@relay 1
%%@view system.shop
\`\`\`
`

test('on a phone, a step keeps the names of every group around its parts', async (t) => {
  const { html } = value(await prepareDocument(cloud)).roots[0]
  const { page, start } = await openHtml(t, html)
  await page.setViewportSize({ width: 390, height: 844 })
  await start()
  await page.getByRole('button', { name: 'Show full map' }).waitFor()
  const cut = await page.evaluate(() => {
    const svg = [...document.querySelectorAll('.relay-stage .relay-map > svg')].find((el) => el.getClientRects().length)
    const { top, bottom } = svg.getBoundingClientRect()
    const shown = (id) => {
      const box = svg.querySelector(id).getBoundingClientRect()
      return box.top >= top && box.bottom <= bottom
    }
    return ['[data-group="cloud"] text', '[data-group="cluster"] text', '[data-node="app"]'].map(shown)
  })
  assert.deepEqual(cut, [true, true, false])
})

const upward = `\`\`\`mermaid
flowchart BT
subgraph first[First]
a --> b --> c
end
subgraph second[Second]
d --> e --> f
end
first --> second --> mail[Mail] & bank[Bank] & audit[Audit]
%%@relay 1
%%@view shop "Shop"
%%@step go "First asks second"
%%@send first -> second "Ask"
\`\`\`

\`\`\`mermaid
flowchart LR
form --> check
%%@relay 1
%%@view shop.first
\`\`\`
`

test('on a phone, a group at the lower end of a send keeps its whole name and can be explored', async (t) => {
  const { html } = value(await prepareDocument(upward)).roots[0]
  const { page, start, current } = await openHtml(t, html)
  await page.setViewportSize({ width: 360, height: 844 })
  await start()
  const clipped = await page.evaluate(() => {
    const svg = [...document.querySelectorAll('.relay-stage .relay-map > svg')].find((el) => el.getClientRects().length)
    const name = svg.querySelector('[data-group="first"] text').getBoundingClientRect()
    return name.bottom > svg.getBoundingClientRect().bottom
  })
  assert.equal(clipped, false)
  await page.getByRole('button', { name: 'Explore First', exact: true }).click()
  assert.equal(await current(), 'shop.first')
})

test('an index that leaves out which participant is the opened part is refused', async () => {
  const source = `\`\`\`mermaid
flowchart LR
p[Pay] --> b
%%@relay 1
%%@view cart "Cart"
\`\`\`

\`\`\`mermaid
sequenceDiagram
%%@relay 1
%%@view cart.p
p->>b: Hello
\`\`\`
`
  const { html } = value(await prepareDocument(source)).roots[0]
  const index = JSON.parse(/data-relay-index>(.*?)<\/script>/s.exec(html)[1])
  value(encodeIndex(index))
  refused(encodeIndex(changed(index, ({ views }) => delete views[1].nodes.find(({ id }) => id === 'p').self)))
})

const opens = changed(still, (s) => (s.groups[0].inside = { type: 'flowchart', count: 1 }))
for (const [name, tamper] of [
  ['a second element claims a group', () => {
    const copy = document.createElementNS('http://www.w3.org/2000/svg', 'a')
    copy.setAttribute('data-group', 'backend')
    document.querySelector('[data-group="backend"]').before(copy)
  }],
  ['the group that opens has no text to press', () => {
    for (const text of document.querySelectorAll('[data-group="backend"] text')) {
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title')
      title.textContent = text.textContent
      text.replaceWith(title)
    }
  }],
])
  test('the explorer refuses a page where ' + name, async (t) => {
    const { page, start } = await openPage(t, opens, 'backend')
    await page.evaluate(tamper)
    await assert.rejects(start(), /E_PAYLOAD/)
  })

for (const attribute of ['node', 'route', 'terminal'])
  test(`the player refuses a page with two ${attribute}s swapped`, async (t) => {
    const { page, start } = await openPage(t, changed(nested, (s) => (s.groups[0].inside = { type: 'flowchart', count: 1 })), 'backend')
    await page.evaluate((name) => {
      const [a, b] = document.querySelectorAll(`[data-layout="wide"] [data-${name}]`)
      const held = a.getAttribute('data-' + name)
      a.setAttribute('data-' + name, b.getAttribute('data-' + name))
      b.setAttribute('data-' + name, held)
    }, attribute)
    await assert.rejects(start(), /E_PAYLOAD/)
  })
