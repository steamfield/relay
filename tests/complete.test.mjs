/** Suggestions and help as an author types into a Markdown document. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { completionsAt, explainAt } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { commands } from '../dist/source/arguments.mjs'

const fence = (body) => ['```mermaid', body, '```'].join('\n')
const at = (draft) => completionsAt(draft.replace('|', ''), draft.indexOf('|'))
const texts = (draft) => at(draft).map(({ text }) => text).sort()
const flow = (line) => fence('flowchart LR\napi[Orders<br/>API] pay@--> bank --> db\nalone\n%%@relay 1\n' + line)

const diagrams = [
  'flowchart LR\na --> b', 'sequenceDiagram\nparticipant a', 'stateDiagram-v2\na --> b',
  'erDiagram\nCustomer', 'classDiagram\nclass Customer', 'gantt\nBuild :task, 2027-01-01, 2d',
  'pie\n"A" : 1', 'xychart-beta\nbar [1,2]', 'mindmap\n  Shop', 'timeline\n  2025 : Start',
  'gitGraph\n  commit',
]

// A missing argument or a misplaced action means the parser recognized the command for this type.
for (const graph of diagrams) {
  test(graph.split('\n')[0] + ' offers exactly the commands its parser recognizes', () => {
    const accepted = []
    for (const name of commands) {
      // The parser knows it in a Gantt chart, and refuses every color because the chart has none to name.
      if (name === 'legend' && graph.startsWith('gantt')) continue
      const body = graph + '\n%%@relay 1' + (name === 'relay' ? '' : '\n%%@' + name)
      const compiled = compileDocument(fence(body))
      assert.ok(compiled.ok)
      const error = compiled.value.diagnostics.find((d) => d.severity === 'error')
      if (name === 'relay') assert.equal(error, undefined)
      if (error?.code !== 'E_UNSUPPORTED') accepted.push(name)
    }
    assert.deepEqual(texts(fence(graph + '\n%%@|')), accepted.sort())
  })
}

test('send lists only linked parts and only direct neighbors after the arrow', () => {
  assert.deepEqual(texts(flow('%%@send |')), ['api', 'bank', 'db'])
  assert.deepEqual(texts(flow('%%@send api -> |')), ['bank'])
  assert.deepEqual(texts(flow('%%@send "bank" -> |')), ['api', 'db'])
  assert.deepEqual(texts(flow('%%@send bank -> api via |')), ['pay'])
})

test('state sends follow arrows and name the start mark', () => {
  const state = (line) => fence('stateDiagram\n[*] --> open\nopen --> paid\n%%@relay 1\n' + line)
  assert.deepEqual(texts(state('%%@send |')), ['open', 'start'])
  assert.deepEqual(texts(state('%%@send open -> |')), ['paid'])
})

test('the replacement ends at the cursor and the visible name fits on one line', () => {
  const draft = flow('%%@state ap|rest')
  const end = draft.indexOf('|')
  assert.deepEqual(at(draft).find((item) => item.label === 'api'), {
    label: 'api', text: 'api', detail: 'Orders API', kind: 'part', range: { start: end - 2, end },
  })
})

test('fixed values survive a broken graph but its parts do not', () => {
  const broken = (line) => fence('flowchart LR\na -->\n%%@relay 1\n' + line)
  assert.ok(texts(broken('%%@|')).includes('step'))
  assert.deepEqual(texts(broken('%%@state |')), [])
  assert.deepEqual(texts(broken('%%@state api |')), ['done', 'failed', 'idle', 'running', 'waiting'])
  assert.deepEqual(texts(broken('%%@kind api |')), ['client', 'external', 'gateway', 'host', 'queue', 'service', 'worker'])
  assert.deepEqual(texts(broken('%%@send a -> b "Pay now" |')), ['attention', 'blocked'])
})

test('poster lists steps even when they appear later', () => {
  assert.deepEqual(texts(flow('%%@poster |\n%%@step pay "Pay"\n%%@step wait "Wait"')), ['pay', 'wait'])
})

test('a quoted ID reads back as the same participant', () => {
  for (const id of ['api.v2', 'card provider', 'a"b']) {
    const draft = fence('sequenceDiagram\nparticipant ' + id + '\n%%@relay 1\n%%@subtitle | "Team"')
    assert.deepEqual(texts(draft), [JSON.stringify(id)])
    const read = compileDocument(draft.replace('|', texts(draft)[0]))
    assert.deepEqual(read.value.diagnostics, [])
    assert.equal(read.value.roots[0].views[0].nodes[0].subtitle, 'Team')
  }
})

test('a nested view offers its own parts even at the end of its body', () => {
  const draft = fence('flowchart LR\nouter --> x\nmermaid x {\nflowchart LR\ninner\n%%@relay 1\n%%@state |\n}\n%%@relay 1')
  assert.deepEqual(texts(draft), ['inner'])
})

const shop = fence('flowchart LR\norders --> api[Orders API]\nstripe.v2\n%%@relay 1\n%%@view shop "Shop"')
const child = (line) => shop + '\n' + fence('flowchart LR\nlocal --> a --> api\n%%@relay 1\n%%@view shop.orders\n' + line)

test('a separate child fence inherits names and offers earlier paths only for parts it can borrow', () => {
  assert.deepEqual(texts(child('%%@same a shop.|')), ['shop."stripe.v2"'])
  const draft = child('%%@same a shop."stripe.v2"\n%%@state |')
  assert.deepEqual(at(draft).map(({ detail }) => detail), ['local', 'stripe.v2', 'Orders API'])
})

test('a mistake in another fence or an unfinished view line keeps the parts', () => {
  const typo = shop.replace('%%@view shop', '%%@kind api servic\n%%@view shop')
  assert.deepEqual(texts(child('%%@state |').replace(shop, typo)), ['a', 'api', 'local'])
  assert.deepEqual(texts(fence('flowchart LR\na --> b\n%%@relay 1\n%%@view\n%%@state |')), ['a', 'b'])
})

test('fifty ordinary diagrams above a marked one leave its suggestions alone', () => {
  const ordinary = (fence('flowchart LR\na --> b') + '\n\n').repeat(50)
  assert.deepEqual(texts(ordinary + flow('%%@state |')), ['alone', 'api', 'bank', 'db'])
})

test('changes lists named tasks and paths in a later system', () => {
  const plan = (line) => fence('gantt\nBuild :task, 2027-01-01, 2d\n%%@relay 1\n%%@view plan\n' + line) + '\n' + shop
  assert.deepEqual(texts(plan('%%@changes |')), ['task'])
  assert.deepEqual(texts(plan('%%@changes task |')), ['shop', 'shop."stripe.v2"', 'shop.api', 'shop.orders'])
})

test('a broken command beside a draft in a quoted list preserves CRLF offsets', () => {
  const draft = '> - ' + flow('%%@oops\n%%@state a|').replaceAll('\n', '\r\n>   ')
  const end = draft.indexOf('|')
  assert.deepEqual(at(draft).find(({ label }) => label === 'api').range, { start: end - 1, end })
})

test('hover covers only the command and explains its form in one sentence', () => {
  const doc = flow('%%@state api done')
  const start = doc.indexOf('%%@state')
  const help = explainAt(doc, start + 4)
  assert.deepEqual(help.range, { start, end: start + 8 })
  assert.match(help.form, /^%%@state <part> <state>/)
  assert.match(help.summary, /^[^.]+\.$/)
  assert.equal(explainAt(doc, start + 8), undefined)
  assert.equal(explainAt(doc, doc.indexOf('api done')), undefined)
})

function silent(markdown, offset) {
  assert.deepEqual(completionsAt(markdown, offset), [])
  assert.equal(explainAt(markdown, offset), undefined)
}

test('prose, graph lines, quoted text and other languages stay quiet', () => {
  for (const draft of ['%%@st|ate', flow('a[%%@st|ate]'), flow('%%@state "api|'), flow('%%@summary "text|'),
    flow('%%@st|ate').replace('mermaid', 'js'), flow('%%@unknown |')])
    silent(draft.replace('|', ''), draft.indexOf('|'))
})

test('invalid offsets, broken Unicode, unclosed and oversized fences stay quiet', () => {
  const doc = flow('%%@state api done')
  for (const offset of [-1, doc.length + 1, 1.5]) silent(doc, offset)
  const pair = flow('%%@state a𐀀')
  silent(pair, pair.indexOf('𐀀') + 1)
  for (const bad of [doc + '\uD800', doc.slice(0, -3), doc.replace('alone', 'é'.repeat(17000))])
    silent(bad, bad.indexOf('%%@state') + 4)
})

test('subtitles name tables and classes with spaces in their IDs', () => {
  for (const graph of ['erDiagram\n"Order item"', 'classDiagram-v2\nclass `Order item`']) {
    assert.deepEqual(texts(fence(graph + '\n%%@relay 1\n%%@subtitle |')), ['"Order item"'])
  }
})

test('rows skip neighbors already listed and owner allows release', () => {
  assert.deepEqual(texts(flow('%%@rows bank api |')), ['db'])
  assert.deepEqual(texts(flow('%%@owner bank |')), ['-', 'api', 'db'])
})

test('a sequence inside a flowchart keeps its own commands even with a broken message', () => {
  const doc = fence('flowchart LR\nmermaid x {\nsequenceDiagram\na->>\n%%@|\n}\n%%@relay 1')
  assert.ok(texts(doc).includes('take'))
  assert.ok(!texts(doc).includes('send'))
})
