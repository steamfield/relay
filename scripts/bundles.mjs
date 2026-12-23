/** Enforce entry boundaries on actual browser bundles, including transitive imports. */
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'

const report = {}
for (const name of [
  'source',
  'story',
  'payload',
  'render',
  'layout',
  'markdown',
  'core',
  'player',
  'explorer',
  'publish',
  'author',
  'validate',
  'bootstrap',
  'reader',
  'reader-worker',
]) {
  const bundle = await build({
    entryPoints: ['relay-diagrams' + (name === 'core' ? '' : '/' + name)],
    bundle: true,
    minify: true,
    write: false,
    metafile: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2023',
  })
  const files = Object.keys(bundle.metafile.inputs)
  const bytes = bundle.outputFiles[0].contents
  report[name] = { bytes: bytes.length, gzip: gzipSync(bytes).length, files }
  for (const file of files) {
    assert.doesNotMatch(file, /^(proof|experiments|evidence|mocks)\//)
    if (!['layout', 'core', 'publish', 'author', 'reader', 'reader-worker'].includes(name))
      assert.doesNotMatch(file, /elkjs|^dist\/layout\//, `${name} imports the layout engine through ${file}`)
    if (!['markdown', 'publish', 'author', 'validate', 'reader', 'reader-worker'].includes(name))
      assert.doesNotMatch(file, /markdown-it|remark-parse|dist\/markdown\//)
    if (['player', 'explorer', 'bootstrap'].includes(name)) {
      assert.doesNotMatch(
        file,
        /dist\/(source|core|publish)\/|node_modules\/(?!@steamfield\/ui\/dist\/(playback|internal)\/)/,
      )
      // Only a flowchart can play, so a page doesn't carry what draws and checks a sequence.
      assert.doesNotMatch(file, /dist\/(render|payload)\/sequence/, `${name} carries sequences through ${file}`)
    }
    if (['payload', 'story', 'render'].includes(name))
      assert.doesNotMatch(file, /dist\/(source|core)\/|node_modules\//)
  }
  const parser = files.filter((file) => file.includes('node_modules/@mermaid-js/'))
  if (['player', 'explorer', 'bootstrap'].includes(name))
    assert.deepEqual(parser, [], name + ' carries Mermaid to the reader')
  if (['source', 'markdown', 'validate'].includes(name))
    assert.ok(parser.length, name + ' reads a flowchart without Mermaid’s parser')
  if (name === 'validate') assert.ok(report[name].gzip < 250 * 1024, name + ' exceeds 250 KiB')
  if (['player', 'explorer', 'bootstrap'].includes(name)) assert.ok(report[name].gzip < 35 * 1024, name + ' exceeds 35 KiB')
  console.log(name, bytes.length, 'bytes,', report[name].gzip, 'gzip')
}
if (process.argv.includes('--record'))
  writeFileSync('evidence/020/imports.json', JSON.stringify(report, null, 2) + '\n')
