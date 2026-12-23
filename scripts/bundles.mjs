/** Enforce entry boundaries on actual browser bundles, including transitive imports. */
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'

const report = {}

/** Everything a page downloads with one output file, which leaves out what it loads later. */
function downloaded(outputs, first) {
  const files = new Set([first])
  for (const file of files)
    for (const { path, kind, external } of outputs[file].imports)
      if (kind === 'import-statement' && !external) files.add(path)
  return [...files]
}

const total = (bundle, outputs) => {
  const chosen = bundle.outputFiles.filter((file) => outputs.some((name) => file.path.endsWith('/' + name)))
  return {
    bytes: chosen.reduce((sum, file) => sum + file.contents.length, 0),
    gzip: chosen.reduce((sum, file) => sum + gzipSync(file.contents).length, 0),
  }
}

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
    outdir: 'bundles',
    splitting: true,
    metafile: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2023',
  })
  const { outputs } = bundle.metafile
  const entry = Object.keys(outputs).find((file) => outputs[file].entryPoint && !outputs[file].entryPoint.endsWith('player/sequence.js'))
  const first = downloaded(outputs, entry)
  const files = [...new Set(first.flatMap((file) => Object.keys(outputs[file].inputs)))]
  report[name] = { ...total(bundle, first), files }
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
      // A page loads what draws and checks a sequence or a state diagram when it has one.
      assert.doesNotMatch(
        file,
        /dist\/(render|payload)\/(sequence|state|structure)/,
        `${name} carries another type of diagram through ${file}`,
      )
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
  console.log(name, report[name].bytes, 'bytes,', report[name].gzip, 'gzip')
  if (name === 'bootstrap') {
    const later = Object.keys(outputs).find((file) => outputs[file].entryPoint?.endsWith('player/sequence.js'))
    const files = downloaded(outputs, later).filter((file) => !first.includes(file))
    const sequence = total(bundle, files)
    console.log('sequence, when a page has one', sequence.bytes, 'bytes,', sequence.gzip, 'gzip')
    assert.ok(sequence.gzip < 12 * 1024, 'What plays a sequence exceeds 12 KiB')
  }
}
if (process.argv.includes('--record'))
  writeFileSync('evidence/020/imports.json', JSON.stringify(report, null, 2) + '\n')
