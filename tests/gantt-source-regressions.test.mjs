/** Task addresses when a click also calls a function. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

test('quoted callback arguments on either side of href leave the task addresses intact', () => {
  const { nodes, warnings } = value(parse(`gantt
Write :a, 2027-01-04, 1d
Test :b, after a, 1d
click a href "/write" call go("first")
click b call go("second") href "/test"`))
  assert.deepEqual(nodes.map(({ href }) => href), ['/write', '/test'])
  assert.deepEqual(warnings.map(({ code, line }) => [code, line]), [['W_IGNORED', 4]])
})
