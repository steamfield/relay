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
// around it, and when a waiting label got room for the widest system font, and when still flowcharts began to carry what a reader follows from part to part. When a change to the page is meant, look at the drawings first, then record the new hash.
const pages = {
  'Examples/shop': '8dd54ad6c7c2947482bc67d503f7bcb0df1df9cd2acba87e8a75de4e73b18979',
  'Examples/platform': 'e1a42e5b2d64e65d42c1d97da4b15c65503ce3eecdd242aa48692f811f43c7e8',
  'Examples/relay-walkthrough': '50ad5562cc42251c8b97c4b8ea9e7db4ab3f0d9ace7cc8604bac862fe3027b86',
  'apps/landing/src/diagrams/shop': 'f5de2f31bf360574644538f927f8d12f67f0e77f529e524c81708065e782c206',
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
