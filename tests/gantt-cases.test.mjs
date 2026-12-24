/** Mermaid's Gantt charts at 13.0.0: its parser cases, its v12 specs and the examples in its docs. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { tableMeasurer } from '@mermaid-js/core/text'
import { gantt } from '@mermaid-js/diagram-gantt'
import { parseGantt } from '@mermaid-js/diagram-gantt/language'
import { compile } from '@steamfield/relay'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import cases from './mermaid/gantt-cases.json' with { type: 'json' }
import specs from './mermaid/gantt-v12-specs.json' with { type: 'json' }

const page = readFileSync(new URL('./mermaid/gantt-docs.md', import.meta.url), 'utf8')
const examples = [...page.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map(([, source], index) => ({
  id: 'docs example ' + (index + 1),
  source,
}))

const each = (prefix, names, expected) => Object.fromEntries(names.map((name) => [prefix + name, expected]))
const noTasks = ['E_UNSUPPORTED', 'gantt']

/** Valid in Mermaid, and never drawn by Relay: the code, and the text it points at. */
const exceptions = {
  ...each('gantt-cases/', [
    'empty', 'settings-only', 'every-weekday', 'setting-keyword-case', 'acc-keyword-case',
    'cr-then-comment-in-acc-title', 'empty-without-line-break', 'blank-lines-only',
  ], noTasks),
  ...each('v12-specs/parser/gantt.spec.js#', [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 47, 48, 49, 50, 51, 52, 53,
  ], noTasks),
  'v12-docs/gantt.md#7': noTasks,
  // Mermaid guesses at these, and Relay doesn't. A comment after a task is part of its end.
  'gantt-cases/tag-after-a-field': ['E_SYNTAX', 'crit'],
  'gantt-cases/comments-and-directives': ['E_SYNTAX', '1d %% trailing'],
  'gantt-cases/no-date-format': ['E_SYNTAX', '2019-09-1'],
  'v12-docs/gantt.md#11': ['E_SYNTAX', '1s   %% not yet official'],
  // The last of two tasks with one ID wins in Mermaid.
  'gantt-cases/repeated-ids': ['E_CONFLICT', 'x'],
  // Its last task starts on 3 January and ends when the first one starts, on the 1st.
  'gantt-cases/one-field-tasks': ['E_CONFLICT', 'until a1'],
  // Mermaid ignores a click on a task that isn't there.
  'gantt-cases/click-unknown-ids': ['E_REFERENCE', 'zz'],
}

/** Mermaid parses these and then refuses to schedule their first task: the code, and the field at fault. */
const unscheduled = {
  // Two fields are a start and an end, so the ID is read as a date.
  ...each('gantt-cases/', [
    'click-blank-runs-and-tabs', 'click-call-across-lines', 'click-line-breaks-in-arguments-and-link',
    'text-after-click', 'click-hash-semicolon-percent-inside', 'semicolon-and-percent-in-click-ids',
    'click-entities-in-link', 'quotes-in-tags', 'mid-line-directive-in-link',
  ], ['E_SYNTAX', 'a1']),
  'gantt-cases/invalid-date': ['E_SYNTAX', '2024-13-45x'],
  'gantt-cases/too-many-fields': ['E_SYNTAX', '2d'],
  'gantt-cases/reject-excluding-every-day': ['E_CONFLICT', '7d'],
  // No start.
  ...each('gantt-cases/', [
    'first-task-without-start', 'percent-at-a-token-start', 'percent-comment-lines', 'comment-forms',
    'percent-task-text', 'reject-top-axis-and-inclusive-end-dates-prefixes', 'weekday-and-weekend-forms',
    'weekday-and-weekend-word-bounds', 'hash-and-semicolon-in-section-and-title', 'blank-runs',
    'acc-hash-and-semicolon', 'acc-across-lines', 'acc-descr-block-forms', 'acc-keywords-as-task-text',
    'open-directive-forms', 'cr-line-breaks', 'crlf-accessibility', 'crlf-percent-comments',
    'cr-then-comment-after-task', 'task-on-the-header-line', 'mid-line-directive-across-lines',
    'mid-line-directive-in-task', 'mid-line-directive-in-title-and-section', 'mid-line-directive-in-comment',
  ], ['E_SYNTAX', '1d']),
}

/** As little of a page as Mermaid's layout asks for. Only whether it refuses the chart matters here. */
const context = {
  config: {},
  theme: { number: () => 16, value: () => 'arial' },
  measurer: tableMeasurer,
  now: Date.UTC(2000, 0, 1),
  warn() {},
}

/** Mermaid's model keeps these as entities. No case has another one. */
const shown = (text) =>
  text.replaceAll('&quot;', '"').replaceAll('&amp;', '&').replaceAll('&#59;', ';').trim()
const breakTag = /\s*<br\s*\/?>\s*/g
const weekdays = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ')

const statusOf = (tags) => (tags.includes('active') ? 'active' : tags.includes('done') ? 'done' : undefined)

/** Each pair of tasks where the second names the first after `after`, once. */
function waitsIn(tasks) {
  const waits = tasks.flatMap(({ id, start }) => {
    const [, names] = /^after\s+(.+)$/.exec(start ?? '') ?? []
    return names ? names.split(/\s+/).map((name) => name + '>' + id) : []
  })
  return [...new Set(waits)].sort()
}

function assertRead(source, model) {
  const { type, title, nodes, groups, edges, plan } = value(toView(value(parse(source))))
  const tasks = model.tasks.filter(({ tags }) => !tags.includes('vert'))
  const markers = model.tasks.filter(({ tags }) => tags.includes('vert'))
  const sectionId = (index) => (index === undefined ? null : 'section ' + (index + 1))
  assert.deepEqual([type, title], ['gantt', shown(model.title ?? '') || 'Plan'])
  assert.deepEqual(
    nodes.map(({ id, label, group }) => [id, label, group]),
    tasks.map(({ id, text, section }) => [id, shown(text).replace(breakTag, '\n'), sectionId(section)]),
  )
  assert.deepEqual(
    plan.tasks.map(({ id, status, critical, milestone }) => [id, status, critical, milestone]),
    tasks.map(({ id, tags }) => [
      id, statusOf(tags), tags.includes('crit') || undefined, tags.includes('milestone') || undefined,
    ]),
  )
  assert.deepEqual((plan.markers ?? []).map(({ label }) => label), markers.map(({ text }) => shown(text)))
  const sections = model.sections.map(({ text }, index) => [
    sectionId(index), shown(text).replace(breakTag, ' '),
    tasks.filter(({ section }) => section === index).map(({ id }) => id),
  ])
  assert.deepEqual(
    groups.map(({ id, label, nodes }) => [id, label, nodes]),
    sections.filter(([, , members]) => members.length),
  )
  assert.deepEqual(edges.map(({ from, to }) => from + '>' + to).sort(), waitsIn(tasks))
  assert.equal(plan.today, model.todayMarker.trim() === 'off' ? false : undefined)
  assert.equal(plan.week ?? 1, weekdays.indexOf(model.weekday ?? 'monday'))
  // The last address of a task wins. A callback on the same line is left out by itself.
  for (const { id, href } of nodes)
    assert.equal(href, model.clicks.findLast((click) => click.href && click.ids.includes(id))?.href)
}

/** The only problem in a source, with a range that fits its line and column. */
function refusal(source) {
  const parsed = parse(source)
  assert.equal(parsed.ok, false, 'Relay draws this')
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, severity, range, message, repair }] = parsed.diagnostics
  assert.equal(severity, 'error')
  assert.ok(message && repair)
  const { start, end, line, column } = range
  const lines = source.replace(/\r(?!\n)/g, '\n')
  assert.equal(line, lines.slice(0, start).split('\n').length)
  assert.equal(column, start - lines.lastIndexOf('\n', start - 1))
  return { code, start, end, at: source.slice(start, end) }
}

const drawn = []
for (const { id, source } of [...cases, ...specs, ...examples]) {
  const { model, diagnostics } = parseGantt(source)
  const error = diagnostics.find(({ severity }) => severity === 'error')
  if (error)
    test('Mermaid’s ' + id + ' is refused where Mermaid refuses it', () => {
      const { code, start, end } = refusal(source)
      // Mermaid points at a line break or past the end. Relay marks the last visible character before it.
      const last = source.slice(0, error.range.start).trimEnd().length
      const written = source.slice(error.range.start, error.range.end)
      // A range over several lines ends with its first.
      const [first] = written.split(/[\r\n]/, 1)
      const at = written.trim()
        ? [error.range.start, error.range.start + first.trimEnd().length]
        : [last - 1, last]
      assert.deepEqual([code, start, end], ['E_SYNTAX', ...at])
    })
  else if (unscheduled[id])
    test('Mermaid’s ' + id + ' has no dates, in Mermaid or in Relay', () => {
      assert.throws(() => gantt.layout(model, context), /Task .* has|Invalid date|Failed to find a valid date/)
      const found = refusal(source)
      const [code, text] = unscheduled[id]
      const { start, end } = model.tasks[0].dataRange
      assert.ok(found.start >= start && found.end <= end, 'Relay points outside the data of the first task')
      // Without a start the place is all of the task's data, which can go on after its only field.
      const at = found.at.replace(/^:\s*/, '')
      assert.deepEqual([found.code, text === '1d' ? at.slice(0, 2) : at], [code, text])
    })
  else if (exceptions[id])
    test('Mermaid’s ' + id + ' has something Relay doesn’t draw', () => {
      const { code, at } = refusal(source)
      assert.deepEqual([code, at], exceptions[id])
    })
  else {
    drawn.push({ id, source })
    test('Mermaid’s ' + id + ' gives its tasks, sections, markers and links', () => {
      // A chart Mermaid can't schedule belongs in the list above.
      gantt.layout(model, context)
      assertRead(source, model)
    })
  }
}

test('every Gantt chart of Mermaid’s that Relay reads is drawn', async () => {
  const failed = []
  for (const { id, source } of drawn) {
    const compiled = await compile(source)
    if (!compiled.ok) failed.push([id, compiled.diagnostics[0].message])
  }
  // 50 of the 121 cases Mermaid's parser accepts, and the 11 examples.
  assert.deepEqual([drawn.length, failed], [61, []])
})
