/** What an author is told about a document they can't see. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkMarkdown, describe } from 'relay-diagrams/author'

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
  assert.match(outer, /^ {2}shop +3 parts +\d+ x \d+ +phone \d+ x \d+$/)
  assert.match(inner, /^ {4}shop\.orders +3 parts +\d+ x \d+ +phone \d+ x \d+ +turned, needs \d+$/)
  assert.match(warning, /^shop\.md:16 warning W_FOLD Orders is written left to right but drawn top to bottom\./)
  assert.match(repair, /^ {2}To save \d+ px, shorten a name or subtitle, .*Business rules/)
  assert.deepEqual(rest, [])
})

test('a program gets the same facts as data', async () => {
  const { diagrams, findings, ...whole } = await checked(shop, NARROW)
  assert.deepEqual(whole, {
    version: 1,
    column: NARROW,
    valid: true,
    message: 'All selected diagrams are valid.',
    parts: 6,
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
