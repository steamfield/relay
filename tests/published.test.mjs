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
// the place where a phone opens the drawing without a script. All were recorded again when `data-theme` became
// `data-mode`, which is all that changed in them. When a change to
// the page is meant, look at the drawings first, then record the new hash.
const pages = {
  'Examples/shop': '5c22577dad0d1a9fd963dcbd633339cf2499259cd84fc1b58f327c2330509b40',
  'Examples/platform': '36ece14c3f4fc121797bc114aefa8f421d1f7c4a698950fa8a67c0077d243fae',
  'Examples/relay-walkthrough': '53c80800e6b6ee3c36737b52aa09eccd89227a6d8ab88280bc12e9616d83dcdf',
  'apps/landing/src/diagrams/shop': '550aa02f108a54487eee09a44cfd70fc6b364fce945cdda456fb92165fa36d08',
  'apps/landing/src/diagrams/checkout': '0bd75bf80d2746bd51c8f952af4f4ac033a12f69649da1d82ad8c282bba2f9a4',
}

/** Names of colors, which a reader never sees. The colors themselves stay in the page. */
const colorNames = / data-(?:fill|stroke|palette)="[^"]*"/g

for (const [name, expected] of Object.entries(pages))
  test(name + ' publishes the same page as before', async () => {
    const { roots } = value(await prepareDocument(document(name), { instanceId: 'page' }))
    const html = roots.map((root) => root.html.replace(colorNames, '')).join('\n')
    assert.equal(createHash('sha256').update(html).digest('hex'), expected)
  })
