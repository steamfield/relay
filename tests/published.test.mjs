/** Documents that work today keep publishing the same pages. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { document, value } from './fixtures.mjs'

// Recorded from ab6ca82, before links had IDs, without the attributes that name colors.
// The landing page's shop was recorded again when Stripe opened to a sequence, when Orders got a state
// diagram, tables and classes, when Reporting's Dashboards got a chart, when tables got the store color,
// when Relay drew the chart itself, and when a name could use its part's padding before one of its words breaks.
// The platform's was recorded again when links lost their small steps before a part, and when its page got
// the place where a phone opens the drawing without a script. When a change to
// the page is meant, look at the drawings first, then record the new hash.
const pages = {
  'Examples/shop': 'd9313957e756a088774dd775bcd3fb033a655ae60955b221e3ca223aca31730c',
  'Examples/platform': 'f375ace1526189646627f927e1a8626c234b036a0a33a3a5cf7acb671b0dda29',
  'Examples/relay-walkthrough': 'bf198921489efc4af82c3ced169cd6934394a503d97228cf443f15cf666d145c',
  'apps/landing/src/diagrams/shop': '21ca566cfcd753b9c49ec9a3d5b1ec546b9c310027e482cb2cf71adf4765f9a3',
  'apps/landing/src/diagrams/checkout': '2541e3e95382234cd360b8c54bfa0d5292339de9c0436324d5dbf8ab3d2c1a39',
}

/** Names of colors, which a reader never sees. The colors themselves stay in the page. */
const colorNames = / data-(?:fill|stroke|palette)="[^"]*"/g

for (const [name, expected] of Object.entries(pages))
  test(name + ' publishes the same page as before', async () => {
    const { roots } = value(await prepareDocument(document(name), { instanceId: 'page' }))
    const html = roots.map((root) => root.html.replace(colorNames, '')).join('\n')
    assert.equal(createHash('sha256').update(html).digest('hex'), expected)
  })
