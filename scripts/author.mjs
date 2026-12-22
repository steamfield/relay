/**
 * Checks a Markdown file the way its author needs, for work inside this repository.
 *
 *   npm run diagrams -- <file.md> [--width <px>]
 *
 * Exits 1 when the file has errors. The published command is planned in Plans/agent-tools.md.
 */
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { checkMarkdown, describe } from 'relay-diagrams/author'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { width: { type: 'string', default: '1088' } },
})
const [file] = positionals
if (!file) throw new Error('Name a Markdown file. npm run diagrams -- <file.md> [--width <px>]')

const checked = await checkMarkdown(await readFile(file, 'utf8'), Number(values.width))
if (!checked.ok) throw new Error(checked.diagnostics[0].message)
console.log(describe(file, checked.value))
if (!checked.value.valid) process.exitCode = 1
