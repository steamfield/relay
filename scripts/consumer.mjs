/** Install exactly what npm packs into a fresh project with no source checkout on its import path. */
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const command = 'dist/cli/relay.js'
assert.ok(existsSync(command), `${command} is missing. Run npm run build:cli first.`)
const cwd = mkdtempSync(join(tmpdir(), 'relay-import-'))
try {
  const [archive] = JSON.parse(
    execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', cwd]),
  )
  for (const { path } of archive.files) assert.match(path, /^(dist\/|package\.json$|README.md$)/)
  for (const path of [command, 'dist/cli/guide/author-guide.md', 'dist/cli/guide/large-systems.md'])
    assert.ok(archive.files.some((file) => file.path === path), `The archive has no ${path}`)
  writeFileSync(join(cwd, 'package.json'), '{"type":"module","private":true}')
  execFileSync(
    'npm',
    ['install', '--prefer-offline', '--ignore-scripts', '--no-audit', '--no-fund', './' + archive.filename],
    { cwd, stdio: 'inherit' },
  )
  writeFileSync(
    join(cwd, 'consumer.ts'),
    `
    import {compile,renderFigure, type Diagnostic} from 'relay-diagrams'
    import {mountReader,renderMarkdown,type Article} from 'relay-diagrams/reader'
    import {mountArticle} from 'relay-diagrams/bootstrap'
    import {mount} from 'relay-diagrams/player'
    import {mountExplorer} from 'relay-diagrams/explorer'
    import {validateDocument} from 'relay-diagrams/validate'
    import {prepareDocument,remarkRelay} from 'relay-diagrams/publish'
    import {parse} from 'relay-diagrams/source'
    import {compileDocument} from 'relay-diagrams/markdown'
    const result = parse('flowchart LR\\na -->')
    if(!result.ok){
      const first:Diagnostic=result.diagnostics[0]
      const related:string|undefined=first.path
      const offset:number|undefined=first.pathRange?.start
    }
    const scene = await compile('flowchart LR\\na --> b')
    if(scene.ok)renderFigure(scene.value,{instanceId:'test'})
    compileDocument('article',{host:'remark'})
  `,
  )
  execFileSync(
    join(process.cwd(), 'node_modules/.bin/tsc'),
    ['--target', 'es2023', '--module', 'nodenext', '--strict', '--noEmit', 'consumer.ts'],
    { cwd, stdio: 'inherit' },
  )
  const program = `
    import assert from 'node:assert/strict'
    import {compile,renderSvg} from 'relay-diagrams'
    import {compileDocument} from 'relay-diagrams/markdown'
    for(const path of ['story','source','layout','payload','render','player','explorer','validate','publish','reader','bootstrap']) await import('relay-diagrams/'+path)
    assert.equal(typeof document,'undefined')
    const graph='flowchart LR\\n  a[Radio] --> b[Speaker]'
    const scene=await compile(graph)
    assert.equal(scene.ok,true,JSON.stringify(scene))
    assert.match(renderSvg(scene.value).value,/>Radio<.*>Speaker</s)
    const md=compileDocument('~~~mermaid\\n'+graph+'\\n~~~')
    assert.deepEqual(md.value.roots[0].views[0].nodes.map(n=>n.label),['Radio','Speaker'])
    const {prepareDocument}=await import('relay-diagrams/publish')
    const publication=await prepareDocument('~~~mermaid\\n'+graph+'\\n~~~',{plain:true})
    assert.match(publication.value.roots[0].html,/Radio.*Speaker/s)
    const {renderMarkdown}=await import('relay-diagrams/reader')
    const article=await renderMarkdown('# Consumer\\n\\n'+md.value.markdown)
    assert.ok(article.value.html.includes('<h1>Consumer</h1>') && article.value.html.includes('<figure'))
    assert.ok(import.meta.resolve('relay-diagrams/interactive.css'))
    assert.ok(import.meta.resolve('relay-diagrams/reader.css'))
    assert.ok(import.meta.resolve('relay-diagrams/reader-worker'))
    console.log('Packed consumer imported the server-safe entries and rendered without browser globals.')
  `
  execFileSync(process.execPath, ['--input-type=module', '-e', program], { cwd, stdio: 'inherit' })
  writeFileSync(join(cwd, 'radio.md'), '```mermaid\nflowchart LR\n  a[Radio] --> b[Speaker]\n  %%@relay 1\n```\n')
  // The package's name, as the guides write it. It only runs while the package has a single command.
  const relay = (...args) => execFileSync('npx', ['--no-install', 'relay-diagrams', ...args], { cwd, encoding: 'utf8' })
  const { ok, diagrams } = JSON.parse(relay('check', 'radio.md', '--json'))
  assert.equal(ok, true)
  assert.equal(diagrams.length, 1)
  assert.match(relay('guide'), /^# Write a Relay diagram$/m)
  console.log('Packed command checked a file and printed its guide.')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
