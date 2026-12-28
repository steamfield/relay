/**
 * Tells whether the library still draws what it did before themes, byte for byte.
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
const team = {
  light: { paper: '#fffdf8', ink: '#1d1a2b', store: '#ffd6a5', later: '#c4e8c2', gateway: '#d9b8ff', action: '#6b2fb5' },
  dark: { paper: '#191724', ink: '#f2eefc', store: '#7a4a1a', later: '#2f6b3a', gateway: '#8a5cc4', action: '#cbb2ff' },
}

/** Mermaid's own cases are JSON with a source each, and make one document. */
function documents() {
  const markdown = globSync(sources, { cwd: root }).sort().map((path) => [path, readFileSync(root + path, 'utf8')])
  const cases = globSync('tests/mermaid/*-cases.json', { cwd: root }).sort().flatMap((path) => {
    const found = []
    const visit = (value) => {
      if (typeof value === 'string') { if (value.includes('\n')) found.push(value) }
      else if (value && typeof value === 'object') Object.values(value).forEach(visit)
    }
    visit(JSON.parse(readFileSync(root + path, 'utf8')))
    return found.map((source, i) => [`${path}#${i}`, '```mermaid\n' + source.trimEnd() + '\n```\n'])
  })
  return [...markdown, ...cases]
}

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12)
const drawings = {}
for (const [path, markdown] of documents()) {
  for (const [paint, colors] of [['relay', undefined], ['team', team]]) {
    const made = await prepareDocument(markdown, { plain: 'warn', instanceId: 'same', ...(colors && { colors }) })
    if (!made.ok) continue
    for (const [i, { html, views }] of made.value.roots.entries()) {
      const at = `${path} ${i} ${paint}`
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
}

const count = Object.keys(drawings).length
if (process.argv.includes('--record')) {
  writeFileSync(file, JSON.stringify(drawings, null, 1) + '\n')
  console.log(`Recorded ${count} pages and views.`)
} else {
  const before = JSON.parse(readFileSync(file, 'utf8'))
  const names = new Set([...Object.keys(before), ...Object.keys(drawings)])
  const changed = [...names].filter((name) => before[name] !== drawings[name])
  for (const name of changed.slice(0, 40)) console.log(name)
  console.log(changed.length ? `${changed.length} of ${names.size} changed.` : `All ${count} pages and views are the same.`)
  process.exitCode = changed.length ? 1 : 0
}
