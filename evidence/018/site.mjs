/** Minimal static site consumer. npm install the versions from consumer.mjs before running. */
import { readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import stringify from 'rehype-stringify'

const source = readFileSync('mixed.md', 'utf8')
const load = performance.now()
const { remarkRelay, prepareDocument } = await import('relay-diagrams/publish')
const loaded = performance.now()
const site = unified()
  .use(remarkParse)
  .use(remarkRelay, { instanceId: 'receipts' })
  .use(remarkRehype)
  .use(stringify)
const article = await site.process(source)
const cold = performance.now() - loaded
const css = readFileSync(new URL(import.meta.resolve('relay-diagrams/figure.css')), 'utf8')
const page =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Receipts</title><style>body{font-family:system-ui,sans-serif;max-width:68rem;margin:2rem auto;padding:0 16px}pre{overflow:auto}' +
  css +
  '</style><main>' +
  String(article) +
  '</main></html>'
writeFileSync('article.html', page)
const prepared = await prepareDocument(source, { instanceId: 'receipts', strict: true })
assert.deepEqual(article.data.relay, prepared.value.report)
const roots = prepared.value.roots.map((root) => ({
  id: root.id,
  views: root.views.map(({ scene, range }) => ({
    path: scene.path,
    range,
    steps: scene.story?.steps.map((s) => s.id) ?? [],
  })),
}))
const warm = []
for (let i = 0; i < 15; i++) {
  const t = performance.now()
  const next = await site.process(source)
  warm.push(performance.now() - t)
  assert.equal(String(next), String(article))
}
const report = {
  node: process.version,
  cpu: cpus()[0].model,
  importMs: loaded - load,
  firstBuildMs: cold,
  warmP95Ms: warm.toSorted((a, b) => a - b)[Math.ceil(warm.length * 0.95) - 1],
  warm,
  roots,
}
writeFileSync(
  'results.json',
  JSON.stringify(report, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v), 2) + '\n',
)
const invalid = source.replace('%%@state worker running', '%%@state wroker running')
const { validateDocument } = await import('relay-diagrams/validate')
const checked = validateDocument(invalid, { instanceId: 'receipts' })
assert.equal(checked.value.valid, false)
await assert.rejects(site.process(invalid), /Unknown node wroker/)
writeFileSync('invalid.json', JSON.stringify(checked.value, null, 2) + '\n')
console.log(report.importMs, report.firstBuildMs, report.warmP95Ms)
