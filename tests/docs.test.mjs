/**
 * Holds the documents to what Relay does: every example draws, or gives the code it names, and every link
 * leads somewhere. `guides.test.mjs` runs the code and the commands in them.
 *
 * A fence that draws starts with `mermaid`. One that gives a warning adds its code, as in `mermaid W_IGNORED`.
 * One that fails starts with `text` and its code, so a page with Relay on it shows the source.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { docsPages } from '../apps/landing/src/docs/pages.ts'
import { value } from './fixtures.mjs'

const project = resolve(import.meta.dirname, '..')
const read = (path) => readFileSync(join(project, path), 'utf8')
const pages = readdirSync(join(project, 'docs'))
  .filter((name) => name.endsWith('.md'))
  .map((name) => 'docs/' + name)
const guides = ['docs/author-guide.md', 'docs/large-systems.md']
const withDiagrams = [
  ...guides, 'docs/getting-started.md', 'Language.md', 'Product.md', 'README.md', 'RFCs/README.md',
]
const owners = ['Language.md', 'Product.md', 'Apps.md', 'Architecture.md', 'README.md', 'RFCs/README.md']
const documents = [...pages, ...owners]

/** A fence ends at a line with as many backticks as it starts with, so one can show another. */
const fence = /^(`{3,})([^`\n]*)\n([\s\S]*?)^\1$/gm
const example = /^(?:mermaid|text)((?: [EW]_[A-Z]+)*)$/

/** Lists the drawing examples of a document by line, with the codes each one names. */
function examples(markdown) {
  return [...markdown.matchAll(fence)].flatMap(({ index, 2: info }) => {
    const codes = example.exec(info)?.[1].trim()
    if (codes === undefined || (info.startsWith('text') && !codes)) return []
    return [{ line: markdown.slice(0, index).split('\n').length, codes: codes.split(' ').filter(Boolean) }]
  })
}

for (const path of new Set([...pages, ...withDiagrams]))
  test('every diagram in ' + path + ' draws, or gives the code it names', async () => {
    const markdown = read(path)
    const expected = examples(markdown)
    if (withDiagrams.includes(path)) assert.ok(expected.length, 'no diagrams found')
    // The examples that fail are diagrams too, once Relay is asked to draw them.
    const { roots, diagnostics } = value(
      await prepareDocument(markdown.replace(/^```text (?=E_)/gm, '```mermaid '), { plain: true }),
    )
    const found = expected.map(({ line }, i) => {
      const next = expected[i + 1]?.line ?? Infinity
      return {
        line,
        codes: diagnostics.filter(({ range }) => line <= range.line && range.line < next).map(({ code }) => code),
      }
    })
    assert.deepEqual(found, expected)
    // A fence can hold several views.
    const views = roots.flatMap((root) => root.views)
    const drawn = new Set(views.map(({ fence }) => fence.start)).size
    assert.equal(drawn, expected.filter(({ codes }) => !codes.some((code) => code.startsWith('E_'))).length)
    if (guides.includes(path)) {
      const pictures = views.filter(({ scene }) => scene.picture)
      for (const { fence } of pictures)
        assert.deepEqual(found.find(({ line }) => line === fence.line)?.codes, [], 'picture on line ' + fence.line)
      if (path === 'docs/author-guide.md')
        assert.deepEqual(new Set(pictures.map(({ scene }) => scene.picture.kind)),
          new Set(['pie', 'xychart', 'mindmap', 'timeline', 'gitGraph']))
    }
  })

test('the color example prints the warning shown below it', () => {
  const [, source, printed] = /^```js run\n((?:(?!^```)[\s\S])*?colors(?:(?!^```)[\s\S])*?)^```$[\s\S]*?^```text\n([\s\S]*?)^```$/m.exec(
    read('docs/colors.md'),
  )
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', source], { cwd: project, encoding: 'utf8' })
  assert.equal(output, printed)
})

/** The code words in one column of the table under a heading, a row at a time. */
function tableColumn(markdown, heading, column) {
  const [, section] = markdown.split('\n## ' + heading + '\n')
  const rows = section.split('\n## ')[0].split('\n').filter((line) => line.startsWith('| `'))
  return rows.map((row) => [...row.split(' | ')[column].matchAll(/`([\w-]+)`/g)].map(([, word]) => word))
}

test('the themes guide lists every theme and draws each value it gives for a theme of your own', async () => {
  const guide = read('docs/themes.md')
  const draw = (theme) => prepareDocument('```mermaid\nflowchart LR\n  a --> b\n```', { plain: true, theme })
  const names = tableColumn(guide, 'Set a theme', 0).flat()
  const { diagnostics: [unknown] } = await draw('neon')
  assert.equal(unknown.repair, 'Choose one of ' + names.join(', ') + '.')
  const fields = tableColumn(guide, 'Make your own', 0).flat()
  assert.deepEqual(fields, ['from', 'corners', 'line', 'links', 'font', 'colors'])
  const values = tableColumn(guide, 'Make your own', 2)
  for (const [i, field] of fields.entries())
    for (const choice of field === 'from' || field === 'colors' ? [] : values[i]) {
      const { roots, diagnostics } = value(await draw({ from: 'press', [field]: choice }))
      assert.deepEqual([roots.length, diagnostics], [1, []], field + ': ' + choice)
    }
})

test('the site publishes every page in docs, and every page it lists exists', () => {
  const listed = docsPages.map(({ file }) => file)
  assert.deepEqual(listed.toSorted(), ['Language.md', ...pages].toSorted())
})

for (const { file } of docsPages)
  test(file + ' opens with a title and one short paragraph, which the site shows as its description', () => {
    const [title, paragraph] = read(file).split('\n\n')
    assert.match(title, /^# [^\n]+$/)
    assert.match(paragraph, /^[A-Z][^\n]*\.$/, 'one line of prose')
    const plain = paragraph.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '')
    assert.ok(plain.length <= 160, plain.length + ' characters')
  })

for (const path of pages)
  test(path + ' says nothing about how Relay was handed out before its release', () => {
    assert.doesNotMatch(read(path), /candidate|VSIX from|unpublished|no public address|install\.md/i)
  })

/** The anchors GitHub gives the headings of a document. */
function anchors(markdown) {
  const seen = new Map()
  return [...markdown.replace(fence, '').matchAll(/^#{1,6} (.+)$/gm)].map(([, heading]) => {
    const words = heading.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase()
    const slug = words.replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
    const repeats = seen.get(slug) ?? 0
    seen.set(slug, repeats + 1)
    return repeats ? slug + '-' + repeats : slug
  })
}

for (const path of documents)
  test('every link in ' + path + ' leads to a file or a heading', () => {
    const markdown = read(path)
    const prose = markdown.replace(fence, '').replace(/`[^`\n]*`/g, '')
    const links = [...prose.matchAll(/\]\(([^)\s]+)\)/g)].map(([, link]) => link).filter((link) => !/^(https?:|vscode:extension\/)/.test(link))
    const broken = links.filter((link) => {
      const [file, anchor] = link.split('#')
      const target = file ? join(project, dirname(path), file) : join(project, path)
      if (!existsSync(target)) return true
      return anchor !== undefined && target.endsWith('.md') && !anchors(readFileSync(target, 'utf8')).includes(anchor)
    })
    assert.deepEqual(broken, [])
  })
