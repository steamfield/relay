/**
 * Tells whether the library still draws what it did before themes. The order of attributes and the spaces between
 * them don't count, and everything else does.
 *
 *   node mocks/033/same.mjs            compares with drawings.json and lists what changed
 *   node mocks/033/same.mjs --record   writes drawings.json from this build
 *
 * It hashes every view of the documents below: both layouts, both modes, the still and each step, once in Relay's
 * colors and once in a team's, and the HTML of each page. Layout measures text from a table, so every machine agrees.
 */
import { createHash } from 'node:crypto'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderSvg } from '@steamfield/relay/render'

const root = new URL('../../', import.meta.url).pathname
const file = new URL('drawings.json', import.meta.url)
const sources = ['Examples/*.md', 'docs/*.md', 'README.md', 'tests/mermaid/*.md', 'apps/landing/src/diagrams/*.md']
/** Mermaid sources with mistakes that Relay has to refuse, so they have no drawing. */
const refused = ['tests/mermaid/gitGraph-cases.json', 'tests/mermaid/xychart-recovery.json']
const team = {
  light: { paper: '#fffdf8', ink: '#1d1a2b', store: '#ffd6a5', later: '#c4e8c2', gateway: '#d9b8ff', action: '#6b2fb5' },
  dark: { paper: '#191724', ink: '#f2eefc', store: '#7a4a1a', later: '#2f6b3a', gateway: '#8a5cc4', action: '#cbb2ff' },
}

/** Every document to draw, by its file. A Mermaid case is a source in JSON, and its docs mark most examples as `mermaid-example`. */
function documents() {
  const text = (path) => readFileSync(root + path, 'utf8')
  const markdown = globSync(sources, { cwd: root }).sort()
    .map((path) => [path, path, text(path).replace(/^(\s*`{3,})mermaid-example/gm, '$1mermaid')])
  const cases = globSync('tests/mermaid/*.json', { cwd: root }).filter((path) => !refused.includes(path)).sort().flatMap((path) =>
    JSON.parse(text(path)).map(({ id, source }) => [path, `${path} ${id}`, '```mermaid\n' + source.trimEnd() + '\n```\n']))
  return [...markdown, ...cases]
}

/** Puts the attributes of every tag in order, so two ways to write one element are the same. */
const ordered = (markup) => markup.replace(/<([A-Za-z]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>/g, (_, name, attributes, end) =>
  `<${[name, ...(attributes.match(/[\w:-]+(?:="[^"]*")?/g) ?? []).sort()].join(' ')}${end}>`)
const hash = (text) => createHash('sha256').update(ordered(text)).digest('hex').slice(0, 12)
const drawings = {}
const inputs = {}
const drew = new Map()
for (const [file, path, markdown] of documents()) {
  const isCase = file.endsWith('.json')
  if (!isCase) inputs[path] = createHash('sha256').update(markdown).digest('hex').slice(0, 12)
  const before = Object.keys(drawings).length
  if (!drew.has(file)) drew.set(file, 0)
  for (const [paint, colors] of [['relay', undefined], ['team', team]]) {
    const made = await prepareDocument(markdown, { plain: 'warn', instanceId: 'same', ...(colors && { colors }) })
    if (!made.ok) continue
    drew.set(file, drew.get(file) + made.value.roots.length)
    for (const [i, { html, views }] of made.value.roots.entries()) {
      const at = `${path} | ${i} ${paint}`
      drawings[`${at} page`] = hash(html)
      for (const [j, { scene }] of views.entries()) {
        const steps = [undefined, ...(scene.story?.steps.map(({ id }) => id) ?? [])]
        const drawn = steps.flatMap((step) => ['wide', 'compact'].flatMap((layout) => ['light', 'dark'].map((mode) => {
          const svg = renderSvg(scene, { layout, mode, step })
          return svg.ok ? svg.value : svg.diagnostics[0].message
        })))
        drawings[`${at} view ${j}`] = hash(drawn.join('\n'))
      }
    }
  }
  if (!isCase) continue
  // There are thousands of these, so each keeps one hash for all its drawings.
  const own = Object.entries(drawings).slice(before)
  for (const [name] of own) delete drawings[name]
  if (own.length) drawings[`${path} | `] = hash(JSON.stringify(own))
}

// A file of examples that draws nothing isn't compared at all, so it must not pass quietly.
const silent = [...drew].filter(([path, roots]) => !roots && path.startsWith('tests/mermaid/')).map(([path]) => path)
if (silent.length) throw new Error('These files drew nothing: ' + silent.join(', '))

const count = Object.keys(drawings).length
if (process.argv.includes('--record')) {
  writeFileSync(file, JSON.stringify({ inputs, drawings }, null, 1) + '\n')
  console.log(`Recorded ${count} drawings.`)
} else {
  const before = JSON.parse(readFileSync(file, 'utf8'))
  const document = (name) => name.slice(0, name.lastIndexOf(' | '))
  const edited = new Set([...Object.keys(before.inputs), ...Object.keys(inputs)].filter((path) => before.inputs[path] !== inputs[path]))
  for (const path of edited) console.log('Not compared, because its text changed:', path)
  const names = [...new Set([...Object.keys(before.drawings), ...Object.keys(drawings)])].filter((name) => !edited.has(document(name)))
  const changed = names.filter((name) => before.drawings[name] !== drawings[name])
  for (const name of changed.slice(0, 40)) console.log(name)
  console.log(changed.length ? `${changed.length} of ${names.length} changed.` : `All ${names.length} drawings are the same.`)
  process.exitCode = changed.length ? 1 : 0
}
