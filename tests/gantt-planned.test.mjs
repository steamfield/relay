/** Which tasks of a document's plans each of its other views lists as planned. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { prepareDocument } from 'relay-diagrams/publish'
import { tiesBetween } from '../dist/publish/links.js'
import { value } from './fixtures.mjs'
import { five, one, shop, two } from './planned-fixtures.mjs'

const fence = (...lines) => ['```mermaid', ...lines, '```', '', ''].join('\n')
const flow = (view, ...lines) => fence('flowchart LR', ...lines, '%%@relay 1', '%%@view ' + view)
const plan = (title, ...lines) => named('plan', title, ...lines)
const named = (path, title, ...lines) =>
  fence('gantt', ...(title ? ['title ' + title] : []), '%%@relay 1', '%%@view ' + path, ...lines)
const mail = flow('mail "Mail"', 'queue[Queue] --> inbox[Inbox]')

/** Publishes a document and pairs its roots with the figures that got HTML, as publishing itself does. */
async function publish(source) {
  const publication = value(await prepareDocument(source))
  const doc = value(compileDocument(source))
  const written = new Map(publication.roots.map(({ id, views }) => [
    doc.roots.find((root) => root.id === id),
    new Map(views.map((view) => [view.scene.path, view.id])),
  ]))
  const planned = [...tiesBetween(doc, written).values()].flatMap((ties) =>
    [...ties].flatMap(([path, tie]) => (tie.planned ? [[path, tie.planned]] : [])))
  return { ...publication, planned: Object.fromEntries(planned) }
}

const problems = ({ diagnostics }) =>
  diagnostics.filter(({ severity }) => severity === 'error').map(({ code, path }) => [code, path])

/** The lists by path, with the path of the figure each entry opens in place of the figure's ID. */
function lists({ planned, roots }) {
  const paths = new Map(roots.flatMap(({ views }) => views.map(({ id, scene }) => [id, scene.path])))
  return Object.fromEntries(Object.entries(planned).map(([path, tasks]) => [path, tasks.map((task) => {
    const { figureId, ...rest } = task
    return Object.hasOwn(task, 'figureId') ? { ...rest, opens: paths.get(figureId) } : rest
  })]))
}

/** Publishes a document that has to be right, so a mistake in a test's source can't pass for an empty list. */
async function listed(source) {
  const result = await publish(source)
  assert.deepEqual(problems(result), [])
  return lists(result)
}

/** Every task a view lists, as "Name, dates". */
const said = (tasks = []) => tasks.map(({ name, when }) => name + ', ' + when)

const expected = ({ views }) => Object.fromEntries(Object.entries(views).map(([path, tasks]) =>
  [path, tasks.map(({ figureId, ...task }) => ({ ...task, opens: 'plan' }))]))

const provider = {
  task: 'provider', name: 'Move to the new card provider', when: '11 to 22 January',
  title: 'Checkout rebuild', plan: 'plan', opens: 'plan',
}
const move = 'Move to the new card provider :provider, 2027-01-11, 12d'
/** One plan with one task, and what it changes. */
const changing = (paths) => plan('Checkout rebuild', '%%@changes provider ' + paths, move)

// These labels leave no room for the links in a playing diagram.
const crowd = Array.from({ length: 9 }, (_, i) =>
  Array.from({ length: i }, (_, j) => `p${j} -->|${'W'.repeat(40)}| p${i}`)).flat()
const outer = shop.slice(0, shop.indexOf('```mermaid', 3))
const broken = (view) => flow(view + '\n%%@step count "Count"', ...crowd)

test('a task for Payments is listed inside Payments and in no other view', async () => {
  assert.deepEqual(await listed(one.source), expected(one))
})

test('a plan after the system it changes is listed there too', async () => {
  assert.deepEqual(await listed(shop + changing('shop.payments')), { 'shop.payments': [provider] })
})

test('a task for Payments and Card provider is in both views, and the outer one names a part', async () => {
  assert.deepEqual(await listed(two.source), expected(two))
})

test('a part and a group without a diagram are one entry, in the order written', async () => {
  const store = flow('shop "Online shop"', 'subgraph office[Back office]', 'stock[Stock]', 'end',
    'orders[Orders] --> email[Email]', 'email --> stock')
  assert.deepEqual(await listed(changing('shop.orders shop.office shop.email') + store), {
    shop: [{ ...provider, part: 'Orders, Back office and Email' }],
  })
})

test('two changed parts with one name are named once', async () => {
  const store = flow('shop "Online shop"', 'first[Queue] --> bank[Bank] --> second[Queue]')
  assert.deepEqual(await listed(changing('shop.first shop.second') + store), {
    shop: [{ ...provider, part: 'Queue' }],
  })
})

test('each view names only the changed parts it draws itself', async () => {
  assert.deepEqual(await listed(changing('shop.payments.retries shop.orders') + shop), {
    shop: [{ ...provider, part: 'Orders' }],
    'shop.payments': [{ ...provider, part: 'Retries' }],
  })
})

for (const [name, paths, view] of [
  ['the shop itself', 'shop', 'shop'],
  ['the shop and then a part of it', 'shop shop.bank', 'shop'],
  ['a part and then the shop', 'shop.bank shop', 'shop'],
  ['Payments and a part inside it', 'shop.payments.retries shop.payments', 'shop.payments'],
])
  test('a task that changes ' + name + ' is listed once, without a part', async () => {
    assert.deepEqual(await listed(changing(paths) + shop), { [view]: [provider] })
  })

test("a task under way says so, also when it's marked done too, and a done one isn't listed", async () => {
  const chart = plan('Checkout rebuild',
    '%%@changes rules shop.payments shop.bank', '%%@changes provider shop.payments',
    '%%@changes refunds shop.payments',
    'Agree on card rules :done, rules, 2027-01-04, 5d',
    'Move to the new card provider :done, active, provider, 2027-01-11, 12d',
    'Refunds in one click :refunds, 2027-02-01, 5d')
  assert.deepEqual(await listed(chart + shop), {
    'shop.payments': [
      { ...provider, status: 'active' },
      { ...provider, task: 'refunds', name: 'Refunds in one click', when: '1 to 5 February' },
    ],
  })
})

test('five tasks written out of order are listed in the order of their dates', async () => {
  assert.deepEqual(await listed(five.source), expected(five))
})

test("tasks of two plans are in one order, and those that start together keep the document's", async () => {
  const early = plan('Checkout rebuild',
    '%%@changes gifts shop.payments', '%%@changes refunds shop.payments', '%%@changes limits shop.payments',
    'Gift cards :gifts, 2027-03-08, 5d', 'Refunds :refunds, 2027-02-01, 5d', 'Limits :limits, 2027-02-01, 1d')
  const late = named('move', 'New warehouse',
    '%%@changes labels shop.payments', '%%@changes stock shop.payments',
    'Labels :labels, 2027-02-01, 3d', 'Stock :stock, 2027-01-04, 5d')
  const { 'shop.payments': tasks } = await listed(early + shop + late)
  assert.deepEqual(said(tasks), [
    'Stock, 4 to 8 January',
    'Refunds, 1 to 5 February',
    'Limits, 1 February',
    'Labels, 1 to 3 February',
    'Gift cards, 8 to 12 March',
  ])
})

test('a task for a whole day comes before one with a time on that day', async () => {
  const timed = named('night', 'Night shift', 'dateFormat YYYY-MM-DD HH:mm', '%%@changes cut shop.payments',
    'Cut over :cut, 2027-01-11 00:00, 2h')
  const { 'shop.payments': tasks } = await listed(timed + changing('shop.payments') + shop)
  assert.deepEqual(said(tasks), [
    'Move to the new card provider, 11 to 22 January',
    'Cut over, 11 January, 00:00 to 02:00',
  ])
})

test('tasks of a plan without years come last, and no date gets a year because of them', async () => {
  const yearless = named('yearly', 'Every year', 'dateFormat MM-DD',
    '%%@changes audit shop.payments', '%%@changes keys shop.payments',
    'Audit :audit, 03-01, 5d', 'New keys :keys, 01-04, 2d')
  const { 'shop.payments': tasks } = await listed(yearless + changing('shop.payments') + shop)
  assert.deepEqual(said(tasks), [
    'Move to the new card provider, 11 to 22 January',
    'New keys, 4 to 5 January',
    'Audit, 1 to 5 March',
  ])
})

test('when plans start in different years, a view says every year there is', async () => {
  // The first plan starts with a task that changes nothing, so only the plan itself says it starts in 2026.
  const first = plan('Checkout rebuild',
    '%%@changes refunds shop.payments', '%%@changes emails shop.orders',
    'Agree on card rules :2026-12-07, 5d', 'New emails :emails, 2026-12-14, 5d',
    'Refunds :refunds, 2027-02-01, 5d')
  const second = named('move', 'New warehouse', '%%@changes labels shop.payments',
    'Labels :labels, 2027-01-04, 3d')
  const yearless = named('yearly', 'Every year', 'dateFormat MM-DD', '%%@changes audit shop.payments',
    'Audit :audit, 03-01, 5d')
  const { shop: outside, 'shop.payments': inside } = await listed(first + second + yearless + shop)
  assert.deepEqual(said(inside), [
    'Labels, 4 to 6 January 2027',
    'Refunds, 1 to 5 February 2027',
    'Audit, 1 to 5 March',
  ])
  assert.deepEqual(said(outside), ['New emails, 14 to 18 December'])
})

test('two plans with a task called provider are both listed, each with its own way', async () => {
  const other = named('move', 'New warehouse', '%%@changes provider shop.payments',
    'Change couriers :provider, 2027-01-04, 5d')
  assert.deepEqual(await listed(changing('shop.payments') + other + shop), {
    'shop.payments': [
      {
        task: 'provider', name: 'Change couriers', when: '4 to 8 January',
        title: 'New warehouse', plan: 'move', opens: 'move',
      },
      provider,
    ],
  })
})

test('two plans with one path and one task ID lead to their own figures', async () => {
  const other = plan('New warehouse', '%%@changes provider shop.payments',
    'Change couriers :provider, 2027-01-04, 5d')
  const { roots, planned } = await publish(changing('shop.payments') + other + shop)
  const [checkout, warehouse] = roots.map(({ views }) => views[0].id)
  assert.notEqual(checkout, warehouse)
  assert.deepEqual(planned['shop.payments']?.map(({ title, figureId }) => [title, figureId]),
    [['New warehouse', warehouse], ['Checkout rebuild', checkout]])
})

test('a plan without a title gives none, and a name on two lines is one line', async () => {
  const chart = plan('', '%%@changes provider shop.payments',
    'Move to the<br/>new card provider :provider, 2027-01-11, 12d')
  const { title, ...untitled } = provider
  assert.deepEqual(await listed(chart + shop), { 'shop.payments': [untitled] })
})

// A diagram inside a part is called what the part is called.
test('a plan inside the system it changes is listed there and opens its own view', async () => {
  const store = flow('shop "Online shop"', 'launch[Launch] --> payments[Payments]')
  const launch = named('shop.launch', 'Checkout rebuild', '%%@changes provider shop.payments', move)
  assert.deepEqual(await listed(store + launch), {
    shop: [{ ...provider, part: 'Payments', title: 'Launch', plan: 'shop.launch', opens: 'shop.launch' }],
  })
})

test('a system inside a task of another plan lists what is planned for it', async () => {
  const roadmap = named('roadmap', 'Roadmap', 'Build the shop :build, 2027-01-04, 20d')
  const inside = flow('roadmap.build', 'orders[Orders] --> payments[Payments]')
  assert.deepEqual(await listed(changing('roadmap.build.payments') + roadmap + inside), {
    'roadmap.build': [{ ...provider, part: 'Payments' }],
  })
})

test('IDs with a dot or a quote are found, with and without a diagram inside', async () => {
  const store = fence('sequenceDiagram', '%%@relay 1', '%%@view shop "Online shop"',
    'participant api.v2 as API', 'participant say"hi as Greeter', 'participant pay.v1 as Payments',
    'api.v2->>say"hi: Hello', 'say"hi->>pay.v1: Pay')
  const inside = flow('shop."api.v2"', 'login[Login] --> session[Session]')
  assert.deepEqual(await listed(changing('shop."api.v2" shop."say\\"hi" shop."pay.v1"') + store + inside), {
    shop: [{ ...provider, part: 'Greeter and Payments' }],
    'shop.api%2Ev2': [provider],
  })
})

/** Fails a figure's data at the point where it's written, after its layout. */
function refuse(t, matches) {
  const encode = JSON.stringify
  t.mock.method(JSON, 'stringify', (data, ...args) => {
    if (matches(data)) throw new Error('Cannot serialize this figure')
    return encode(data, ...args)
  })
}

test('a plan that could not be drawn is still named, without a way to it', async (t) => {
  refuse(t, (data) => data?.path === 'plan' && data.tasks)
  const result = await publish(changing('shop.payments') + shop)
  assert.deepEqual(problems(result), [['E_PAYLOAD', 'plan']])
  const { opens, ...unreachable } = provider
  assert.deepEqual(lists(result), { 'shop.payments': [unreachable] })
})

test('a plan that could not be written again is still reached at its first figure', async (t) => {
  let times = 0
  refuse(t, (data) => data?.path === 'plan' && data.tasks && ++times > 1)
  const result = await publish(changing('shop.payments') + shop)
  assert.deepEqual(problems(result), [['E_PAYLOAD', 'plan']])
  assert.deepEqual(lists(result), { 'shop.payments': [provider] })
  assert.ok(result.roots[0].html.includes(` id="${result.planned['shop.payments'][0].figureId}"`))
})

test('when the diagram inside Payments failed, the view around it names Payments', async () => {
  const chart = plan('Checkout rebuild',
    '%%@changes provider shop.payments shop.bank', '%%@changes retry shop.payments.p1',
    move, 'Retry failed charges :retry, 2027-02-08, 5d')
  const result = await publish(chart + outer + broken('shop.payments'))
  assert.deepEqual(problems(result), [['E_LAYOUT', 'shop.payments']])
  // Nobody can see the part that the second task changes, or the view it's in.
  assert.deepEqual(lists(result), { shop: [{ ...provider, part: 'Payments and Card provider' }] })
})

test('a system that got no figure at all lists nothing, and other systems still do', async () => {
  const chart = plan('Checkout rebuild', '%%@changes provider mail.inbox', '%%@changes retry shop.p1', move,
    'Retry failed charges :retry, 2027-02-08, 5d')
  const result = await publish(chart + broken('shop "Online shop"') + mail)
  assert.deepEqual(problems(result), [['E_LAYOUT', 'shop']])
  assert.deepEqual(lists(result), { mail: [{ ...provider, part: 'Inbox' }] })
})

test('an unchanged diagram keeps its bytes next to a plan, and planned tasks alone give no ties', async () => {
  const html = ({ id, html }) => html.replaceAll(id, 'mail')
  const before = await publish(mail + shop)
  const after = await publish(mail + shop + changing('shop.payments'))
  // The shop has to list its task, or having no ties says nothing.
  assert.deepEqual(lists(after), { 'shop.payments': [provider] })
  assert.equal(html(after.roots[0]), html(before.roots[0]))
  assert.deepEqual(after.roots.map((root) => [root.path, Object.hasOwn(root, 'ties')]),
    [['mail', false], ['shop', false], ['plan', true]])
})
