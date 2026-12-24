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
  'link',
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
    entryNames: 'entry',
    splitting: true,
    metafile: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2023',
  })
  const { outputs } = bundle.metafile
  // Files that load later are entry points too, but only this one has the name.
  const first = downloaded(outputs, 'bundles/entry.js')
  const files = [...new Set(first.flatMap((file) => Object.keys(outputs[file].inputs)))]
  report[name] = { ...total(bundle, first), files }
  for (const file of files) {
    // Mermaid's own drawing code comes only with a picture. Its parsers are in each plugin's `language` and `parser`.
    assert.doesNotMatch(
      file,
      /@mermaid-js\/mermaid-base\/|@mermaid-js\/diagram-(?:pie|xychart|mindmap|timeline|gitgraph)\/dist\/(index|plugin|layout|render|theme)|dist\/picture\/mermaid/,
      `${name} loads what draws a picture before there is one, through ${file}`,
    )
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
      // A page loads what draws and checks a sequence or a state diagram when it has one, and nothing draws tables
      // or a plan.
      assert.doesNotMatch(
        file,
        /dist\/((render|payload)\/(sequence|state|structure|tables|rows|relation|gantt|plan)|table-words\.js$|plan-)/,
        `${name} carries another type of diagram through ${file}`,
      )
      assert.doesNotMatch(file, /dist\/story\/state/, `${name} carries the rules of state stories through ${file}`)
    }
    if (['payload', 'story', 'render'].includes(name))
      assert.doesNotMatch(file, /dist\/(source|core)\/|node_modules\//)
  }
  const parser = files.filter((file) => file.includes('node_modules/@mermaid-js/'))
  if (['player', 'explorer', 'bootstrap'].includes(name))
    assert.deepEqual(parser, [], name + ' carries Mermaid to the reader')
  if (['source', 'markdown', 'validate'].includes(name))
    assert.ok(parser.length, name + ' reads a flowchart without Mermaid’s parser')
  if (name === 'validate') assert.ok(report[name].gzip < 300 * 1024, name + ' exceeds 300 KiB')
  if (['player', 'explorer', 'bootstrap'].includes(name)) assert.ok(report[name].gzip < 35 * 1024, name + ' exceeds 35 KiB')
  console.log(name, report[name].bytes, 'bytes,', report[name].gzip, 'gzip')
  if (name === 'layout') {
    const drawing = Object.keys(outputs).find((file) => outputs[file].entryPoint?.endsWith('picture/mermaid.js'))
    const { bytes, gzip } = total(bundle, downloaded(outputs, drawing).filter((file) => !first.includes(file)))
    console.log('What draws pictures, when a document has one', bytes, 'bytes,', gzip, 'gzip')
    assert.ok(gzip < 215 * 1024, 'What draws pictures exceeds 215 KiB')
  }
  if (name === 'bootstrap') {
    for (const [type, limit] of [['sequence', 12], ['state', 9], ['gantt', 7]]) {
      const extra = Object.keys(outputs).find((file) => outputs[file].entryPoint?.endsWith(`player/${type}.js`))
      const { bytes, gzip } = total(bundle, downloaded(outputs, extra).filter((file) => !first.includes(file)))
      console.log(type + ', when a page has one', bytes, 'bytes,', gzip, 'gzip')
      assert.ok(gzip < limit * 1024, `What a page loads for a ${type} exceeds ${limit} KiB`)
    }
  }
}
if (process.argv.includes('--record'))
  writeFileSync('evidence/020/imports.json', JSON.stringify(report, null, 2) + '\n')
