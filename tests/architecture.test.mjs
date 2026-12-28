// The module rules of Architecture.md, checked on the source. Only values count, because types are gone at run time.
import assert from 'node:assert/strict'
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'

const src = resolve(import.meta.dirname, '../src')

/** The folders each folder may use. A module right in `src/` belongs to everyone, so it uses only data. */
const allowed = {
  shared: ['picture'],
  story: [],
  color: [],
  theme: ['color'],
  picture: ['color', 'layout', 'payload'],
  layout: ['payload', 'picture'],
  payload: ['color', 'picture', 'story', 'theme'],
  render: ['color', 'payload', 'picture', 'story', 'theme'],
  source: ['color', 'picture', 'story'],
  link: [],
  markdown: ['picture', 'source', 'story'],
  core: ['color', 'layout', 'payload', 'render', 'source', 'story'],
  publish: ['color', 'core', 'markdown', 'payload', 'render', 'theme'],
  author: ['color', 'markdown', 'payload', 'picture', 'publish', 'render', 'source', 'theme'],
  player: ['color', 'payload', 'render', 'story', 'theme'],
  explorer: ['color', 'payload', 'player'],
  reader: ['color', 'explorer', 'payload', 'player', 'publish', 'theme'],
}

const nameOf = (file) => relative(src, file).replaceAll('\\', '/')
const folderOf = (name) => (name.includes('/') ? name.split('/')[0] : 'shared')

/** Whether an import or export is still there after compiling. */
function hasValues(node) {
  if (ts.isExportDeclaration(node)) return !node.isTypeOnly
  const { importClause: clause } = node
  if (!clause) return true
  if (clause.isTypeOnly) return false
  const names = clause.namedBindings?.elements
  return Boolean(clause.name) || !names || names.some(({ isTypeOnly }) => !isTypeOnly)
}

/** What a file imports the values of, as it's written, also what it loads later. */
function specifiersIn(file) {
  const found = []
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      if (hasValues(node)) found.push(node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      if (ts.isStringLiteralLike(node.arguments[0])) found.push(node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest))
  return found
}

/** The modules of Relay among them. */
const importsOf = (file) =>
  specifiersIn(file).filter((text) => text.startsWith('.')).map((text) => {
    const target = join(dirname(file), text)
    const written = existsSync(target) ? target : target.replace(/\.js$/, '.ts')
    assert.ok(existsSync(written), `${nameOf(file)} imports ${text}, which isn't there`)
    return nameOf(written)
  })

test('an import is found however its name is quoted', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'relay-imports-')), 'a.ts')
  try {
    writeFileSync(file, "import 'one'\nvoid import('two')\nvoid import(`three`)\n")
    assert.deepEqual(specifiersIn(file), ['one', 'two', 'three'])
  } finally {
    rmSync(dirname(file), { recursive: true })
  }
})

const files = globSync('**/*.{ts,mjs}', { cwd: src }).filter((name) => !/\.d\.m?ts$/.test(name))
const graph = new Map(files.map((name) => [name.replaceAll('\\', '/'), importsOf(join(src, name))]))

test('a folder uses only the folders it is allowed to', () => {
  assert.ok(graph.size > 200)
  const wrong = [...graph].flatMap(([from, targets]) =>
    targets
      .filter((to) => folderOf(to) !== folderOf(from) && folderOf(to) !== 'shared')
      .filter((to) => !allowed[folderOf(from)]?.includes(folderOf(to)))
      .map((to) => `${from} uses ${to}`))
  assert.deepEqual(wrong, [])
})

test('a module imports another by its path, so the folder rules see it', () => {
  const byName = files.filter((name) => specifiersIn(join(src, name)).some((text) => /^@steamfield\/relay(?:\/|$)/.test(text)))
  assert.deepEqual(byName, [])
})

test('no module uses itself through others', () => {
  const done = new Set()
  const visit = (name, path) => {
    if (path.includes(name)) return assert.fail([...path.slice(path.indexOf(name)), name].join(' uses '))
    if (done.has(name)) return
    for (const target of graph.get(name) ?? []) visit(target, [...path, name])
    done.add(name)
  }
  for (const name of graph.keys()) visit(name, [])
})

test('only the source readers import Mermaid’s parsers', () => {
  // A parser needs the language of a diagram. The rest of a diagram's package draws, and is several times larger.
  const reads = /^@mermaid-js\/(?:diagram-[a-z]+\/language|core\/(?:parser-kit(?:\/support)?|preprocess|text)|shared\/parser\/[a-z-]+)$/
  const uses = files.flatMap((name) =>
    specifiersIn(join(src, name)).filter((text) => /^(?:@mermaid-js\/|mermaid)/.test(text)).map((text) => [name, text]))
  assert.ok(uses.length > 20)
  const allowed = ([name, text]) => name.startsWith('source/mermaid/') && reads.test(text)
  assert.deepEqual(uses.filter((use) => !allowed(use)), [])
})
