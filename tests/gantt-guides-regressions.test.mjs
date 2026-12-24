/** What the guides say about a plan in words, where no fence shows it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { document, value } from './fixtures.mjs'

/** What each task of a guide's plan says it changes, and the view it opens. */
async function changes(name) {
  const { roots } = value(await prepareDocument(document(name), { strict: true }))
  const { plan } = roots.map(({ views }) => views[0].scene).find(({ type }) => type === 'gantt')
  return plan.tasks.map((task) => [task.id, task.changes.view, task.changes.parts.map((part) => part.name)])
}

test('the misspelled path in the author guide gives the message printed below it', async () => {
  const guide = document('docs/author-guide')
  const [, wrong, printed] = /`(%%@changes move [\w.]+)` gives:\n\n```text\n(.*)\n```/.exec(guide)
  const edited = guide.replace(/^ *%%@changes move .*$/m, () => '  ' + wrong)
  const { diagnostics } = value(await prepareDocument(edited))
  assert.deepEqual(diagnostics.map(({ code, message, repair }) => `${code} ${message} ${repair}`), [printed])
})

test('the tasks in the author guide open the views it names', async () => {
  assert.deepEqual(await changes('docs/author-guide'), [
    ['labels', 'parcels.packing', ['Label printer']],
    ['move', 'parcels', ['Delivery company', 'Tracking page']],
  ])
})

test('the tasks in the large systems guide open the deepest drawing around their parts', async () => {
  assert.deepEqual(await changes('docs/large-systems'), [
    ['cancel', 'orders.writer', ['Cancelled']],
    ['records', 'orders', ['Order store', 'Order API']],
  ])
})
