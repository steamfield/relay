/** Invisible labels and spacing in a drawing too wide for a phone. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

test('one warning at the first invisible label lists each affected line once', () => {
  const source = 'flowchart LR\na ~~~|First| b & c\nb -->|Visible| c\nc ~~~~|Last| d'
  const { warnings } = value(parse(source))
  assert.deepEqual(
    warnings.map(({ code, severity, range }) => [
      code, severity, range.line, range.column, source.slice(range.start, range.end),
    ]),
    [['W_IGNORED', 'warning', 2, 7, 'First']],
  )
  assert.match(warnings[0].message, /labels.*lines 2, 4\./)
  assert.match(warnings[0].repair, /visible link/)
})

test('a narrow layout ignores spacing even when called directly', async () => {
  const narrow = async (body) => value(await layout(value(parse('flowchart LR\n' + body)), 328))
  assert.deepEqual(await narrow('a ----> b ~~~~ c --> d'), await narrow('a --> b\nc --> d'))
})

test('a phone that has to scroll still ignores the extra length', async () => {
  const branches = 'd0 & d1 & d2 & d3 & d4 & d5 & d6 & d7 & d8 & d9 & d10 & d11 & d12 & d13'
  const phone = async (link) => {
    const source = 'flowchart LR\nsubgraph g[Group]\na --> b\nend\ng --> c\nc ' + link + '|test| ' + branches
    return value(await compile(source)).layouts.compact
  }
  assert.deepEqual(await phone('---->'), await phone('-->'))
})
