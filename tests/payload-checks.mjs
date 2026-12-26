/** What the payload tests share: a copy of a scene to break, round trips through every entry, and the refusal check. */
import assert from 'node:assert/strict'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'

/** A copy of `original` with `change` applied, so a test breaks one rule and leaves the fixture whole. */
export function changed(original, change) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}

/** A scene validates, and survives encoding and decoding, unchanged. */
export function roundTrip(scene) {
  assert.deepEqual(value(validateScene(structuredClone(scene))), scene)
  assert.deepEqual(value(decodeScene(value(encodeScene(structuredClone(scene))))), scene)
}

/** An index survives encoding and decoding unchanged. */
export function indexRoundTrip(index) {
  assert.deepEqual(value(decodeIndex(value(encodeIndex(structuredClone(index))))), index)
}

/** The problem is at `place` or at something in it, so a rule can name a field or the part that holds it. */
export function refusedAt(result, place) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
  const [{ location, cause }] = result.diagnostics
  assert.equal(cause, undefined)
  const within = location === place || location.startsWith(place + '.') || location.startsWith(place + '[')
  assert.ok(within, location + ' is not in ' + place)
}
