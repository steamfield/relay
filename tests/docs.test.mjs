/**
 * Holds the documents to what Relay does: every example draws, or gives the code it names, and every link
 * leads somewhere. `guides.test.mjs` runs the code in the install guide.
 *
 * A fence that draws starts with `mermaid`. One that gives a warning adds its code, as in `mermaid W_IGNORED`.
 * One that fails starts with `text` and its code, so a page with Relay on it shows the source.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'

const project = resolve(import.meta.dirname, '..')
const read = (path) => readFileSync(join(project, path), 'utf8')
const guides = ['docs/author-guide.md', 'docs/install.md', 'docs/large-systems.md']
const owners = ['Language.md', 'Product.md', 'Apps.md', 'Architecture.md', 'README.md', 'RFCs/README.md']
const documents = [...guides, ...owners]

const fence = /^```([^\n]*)\n([\s\S]*?)^```$/gm
const example = /^(?:mermaid|text)((?: [EW]_[A-Z]+)*)$/

/** Lists the drawing examples of a document by line, with the codes each one names. */
function examples(markdown) {
  return [...markdown.matchAll(fence)].flatMap(({ index, 1: info }) => {
    const codes = example.exec(info)?.[1].trim()
    if (codes === undefined || (info.startsWith('text') && !codes)) return []
    return [{ line: markdown.slice(0, index).split('\n').length, codes: codes.split(' ').filter(Boolean) }]
  })
}

for (const path of [...guides, 'Language.md', 'Product.md', 'README.md', 'RFCs/README.md'])
  test('every diagram in ' + path + ' draws, or gives the code it names', async () => {
    const markdown = read(path)
    const expected = examples(markdown)
    if (path !== 'docs/install.md') assert.ok(expected.length, 'no diagrams found')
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

test('the color example prints the warning the install guide shows', () => {
  const [, source, printed] = /^```js run\n((?:(?!^```)[\s\S])*?colors(?:(?!^```)[\s\S])*?)^```$[\s\S]*?^```text\n([\s\S]*?)^```$/m.exec(
    read('docs/install.md'),
  )
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', source], { cwd: project, encoding: 'utf8' })
  assert.equal(output, printed)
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
    const links = [...prose.matchAll(/\]\(([^)\s]+)\)/g)].map(([, link]) => link).filter((link) => !/^https?:/.test(link))
    const broken = links.filter((link) => {
      const [file, anchor] = link.split('#')
      const target = file ? join(project, dirname(path), file) : join(project, path)
      if (!existsSync(target)) return true
      return anchor !== undefined && target.endsWith('.md') && !anchors(readFileSync(target, 'utf8')).includes(anchor)
    })
    assert.deepEqual(broken, [])
  })
