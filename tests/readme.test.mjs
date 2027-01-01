/**
 * Holds README.md, which is also the npm page, to what is in the repository. Its addresses are full ones, so
 * each is mapped to the file it will show once the repository and the site are public. Nothing is fetched.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { docsPages } from '../apps/landing/src/docs/pages.ts'

const project = resolve(import.meta.dirname, '..')
const read = (path) => readFileSync(join(project, path), 'utf8')
const readme = read('README.md')

/** A fence ends at a line with as many backticks as it starts with, so one can show another. */
const fence = /^(`{3,})([^`\n]*)\n([\s\S]*?)^\1$/gm
const fences = [...readme.matchAll(fence)].map(([, , info, text]) => ({ info, text }))
const withoutCode = (markdown) => markdown.replace(fence, '').replace(/`[^`\n]*`/g, '')

/** Every address in the prose, from Markdown links and images and from HTML attributes. */
const link = /\]\(([^)\s]+)[^)]*\)|^\[[^\]]+\]: *(\S+)|\b(?:href|src|srcset)="([^"]*)"/gm
const addresses = [...withoutCode(readme).matchAll(link)].map(
  ([, inline, reference, attribute]) => inline ?? reference ?? attribute,
)

const images = 'https://raw.githubusercontent.com/steamfield/relay/main/'
const files = 'https://github.com/steamfield/relay/blob/main/'
const docs = 'https://relay.steamfield.io/docs/'
/** Addresses that have no single file behind them. */
const landmarks = [
  'https://relay.steamfield.io/',
  'https://relay.steamfield.io/playground/',
  docs,
  'https://marketplace.visualstudio.com/items?itemName=steamfield.relay-diagrams',
]

/** Says whether a published page has a heading with this anchor. */
function hasHeading(file, anchor) {
  const headings = [...read(file).replace(fence, '').matchAll(/^#{1,6} (.+)$/gm)].map(([, text]) => text)
  const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
  return headings.map(slug).includes(anchor)
}

function leadsSomewhere(address) {
  if (landmarks.includes(address)) return true
  for (const root of [images, files])
    if (address.startsWith(root)) return existsSync(join(project, address.slice(root.length)))
  if (!address.startsWith(docs)) return false
  const [, id, anchor] = /^([\w-]+)\/(?:#(.+))?$/.exec(address.slice(docs.length)) ?? []
  const page = docsPages.find((page) => page.id === id)
  return page !== undefined && (anchor === undefined || hasHeading(page.file, anchor))
}

test('every address in the README is a full one, so it also works on npm', () => {
  assert.ok(addresses.length > 0)
  assert.deepEqual(addresses.filter((address) => !address.startsWith('https://')), [])
})

test('every address in the README leads to a file, an image or a published docs page', () => {
  assert.deepEqual(addresses.filter((address) => !leadsSomewhere(address)), [])
})

test('the README shows a picture for each mode, small enough to load quickly', () => {
  const pictures = addresses.filter((url) => url.startsWith(images)).map((url) => url.slice(images.length))
  assert.deepEqual(pictures, [
    '.github/images/mermaid-and-relay-dark.png',
    '.github/images/mermaid-and-relay-light.png',
  ])
  assert.deepEqual(pictures.filter((path) => statSync(join(project, path)).size > 300_000), [])
})

test('checking the README’s example prints what the README shows', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'relay-readme-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const at = fences.findIndex(({ text }) => text.startsWith('npx -y @steamfield/relay check '))
  const [, name] = /^npx -y @steamfield\/relay check (\S+)\n$/.exec(fences[at].text)
  writeFileSync(join(folder, name), fences.find(({ info }) => info === 'markdown').text)
  const command = [join(project, 'dist/cli/relay.js'), 'check', name]
  const { status, stdout, stderr } = spawnSync(process.execPath, command, { cwd: folder, encoding: 'utf8' })
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: fences[at + 1].text, stderr: '' })
})

test('the fence shown as GitHub draws it is the one from the example', () => {
  const [, source] = /^```mermaid\n([\s\S]*?)^```$/m.exec(fences.find(({ info }) => info === 'markdown').text)
  assert.deepEqual(fences.filter(({ info }) => info === 'mermaid').map(({ text }) => text), [source])
})
