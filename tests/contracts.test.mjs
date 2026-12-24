import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compile, renderSvg } from '@steamfield/relay'
test('a graph alone yields a readable static export', async () => {
  const compiled = await compile('flowchart LR\n  a[Orders] ==> b[Bank]')
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics))
  const rendered = renderSvg(compiled.value)
  assert.match(rendered.value, />Orders<.*>Bank</s)
  assert.equal(compiled.value.story, null)
})
