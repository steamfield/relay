/** Run the mixed example in a fresh site using only the packed package and public entries. */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const out = resolve('evidence/018')
const cwd = mkdtempSync(join(tmpdir(), 'relay-site-'))
try {
  const [pkg] = JSON.parse(
    execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', cwd]),
  )
  writeFileSync(join(cwd, 'package.json'), '{"type":"module","private":true}')
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
  const site = ['unified', 'remark-parse', 'remark-rehype', 'rehype-stringify'].map(
    (name) => name + '@' + (manifest.dependencies[name] ?? manifest.devDependencies[name]),
  )
  execFileSync(
    'npm',
    [
      'install',
      '--prefer-offline',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      './' + pkg.filename,
      ...site,
    ],
    { cwd, stdio: 'inherit' },
  )
  copyFileSync('Examples/relay-walkthrough.md', join(cwd, 'mixed.md'))
  copyFileSync(new URL('./site.mjs', import.meta.url), join(cwd, 'site.mjs'))
  execFileSync(process.execPath, ['site.mjs'], { cwd, stdio: 'inherit' })
  const html = readFileSync(join(cwd, 'article.html'), 'utf8')
  assert.match(html, /language-mermaid">sequenceDiagram/)
  assert.match(html, /language-text">receipt.delivered/)
  assert.match(html, /The provider accepts the retry and confirms delivery/)
  for (const name of ['article.html', 'results.json', 'invalid.json'])
    copyFileSync(join(cwd, name), join(out, name))
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
