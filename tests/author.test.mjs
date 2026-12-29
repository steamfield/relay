/** What an author is told about a document they can't see. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkMarkdown, describe } from '@steamfield/relay/author'

const shop = `# Shop

\`\`\`mermaid
flowchart LR
  web[Website] --> orders[Orders] --> bank[Bank]

  %%@relay 1
  %%@view shop "Shop"
\`\`\`

\`\`\`mermaid
flowchart LR
  web[Website] --> intake[Order intake] --> rules[Business rules] --> writer[Order writer] --> bank[Bank]

  %%@relay 1
  %%@view shop.orders
\`\`\`
`

/** The outer drawing fits 640 px and the one inside Orders doesn't. */
const NARROW = 640

async function checked(markdown, column) {
  const result = await checkMarkdown(markdown, column)
  assert.ok(result.ok, JSON.stringify(result))
  return result.value
}

test('a nested document reads as a tree, then where a drawing turned and how to fix it', async () => {
  const text = describe('shop.md', await checked(shop, NARROW))
  const [heading, , outer, inner, , warning, repair, ...rest] = text.split('\n')
  assert.equal(heading, 'shop.md: 2 diagrams, 6 parts, checked for a 640 px column')
  assert.match(outer, /^ {2}shop +3 parts +\d+ x \d+ +phone \d+ x \d+ of 328$/)
  assert.match(inner, /^ {4}shop\.orders +3 parts +\d+ x \d+ +phone \d+ x \d+ of 328 +turned, needs \d+$/)
  assert.match(warning, /^shop\.md:16 warning W_FOLD Orders is written left to right but drawn top to bottom\./)
  assert.match(repair, /^ {2}It has to lose \d+ px, more than shorter text can save\. Take a step out/)
  assert.deepEqual(rest, [])
})

test('a program gets the same facts as data', async () => {
  const { diagrams, findings, ...whole } = await checked(shop, NARROW)
  assert.deepEqual(whole, {
    version: 1,
    column: NARROW,
    phoneWidth: 328,
    valid: true,
    message: 'All selected diagrams are valid.',
    parts: 6, skipped: [],
  })
  assert.deepEqual(
    diagrams.map((views) => views.map(({ path, title, line, parts, fit }) => [path, title, line, parts, fit.kind])),
    [
      [
        ['shop', 'Shop', 3, 3, 'fits'],
        ['shop.orders', 'Orders', 11, 3, 'turned'],
      ],
    ],
  )
  assert.deepEqual(
    findings.map(({ code, severity, path, range }) => [code, severity, path, range.line]),
    [['W_FOLD', 'warning', 'shop.orders', 16]],
  )
})

test('every error is listed where it is, in a document that is not valid', async () => {
  const summary = await checked(shop.replace('%%@view shop "Shop"', '%%@view shop "Shop"\n  %%@kind nobody client'))
  assert.equal(summary.valid, false)
  const text = describe('shop.md', summary)
  assert.match(text, /^shop\.md:9 error E_REFERENCE Unknown node nobody\.\n {2}Use one of: web, orders, bank\.$/m)
  assert.match(text, /^shop\.md:17 error E_REFERENCE Missing parent view shop\./m)
  assert.equal(text.match(/ error /g).length, 2)
})

test('a document with no Relay diagram says so', async () => {
  const summary = await checked('# Notes\n\nNothing drawn here.\n')
  assert.equal(summary.valid, false)
  assert.equal(
    describe('notes.md', summary),
    'notes.md: No Relay diagrams found. Use a mermaid fence with %%@relay 1 after the graph.',
  )
})

test('text puts all errors before the first 20 warnings and leaves every finding in source order', async () => {
  const wide = (id) =>
    '```mermaid\nflowchart LR\nA --> B --> C --> D --> E\n%%@relay 1\n%%@view v' + id + ' "Turn"\n```\n'
  const broken = '```mermaid\nflowchart LR\nA --> B\n%%@relay 1\n%%@kind nobody client\n```\n'
  const later = Array.from({ length: 24 }, (_, i) => wide(i + 1)).join('')
  const markdown = wide(0) + '\n'.repeat(9) + broken.repeat(21) + later
  const summary = await checked(markdown, 480)
  const text = describe('many.md', summary)
  const errors = [20, 26, 32, 38, 44, 50, 56, 62, 68, 74, 80, 86, 92, 98, 104, 110, 116, 122, 128, 134, 140]
  const warnings = [
    5, 146, 152, 158, 164, 170, 176, 182, 188, 194, 200, 206, 212, 218, 224, 230, 236, 242,
    248, 254, 260, 266, 272, 278, 284,
  ]
  assert.deepEqual(summary.findings.map(({ range }) => range.line), [5, ...errors, ...warnings.slice(1)])
  const problems = text.split('\n\n').slice(2)
  assert.deepEqual(problems, [
    ...errors.map((line) => `many.md:${line} error E_REFERENCE Unknown node nobody.\n  Use one of: A, B.`),
    ...warnings.slice(0, 20).map(
      (line) => `many.md:${line} warning W_FOLD Turn is written left to right but drawn top to bottom. ` +
        'It needs 724 px and its column has 480.\n  It has to lose 244 px, more than shorter text can save. Take a step out of its longest path, or write it as flowchart TB.',
    ),
    'and 5 more warnings.',
  ])
})

test('the warning count appears only past 20 and uses the singular for one more', async () => {
  const summary = await checked(shop, NARROW)
  const warnings = Array(20).fill(summary.findings[0])
  const atLimit = describe('shop.md', { ...summary, findings: warnings })
  assert.equal(atLimit.split('warning W_FOLD').length - 1, 20)
  assert.doesNotMatch(atLimit, /more warnings?/)
  const over = describe('shop.md', { ...summary, findings: [...warnings, ...summary.findings] })
  assert.equal(over, atLimit + '\n\nand 1 more warning.')
})
