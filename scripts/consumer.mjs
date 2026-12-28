/** Install exactly what npm packs into a fresh project with no source checkout on its import path. */
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import assert from 'node:assert/strict'
const command = 'dist/cli/relay.js'
assert.ok(existsSync(command), `${command} is missing. Run npm run build:cli first.`)
const cwd = mkdtempSync(join(tmpdir(), 'relay-import-'))
try {
  const [archive] = JSON.parse(
    execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', cwd]),
  )
  for (const { path } of archive.files) assert.match(path, /^(dist\/|package\.json$|README\.md$|LICENSE$)/)
  for (const path of [command, 'dist/cli/guide/author-guide.md', 'dist/cli/guide/large-systems.md'])
    assert.ok(archive.files.some((file) => file.path === path), `The archive has no ${path}`)
  writeFileSync(join(cwd, 'package.json'), '{"type":"module","private":true}')
  execFileSync(
    'npm',
    ['install', '--prefer-offline', '--ignore-scripts', '--no-audit', '--no-fund', './' + archive.filename],
    { cwd, stdio: 'inherit' },
  )
  const installed = createRequire(join(cwd, 'package.json'))
  for (const font of ['bitter', 'rubik']) {
    const css = installed.resolve('@steamfield/relay/fonts/' + font + '.css')
    const dir = dirname(css)
    const url = /url\(['"]?([^'")]+)['"]?\)/.exec(readFileSync(css, 'utf8'))?.[1]
    assert.equal(url, './' + font + '.woff2', css)
    assert.equal(readFileSync(join(dir, url)).toString('ascii', 0, 4), 'wOF2', font)
    assert.match(readFileSync(join(dir, font + '-OFL.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1.1/i)
  }
  writeFileSync(
    join(cwd, 'consumer.ts'),
    `
    import {compile,renderFigure, type Diagnostic} from '@steamfield/relay'
    import {mountReader,renderMarkdown,type Article} from '@steamfield/relay/reader'
    import {mountArticle} from '@steamfield/relay/bootstrap'
    import {mount} from '@steamfield/relay/player'
    import {mountExplorer} from '@steamfield/relay/explorer'
    import {validateDocument} from '@steamfield/relay/validate'
    import {prepareDocument,remarkRelay} from '@steamfield/relay/publish'
    import {parse} from '@steamfield/relay/source'
    import {compileDocument} from '@steamfield/relay/markdown'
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
    import {compile,renderSvg} from '@steamfield/relay'
    import {compileDocument} from '@steamfield/relay/markdown'
    for(const path of ['story','source','layout','payload','render','player','explorer','validate','publish','reader','bootstrap']) await import('@steamfield/relay/'+path)
    assert.equal(typeof document,'undefined')
    const graph='flowchart LR\\n  a[Radio] --> b[Speaker]'
    const scene=await compile(graph)
    assert.equal(scene.ok,true,JSON.stringify(scene))
    assert.match(renderSvg(scene.value).value,/>Radio<.*>Speaker</s)
    const md=compileDocument('~~~mermaid\\n'+graph+'\\n~~~')
    assert.deepEqual(md.value.roots[0].views[0].nodes.map(n=>n.label),['Radio','Speaker'])
    const {prepareDocument}=await import('@steamfield/relay/publish')
    const publication=await prepareDocument('~~~mermaid\\n'+graph+'\\n~~~',{plain:true})
    assert.match(publication.value.roots[0].html,/Radio.*Speaker/s)
    const {renderMarkdown}=await import('@steamfield/relay/reader')
    const article=await renderMarkdown('# Consumer\\n\\n'+md.value.markdown)
    assert.ok(article.value.html.includes('<h1>Consumer</h1>') && article.value.html.includes('<figure'))
    assert.ok(import.meta.resolve('@steamfield/relay/interactive.css'))
    assert.ok(import.meta.resolve('@steamfield/relay/reader.css'))
    assert.ok(import.meta.resolve('@steamfield/relay/reader-worker'))
    console.log('Packed consumer imported the server-safe entries and rendered without browser globals.')
  `
  execFileSync(process.execPath, ['--input-type=module', '-e', program], { cwd, stdio: 'inherit' })
  writeFileSync(join(cwd, 'radio.md'), '```mermaid\nflowchart LR\n  a[Radio] --> b[Speaker]\n  %%@relay 1\n```\n')
  // The package's name, as the guides write it. It only runs while the package has a single command.
  const relay = (...args) => execFileSync('npx', ['--no-install', '@steamfield/relay', ...args], { cwd, encoding: 'utf8' })
  const { ok, diagrams } = JSON.parse(relay('check', 'radio.md', '--json'))
  assert.equal(ok, true)
  assert.equal(diagrams.length, 1)
  assert.match(relay('guide'), /^# Write a Relay diagram$/m)
  console.log('Packed command checked a file and printed its guide.')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
