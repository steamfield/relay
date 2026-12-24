/**
 * Draws every example on each Mermaid docs page in both layouts and both palettes.
 * node scripts/pictures-sheet.mjs tests/mermaid/pie-docs.md --out .qa/pictures
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { compile } from '@steamfield/relay'
import { renderSheet } from '@steamfield/relay/author'
import { prepareDocument } from '@steamfield/relay/publish'
import { codeOf } from '../dist/source/mermaid/parse.js'
import { team } from '../tests/palettes.mjs'
import { docsExamples } from '../tests/pictures-fixtures.mjs'

const counts = { pie: 2, xychart: 8, mindmap: 15, timeline: 14, gitGraph: 35, gantt: 11 }

function fence({ source, id }) {
  // codeOf blanks front matter and directives without moving the header.
  const header = codeOf(source).search(/\S/)
  if (header < 0) throw new Error(`Missing diagram header in ${id}.`)
  const end = source.indexOf('\n', header)
  return '```mermaid\n' + source.slice(0, end) + '\n%%@relay 1' + source.slice(end) + '```\n'
}

/** An example Relay refuses is named with its reason and left out, so the rest of its page still gets drawn. */
async function drawable({ source, id }) {
  const result = await compile(source)
  if (!result.ok) console.log('Left out', id, result.diagnostics[0].code, result.diagnostics[0].message)
  return result.ok
}

async function page(file) {
  const name = basename(file, '-docs.md')
  const expected = resolve(import.meta.dirname, '../tests/mermaid', name + '-docs.md')
  if (!Object.hasOwn(counts, name) || resolve(file) !== expected)
    throw new Error(`Unknown docs page "${file}". Use tests/mermaid/<type>-docs.md.`)
  const examples = docsExamples(name)
  if (examples.length !== counts[name])
    throw new Error(`${file} has ${examples.length} examples. Expected ${counts[name]}.`)
  const kept = []
  for (const example of examples) if (await drawable(example)) kept.push(example)
  return { name, count: kept.length, markdown: kept.map(fence).join('\n') }
}

function value(file, result) {
  if (result.ok) return result.value
  const problem = result.diagnostics.find((item) => item.severity === 'error') ?? result.diagnostics[0]
  const where = problem.block ? ` example ${problem.block}` : ''
  const message = `${file}${where} ${problem.code} ${problem.message} ${problem.repair}`
  throw new Error(message, { cause: problem.cause })
}

async function sheets(file, folder) {
  const { name, count, markdown } = await page(file)
  const { roots } = value(file, await prepareDocument(markdown, { strict: true }))
  for (const layout of ['wide', 'compact']) {
    const size = layout === 'wide' ? 'wide' : 'phone'
    for (const theme of ['light', 'dark']) {
      for (const colors of [undefined, team]) {
        const { html, pictures } = value(file, renderSheet(roots, { layout, theme, colors }))
        const target = join(folder, `${name}-${size}-${colors ? 'team-' : ''}${theme}.html`)
        if (pictures.length !== count)
          throw new Error(`${target} drew ${pictures.length} views. Expected ${count}.`)
        await writeFile(target, html)
        console.log(target, pictures.length, 'views')
      }
    }
  }
}

const { positionals, values } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } })
if (!positionals.length || !values.out)
  throw new Error('Usage: node scripts/pictures-sheet.mjs <files> --out <folder>')
await mkdir(values.out, { recursive: true })
for (const file of positionals) await sheets(file, values.out)
