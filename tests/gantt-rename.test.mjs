/** A new name for a part that reaches every plan that changes it, and new names for the tasks themselves. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkMarkdown, describe, partAt, renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { document, value } from './fixtures.mjs'
import { plan as tenTasks } from './gantt-fixtures.mjs'

const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const chart = (path, ...lines) => fence('gantt', '%%@relay 1', '%%@view ' + path, ...lines)
const flowchart = (path, ...graph) => fence('flowchart LR', ...graph, '%%@relay 1', '%%@view ' + path)
/** Two runs need words between them. Without them, a diagram could be read as part of the one above. */
const apart = (...runs) => runs.join('\nBetween.\n\n')

/** The part named where `|` stands in the text, which must be in the document once. */
function named(markdown, text, options) {
  const plain = text.replace('|', '')
  assert.equal(markdown.split(plain).length, 2, plain)
  const compiled = value(compileDocument(markdown, options))
  return { compiled, part: partAt(compiled, markdown.indexOf(plain) + text.indexOf('|')) }
}
/** Renames what is named where `|` stands. */
function rename(markdown, text, next, options) {
  const { compiled, part } = named(markdown, text, options)
  assert.ok(part, 'Nothing is named at ' + text)
  return renamePart(compiled, part, next)
}
const renamed = (...args) => value(rename(...args)).markdown

/** Every error as its code and the source it points at. A refusal gives errors and no text. */
function refusal(markdown, ...args) {
  const result = rename(markdown, ...args)
  assert.deepEqual([result.ok, Object.keys(result)], [false, ['ok', 'diagnostics']])
  return result.diagnostics.map(({ code, range }) => [code, markdown.slice(range.start, range.end)])
}

// A part of a system, renamed from anywhere.

const example = document('Examples/plan')
const exampleWithCharges = example
  .replaceAll('shop.payments', 'shop.charges')
  .replace('payments[Payments]', 'charges[Payments]')
  .replace('payments --> bank', 'charges --> bank')

for (const [place, text] of [
  ['the shop', ' |payments[Payments]'],
  ['the path of the diagram inside it', '%%@view shop.pay|ments'],
  ['a task that changes it', '%%@changes provider shop.pay|ments'],
  ['the only path of another task', '%%@changes retries shop.payments|'],
])
  test('a part renamed from ' + place + ' changes in both diagrams of the shop and in the plan', () => {
    assert.equal(renamed(example, text, 'charges'), exampleWithCharges)
  })

test('a neighbor renamed from the inner diagram changes in the plan too', () => {
  const expected = example
    .replace('shop.bank', 'shop.acquirer')
    .replaceAll('bank[Card provider]', 'acquirer[Card provider]')
    .replace('payments --> bank', 'payments --> acquirer')
    .replace('retries --> bank', 'retries --> acquirer')
  assert.equal(renamed(example, 'charge --> ba|nk[Card provider]', 'acquirer'), expected)
})

test('the edits are in source order across the plan and the shop, and give the same document', () => {
  const { edits, markdown } = value(rename(example, ' |payments[Payments]', 'charges'))
  assert.deepEqual(
    edits.map(({ range, text }) => [example.slice(range.start, range.end), text, range.line]),
    [12, 13, 27, 28, 42].map((line) => ['payments', 'charges', line]),
  )
  let source = example
  for (const { range, text } of edits.toReversed())
    source = source.slice(0, range.start) + text + source.slice(range.end)
  assert.equal(source, markdown)
})

const shop = (ID, inPath = ID) =>
  flowchart('shop "Shop"', `web[Website] --> ${ID}[Payments]`, `${ID} --> bank[Bank]`) +
  flowchart('shop.' + inPath, 'charge[Charge card] --> retries[Retries]')
const plan = (path, name = 'plan') =>
  chart(name, 'Move :move, 2027-01-04, 5d', `%%@changes move ${path}`)

for (const [order, place] of [
  ['above', (ID) => apart(plan('shop.' + ID), shop(ID))],
  ['below', (ID) => apart(shop(ID), plan('shop.' + ID))],
  ['above and below', (ID) => apart(plan('shop.' + ID), shop(ID), plan('shop.bank shop.' + ID, 'later'))],
])
  test('a longer and a shorter name reach a plan ' + order + ' the shop', () => {
    for (const next of ['customer-payments', 'pay'])
      assert.equal(renamed(place('payments'), ' --> |payments[Payments]', next), place(next))
  })

test('a plan inside a part of the shop follows a new name for its neighbor, and for the part it is in', () => {
  const source = (pay, launch) =>
    flowchart('shop "Shop"', `${pay}[Payments] --> bank[Bank]`, `${launch}[Launch]`) +
    plan('shop.' + pay, 'shop.' + launch)
  const markdown = source('payments', 'launch')
  assert.equal(renamed(markdown, '|payments[Payments]', 'charges'), source('charges', 'launch'))
  assert.equal(renamed(markdown, '%%@changes move shop.pay|ments', 'charges'), source('charges', 'launch'))
  assert.equal(renamed(markdown, '%%@view shop.lau|nch', 'opening'), source('payments', 'opening'))
})

test('a part named at two depths of one path is renamed only at its own', () => {
  const source = (outer, inner) =>
    apart(
      plan(`shop.${outer}.${inner}`),
      flowchart('shop "Shop"', `${outer}[Payments] --> bank`) + flowchart('shop.' + outer, `${inner}[Charge] --> log`),
    )
  const markdown = source('pay', 'pay')
  for (const text of ['|pay[Payments]', '%%@changes move shop.p|ay.pay'])
    assert.equal(renamed(markdown, text, 'charges'), source('charges', 'pay'))
  for (const text of ['|pay[Charge]', '%%@changes move shop.pay.p|ay'])
    assert.equal(renamed(markdown, text, 'charges'), source('pay', 'charges'))
})

test('a part with the name of its diagram is renamed, and the name of the diagram stays', () => {
  const source = (ID) => apart(plan('shop.' + ID), flowchart('shop "Shop"', `${ID}[Shop floor] --> bank`))
  assert.equal(renamed(source('shop'), '|shop[Shop floor]', 'floor'), source('floor'))
})

test('a part and a task with the same ID are renamed one at a time', () => {
  const source = (task, part) =>
    apart(
      chart('plan', `Move :${task}, 2027-01-04, 5d`, `%%@changes ${task} shop.${part}`),
      flowchart('shop "Shop"', `${part}[Orders] --> bank`),
    )
  const markdown = source('orders', 'orders')
  assert.equal(renamed(markdown, '|orders[Orders]', 'sales'), source('orders', 'sales'))
  assert.equal(renamed(markdown, 'Move :|orders', 'move'), source('move', 'orders'))
})

test('a new name with a dot gets quotes in the plan, and a plain one loses them', () => {
  const source = (ID, inPath) => apart(plan('shop.bank shop.' + inPath), shop(ID, inPath))
  const plain = source('payments', 'payments')
  const quoted = source('pay.v2', '"pay.v2"')
  assert.equal(renamed(plain, ' --> |payments[Payments]', 'pay.v2'), quoted)
  assert.equal(renamed(quoted, '%%@changes move shop.bank shop."pay|.v2"', 'payments'), plain)
})

test('a table with a space in its new name gets quotes in the plan', () => {
  const source = (name) =>
    apart(
      plan('stock.' + name),
      fence('erDiagram', `order ||--|{ ${name} : holds`, '%%@relay 1', '%%@view stock "Stock"'),
    )
  assert.equal(renamed(source('item'), '%%@changes move stock.it|em', 'Order line'), source('"Order line"'))
})

test('a group that a task changes is renamed in the plan', () => {
  const source = (ID) =>
    apart(plan('shop.' + ID), flowchart('shop "Shop"', `subgraph ${ID}[Back office]`, 'a --> b', 'end'))
  assert.equal(renamed(source('office'), 'subgraph off|ice', 'staff'), source('staff'))
})

test('a part without a label is renamed, though the plan then shows its new ID', () => {
  const source = (ID) => apart(plan('shop.' + ID), flowchart('shop "Shop"', `web --> ${ID}`))
  assert.equal(renamed(source('payments'), 'web --> |payments', 'charges'), source('charges'))
})

test('a plan in a quote with CRLF lines keeps every other byte', () => {
  const quoted = (ID) =>
    apart(plan('shop.' + ID), shop(ID)).trimEnd().replace(/^/gm, '> ').replaceAll('\n', '\r\n')
  for (const host of ['markdown-it', 'remark'])
    assert.equal(renamed(quoted('payments'), '|payments[Payments]', 'charges', { host }), quoted('charges'))
})

// What a cursor names in a plan.

for (const [order, runs] of [['above', [0, 1]], ['below', [1, 0]]])
  test('a cursor in %%@changes names the task or the part, in the run that has it, with the plan ' + order, () => {
    const plans = chart('plan', 'Move :move, 2027-01-04, 5d', '%%@changes move shop.payments.retries shop."bank"')
    const system =
      flowchart('shop "Shop"', 'payments[Payments] --> bank[Bank]') + flowchart('shop.payments', 'retries --> log')
    const markdown = order === 'above' ? apart(plans, system) : apart(system, plans)
    const [ofPlan, ofShop] = runs
    for (const [text, expected] of [
      ['%%@changes mo|ve', [ofPlan, 'plan', 'move', 'move']],
      ['shop.|payments.retries', [ofShop, 'shop', 'payments', 'payments']],
      ['shop.payments.retr|ies', [ofShop, 'shop.payments', 'retries', 'retries']],
      ['shop."ba|nk"', [ofShop, 'shop', 'bank', '"bank"']],
    ]) {
      const { root, view, id, range } = named(markdown, text).part ?? { range: {} }
      assert.deepEqual([root, view, id, markdown.slice(range.start, range.end)], expected, text)
    }
    assert.equal(named(markdown, 'move sh|op.payments').part, undefined)
  })

// A task, renamed from anywhere.

/** `inCommand` is the task's ID as a command spells it. */
const tasks = (ID, inCommand = ID) =>
  apart(
    chart(
      'plan',
      `%%@changes ${inCommand} shop.move`,
      `%%@subtitle ${inCommand} "move"`,
      'title move',
      'section move',
      'Prepare :first, 2027-01-04, 2d',
      `move :crit, ${ID}, after first, 5d`,
      `Test :test, after ${ID}, 5d`,
      `Tidy :tidy, 2027-01-04, until ${ID} test`,
      `Open :milestone, open, after first ${ID}, 0d`,
      'Remove :remove, after test, 1d',
      `click tidy,${ID} call move()`,
    ),
    flowchart('shop "Shop"', 'move[move] --> bank'),
  )

for (const [place, text] of [
  ['its declaration', 'move :crit, |move'],
  ['after', 'after |move, 5d'],
  ['until', 'until mo|ve test'],
  ['click', 'click tidy,mo|ve'],
  ['%%@changes', '%%@changes mo|ve'],
  ['%%@subtitle', '%%@subtitle move|'],
])
  test('a task renamed from ' + place + ' changes wherever the plan names it, and equal text stays', () => {
    assert.equal(renamed(tasks('move'), text, 'provider'), tasks('provider'))
  })

test('a task with a diagram inside is renamed with the path of that diagram', () => {
  const source = (ID) =>
    chart('plan', `Move :${ID}, 2027-01-04, 5d`, 'Test :test, 2027-01-11, 1d') +
    flowchart('plan.' + ID, 'sign --> pay')
  assert.equal(renamed(source('move'), 'Move :mo|ve', 'provider'), source('provider'))
})

for (const [name, inCommand = name] of [['end'], ['click'], ['style'], ['été', '"été"']])
  test(`a task can be called ${name}, which Mermaid takes in a plan`, () => {
    assert.equal(renamed(tasks('move'), 'move :crit, |move', name), tasks(name, inCommand))
  })

test('a part of the shop keeps the rules of its own diagram when it is renamed from the plan', () => {
  const markdown = apart(plan('shop.payments'), shop('payments'))
  const { ok, diagnostics } = rename(markdown, '%%@changes move shop.pay|ments', 'style')
  assert.deepEqual([ok, diagnostics.map(({ code }) => code)], [false, ['E_UNSUPPORTED']])
  assert.match(diagnostics[0].message, /^The flowchart shop /)
})

const syntax = 'Mermaid reads part of this task ID as syntax.'
for (const [what, name, reason] of [
  ['done, which is a mark', 'done', syntax],
  ['crit, which is a mark', 'crit', syntax],
  ['two names with a comma', 'a,b', syntax],
  ['two names with a blank', 'a b', "A task ID can't have a blank in it."],
  ['nothing', '', 'Expected a name on one line.'],
])
  test('a task can’t be called ' + what, () => {
    const markdown = tasks('move')
    const { ok, diagnostics } = rename(markdown, 'move :crit, |move', name)
    assert.deepEqual(
      [ok, diagnostics.map(({ code, message }) => [code, message.replaceAll('’', "'")])],
      [false, [['E_SYNTAX', reason]]],
    )
  })

test('a name that would end the line of a task is refused, and not by the rules of a flowchart', () => {
  const { ok, diagnostics } = rename(tasks('move'), 'move :crit, |move', 'a;b')
  assert.deepEqual([ok, diagnostics.map(({ code }) => code)], [false, ['E_SYNTAX']])
  assert.doesNotMatch(diagnostics[0].message + diagnostics[0].repair, /flowchart|node|arrow/)
})

// Renames that are refused as a whole.

test('a task can’t take the ID of another task', () => {
  const markdown = chart('plan', 'Move :move, 2027-01-04, 5d', 'Test :test, 2027-01-11, 1d')
  assert.deepEqual(refusal(markdown, 'Move :|move', 'test'), [['E_CONFLICT', 'move']])
})

test('a task can’t take a name that would move the end of another', () => {
  // Without an ID of its own the sale is task1 to Mermaid, until a task takes that name.
  const markdown = chart(
    'plan',
    'Sale :vert, 2027-02-01, 0d',
    'Move :move, 2027-01-04, until task1',
    'Test :test, 2027-01-20, 1d',
  )
  assert.deepEqual(refusal(markdown, 'Test :|test', 'task1'), [['E_CONFLICT', 'test']])
})

test('a part can’t take the ID of its neighbor, from the shop or from the plan', () => {
  const markdown = apart(plan('shop.payments'), shop('payments'))
  for (const text of [' --> |payments[Payments]', '%%@changes move shop.pay|ments']) {
    const { ok, diagnostics } = rename(markdown, text, 'bank')
    const word = (at) => at && markdown.slice(at.start, at.end)
    assert.equal(ok, false)
    assert.deepEqual(diagnostics.map(({ code, range, message, related }) =>
      [code, word(range), message, word(related)]), [
      ['E_CONFLICT', 'payments', 'The ID bank already means another part in or around shop.', 'bank'],
    ])
  }
})

test('a name that fits the shop and makes the plan too long is refused', () => {
  const lines = ['Move :move, 2027-01-04, 5d', '%%@changes move shop.payments']
  const short = chart('plan', ...lines, '%% ')
  const body = short.length - '```mermaid\n```\n'.length
  // A fence holds 32,768 characters. This one has room for four more.
  const full = chart('plan', ...lines, '%% ' + 'x'.repeat(32764 - body))
  const markdown = apart(full, shop('payments'))
  const same = apart(full.replace('shop.payments', 'shop.receipts'), shop('receipts'))
  assert.equal(renamed(markdown, ' --> |payments[Payments]', 'receipts'), same)
  assert.deepEqual(refusal(markdown, ' --> |payments[Payments]', 'customer-payments'), [['E_LIMIT', 'payments']])
})

const brokenDate = 'Test :test, 2027-13-01, 1d'
for (const [what, broken, expected] of [
  ['a wrong date', [brokenDate, '%%@changes test shop.payments'], ['E_SYNTAX', '2027-13-01']],
  ['a wrong date and a quoted path', [brokenDate, '%%@changes test "shop"."payments"'], ['E_SYNTAX', '2027-13-01']],
  [
    'a task without an ID',
    ['Cut the time :2027-01-04, 1d', '%%@changes "Cut the time" shop.payments'],
    ['E_REFERENCE', '"Cut the time"'],
  ],
  [
    'another path that leads nowhere',
    [
      'Test :test, 2027-01-04, 1d',
      'Cut :cut, 2027-01-04, 1d',
      '%%@changes test shop.payments',
      '%%@changes cut shop.bamk',
    ],
    ['E_REFERENCE', 'shop.bamk'],
  ],
])
  test('a plan that names the shop and has ' + what + ' stops a rename in the shop', () => {
    const [plans, system] = [chart('plan', ...broken), shop('payments')]
    for (const markdown of [apart(plans, system), apart(system, plans)])
      assert.deepEqual(refusal(markdown, ' --> |payments[Payments]', 'charges'), [expected])
  })

for (const [what, broken] of [
  ['names nothing', chart('other', brokenDate)],
  ['names another diagram', chart('other', brokenDate, '%%@changes test mail.payments')],
  ['names a diagram whose name starts the same', chart('other', brokenDate, '%%@changes test shop-old.payments')],
  ['is a flowchart', flowchart('other "Other"', 'page[Page')],
])
  test('an error in a diagram that ' + what + ' doesn’t stop a rename in the shop and its plan', () => {
    const source = (ID) => apart(plan('shop.' + ID), shop(ID), broken)
    assert.equal(renamed(source('payments'), ' --> |payments[Payments]', 'charges'), source('charges'))
  })

test('an error in the shop doesn’t stop a rename in a plan that doesn’t name it', () => {
  const source = (ID) => apart(chart('plan', `Move :${ID}, 2027-01-04, 5d`), flowchart('shop "Shop"', 'page[Page'))
  assert.equal(renamed(source('move'), 'Move :|move', 'provider'), source('provider'))
})

// Diagrams that share a name.

test('a part of the same name in another diagram keeps it, and so does the task that changes that one', () => {
  const source = (ID) =>
    apart(
      chart(
        'plan',
        'Move :move, 2027-01-04, 5d',
        'Write :write, 2027-01-04, 5d',
        `%%@changes move shop.${ID}`,
        '%%@changes write mail.payments',
      ),
      shop(ID),
      flowchart('mail "Mail"', 'payments[Receipts] --> sender'),
    )
  assert.equal(renamed(source('payments'), ' --> |payments[Payments]', 'charges'), source('charges'))
  assert.equal(renamed(source('payments'), '%%@changes move shop.pay|ments', 'charges'), source('charges'))
})

const twoShops = (path, first, second) =>
  apart(
    plan(path),
    flowchart('shop "Shop"', `${first}[Payments] --> bank`),
    flowchart('shop "Shop"', `${second}[Paying] --> bank`),
    flowchart('mail "Mail"', 'payments[Receipts] --> sender'),
  )

test('with two diagrams called shop and a plan about neither, only the one that was asked for changes', () => {
  const source = (...IDs) => twoShops('mail.payments', ...IDs)
  const markdown = source('payments', 'payments')
  assert.equal(renamed(markdown, '|payments[Payments]', 'charges'), source('charges', 'payments'))
  assert.equal(renamed(markdown, '|payments[Paying]', 'charges'), source('payments', 'charges'))
})

test('a plan that could mean either of two diagrams called shop stops a rename in both', () => {
  const markdown = twoShops('shop.payments', 'payments', 'payments')
  for (const text of ['|payments[Payments]', '|payments[Paying]'])
    assert.deepEqual(refusal(markdown, text, 'charges'), [['E_CONFLICT', 'shop.payments']])
})

// What an author is told.

test('a description counts the tasks of a plan as tasks, and as parts in the total', async () => {
  const markdown = apart(
    fence(tenTasks.source + '%%@relay 1\n%%@view plan'),
    flowchart('shop "Shop"', 'launch[Launch] --> bank') + chart('shop.launch', 'Open :open, 2027-01-04, 1d'),
  )
  const summary = value(await checkMarkdown(markdown))
  assert.deepEqual(summary.diagrams.flat().map(({ type, parts }) => [type, parts]), [
    ['gantt', 10], [undefined, 2], ['gantt', 1],
  ])
  const text = describe('shop.md', summary)
  assert.match(text, /^shop\.md: 3 diagrams, 13 parts, /)
  assert.match(text, /^ {2}plan +10 tasks +\d+ x \d+/m)
  assert.match(text, /^ {4}shop\.launch +1 task +\d+ x \d+/m)
})
