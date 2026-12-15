/** Record source identities and geometry without substituting mock coordinates. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { compileDocument } from '../source/document.mjs'
import { layout } from '../geometry/layout.mjs'
import { examples } from '../examples.mjs'
import { metrics, compare } from './score.mjs'
import { SourceError } from '../contract.mjs'

const output = new URL('../../../evidence/009/', import.meta.url)
const sha = (value) => createHash('sha256').update(value).digest('hex')
const cases = []
for (const [name, markdown] of Object.entries({
  ...examples,
  longer: examples.billing.replace('Monthly statement queue', 'InternationalMonthlyStatementGenerationQueue'),
  extra: examples.foreman.replace('%%@relay', 'board --> docs[site-docs]\n  %%@relay'),
  unicode: examples.checkout.replace('Orders API', 'Orders API 🧾 注文処理'),
})) {
  if (['combined', 'duo'].includes(name)) continue
  const root = compileDocument(markdown, { strict: true }).roots[0]
  for (const view of root.views) cases.push({ name, view, root: root.id })
  if (name === 'platform')
    for (const variant of ['addedWorker', 'reversed', 'translated'])
      cases.push({ name: variant, root: root.id, view: compare(root.views[0], variant) })
}
const records = []
mkdirSync(output, { recursive: true })
for (const { name, root, view } of cases) {
  for (const slot of [1088, 688, 328, 288]) {
    const row = { name, root, path: view.path, range: view.range, slot, graph: sha(JSON.stringify(view)) }
    try {
      const geometry = await layout(view, slot)
      const repeat = await layout(view, slot)
      const digest = sha(JSON.stringify(geometry))
      Object.assign(row, {
        digest,
        stable: digest === sha(JSON.stringify(repeat)),
        solves: geometry.solves,
        ...metrics(view, geometry),
      })
    } catch (error) {
      if (!(error instanceof SourceError)) throw error
      row.failure = error.diagnostic
    }
    records.push(row)
  }
}
writeFileSync(new URL('matrix.json', output), JSON.stringify(records, null, 2) + '\n')
console.log(records.length, 'measurements')
for (const r of records.filter((r) => r.failure || !r.stable || r.summary.hardFail || r.summary.defects))
  console.log(r.name, r.path, r.slot, r.failure?.message ?? r.issues.map((i) => i.type).join(','))

assert.deepEqual(
  records
    .filter(
      (r) =>
        r.failure ||
        !r.stable ||
        r.detached.length ||
        r.summary.edgesLost ||
        r.summary.routeThroughNode ||
        r.summary.routeThroughHeading ||
        r.summary.nodeOverlap,
    )
    .map((r) => [r.name, r.slot, r.failure ?? r.detached]),
  [],
)
