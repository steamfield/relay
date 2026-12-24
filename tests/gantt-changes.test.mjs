/** `%%@changes` in a Gantt chart: reading it, finding the parts it names in a document, and every refusal. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse, toView } from '@steamfield/relay/source'
import { document, value } from './fixtures.mjs'

const relay = '%%@relay 1\n'
const fence = (...lines) => '```mermaid\n' + lines.join('\n') + '\n```\n'
/** The messages of the plan have a straight apostrophe, and Relay's have a curly one. */
const straight = (text) => text.replaceAll('’', "'")
const textAt = (source, range) => source.slice(range.start, range.end)

/** A source where « and » stand around the text a problem has to point at. */
function marked(written) {
  const start = written.indexOf('«')
  const source = written.replace(/[«»]/g, '')
  const line = source.slice(0, start).split('\n').length
  return { source, at: [start, written.indexOf('»') - 1, line, start - source.lastIndexOf('\n', start - 1)] }
}
const placeOf = ({ start, end, line, column }) => [start, end, line, column]
const wordsOf = ({ code, message, repair }) => [code, straight(message), straight(repair)]

// Systems a plan can point at.

const shop = fence(
  'flowchart LR', 'checkout[Checkout] --> orders[Orders]', 'orders --> payments[Payments]',
  'payments --> bank[Card<br/>provider]', '%%@relay 1', '%%@view shop "Online shop"',
)
const insidePayments = fence(
  'flowchart LR', 'orders --> charge[Charge card]', 'charge --> bank', 'charge --> retries[Retries]',
  '%%@relay 1', '%%@view shop.payments',
)
const insideCharge = fence(
  'flowchart LR', 'sign[Sign] --> post[Post]', 'post --> bank', '%%@relay 1', '%%@view shop.payments.charge',
)
const mail = fence(
  'flowchart LR', 'sender[Email] --> inbox[Inbox]', '%%@relay 1', '%%@view mail "Post office"',
)
const brokenPart = insidePayments.replace('charge[Charge card]', '[')
const deepShop = shop + insidePayments + insideCharge
const systems = deepShop + '\nWhat we send:\n\n' + mail
const system = (...lines) => fence(...lines, '%%@relay 1', '%%@view sys "System"')

// Plans.

const tasks = ['Move over :a, 2027-01-11, 10d', 'Test it :b, after a, 2d']
const plan = (...commands) => fence('gantt', '%%@relay 1', '%%@view plan', ...commands, ...tasks)
/** What the task `a` changes, in a document without a problem. */
function changesIn(markdown) {
  const { roots, diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(diagnostics, [])
  const views = roots.flatMap((root) => root.views)
  return views.find((view) => view.plan).plan.tasks.find(({ id }) => id === 'a').changes
}
const changes = (paths, others = systems) => changesIn(plan('%%@changes a ' + paths) + others)

const payments = { id: 'payments', name: 'Payments' }
const orders = { id: 'orders', name: 'Orders' }

// What a task changes.

test('the example says which parts of the shop each task changes, and nothing about the third', () => {
  const { roots, diagnostics } = value(compileDocument(document('Examples/plan')))
  assert.deepEqual(diagnostics, [])
  const paymentsPath = { path: 'shop.payments', name: 'Payments' }
  assert.deepEqual(roots[0].views[0].plan.tasks.map((task) => [task.id, task.changes]), [
    ['retries', { view: 'shop', parts: [payments], paths: [paymentsPath] }],
    ['provider', {
      view: 'shop', parts: [payments, { id: 'bank', name: 'Card provider' }],
      paths: [paymentsPath, { path: 'shop.bank', name: 'Card provider' }],
    }],
    ['cut', undefined],
  ])
})

const twoParts = {
  view: 'shop', parts: [payments, { id: 'bank', name: 'Card provider' }],
  paths: [{ path: 'shop.payments', name: 'Payments' }, { path: 'shop.bank', name: 'Card provider' }],
}
const linked = plan('%%@changes a shop.payments shop.bank')
const text = '\nSome words between them.\n\n'
for (const [where, markdown] of [
  ['after the plan', linked + systems],
  ['before the plan', systems + text + linked],
  ['on both sides of the plan', mail + text + linked + text + deepShop],
])
  test('a system is found ' + where, () => assert.deepEqual(changesIn(markdown), twoParts))

test('a plan inside a part of the system can change its other parts', () => {
  assert.deepEqual(changesIn(shop + linked.replace('view plan', 'view shop.checkout')), twoParts)
})

test('a plan written inside a part of a diagram without a name can say what it changes', () => {
  const body = ['flowchart LR', 'mermaid launch["Launch"] {', 'gantt', '%%@relay 1',
    '%%@changes a shop.payments shop.bank', ...tasks, '}', 'launch --> team', '%%@relay 1']
  assert.deepEqual(changesIn(fence(...body) + shop), twoParts)
})

for (const [what, paths, expected] of [
  ['one part further in opens the view it is in', 'shop.payments.retries', {
    view: 'shop.payments', place: 'Payments', parts: [{ id: 'retries', name: 'Retries' }],
    paths: [{ path: 'shop.payments.retries', name: 'Retries' }],
  }],
  ['two parts of an inner view open that view', 'shop.payments.retries shop.payments.charge', {
    view: 'shop.payments', place: 'Payments',
    parts: [{ id: 'retries', name: 'Retries' }, { id: 'charge', name: 'Charge card' }],
    paths: [
      { path: 'shop.payments.retries', name: 'Retries' }, { path: 'shop.payments.charge', name: 'Charge card' },
    ],
  }],
  ['parts at two depths open the closest view around them', 'shop.payments.charge.sign shop.payments.retries', {
    view: 'shop.payments', place: 'Payments',
    parts: [{ id: 'charge', name: 'Charge card' }, { id: 'retries', name: 'Retries' }],
    paths: [
      { path: 'shop.payments.charge.sign', name: 'Sign' }, { path: 'shop.payments.retries', name: 'Retries' },
    ],
  }],
  ['two parts inside one part name it once, in the order written',
    'shop.payments.retries shop.orders shop.payments.charge', {
      view: 'shop', parts: [payments, orders],
      paths: [
        { path: 'shop.payments.retries', name: 'Retries' }, { path: 'shop.orders', name: 'Orders' },
        { path: 'shop.payments.charge', name: 'Charge card' },
      ],
    }],
  ['a part and something inside it are the part once', 'shop.payments shop.payments.retries', {
    view: 'shop', parts: [payments],
    paths: [{ path: 'shop.payments', name: 'Payments' }, { path: 'shop.payments.retries', name: 'Retries' }],
  }],
  ['a diagram alone opens and tags nothing', 'shop', {
    view: 'shop', place: 'Online shop', parts: [], paths: [{ path: 'shop', name: 'Online shop' }],
  }],
  ['a diagram beside a part further in opens the diagram', 'shop shop.payments.retries', {
    view: 'shop', parts: [payments],
    paths: [{ path: 'shop', name: 'Online shop' }, { path: 'shop.payments.retries', name: 'Retries' }],
  }],
])
  test(what, () => assert.deepEqual(changes(paths), expected))

test('a part whose ID starts like another one isn’t inside it', () => {
  const inner = (id, part) => fence('flowchart LR', `${part} --> ${part}2`, '%%@relay 1', '%%@view sys.' + id)
  const outer = system('flowchart LR', 'pay[Pay] --> payments[Payments]')
  assert.deepEqual(changes('sys.pay.x sys.payments.y', outer + inner('pay', 'x') + inner('payments', 'y')), {
    view: 'sys', parts: [{ id: 'pay', name: 'Pay' }, payments],
    paths: [{ path: 'sys.pay.x', name: 'x' }, { path: 'sys.payments.y', name: 'y' }],
  })
})

test('an ID with a dot is written in quotes', () => {
  assert.deepEqual(changes('sys."api.v2"', system('flowchart LR', 'api.v2[API] --> web')), {
    view: 'sys', parts: [{ id: 'api.v2', name: 'API' }], paths: [{ path: 'sys.api%2Ev2', name: 'API' }],
  })
})

const group = system('flowchart LR', 'subgraph office[Back office]', 'a --> b', 'end')
const inOffice = fence('flowchart LR', 'x --> y', '%%@relay 1', '%%@view sys.office')
for (const [what, id, name, markdown] of [
  ['a group', 'office', 'Back office', group],
  ['a group with a diagram inside', 'office', 'Back office', group + inOffice],
  ['a state', 'Paid', 'Paid', system('stateDiagram-v2', '[*] --> Paid')],
  ['a state with states inside', 'Work', 'Work', system('stateDiagram-v2', 'state Work {', 'x --> y', '}')],
  ['a table', 'ORDER', 'ORDER', system('erDiagram', 'ORDER ||--o{ LINE : has')],
  ['a class', 'Order', 'Order', system('classDiagram', 'Order --> Line')],
  ['a namespace', 'Core', 'Core', system('classDiagram', 'namespace Core {', 'class Order', '}')],
  ['a participant', 'pay', 'Payments', fence('sequenceDiagram', '%%@relay 1', '%%@view sys "System"',
    'participant pay as Payments', 'pay->>bank: Charge')],
])
  test('a task can change ' + what, () => {
    const paths = [{ path: 'sys.' + id, name }]
    assert.deepEqual(changes('sys.' + id, markdown), { view: 'sys', parts: [{ id, name }], paths })
  })

test('six paths fit', () => {
  const six = ['checkout', 'orders', 'payments', 'bank', 'payments.charge', 'payments.retries']
  const { parts, paths } = changes(six.map((id) => 'shop.' + id).join(' '))
  assert.deepEqual(parts.map(({ id }) => id), ['checkout', 'orders', 'payments', 'bank'])
  assert.deepEqual(paths.map(({ path }) => path), six.map((id) => 'shop.' + id))
})

test('two diagrams can have one name when no task points at them', () => {
  assert.equal(changes('mail.sender', shop + text + shop + text + mail).view, 'mail')
})

test('a part whose own diagram has an error can still be named', () => {
  const markdown = plan('%%@changes a shop.payments') + text + shop + brokenPart
  const { roots, diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(diagnostics.map(({ path }) => path), ['shop.payments'])
  assert.deepEqual(roots[0].views[0].plan.tasks[0].changes, {
    view: 'shop', parts: [payments], paths: [{ path: 'shop.payments', name: 'Payments' }],
  })
})

// One chart by itself.

const chart = (...commands) => ['gantt', '%%@relay 1', '%%@view plan', ...commands, ...tasks].join('\n')

test('one chart keeps what its author asked for, with exact places, and its view says nothing about it', () => {
  const source = chart('  %%@changes a shop."api.v2" shop.a', '%%@changes b mail')
  const parsed = value(parse(source))
  const place = ({ id, range }) => [id, textAt(source, range), range.line, range.column]
  assert.deepEqual(
    parsed.requested.map(({ task, paths, range }) => [
      textAt(source, range), place(task),
      paths.map((path) => [textAt(source, path.range), path.range.column, path.segments.map(place)]),
    ]),
    [
      ['%%@changes a shop."api.v2" shop.a', ['a', 'a', 4, 14], [
        ['shop."api.v2"', 16, [['shop', 'shop', 4, 16], ['api.v2', '"api.v2"', 4, 21]]],
        ['shop.a', 30, [['shop', 'shop', 4, 30], ['a', 'a', 4, 35]]],
      ]],
      ['%%@changes b mail', ['b', 'b', 5, 12], [['mail', 14, [['mail', 'mail', 5, 14]]]]],
    ],
  )
  const view = value(toView(parsed))
  assert.equal('requested' in view, false)
  assert.deepEqual(view.plan.tasks, [
    { id: 'a', from: '2027-01-11', to: '2027-01-21' }, { id: 'b', from: '2027-01-21', to: '2027-01-23' },
  ])
})

test('a chart that asks for nothing has no list of requests', () => {
  assert.equal('requested' in value(parse(chart())), false)
})

test('the command is one more place that names the task, and its paths name nothing in the chart', () => {
  const { mentions } = value(parse(chart('%%@changes a shop.a shop.b')))
  assert.deepEqual(mentions.map(({ id, range }) => [id, range.line, range.column]), [
    ['a', 4, 12], ['a', 5, 12], ['b', 6, 10], ['a', 6, 19],
  ])
})

// Refusals while the chart is read, so the chart isn't drawn.

/** The words of the only problem in a chart, after checking its place. */
function refused(written) {
  const { source, at } = marked(written)
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  assert.equal(parsed.diagnostics.length, 1)
  const [problem] = parsed.diagnostics
  assert.deepEqual(placeOf(problem.range), at, problem.message)
  return wordsOf(problem)
}

const noPath = ['E_SYNTAX', 'Malformed or misplaced changes command.', 'Name at least one part after the task.']
const seven = ['E_LIMIT', 'A task can change up to six parts.', 'Name the group around them.']
const twice = ['E_CONFLICT', 'This is already in the list.', 'Remove it.']
for (const [what, commands, words] of [
  ['a task without a path', ['«%%@changes a»'], noPath],
  ['nothing after the command', ['«%%@changes»'], noPath],
  ['a seventh path', ['%%@changes a s.a s.b s.c s.d s.e s.f «s.g»'], seven],
  ['a seventh path after a malformed one', ['%%@changes a s.a s.b s..c s.d s.e s.f «s.g»'], seven],
  ['a path that is already there', ['%%@changes a s.a s.b «s.a»'], twice],
  ['a path that is already there in quotes', ['%%@changes a s."a" «s.a»'], twice],
  ['a second line for one task', ['%%@changes a s.a', '%%@changes b s.a', '«%%@changes a s.b»'],
    ['E_CONFLICT', 'This task already has a %%@changes.', 'Put all its parts on one line.']],
])
  test(what + ' is refused', () => assert.deepEqual(refused(chart(...commands)), words))

for (const path of ['shop.', 'shop..orders'])
  test('the path ' + path + ' with an empty name is refused', () => {
    assert.deepEqual(refused(chart(`%%@changes a shop.bank «${path}»`)).slice(0, 2), ['E_SYNTAX', 'Invalid ID.'])
  })

test('an unknown task is refused with the closest one first', () => {
  const source = 'gantt\n' + relay + '%%@changes «provder» shop\nRetry :retries, 2027-01-04, 5d\n' +
    'Move :provider, after retries, 10d\nCut over :cut, after provider, 1d'
  assert.deepEqual(refused(source), [
    'E_REFERENCE', 'No task has the ID provder.', 'Use the ID of a task in this chart: provider, retries or cut.',
  ])
})

test('the name of a task that has an ID isn’t an ID', () => {
  assert.deepEqual(refused(chart('%%@changes «"Move over"» shop')).slice(0, 2), [
    'E_REFERENCE', 'No task has the ID Move over.',
  ])
})

// A task without an ID. `line` is what the author wrote and `finished` is the line that replaces it.

const plain = 'Retry :retries, 2027-01-04, 5d'
for (const [what, name, before, line, finished] of [
  ['only a length waits for the task above', 'Cut the build time', [plain],
    'Cut the build time :24d', 'Cut the build time :cut, after retries, 24d'],
  ['a start keeps it, and its tags', 'Cut the build time', [plain],
    'Cut the build time :crit, 2027-01-04, 5d', 'Cut the build time :crit, cut, 2027-01-04, 5d'],
  ['tags and only a length has both', 'Cut the build time', [plain],
    'Cut the build time :done, crit, 24d', 'Cut the build time :done, crit, cut, after retries, 24d'],
  ['nothing to wait for by ID starts on the date the task above ends', 'Cut it',
    ['dateFormat DD-MM-YYYY', 'Plan :04-01-2027, 5d'], 'Cut it :24d', 'Cut it :cut, 09-01-2027, 24d'],
  ['a weekend before it starts after the weekend', 'Cut it',
    ['excludes weekends', 'Plan :2027-01-04, 5d'], 'Cut it :10d', 'Cut it :cut, 2027-01-11, 10d'],
  ['a line break in its name keeps it', 'Cut the build', [plain],
    'Cut<br>the build :24d', 'Cut<br>the build :cut, after retries, 24d'],
  ['a comma after the first word leaves it out of the ID', 'Cut, then test', [plain],
    'Cut, then test :24d', 'Cut, then test :cut, after retries, 24d'],
  ['a first word that is taken gets a number', 'Retries again', [plain],
    'Retries again :24d', 'Retries again :task1, after retries, 24d'],
  ['a first word a marker has gets a number', 'Sale prep', ['Sale :vert, sale, 2027-01-04, 0d', plain],
    'Sale prep :24d', 'Sale prep :task1, after retries, 24d'],
  ['a first word and a number that are taken gets the next number', 'Retries again',
    ['Other :task1, 2027-01-04, 1d', plain], 'Retries again :24d', 'Retries again :task2, after retries, 24d'],
  ['a tag for its first word gets a number', 'Done with it', [plain],
    'Done with it :24d', 'Done with it :task1, after retries, 24d'],
  ['“after” for its first word gets a number', 'After lunch', [plain],
    'After lunch :24d', 'After lunch :task1, after retries, 24d'],
  ['a first word without a letter gets a number', '🚀 Launch', [plain],
    '🚀 Launch :24d', '🚀 Launch :task1, after retries, 24d'],
])
  test('a task without an ID and with ' + what, () => {
    const written = ['gantt', '%%@relay 1', `%%@changes «"${name}"» shop`, ...before, '  ' + line].join('\n')
    assert.deepEqual(refused(written), ['E_REFERENCE', 'This task has no ID.', 'Write it as ' + finished])

    // Pasting the line works, and moves nothing.
    const id = /:(?:done, |crit, )*(\w+),/.exec(finished)[1]
    const dates = (source) => value(parse(source)).plan.tasks.map(({ from, to }) => [from, to])
    const without = [...before, line]
    const pasted = [...before, finished]
    assert.deepEqual(
      dates(['gantt', '%%@relay 1', `%%@changes ${id} shop`, ...pasted].join('\n')),
      dates(['gantt', ...without].join('\n')),
    )
  })

test('two tasks without an ID and with one name are refused at the name', () => {
  const [code, message] = refused(
    ['gantt', '%%@relay 1', '%%@changes «"Test"» shop', plain, 'Test :1d', 'Test :2d'].join('\n'),
  )
  assert.deepEqual([code, message], ['E_REFERENCE', 'This task has no ID.'])
})

const graphs = [
  ['flowchart', ['flowchart LR', 'a --> b', '%%@relay 1', '%%@«changes» a shop']],
  ['sequence', ['sequenceDiagram', '%%@relay 1', '%%@«changes» a shop', 'a->>b: Hi']],
  ['state diagram', ['stateDiagram-v2', 'a --> b', '%%@relay 1', '%%@«changes» a shop']],
  ['table diagram', ['erDiagram', 'a ||--o{ b : has', '%%@relay 1', '%%@«changes» a shop']],
  ['class diagram', ['classDiagram', 'a --> b', '%%@relay 1', '%%@«changes» a shop']],
]
for (const [type, lines] of graphs)
  test('a ' + type + ' can’t say what it changes', () => {
    assert.deepEqual(refused(lines.join('\n')), [
      'E_UNSUPPORTED', 'Only a task in a Gantt chart can say what it changes.', 'Remove this command.',
    ])
  })

// Refusals once the whole document has been read. The plan is drawn without that line.

/**
 * The words of the problem at the marked place, after checking that the document has no other.
 * @param elsewhere - How many problems other diagrams have of their own.
 */
function unresolved(written, elsewhere = 0) {
  const { source, at } = marked(written)
  const { roots, diagnostics } = value(compileDocument(source))
  const found = diagnostics.filter(({ range }) => range.start === at[0])
  assert.deepEqual(found.map(({ range }) => placeOf(range)), [at], JSON.stringify(diagnostics))
  assert.equal(found[0].severity, 'error')
  assert.equal(diagnostics.length, 1 + elsewhere)
  const task = roots.flatMap((root) => root.views).find((view) => view.plan).plan.tasks[0]
  assert.equal('changes' in task, false)
  return wordsOf(found[0])
}

const none = (path, repair) => ['E_REFERENCE', `There is no ${path} in this document.`, repair]
const belongs = (path, root, original) =>
  ['E_REFERENCE', `${path} belongs to ${root}.`, `Write ${original}.`]
const kindOf = (kind) => ['E_REFERENCE', `A plan can't change a ${kind}.`, 'Choose a part or a group.']
const unnamed = (name, title) => ['E_REFERENCE', `No diagram in this document is called ${name}.`,
  `Add %%@view ${name} "${title}" to the diagram you mean.`]
const failed = (name) => ['E_REFERENCE', name + ' has an error of its own.', 'Fix that first.']
const systemsApart = ['E_CONFLICT', 'One task can lead to one system.', 'Make this a task of its own.']

const close = system(
  'flowchart LR', 'pay --> bank', 'bank --> repayments', 'repayments --> repayment', 'repayment --> payments',
)
const states = system(
  'stateDiagram-v2', 'state pick <<choice>>', 'Paid --> pick', 'state Work {', 'x --> y', '--', 'z --> w', '}',
)
const borrowing = shop + fence(
  'flowchart LR', 'charge --> m', '%%@relay 1', '%%@view shop.payments', '%%@same m shop.checkout',
)
const conversation = shop + fence(
  'sequenceDiagram', '%%@relay 1', '%%@view shop.payments', 'payments->>teller: Charge',
)
const unmarkedShop = fence('flowchart LR', 'orders --> payments', '%%@relay 1')

for (const [what, paths, markdown, words] of [
  ['a part that isn’t there, with one close', '«shop.payment»', systems,
    none('shop.payment', 'Did you mean shop.payments?')],
  ['a part that isn’t there, with several close', '«sys.payment»', close,
    none('sys.payment', 'Did you mean sys.payments, sys.repayment or sys.repayments?')],
  ['a part that isn’t there, with one exactly half its letters away', '«sys.paid»', close,
    none('sys.paid', 'Did you mean sys.pay?')],
  ['a part that isn’t there, with none close', '«shop.warehouse»', systems,
    none('shop.warehouse', 'Use a part of shop, such as shop.checkout, shop.orders or shop.payments.')],
  ['a part further in that isn’t there', '«shop.payments.retrie»', systems,
    none('shop.payments.retrie', 'Did you mean shop.payments.retries?')],
  ['a wrong path after a right one', 'shop.orders «shop.payment»', systems,
    none('shop.payment', 'Did you mean shop.payments?')],
  ['the first of two wrong paths', '«shop.payment» shop.order', systems,
    none('shop.payment', 'Did you mean shop.payments?')],
  ['a neighbor in an inner view', '«shop.payments.bank»', systems,
    belongs('shop.payments.bank', 'shop', 'shop.bank')],
  ['a neighbor two views in', '«shop.payments.charge.bank»', systems,
    belongs('shop.payments.charge.bank', 'shop', 'shop.bank')],
  ['a part borrowed under another ID', '«shop.payments.m»', borrowing,
    belongs('shop.payments.m', 'shop', 'shop.checkout')],
  ['a participant that is the part around the sequence', '«shop.payments.payments»', conversation,
    belongs('shop.payments.payments', 'shop', 'shop.payments')],
  ['a diagram that isn’t there', '«shop.orders»', mail, unnamed('shop', 'Shop')],
  ['a diagram without a name', '«shop.orders»', unmarkedShop, unnamed('shop', 'Shop')],
  ['the name Relay gave a diagram', '«diagram.orders»', unmarkedShop, unnamed('diagram', 'Diagram')],
  ['a part without its diagram', '«payments»', systems, unnamed('payments', 'Payments')],
  ['a name two diagrams have', '«shop.orders»', shop + text + shop,
    ['E_CONFLICT', 'Two diagrams are called shop.', 'Give one of them another name in %%@view.']],
  ['parts of two systems', 'shop.orders shop.bank «mail.sender» mail.inbox', systems, systemsApart],
  ['a wrong path after a second system', 'shop.orders mail.sender «shop.payment»', systems,
    none('shop.payment', 'Did you mean shop.payments?')],
  ['a note', '«sys.hint»', system('flowchart LR', 'a --> hint', 'hint@{ shape: note, label: "Hi" }'),
    kindOf('note')],
  ['a mark', '«sys.pick»', states, kindOf('mark')],
  ['a region', '«sys."Work region 1"»', states, kindOf('region')],
  ['a task of its own plan', '«plan.b»', '', kindOf('task')],
  ['its own plan', '«plan»', '', kindOf('plan')],
  ['a task of another plan', '«other.b»', plan().replace('view plan', 'view other'), kindOf('task')],
  ['another plan', '«other»', plan().replace('view plan', 'view other'), kindOf('plan')],
])
  test('a task can’t change ' + what, () => {
    assert.deepEqual(unresolved(plan('%%@changes a ' + paths) + text + markdown), words)
  })

for (const [what, path] of [
  ['a part inside one that isn’t there', 'shop.payment.retries'],
  ['a part inside one that has no diagram', 'shop.bank.vault'],
  ['a group without an ID of its own', 'sys.subGraph0'],
])
  test('a task can’t change ' + what, () => {
    const untitled = system('flowchart LR', 'subgraph Two words', 'a --> b', 'end')
    const written = plan(`%%@changes a «${path}»`) + systems + text + untitled
    assert.deepEqual(unresolved(written).slice(0, 2), ['E_REFERENCE', `There is no ${path} in this document.`])
  })

const brokenBody = fence(
  'flowchart LR', 'mermaid payments["Payments"] {', 'flowchart LR', 'charge -->', '}', 'payments --> bank',
  '%%@relay 1', '%%@view shop "Online shop"',
)
for (const [what, path, markdown, name] of [
  ['a diagram with an error', 'shop.orders', shop.replace('bank[Card<br/>provider]', '['), 'shop'],
  ['a part of an inner diagram with an error', 'shop.payments.retries', shop + brokenPart, 'shop.payments'],
  ['a part of a diagram with an error, written inside its part', 'shop.payments.charge', brokenBody,
    'shop.payments'],
])
  test(what + ' is said to be broken, and not missing', () => {
    assert.deepEqual(unresolved(plan(`%%@changes a «${path}»`) + text + markdown, 1), failed(name))
  })

test('an error in a diagram isn’t said about a part whose ID only starts the same', () => {
  const written = plan('%%@changes a «sys.payments.y»') + text +
    system('flowchart LR', 'pay --> payments') + fence('flowchart LR', 'x --> [', '%%@relay 1', '%%@view sys.pay')
  assert.deepEqual(unresolved(written, 1)[1], 'There is no sys.payments.y in this document.')
})

const noName = ['E_REFERENCE', "This plan has no name, so a reader couldn't come back to it.",
  'Add %%@view plan under %%@relay 1.']
const twoLinks = ['E_CONFLICT', 'This task already has a link of its own.', 'Remove %%@changes or the click line.']
const click = 'click a href "/plan"'
const unnamedPlan = (...lines) => fence('gantt', '%%@relay 1', ...lines, ...tasks)
const insideTask = fence('flowchart LR', 'x --> y', '%%@relay 1', '%%@view plan.a')

for (const [what, markdown, words] of [
  ['a plan without a name', unnamedPlan('«%%@changes a shop.orders»'), noName],
  ['a plan without a name before a second link', unnamedPlan('«%%@changes a shop.orders»', click), noName],
  ['a plan that shares its name with another plan', plan('«%%@changes a shop.orders»') + text + plan(),
    ['E_CONFLICT', "Two diagrams are called plan, so a reader couldn't come back to this one.",
      'Give one of them another name in %%@view.']],
  ['a task with a diagram inside', plan('«%%@changes a shop.orders»') + insideTask,
    ['E_CONFLICT', 'This task already opens a diagram of its own.', 'Remove %%@changes or the diagram at plan.a.']],
  ['a task with a diagram inside before its wrong path', plan('«%%@changes a shop.payment»') + insideTask,
    ['E_CONFLICT', 'This task already opens a diagram of its own.', 'Remove %%@changes or the diagram at plan.a.']],
  ['a task with an address', plan('«%%@changes a shop.orders»', click), twoLinks],
  ['a task with an address before its wrong path', plan('«%%@changes a shop.payment»', click), twoLinks],
])
  test(what + ' is refused at the whole command', () => {
    assert.deepEqual(unresolved(markdown + text + systems), words)
  })

test('an address or a diagram on another task doesn’t matter', () => {
  const others = plan('%%@changes a shop.payments shop.bank', 'click b href "/plan"')
  assert.deepEqual(changesIn(others + text + shop), twoParts)
  const inB = insideTask.replace('plan.a', 'plan.b')
  assert.deepEqual(changesIn(linked + inB + text + shop), twoParts)
})

// Where a document puts things.

const indented = (markdown, first, rest) =>
  markdown.trimEnd().split('\n').map((line, index) => (index ? rest : first) + line).join('\n') + '\n'
const wrong = plan('%%@changes a shop.orders «shop.payment»')
for (const [where, markdown] of [
  ['a quote', indented(wrong, '> ', '> ') + text + shop],
  ['a list', indented(wrong, '- ', '  ') + text + shop],
  ['a document with Windows line endings', (wrong + text + shop).replaceAll('\n', '\r\n')],
  ['a part of another diagram', fence('flowchart LR', 'mermaid launch["Launch"] {', 'gantt',
    '%%@relay 1', '%%@changes a shop.orders «shop.payment»', ...tasks, '}', 'launch --> team',
    '%%@relay 1') + text + shop],
])
  test('the place of a wrong path is exact in ' + where, () => {
    assert.deepEqual(unresolved(markdown), none('shop.payment', 'Did you mean shop.payments?'))
  })

test('the line to paste has no trace of Windows line endings', () => {
  const source = ['gantt', '%%@relay 1', '%%@changes «"Cut it"» shop', plain, 'Cut it :24d', 'Test :t, 2027-03-01, 1d']
  assert.deepEqual(refused(source.join('\r\n'))[2], 'Write it as Cut it :cut, after retries, 24d')
})

for (const [where, first, rest] of [['a quote', '> ', '> '], ['a list', '- ', '  ']])
  test('a system in ' + where + ' is found', () => {
    assert.deepEqual(changesIn(linked + text + indented(shop, first, rest)), twoParts)
  })

test('a wrong line leaves the plan, its other tasks and the shop as they were', () => {
  const markdown = plan('%%@changes a shop.payment', '%%@changes b shop.orders') + text + shop
  const { roots, blocks, diagnostics } = value(compileDocument(markdown))
  assert.equal(diagnostics.length, 1)
  assert.deepEqual(blocks.map(({ disposition }) => disposition), ['selected', 'selected'])
  assert.deepEqual(roots.map(({ path }) => path), ['plan', 'shop'])
  assert.deepEqual(roots[0].views[0].plan.tasks, [
    { id: 'a', from: '2027-01-11', to: '2027-01-21' },
    { id: 'b', from: '2027-01-21', to: '2027-01-23', changes: {
      view: 'shop', parts: [orders], paths: [{ path: 'shop.orders', name: 'Orders' }],
    } },
  ])
})

test('every wrong line is reported', () => {
  const markdown = plan('%%@changes a shop.payment', '%%@changes b mail') + text + shop
  const { diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(diagnostics.map(({ range }) => textAt(markdown, range)).sort(), ['mail', 'shop.payment'])
})

test('a strict build stops at a wrong line', () => {
  const result = compileDocument(plan('%%@changes a shop.payment') + shop, { strict: true })
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['E_REFERENCE'])
})
