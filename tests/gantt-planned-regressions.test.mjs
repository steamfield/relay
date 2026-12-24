/** Dates in a view that lists tasks from several plans. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { tiesBetween } from '../dist/publish/links.js'
import { value } from './fixtures.mjs'
import { one } from './planned-fixtures.mjs'

test('the earliest task sets the year of a plan even when it is written last', () => {
  const doc = value(compileDocument(one.source + `~~~mermaid
gantt
  %%@relay 1
  %%@view returns
  %%@changes refunds shop.payments
  Refunds :refunds, 2027-02-01, 5d
  Agree on terms :terms, 2026-12-14, 5d
~~~
`, { strict: true }))
  const written = new Map(doc.roots.map((root) => [
    root, new Map(root.index.views.map(({ path, figureId }) => [path, figureId])),
  ]))
  const shop = doc.roots.find((root) => root.path === 'shop')
  const { planned } = tiesBetween(doc, written).get(shop).get('shop.payments')
  assert.deepEqual(planned.map(({ when }) => when), ['11 to 22 January 2027', '1 to 5 February 2027'])
})
