/** Optional comparison against the isolated RFC 003 development installations. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'relay-diagrams/source'
import { examples, positioned } from '../../experiments/003/corpus.mjs'
import { loadMermaid, graphFromMermaid, scannerGraph } from '../../experiments/003/oracle.mjs'
const matrix = JSON.parse(readFileSync(new URL('../003/keywords.json', import.meta.url), 'utf8'))
const punctuation = [
  'a-->b',
  'a[team@dev] --> n',
  'a -->|team@dev| n',
  'subgraph s[team@dev]\na\nend',
  'subgraph s[App (US)]\na\nend',
  'subgraph s["App (US)"]\na\nend',
  'a -->|"z"| n',
  'a["team@dev"] --> n',
]
const report = { errors: {}, versions: {} }
for (const { name, source } of positioned) {
  const result = parse(source)
  assert.equal(result.ok, false, name)
  report.errors[name] = result.diagnostics[0]
}
for (const oracle of ['mermaid11', 'mermaid12']) {
  const mermaid = await loadMermaid(oracle, true)
  const records = { fixtures: [], keywords: [], punctuation: [] }
  async function compare(source) {
    const parsed = parse(source)
    let upstream
    try {
      upstream = await graphFromMermaid(mermaid, source)
    } catch (error) {
      assert.match(error.message, /Parse error|Lexical error/)
    }
    if (parsed.ok) assert.deepEqual(scannerGraph(parsed.value), upstream, source)
    else assert.equal(parsed.diagnostics[0].code, 'E_UNSUPPORTED', source)
    return {
      relay: parsed.ok ? 'o' : 'x',
      mermaid: !upstream ? 'x' : upstream.nodes.length ? 'o' : '-',
      upstream,
    }
  }
  for (const { name, source, digest } of examples) {
    if (source.startsWith('sequenceDiagram')) continue
    const original = await compare(source)
    const plain = await compare(source.replace(/^[ \t]*%%@.*$/gm, ''))
    assert.equal(original.relay, 'o', name)
    assert.deepEqual(plain, original, name)
    records.fixtures.push({ name, digest })
  }
  for (const row of matrix.filter((r) => r.oracle === oracle)) {
    const k = row.id
    const uses = [
      k + '[Name] --> n',
      'n --> ' + k + '[Name]',
      k + ' --> n',
      'n --> ' + k,
      'subgraph ' + k + '[Name]\n a[Item]\nend',
      'n["' + k + '"] --> a',
    ]
    let relay = '',
      upstream = ''
    for (const use of uses) {
      const comparison = await compare('flowchart LR\n' + use + '\n')
      relay += comparison.relay
      upstream += comparison.mermaid
    }
    assert.deepEqual({ relay, upstream }, { relay: row.relay, upstream: row.upstream }, k)
    records.keywords.push({ id: k, relay, upstream })
  }
  for (const item of punctuation) {
    const { relay, mermaid, upstream } = await compare('flowchart LR\n' + item + '\n')
    const labels = upstream && [...upstream.nodes, ...upstream.groups, ...upstream.edges].map((v) => v.label)
    records.punctuation.push({ item, relay, mermaid, labels })
  }
  report.versions[oracle] = records
}
console.log(JSON.stringify(report, null, 2))
