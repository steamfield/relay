/** Reading a Gantt chart: tasks, sections, markers, settings, commands, refusals, and plans in a document. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import { longPlan, plan } from './gantt-fixtures.mjs'

const relay = '%%@relay 1\n'
const one = 'Write :a, 2027-01-04, 5d\n'
const textAt = (source, range) => range && source.slice(range.start, range.end)
const read = (body) => value(parse('gantt\n' + body))
const viewOf = (body) => value(toView(read(body)))
/** These fields of each item, as rows. */
const rows = (items, ...keys) => items.map((item) => keys.map((key) => item[key]))
const lines = (count, line) => Array.from({ length: count }, (_, index) => line(index + 1)).join('\n') + '\n'
const codes = (body) => rows(read(body).warnings, 'code').flat()
/** The plan writes its messages with a straight apostrophe, and Relay's have a curly one. */
const straight = (text) => text.replaceAll('’', "'")

/** A source where « and » stand around the text a problem has to point at. */
function marked(written) {
  const start = written.indexOf('«')
  const source = written.replace(/[«»]/g, '')
  const line = source.slice(0, start).split('\n').length
  return { source, at: [start, written.indexOf('»') - 1, line, start - source.lastIndexOf('\n', start - 1)] }
}

/** The only problem in a chart. */
function problem(source) {
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, message, repair, range }] = parsed.diagnostics
  assert.ok(message && repair)
  const { start, end, line, column } = range
  return { code, message: straight(message), repair: straight(repair), at: [start, end, line, column] }
}

/** Checks the code and the exact place, and returns the words. */
function refused(body, code) {
  const { source, at } = marked('gantt\n' + body)
  const found = problem(source)
  assert.deepEqual([found.code, found.at], [code, at], found.message)
  return found
}

for (const [size, { source, view }] of [['ten tasks', plan], ['26 tasks and a marker', longPlan]])
  test('a plan of ' + size + ' gives the complete view before layout', () => {
    assert.deepEqual(value(toView(value(parse(source)))), view)
  })

// What each statement becomes.

for (const [what, written, label] of [
  ['blanks around it', '  Write the plan   ', 'Write the plan'],
  ['a line break', 'Write<br>the<br/>plan', 'Write\nthe\nplan'],
  ['entities', 'Write #quot;it#quot; #amp; go', 'Write "it" & go'],
])
  test('the name of a task with ' + what + ' is text', () => {
    assert.equal(read(written + ':a, 2027-01-04, 5d').nodes[0].label, label)
  })

test('a name ends at the first colon, as in Mermaid', () => {
  assert.deepEqual(rows(read('Q: with: colon :a, 2027-01-04, 5d').nodes, 'id', 'label'), [
    ['with: colon :a', 'Q'],
  ])
})

test('the places of a name and an ID are exact with Windows line endings', () => {
  const source = 'gantt\r\n  section a\r\n  a cut a :crit, a, 2027-01-04, 5d\r\n'
  const [{ labelRange, range }] = value(parse(source)).nodes
  assert.deepEqual([textAt(source, labelRange), labelRange.line, labelRange.column], ['a cut a', 3, 3])
  assert.deepEqual([textAt(source, range), range.column], ['a', 18])
})

for (const id of ['a-b.c', 'été', '計画'])
  test('a task can be called ' + id + ', and a command names it in quotes', () => {
    const { nodes } = read(`Write :${id}, 2027-01-04, 5d\n${relay}%%@subtitle "${id}" "Anna"`)
    assert.deepEqual(rows(nodes, 'id', 'subtitle'), [[id, 'Anna']])
  })

for (const [tags, state] of [
  ['done', { status: 'done' }],
  ['active', { status: 'active' }],
  ['done, active', { status: 'active' }],
  ['active, done', { status: 'active' }],
  ['crit', { critical: true }],
  ['crit, done', { status: 'done', critical: true }],
])
  test('a task marked ' + tags + ' says so', () => {
    const { tasks } = viewOf(`Write :${tags}, a, 2027-01-04, 5d`).plan
    assert.deepEqual(tasks, [{ id: 'a', from: '2027-01-04', to: '2027-01-09', ...state }])
  })

test('a milestone is one day, and can be done', () => {
  assert.deepEqual(viewOf('Open :milestone, done, a, 2027-01-04, 0d').plan.tasks, [
    { id: 'a', from: '2027-01-04', to: '2027-01-04', status: 'done', milestone: true },
  ])
})

test('sections keep their number when one is empty, and two with one name are two', () => {
  const { nodes, groups } = read(
    'First :a, 2027-01-04, 1d\nsection Empty\nsection Work\nSecond :b, 2027-01-04, 1d\n' +
      'section None\nsection Work\nThird :c, 2027-01-04, 1d\nFourth :d, 2027-01-04, 1d\nsection Last',
  )
  assert.deepEqual(rows(groups, 'id', 'label', 'nodes'), [
    ['section 2', 'Work', ['b']], ['section 4', 'Work', ['c', 'd']],
  ])
  assert.deepEqual(rows(nodes, 'id', 'group'), [
    ['a', null], ['b', 'section 2'], ['c', 'section 4'], ['d', 'section 4'],
  ])
})

test('a line break in the name of a section or a marker is a blank', () => {
  const { groups, plan } = viewOf('section Back<br/>office\n' + one + 'Summer<br>sale :vert, 2027-01-05, 0d')
  assert.deepEqual([groups[0].label, plan.markers[0].label], ['Back office', 'Summer sale'])
})

test('a vert is a marker and not a task, and what waits for it has a date and no link', () => {
  const { nodes, edges, plan } = viewOf(
    'section Dates\nSale :vert, sale, 2027-01-05, 0d\nsection Work\nCount :count, after sale, 2d',
  )
  assert.deepEqual([rows(nodes, 'id', 'group'), edges], [[['count', 'section 2']], []])
  assert.deepEqual(plan, {
    tasks: [{ id: 'count', from: '2027-01-05', to: '2027-01-07' }],
    markers: [{ label: 'Sale', at: '2027-01-05' }],
  })
})

test('every after is a link from the earlier task, once a pair, and until is none', () => {
  const { edges } = read(
    'Fix :fix, after test  help test, 1d\nTest :test, 2027-01-04, 5d\nHelp :help, 2027-01-04, 2d\n' +
      'Plan :until fix\nOpen :open, after fix, 1d',
  )
  assert.deepEqual(rows(edges, 'id', 'from', 'to', 'label', 'heavy').sort(), [
    ['fix>open', 'fix', 'open', '', false],
    ['help>fix', 'help', 'fix', '', false],
    ['test>fix', 'test', 'fix', '', false],
  ])
})

for (const [what, body, expected] of [
  ['no format has whole days', one, { tasks: [{ id: 'a', from: '2027-01-04', to: '2027-01-09' }] }],
  [
    'a time in its format has moments',
    'dateFormat YYYY-MM-DD HH:mm\nMeet :a, 2027-01-04 09:30, 45m\nLunch :vert, 2027-01-04 12:00, 0m',
    {
      times: true,
      tasks: [{ id: 'a', from: '2027-01-04T09:30:00.000', to: '2027-01-04T10:15:00.000' }],
      markers: [{ label: 'Lunch', at: '2027-01-04T12:00:00.000' }],
    },
  ],
  [
    'no year in its format is in 2000',
    'dateFormat MM-DD\nMeet :a, 02-28, 2d',
    { without: 'year', tasks: [{ id: 'a', from: '2000-02-28', to: '2000-03-01' }] },
  ],
  [
    'two formats follows the last',
    'dateFormat YYYY-MM-DD\ndateFormat DD-MM-YYYY\nMeet :a, 05-01-2027, 1d',
    { tasks: [{ id: 'a', from: '2027-01-05', to: '2027-01-06' }] },
  ],
  [
    'inclusiveEndDates counts the last day',
    'inclusiveEndDates\nMeet :a, 2027-01-04, 2027-01-08',
    { tasks: [{ id: 'a', from: '2027-01-04', to: '2027-01-09' }] },
  ],
  ['weekday sunday starts weeks there', 'weekday sunday\n' + one, {
    tasks: [{ id: 'a', from: '2027-01-04', to: '2027-01-09' }], week: 0,
  }],
  ['weekday monday says nothing', 'weekday monday\n' + one, {
    tasks: [{ id: 'a', from: '2027-01-04', to: '2027-01-09' }],
  }],
  ['todayMarker off has no line for today', 'todayMarker off\n' + one, {
    tasks: [{ id: 'a', from: '2027-01-04', to: '2027-01-09' }], today: false,
  }],
])
  test('a chart with ' + what, () => {
    assert.deepEqual(viewOf(body).plan, expected)
  })

test('a chart with only times has no date, no days off and no warning', () => {
  const body = 'dateFormat HH:mm\nexcludes weekends\nMeet :a, 09:00, 30m'
  const { times, without, off, tasks } = viewOf(body).plan
  assert.deepEqual([times, without, off], [true, 'date', undefined])
  assert.deepEqual([tasks[0].from, tasks[0].to].map((moment) => moment.slice(10)), [
    'T09:00:00.000', 'T09:30:00.000',
  ])
  assert.deepEqual(read(body).warnings, [])
})

for (const [what, settings, off] of [
  ['days next to each other are one stretch', 'excludes weekends\nexcludes friday', [
    ['2027-01-01', '2027-01-04'], ['2027-01-08', '2027-01-11'], ['2027-01-15', '2027-01-18'],
    ['2027-01-22', '2027-01-25'], ['2027-01-29', '2027-02-01'],
  ]],
  ['a day in includes counts', 'excludes weekends\nincludes 2027-01-09', [
    ['2027-01-02', '2027-01-04'], ['2027-01-10', '2027-01-11'], ['2027-01-16', '2027-01-18'],
    ['2027-01-23', '2027-01-25'], ['2027-01-30', '2027-02-01'],
  ]],
  ['weekend friday is Friday and Saturday', 'excludes weekends\nweekend friday', [
    ['2027-01-01', '2027-01-03'], ['2027-01-08', '2027-01-10'], ['2027-01-15', '2027-01-17'],
    ['2027-01-22', '2027-01-24'], ['2027-01-29', '2027-01-31'],
  ]],
])
  test('days off cover the whole month of a task: ' + what, () => {
    const { off: found } = viewOf(settings + '\nWrite :a, 2027-01-04, 2027-01-08').plan
    assert.deepEqual(rows(found, 'from', 'to'), off)
  })

for (const [setting, again] of [
  ['axisFormat %d', 'axisFormat %m'],
  ['tickInterval 1week', 'tickInterval 1day'],
  ['todayMarker stroke:#f00', undefined],
  ['excludes weekdays', undefined],
])
  test(setting + ' is left out with one warning', () => {
    const body = setting + '\n' + (again ? again + '\n' : '') + one
    const { warnings, plan } = read(body)
    assert.deepEqual(rows(warnings, 'code', 'severity', 'line'), [['W_IGNORED', 'warning', 2]])
    assert.deepEqual(plan, { tasks: [{ id: 'a', from: '2027-01-04', to: '2027-01-09' }] })
  })

test('topAxis changes nothing and needs no warning', () => {
  assert.deepEqual(codes('topAxis\n' + one), [])
})

test('click gives a task its address, and its callback is left out with a warning', () => {
  const body = one + 'Test :b, 2027-01-04, 1d\nclick a href "https://example.com/a"\nclick b call go()'
  const { nodes, warnings } = read(body)
  assert.deepEqual(rows(nodes, 'id', 'href'), [['a', 'https://example.com/a'], ['b', undefined]])
  assert.deepEqual(rows(warnings, 'code', 'message', 'line'), [
    ['W_IGNORED', 'Relay ignores click callbacks.', 5],
  ])
})

test('a click can come before its task', () => {
  assert.equal(read('click a href "/plan"\n' + one).nodes[0].href, '/plan')
})

test('an address that could run a script is refused where it is written', () => {
  refused(one + 'click a href "«javascript:go()»"', 'E_UNSUPPORTED')
})

test('accTitle and accDescr reach the view', () => {
  assert.deepEqual(viewOf('accTitle: The plan\naccDescr {\n  What happens\n  when\n}\n' + one).accessible, {
    title: 'The plan', description: 'What happens when',
  })
})

test('a comment without words and one with words change nothing', () => {
  const { nodes, warnings } = read('%%\n%% Later\n' + one + '%%\nTest :b, after a, 1d\n%% :c, 1d')
  assert.deepEqual([rows(nodes, 'id'), warnings], [[['a'], ['b']], []])
})

// Titles.

const front = '---\ntitle: From the front\n---\n'
for (const [what, source, title] of [
  [
    'takes the quoted one on %%@view first',
    front + 'gantt\ntitle Chart\n' + relay + '%%@view plan "Written"\n' + one, 'Written',
  ],
  [
    'takes the chart’s before the front matter’s',
    front + 'gantt\ntitle Chart\n' + relay + '%%@view plan\n' + one, 'Chart',
  ],
  ['takes the front matter’s last', front + 'gantt\n' + relay + '%%@view plan\n' + one, 'From the front'],
  ['is called Plan with none of them', 'gantt\n' + relay + '%%@view plan\n' + one, 'Plan'],
  ['is called Plan without a name too', 'gantt\n' + one, 'Plan'],
  ['takes the last title, entities and all', 'gantt\ntitle One\n' + one + 'title Fix #35;1', 'Fix #1'],
])
  test('a plan ' + what, () => {
    assert.equal(value(parse(source)).title, title)
  })

test('%%@view with only a name gives a plan its path, and still isn’t enough for a flowchart', () => {
  assert.equal(read(relay + '%%@view plan\n' + one).path, 'plan')
  const source = 'flowchart LR\na --> b\n' + relay + '%%@view shop'
  assert.deepEqual([problem(source).code, problem(source).at[2]], ['E_SYNTAX', 4])
})

// Commands.

test('commands can stand anywhere after the header and name a task below them', () => {
  const { path, summary, nodes, warnings } = read(
    relay + 'title Launch\n%%@view plan\n%%@subtitle test "Anna’s team"\nsection Work\n' + one +
      '%%@summary "What happens when"\nTest :test, after a, 1d',
  )
  assert.deepEqual([path, summary, warnings], ['plan', 'What happens when', []])
  assert.deepEqual(rows(nodes, 'id', 'subtitle'), [['a', ''], ['test', 'Anna’s team']])
})

for (const [what, body] of [
  ['a command above %%@relay', '«%%@summary "Soon"»\n' + relay + one],
  ['%%@view below another command', relay + '%%@summary "Soon"\n' + one + '«%%@view plan»'],
])
  test(what + ' is an error at the command', () => {
    refused(body, 'E_SYNTAX')
  })

test('a subtitle can have 40 characters', () => {
  const subtitle = (count) => one + relay + '%%@subtitle a "' + 'x'.repeat(count) + '"'
  assert.equal(read(subtitle(40)).nodes[0].subtitle.length, 40)
  assert.equal(problem('gantt\n' + subtitle(41)).code, 'E_LIMIT')
})

for (const [what, command] of [
  ['a task that isn’t there', '%%@subtitle «nope» "Soon"'],
  ['a task without an ID, by the one Mermaid gives it', '%%@subtitle «task1» "Soon"'],
  ['a marker', '%%@subtitle «sale» "Soon"'],
  ['a section', '%%@subtitle «"section 1"» "Soon"'],
  ['a color, which no task can have', '%%@legend «crit» "Can’t wait"'],
])
  test('a command can’t name ' + what, () => {
    const chart = 'section Work\n' + one + 'Test :1d\nSale :vert, sale, 2027-01-05, 0d\n'
    refused(chart + relay + command, 'E_REFERENCE')
  })

for (const command of [
  '%%@«step» one "It moves"', '%%@«send» a -> b', '%%@«then»', '%%@«poster» one', '%%@«state» a done',
])
  test(marked(command).source.split(' ')[0] + ' in a plan is an error that says where a step can go', () => {
    const { message, repair } = refused(relay + command + '\n' + one, 'E_UNSUPPORTED')
    assert.equal(message, 'Nothing happens in this diagram, so it has no steps.')
    assert.equal(repair, 'Put the step in a flowchart, a sequence or a state diagram.')
  })

for (const name of ['kind', 'rows', 'owner', 'take', 'same'])
  test('%%@' + name + ' in a plan is an error with a sentence of its own', () => {
    const { message } = refused(relay + '%%@«' + name + '» a shop.orders\n' + one, 'E_UNSUPPORTED')
    assert.equal(message, "This diagram can't use %%@" + name + '.')
  })

test('%%@changes waits for a later version', () => {
  const { message } = refused(relay + '%%@«changes» a shop.payments\n' + one, 'E_UNSUPPORTED')
  assert.equal(message, "Relay can't link a task yet.")
})

// Refusals. Where a wrong field repeats an earlier text, a search for its letters finds the wrong place.

const idHelp = 'Use the ID of a task in this chart: '
for (const [what, body, code, message, repair] of [
  ['a date in another format', 'dateFormat DD-MM-YYYY\nWrite :a, «2027-03-20», 5d', 'E_SYNTAX',
    "This date isn't written as DD-MM-YYYY.", 'Write it as 20-03-2027.'],
  ['an end that is neither a date nor a length', 'soon :soon, 2027-01-04, «soon»', 'E_SYNTAX',
    "This isn't a date or a length of time.", 'Write an end like 5d, 2w or 2027-01-31.'],
  ['a comment after a task', 'Write :a, 2027-01-04, «5d %% about a week»', 'E_SYNTAX',
    "This isn't a date or a length of time.", 'Write an end like 5d, 2w or 2027-01-31.'],
  ['after a task that isn’t there', 'Cut :cut, 2027-01-04, 1d\nMove :provider, 2027-01-04, 1d\n' +
    'provder :b, after cut  «provder», 1d', 'E_REFERENCE',
    'No task has the ID provder.', /^Use the ID of a task in this chart: provider\b/],
  ['until a task that isn’t there', 'nope :a, 2027-01-04, until «nope»', 'E_REFERENCE',
    'No task has the ID nope.', idHelp + 'a.'],
  ['a click on a task that isn’t there', one + 'click a,«nope» href "/plan"', 'E_REFERENCE',
    'No task has the ID nope.', idHelp + 'a.'],
  ['tasks in a circle', 'Free :free, 2027-01-04, 1d\nOne :one, «after two», 1d\n' +
    'Two :two, after one, 1d', 'E_CONFLICT',
    'These tasks wait for each other, so none can start.', 'Give one of them a date.'],
  ['a fourth field', '1d :a, 2027-01-04, 1d, «1d»', 'E_SYNTAX',
    'A task has an ID, a start and an end.', 'Remove this.'],
  ['a fourth field after tags', 'Write :done, crit, a, 2027-01-04, 1d, «2d»', 'E_SYNTAX',
    'A task has an ID, a start and an end.', 'Remove this.'],
  ['an end before its start', 'Write :a, 2027-01-08, «2027-01-04»', 'E_CONFLICT',
    'This task ends before it starts.', 'Change its start or its end.'],
  ['every day excluded', 'excludes weekends, monday, tuesday, wednesday, thursday, friday\n' +
    'Write :a, 2027-01-04, «5d»', 'E_CONFLICT',
    'Every day is excluded, so this task never ends.', 'Leave a day out of excludes.'],
  ['an ID used twice', 'Move :provider, 2027-01-04, 1d\n' +
    'provider :crit, «provider», 2027-02-04, 1d', 'E_CONFLICT',
    'Two tasks have the ID provider.', 'Give one of them another ID.'],
  ['an unknown part in its format', 'dateFormat «YYYY-Q»\nWrite :a, 2027-1, 5d', 'E_UNSUPPORTED',
    "Relay can't read Q in a date format.", 'Use YYYY, MM, DD, HH, mm or ss.'],
])
  test('a chart with ' + what + ' is refused at that text', () => {
    const found = refused(body, code)
    assert.equal(found.message, message)
    if (repair instanceof RegExp) assert.match(found.repair, repair)
    else assert.equal(found.repair, repair)
  })

test('a first task without a start is refused at its data', () => {
  const source = 'gantt\nWrite 5d :crit, 5d\n'
  const { code, message, repair, at } = problem(source)
  assert.deepEqual([code, message, repair], [
    'E_SYNTAX', 'The first task needs a start.', 'Write a date before the end: 2027-01-04, 5d.',
  ])
  // The data is what stands after the colon, with or without it and the tags.
  const [start, end, line] = at
  assert.ok(start >= source.indexOf(':'))
  assert.deepEqual([source.slice(start, end).endsWith('5d'), line], [true, 2])
})

for (const [what, source] of [
  ['only a header', '«gantt»'],
  ['only settings and an empty section', '%% Soon\n«gantt»\ntitle Later\nsection Work\n'],
  ['only a marker', '«gantt»\nSale :vert, 2027-01-05, 0d'],
])
  test('a chart with ' + what + ' has no tasks', () => {
    const { source: chart, at } = marked(source)
    assert.deepEqual(problem(chart), {
      code: 'E_UNSUPPORTED', message: 'This chart has no tasks.',
      repair: 'Add one, such as Write the plan :write, 2027-01-04, 5d.', at,
    })
  })

test('a format without a year gives one warning at the format', () => {
  const { source, at } = marked('gantt\ndateFormat «MM-DD»\nOne :a, 01-04, 1d\nTwo :b, 02-04, 1d')
  const { warnings } = value(parse(source))
  assert.deepEqual(warnings.map(({ code, message, repair, range }) => [
    code, message, repair, [range.start, range.end, range.line, range.column],
  ]), [[
    'W_DATE', 'MM-DD has no year, so weekends and 29 February are those of the year 2000.',
    'Write dates as YYYY-MM-DD.', at,
  ]])
})

test('GANTT in capitals is pointed at the letters it needs', () => {
  const { source, at } = marked('«GANTT»\n' + one)
  assert.deepEqual(problem(source), {
    code: 'E_SYNTAX', message: 'Expected gantt.', repair: 'Write gantt in small letters.', at,
  })
})

test('a task without a colon is Mermaid’s own error, without advice for another diagram', () => {
  const { message, repair } = refused(one + '«Test it»\n', 'E_SYNTAX')
  assert.match(message, /task/)
  assert.doesNotMatch(repair, /flowchart|sequence|state|-->/)
})

test('two tasks never share an ID, even when Mermaid makes up one that an author wrote', () => {
  const parsed = parse('gantt\nWrite :task1, 2027-01-04, 1d\nTest :1d')
  if (!parsed.ok) return assert.equal(parsed.diagnostics[0].code, 'E_CONFLICT')
  assert.equal(new Set(parsed.value.nodes.map(({ id }) => id)).size, 2)
})

// Limits.

const tasks = (count, from = 1) => lines(count, (n) => `T${n + from - 1} :t${n + from - 1}, 2027-01-04, 1d`)
const sections = (count) => lines(count, (n) => `section S${n}\nT${n} :t${n}, 2027-01-04, 1d`)
const markers = (count) => one + lines(count, (n) => `M${n} :vert, m${n}, 2027-01-05, 0d`)
const first25 = Array.from({ length: 25 }, (_, index) => 't' + (index + 1)).join(' ')
/** Four tasks that each wait for the first 25. */
const links = tasks(25) + lines(4, (n) => `W${n} :w${n}, after ${first25}, 1d`)
const long = '😀'.repeat(80)

for (const [what, body, fits] of [
  ['60 tasks', tasks(60), ({ nodes }) => nodes.length === 60],
  ['12 sections and an empty one', 'section Empty\n' + sections(12), ({ groups }) => groups.length === 12],
  ['100 links', links, ({ edges }) => edges.length === 100],
  ['8 markers', markers(8), ({ plan }) => plan.markers.length === 8],
  [
    'names of 80 characters',
    `section ${long}\n${long} :a, 2027-01-04, 1d\n${long} :vert, 2027-01-04, 0d`,
    ({ nodes, groups, plan }) => [nodes[0], groups[0], plan.markers[0]].every(({ label }) => label === long),
  ],
])
  test(what + ' fit in a plan, without a warning', () => {
    const view = read(body)
    assert.ok(fits(view))
    assert.deepEqual(view.warnings, [])
  })

for (const [what, body, line] of [
  ['61 tasks', tasks(61), 62],
  ['13 sections', sections(13), 26],
  ['101 links', links + 'Last :last, after t1, 1d', 31],
  ['9 markers', markers(9), 11],
])
  test(what + ' are too many, at the first one over', () => {
    const { code, at } = problem('gantt\n' + body)
    assert.deepEqual([code, at[2]], ['E_LIMIT', line])
  })

for (const [what, body] of [
  ['a task', `«${long}x» :a, 2027-01-04, 1d`],
  ['a section', `section «${long}x»\n` + one],
  ['a marker', one + `«${long}x» :vert, 2027-01-04, 0d`],
])
  test('a name of 81 characters is too long for ' + what, () => {
    refused(body, 'E_LIMIT')
  })

const fence = (body) => '```mermaid\n' + body.trimEnd() + '\n```\n'

for (const [what, body] of [['61 tasks', tasks(61)], ['13 sections', sections(13)]])
  test('a document with ' + what + ' in a plan has an error when it is marked, and a warning when not', () => {
    const found = (source) => rows(value(compileDocument(fence(source))).diagnostics, 'code', 'severity')
    assert.deepEqual(found('gantt\n' + relay + body), [['E_LIMIT', 'error']])
    assert.deepEqual(found('gantt\n' + body), [['E_LIMIT', 'warning']])
  })

// Names, for a rename.

test('every place that names a task by an ID is listed in source order, and a made-up ID nowhere', () => {
  const { mentions } = read(
    relay + '%%@subtitle "c.d" "Anna"\nclick a,aa href "/plan"\n' +
      'a :a, 2027-01-04, 1d\naa :crit, aa, after a, 1d\n' +
      'No ID :1d\nc.d :c.d, after aa  a, until late a2\na2 :a2, 2027-03-01, 1d\nlate :late, 2027-03-01, 1d\n' +
      '%%@subtitle a "Ben"',
  )
  assert.deepEqual(
    mentions.map(({ id, range }) => [id, range.end - range.start, range.line, range.column]),
    [
      ['c.d', 5, 3, 13], ['a', 1, 4, 7], ['aa', 2, 4, 9], ['a', 1, 5, 4], ['aa', 2, 6, 11], ['a', 1, 6, 21],
      ['c.d', 3, 8, 6], ['aa', 2, 8, 17], ['a', 1, 8, 21], ['late', 4, 8, 30], ['a2', 2, 8, 35],
      ['a2', 2, 9, 5], ['late', 4, 10, 7], ['a', 1, 11, 13],
    ],
  )
})

// Documents. any-inside-any.test.mjs opens every type from a task, and a plan from every type.

const planned = fence(
  'gantt\n' + relay + '%%@view plan\nsection Work\nMove :provider, 2027-01-04, 5d\nTest :1d\n' +
    'Sale :vert, sale, 2027-01-05, 0d',
)
const flowchart = (...commands) => fence('flowchart LR\nx --> y\n' + relay + commands.join('\n'))
/** The only problem in a document, with the text it points at. */
function trouble(markdown) {
  const { diagnostics } = value(compileDocument(markdown))
  assert.equal(diagnostics.length, 1)
  const [{ code, message, repair, range }] = diagnostics
  return { code, message: straight(message), repair: straight(repair), at: textAt(markdown, range) }
}

test('a plan inside a part takes the part’s name, and counts its tasks without the markers', () => {
  const markdown = fence('flowchart LR\npay[Payments] --> bank\n' + relay + '%%@view shop "Shop"') +
    planned.replace('%%@view plan', '%%@view shop.pay')
  const [{ views: [shop, inner] }] = value(compileDocument(markdown)).roots
  assert.deepEqual([inner.title, inner.path, inner.plan.tasks.length], ['Payments', 'shop.pay', 2])
  assert.deepEqual(shop.nodes[0].inside, { type: 'gantt', count: 2 })
})

test('a task can’t be borrowed', () => {
  assert.deepEqual(trouble(planned + flowchart('%%@view plan.provider', '%%@same x plan.provider')), {
    code: 'E_REFERENCE', at: 'plan.provider', message: "A task isn't a part of a system.",
    repair: 'Borrow a part of the system it changes.',
  })
})

test('a section can’t hold a diagram', () => {
  assert.deepEqual(trouble(planned + flowchart('%%@view plan."section 1"')), {
    code: 'E_REFERENCE', at: '"section 1"', message: 'A section has no ID.',
    repair: 'Put the diagram inside one of its tasks.',
  })
})

for (const [what, id] of [['a marker', 'sale'], ['a task without an ID', 'task1']])
  test(what + ' can’t hold a diagram', () => {
    const { code, at } = trouble(planned + flowchart('%%@view plan.' + id))
    assert.deepEqual([code, at], ['E_REFERENCE', id])
  })

test('another kind of diagram inside a part is refused with a Gantt chart among the choices', () => {
  const { code, repair } = trouble(fence('flowchart LR\nmermaid pay["Payments"] {\nmindmap\nroot\n}\n' + relay))
  assert.equal(code, 'E_UNSUPPORTED')
  assert.match(repair, /\bgantt\b/)
})
