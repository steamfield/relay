/** Documents that work today keep publishing the same pages. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { prepareDocument } from 'relay-diagrams/publish'
import { document, value } from './fixtures.mjs'

// Recorded from ab6ca82, before links had IDs. When a change to the page is meant, look at the drawings
// first, then record the new hash.
const pages = {
  'Examples/shop': '0e2258b46cb30330ed8c9a957b1d6a353ec3efd9c1b081621112173c6836bfb9',
  'Examples/platform': 'fce06afca47c0b39ab3342f4025588459d30df28c9a8b1f58ec9636ddf841ce8',
  'Examples/relay-walkthrough': '819195e917d3ecc686ce00c63b92181aaee653d055d87e94a45e8574247c6156',
  'apps/landing/src/diagrams/shop': 'f5ca29c4364a04a8c7ae64d976f902295ccb49a180299edea44c3bf44fc367f4',
  'apps/landing/src/diagrams/checkout': 'c8adb923047b7aec642a8fdff5581cbb03b610662450fa2784fce68ca270a9f2',
}

for (const [name, expected] of Object.entries(pages))
  test(name + ' publishes the same page as before', async () => {
    const { roots } = value(await prepareDocument(document(name), { instanceId: 'page' }))
    const html = roots.map((root) => root.html).join('\n')
    assert.equal(createHash('sha256').update(html).digest('hex'), expected)
  })
