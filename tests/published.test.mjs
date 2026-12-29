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
// the place where a phone opens the drawing without a script, and when a loop began to run back up to its entry. All were recorded again when `data-theme` became
// `data-mode`, and again when a theme's print began to write the outlines, which only changed the spaces between
// attributes and their order. The shop's was recorded once more when the place of a state's choice moved to a group
// around it, and when a waiting label got room for the widest system font. When a change to the page is meant, look at the drawings first, then record the new hash.
const pages = {
  'Examples/shop': 'a6cfd5d65860b1cd6c74ef81d9ebf6a5cc23e415813b6e50028178567aa2ec23',
  'Examples/platform': 'f7e762e740eb65c05d9681ea6f779d14936f474ba7d208148fee5d596b53d194',
  'Examples/relay-walkthrough': '2a00c0593f511e00f5c6fe6b17631b7084f9aaa370c28e57eccbec958d5d5c37',
  'apps/landing/src/diagrams/shop': 'b2d927a8647fa2fc869b3d3d3fb92f542b50cd700b4e636e6f1e703897ee7fd7',
  'apps/landing/src/diagrams/checkout': 'ac18b82d980b9d16b210196075b4222b58143eda74fc64f80ab2c67587c7e280',
}

/** Names of colors, which a reader never sees. The colors themselves stay in the page. */
const colorNames = / data-(?:fill|stroke|palette)="[^"]*"/g

for (const [name, expected] of Object.entries(pages))
  test(name + ' publishes the same page as before', async () => {
    const { roots } = value(await prepareDocument(document(name), { instanceId: 'page' }))
    const html = roots.map((root) => root.html.replace(colorNames, '')).join('\n')
    assert.equal(createHash('sha256').update(html).digest('hex'), expected)
  })
