/** Compare real compiled locations with the proof for every original graph and edited variant. */
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { serialize } from 'node:v8'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { layout } from 'relay-diagrams/layout'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse } from 'relay-diagrams/source'
import { compare, metrics } from '../../proof/009/audit/score.mjs'
import { examples } from '../../proof/009/examples.mjs'
import previous from '../009/matrix.json' with { type: 'json' }

const sha = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const output = []
const fixtures = {}
function unwrap(result) {
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics))
  return result.value
}

for (const [name, markdown] of Object.entries({
  ...examples,
  longer: examples.billing.replace('Monthly statement queue', 'InternationalMonthlyStatementGenerationQueue'),
  extra: examples.foreman.replace('%%@relay', 'board --> docs[site-docs]\n  %%@relay'),
  unicode: examples.checkout.replace('Orders API', 'Orders API 🧾 注文処理'),
})) {
  if (['duo', 'combined'].includes(name)) continue
  const { views } = unwrap(compileDocument(markdown, { strict: true })).roots[0]
  fixtures[name] = views
  if (name === 'platform')
    for (const edit of ['addedWorker', 'translated', 'reversed']) {
      const variant = compare(views[0], edit)
      // The 001 generator used "rect" and omitted the default weight for the inserted worker.
      if (edit === 'addedWorker') {
        variant.nodes.at(-1).shape = 'square'
        variant.nodes.at(-1).outside = false
        variant.edges.at(-1).heavy = false
        variant.edges.at(-1).weight = 'normal'
      }
      fixtures[edit] = [variant]
    }
}

const stress = Array.from({ length: 23 }, (_, i) => 'n' + i + ' --> n' + (i + 1))
const replies = Array.from({ length: 17 }, (_, i) => 'n' + (i + 1) + ' --> n' + i)
fixtures.limit = [unwrap(parse(['flowchart LR', ...stress, ...replies].join('\n')))]

for (const [name, views] of Object.entries(fixtures))
  for (const view of views) {
    for (const slot of [1088, 688, 328, 288]) {
      const geometry = unwrap(await layout(view, slot))
      const digest = sha(geometry)
      assert.equal(sha(unwrap(await layout(view, slot))), digest)
      const { summary, detached } = metrics(view, geometry)
      const { width, height, solves } = geometry
      const before = previous.find((r) => r.name === name && r.path === view.path && r.slot === slot)
      const projection = structuredClone(geometry)
      for (const route of projection.routes) {
        delete route.distances
        delete route.messages
      }
      const bytes = Buffer.from(JSON.stringify(geometry))
      const row = {
        name,
        path: view.path,
        slot,
        width,
        height,
        solves,
        digest,
        bytes: bytes.length,
        gzip: gzipSync(bytes).length,
        v8: serialize(geometry).length,
        changedFromProof: before ? before.digest !== sha(projection) : null,
        crossings: summary.crossings,
        detached,
        lost: summary.edgesLost,
        overlap: summary.nodeOverlap,
        hits: summary.routeThroughNode + summary.routeThroughHeading,
      }
      output.push(row)
      assert.deepEqual([row.detached, row.lost, row.hits, row.overlap], [[], 0, 0, 0], JSON.stringify(row))
    }
  }
writeFileSync(new URL('matrix.json', import.meta.url), JSON.stringify(output, null, 2) + '\n')
console.log(output.length, 'stable layouts.', output.filter((r) => r.changedFromProof).length, 'deltas.')
console.table(output.filter((r) => r.name === 'limit' || r.changedFromProof))
