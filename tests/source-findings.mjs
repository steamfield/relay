/** What the tests of a reader check about a source it refuses or warns about: the words, and the text they point at. */
import assert from 'node:assert/strict'
import { parse } from '@steamfield/relay/source'

/** The only finding, as its code, the characters it underlines in the author's source, its message and its repair. */
export function finding(source, diagnostics) {
  assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
  const [{ code, message, repair, range }] = diagnostics
  assert.ok(message && repair)
  assert.equal(range.line, source.slice(0, range.start).split('\n').length)
  assert.equal(range.column, range.start - source.lastIndexOf('\n', range.start - 1))
  return [code, source.slice(range.start, range.end), message, repair]
}

/** The only finding of a source that is refused. */
export function refusal(source) {
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  return finding(source, parsed.diagnostics)
}

/** The only problem in a source where « and » stand around the text it has to point at, without that text. */
export function refused(written) {
  const source = written.replace(/[«»]/g, '')
  const [code, , message, repair] = refusal(source)
  const { range } = parse(source).diagnostics[0]
  assert.deepEqual([range.start, range.end], [written.indexOf('«'), written.indexOf('»') - 1], message)
  return [code, message, repair]
}
