/** Links between the figures of a published document, before any script runs. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import stringify from 'rehype-stringify'
import { prepareDocument, remarkRelay } from 'relay-diagrams/publish'
import { bodies, value } from './fixtures.mjs'

const fence = (...lines) => ['~~~mermaid', ...lines, '~~~', ''].join('\n')
const flow = (view, graph, ...extra) => fence('flowchart LR', graph, '%%@relay 1', '%%@view ' + view, ...extra)
const plan = (target, path = 'plan') => fence(
  'gantt', '%%@relay 1', '%%@view ' + path,
  ...(target ? ['%%@changes provider ' + target] : []),
  'Move cards :provider, 2027-01-04, 5d',
)
const shop = flow('shop "Online shop"', 'launch[Launch] --> orders[Orders] --> payments[Payments] --> bank[Bank]')
const inside = flow('shop.payments', 'charge[Charge] --> retries[Retries]')
const mail = flow('mail "Mail"', 'queue --> inbox[Inbox]')
const move = plan('shop.payments')
const publish = async (source, options) => value(await prepareDocument(source, options))
const findings = ({ diagnostics }) => diagnostics.map(({ code, path }) => [code, path])

// Count each destination of a plan's tasks once across the drawings and the text version. A system that says what
// is planned for it has links the other way, and they don't count.
function links(html) {
  const plans = html.replace(/<div class="relay-planned">.*?<\/div>|<ul class="relay-planned-rest">.*?<\/ul>/gs, '')
  const tags = [...plans.matchAll(/<a\b[^>]*\bdata-task="([^"]+)"[^>]*>/g)]
  return new Set(tags.map(([tag, task]) => [
    task, /data-relay-to="([^"]+)"/.exec(tag)[1], /href="#([^"]+)"/.exec(tag)[1],
  ].join(' ')))
}

test('both tasks reach the shop when it comes first, across prose and another diagram', async () => {
  const [chart, store, payments] = bodies('Examples/plan')
  const source = fence(store) + fence(payments) + '\n## Delivery\n\n' +
    flow('mail "Mail"', 'queue --> inbox') + '\nNext month.\n\n' + fence(chart)
  const { roots } = await publish(source, { strict: true, instanceId: 'guide' })
  const [target, other, schedule] = roots
  const id = target.views[0].id
  assert.match(id, /^guide-/)
  assert.deepEqual(links(schedule.html), new Set(['retries shop ' + id, 'provider shop ' + id]))
  assert.equal(Object.hasOwn(other, 'ties'), false)
})

test('each task reaches its own view even when the commands are in reverse task order', async () => {
  const chart = fence(
    'gantt', '%%@relay 1', '%%@view plan',
    '%%@changes provider shop.payments.retries shop.orders',
    '%%@changes retry shop.payments.retries',
    'Try again :retry, 2027-01-04, 5d', 'Move cards :provider, after retry, 2d',
  )
  const { roots: [schedule, store] } = await publish(chart + shop + inside, { strict: true })
  assert.deepEqual(links(schedule.html), new Set([
    'retry shop.payments ' + store.views[1].id,
    'provider shop ' + store.views[0].id,
  ]))
  const items = JSON.parse(schedule.ties).flat(Infinity)
  assert.deepEqual(items.filter((item) => item !== 'plan'), [
    'retry', 'shop.payments', true, 'Changes Retries in Payments',
    'provider', 'shop', true, 'Changes Retries, inside Payments, and Orders',
  ])
})

test('a plan inside Launch links within its own section and the root warns about fit just once', async () => {
  const result = await publish(shop + plan('shop.payments', 'shop.launch'), { width: 480 })
  assert.deepEqual(findings(result), [['W_FOLD', 'shop']])
  const [root] = result.roots
  assert.deepEqual(root.views.map(({ scene }) => scene.path), ['shop', 'shop.launch'])
  assert.deepEqual(links(root.html), new Set(['provider shop ' + root.views[0].id]))
})

test('two plans in one root keep their ties in view order even when both tasks are called provider', async () => {
  const source = shop + plan('mail.inbox', 'shop.orders') + plan('shop.payments', 'shop.launch') + mail
  const { roots: [store, post] } = await publish(source, { strict: true })
  const figures = store.html.match(/<figure\b[\s\S]*?<\/figure>/g)
  assert.deepEqual(links(figures[1]), new Set(['provider mail ' + post.views[0].id]))
  assert.deepEqual(links(figures[2]), new Set(['provider shop ' + store.views[0].id]))
  const words = JSON.parse(store.ties).flat(Infinity).filter((item) => /^Changes /.test(item))
  assert.deepEqual(words, ['Changes Inbox', 'Changes Payments'])
})

test('plans with the same path and task ID keep separate destinations', async () => {
  const { roots } = await publish(move + mail + plan('mail.inbox') + shop + plan(), { strict: true })
  const [first, post, second, store, third] = roots
  assert.deepEqual(links(first.html), new Set(['provider shop ' + store.views[0].id]))
  assert.deepEqual(links(second.html), new Set(['provider mail ' + post.views[0].id]))
  assert.deepEqual(links(third.html), new Set())
  assert.equal(Object.hasOwn(third, 'ties'), false)
})

test('a named diagram wins over an unnamed figure whose default path is diagram', async () => {
  const plain = fence('flowchart LR', 'payments --> bank', '%%@relay 1')
  const named = flow('diagram "Store"', 'payments --> bank')
  const { roots } = await publish(plain + plan('diagram.payments') + named + plain, { strict: true })
  assert.deepEqual(links(roots[1].html), new Set(['provider diagram ' + roots[2].views[0].id]))
})

test('ties change with the words on a task and survive new figure IDs and invisible edits', async () => {
  const ties = async (source, instanceId) => {
    const { roots } = await publish(source, { strict: true, instanceId })
    return roots[0].ties
  }
  const original = await ties(move + shop)
  assert.ok(JSON.parse(original).flat(Infinity).includes('Changes Payments'))
  assert.equal(await ties(move + shop, 'second'), original)
  assert.equal(await ties(move.replace('gantt', 'gantt\n%% editor note') + shop), original)
  const renamed = await ties(move + shop.replace('[Payments]', '[Charges]'))
  assert.ok(JSON.parse(renamed).flat(Infinity).includes('Changes Charges'))
  assert.notEqual(renamed, original)
})

test('a failed layout warns once per affected task, including a child hidden by the failure', async () => {
  // These labels leave no room for the links in a playing diagram.
  const crowd = Array.from({ length: 9 }, (_, i) =>
    Array.from({ length: i }, (_, j) => `p${j} -->|${'W'.repeat(40)}| p${i}`),
  ).flat()
  const broken = flow('shop "Shop"', crowd.join('\n'), '%%@step count "Count"')
  const chart = fence(
    'gantt', '%%@relay 1', '%%@view plan',
    '%%@changes provider shop.p1 shop.p2', '%%@changes retry shop.p0.retries',
    '%%@changes notify mail.inbox',
    'Try again :retry, 2027-01-04, 5d', 'Move cards :provider, after retry, 2d',
    'Send news :notify, after provider, 1d',
  )
  const source = chart + broken + flow('shop.p0', 'retries[Retries] --> cards') + mail
  const result = await publish(source)
  assert.deepEqual(findings(result), [['W_LINK', 'plan'], ['W_LINK', 'plan'], ['E_LAYOUT', 'shop']])
  assert.deepEqual(result.diagnostics.slice(0, 2).map(({ severity, stage, range }) =>
    [severity, stage, range.line, source.slice(range.start, range.end)]), [
    ['warning', 'render', 5, 'shop.p1'],
    ['warning', 'render', 6, 'shop.p0.retries'],
  ])
  assert.deepEqual(result.roots.map((root) => root.path), ['plan', 'mail'])
  const [schedule, post] = result.roots
  assert.deepEqual(links(schedule.html), new Set(['notify mail ' + post.views[0].id]))
  assert.match(schedule.html, /Changes p1 and p2/)
  assert.match(schedule.html, /Changes Retries/)
})

// Fail only the requested JSON payload, after layout, at the same boundary as a serialization error.
function refuseJSON(t, matches) {
  const encode = JSON.stringify
  t.mock.method(JSON, 'stringify', (data, ...args) => {
    if (matches(data)) throw new Error('Cannot serialize this figure')
    return encode(data, ...args)
  })
}

test('a shop whose index cannot be written leaves the task readable and unreachable', async (t) => {
  refuseJSON(t, (data) => data?.views?.[0]?.path === 'shop' && data.scope)
  const result = await publish(move + shop)
  assert.deepEqual(findings(result), [['W_LINK', 'plan'], ['E_PAYLOAD', 'shop']])
  assert.deepEqual(result.roots.map((root) => root.path), ['plan'])
  const [schedule] = result.roots
  assert.deepEqual(links(schedule.html), new Set())
  assert.match(schedule.html, /Changes Payments/)
  assert.deepEqual(JSON.parse(schedule.ties).flat(Infinity).filter((item) => item !== 'plan'),
    ['provider', 'shop', false, 'Changes Payments'])
})

test('when neither index can be written there is no task to warn about', async (t) => {
  refuseJSON(t, (data) => data?.views?.[0]?.figureId && data.scope)
  const result = await publish(move + shop)
  assert.deepEqual(findings(result), [['E_PAYLOAD', 'plan'], ['E_PAYLOAD', 'shop']])
  assert.deepEqual(result.roots, [])
})

const processor = () => unified().use(remarkParse).use(remarkRelay).use(remarkRehype).use(stringify)

test('remark writes a link to the actual interior figure in the page', async () => {
  const html = String(await processor().process(plan('shop.payments.retries') + shop + inside))
  const figures = [...html.matchAll(/<figure\b[^>]* id="([^"]+)"/g)]
  assert.equal(figures.length, 3)
  assert.deepEqual(links(html), new Set(['provider shop.payments ' + figures[2][1]]))
})

test('remark stops the build when the site supplies only the plan', async () => {
  await assert.rejects(processor().process(move), { fatal: true, source: 'relay', ruleId: 'E_REFERENCE' })
})

// Run the public reader worker in this thread so the host can abort from the last ready message.
const worker = new EventTarget()
async function read(t, markdown, ready, signal) {
  globalThis.self = worker
  t.after(() => {
    delete worker.postMessage
    delete globalThis.self
  })
  await import('relay-diagrams/reader-worker')
  const { promise, resolve } = Promise.withResolvers()
  worker.postMessage = (data) => {
    if (data.ready) ready(data.ready.index, structuredClone(data.ready.root))
    if (data.result) resolve(data.result)
  }
  const data = { operation: 1, markdown, options: { warnings: [], signal }, progressive: true }
  worker.dispatchEvent(new MessageEvent('message', { data }))
  return promise
}

test('the reader gets each root once, then the same figures with links in the finished article', async (t) => {
  const early = []
  const article = value(await read(t, move + shop, (index, root) => early.push([index, root])))
  assert.deepEqual(early.map(([index, root]) => [index, root.path]), [[0, 'plan'], [1, 'shop']])
  const [[, schedule], [, store]] = early
  assert.match(schedule.html, /Changes Payments/)
  assert.deepEqual(links(schedule.html), new Set())
  assert.deepEqual(article.roots.map((root) => root.views[0].id), [schedule.views[0].id, store.views[0].id])
  assert.deepEqual(links(article.html), new Set(['provider shop ' + store.views[0].id]))
})

test('cancelling from the last ready message stops the build before it adds links', async (t) => {
  const controller = new AbortController()
  const result = await read(t, move + shop, (index) => {
    if (index === 1) controller.abort()
  }, controller.signal)
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['E_CANCELLED'])
})

test('a failed rewrite keeps the first section and other plans can still reach its figures', async (t) => {
  const source = shop + plan('shop.payments', 'shop.launch') + move
  let first
  refuseJSON(t, (data) => first && data?.path === 'shop.launch' && data.tasks)
  const article = value(await read(t, source, (index, root) => {
    if (index === 0) first = root.html
  }))
  assert.deepEqual(findings(article), [['E_PAYLOAD', 'shop.launch']])
  const [error] = article.diagnostics
  assert.deepEqual([error.stage, error.block, error.range.start], ['render', 2, shop.length])
  const [store, schedule] = article.roots
  assert.equal(store.html, first)
  assert.deepEqual(links(store.html), new Set())
  assert.deepEqual(links(schedule.html), new Set(['provider shop ' + store.views[0].id]))
})
