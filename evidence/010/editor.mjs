/** Run the existing 006 controls in an isolated profile with the new static package. */
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
mkdirSync('.qa', { recursive: true })
const cwd = mkdtempSync(resolve('.qa/editor-'))
const read = (file) => readFileSync('experiments/006/' + file, 'utf8')
function replace(source, before, after) {
  assert.ok(source.includes(before), before)
  return source.replace(before, after)
}

try {
  cpSync('experiments/006/peer', cwd + '/peer', { recursive: true })
  writeFileSync(cwd + '/package.json', read('package.json'))
  const compiler = await build({
    stdin: {
      contents: `
    import {prepare,renderFigure} from 'relay-diagrams'
    import {compileDocument,tokenAt} from 'relay-diagrams/markdown'
    function unwrap(result){if(!result.ok)throw new Error(JSON.stringify(result.diagnostics));return result.value}
    export async function render(markdown){
      const doc=unwrap(compileDocument(markdown))
      if(doc.diagnostics.length){
        const block=doc.blocks[0], start=block.body.indexOf('INVALID')
        const token=unwrap(tokenAt(markdown,'markdown-it',0,start,start+7))
        if(doc.diagnostics[0].range.start!==token.range.start)throw new Error('Diagnostic missed token')
        return {figures:'<figure data-relay-line="1"></figure>',range:token.range}
      }
      let figures=''
      for(const root of doc.roots)for(const [i,view] of root.views.entries()){
        const scene=unwrap(await prepare(view))
        const html=unwrap(renderFigure(scene,{instanceId:root.index?.views[i].figureId??root.id}))
        figures+=html.replace('<figure ', '<figure data-relay-line="'+view.range.line+'" data-relay-view="'+view.path+'" ')
      }
      return {figures}
    }`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
  })
  writeFileSync(cwd + '/library.cjs', compiler.outputFiles[0].contents)
  let extension = read('extension.cjs')
  extension = replace(extension, 'let shownVersion;', 'let shownVersion, shownRange;')
  extension = replace(
    extension,
    `const text = document.lineAt(3).text;
        const offset = text.indexOf('INVALID');
        if (offset === -1) return;
        const range = new vscode.Range(3, offset, 3, offset + 'INVALID'.length);`,
    `if (!shownRange) return;
        const range = new vscode.Range(document.positionAt(shownRange.start), document.positionAt(shownRange.end));`,
  )
  extension = replace(
    extension,
    'setTimeout(() => {',
    `const pending = require('./library.cjs').render(text);
    setTimeout(async () => {
      const {figures,range} = await pending;`,
  )
  extension = replace(
    extension,
    "const figures = ranges.map(([line, , view]) => figure(line, view, id)).join('');",
    'shownRange = range;',
  )
  extension = replace(extension, '</style>', readFileSync('dist/render/figure.css', 'utf8') + '</style>')
  writeFileSync(cwd + '/extension.cjs', extension)
  let runner = read('run.mjs')
  runner = replace(runner, '%% 🧪 café INVALID', '%% 🧪 café\\n> %%@state INVALID done')
  runner = replace(
    runner,
    '> flowchart LR\\n> %%@relay 1',
    '> flowchart LR\\n> a[🧪 café] --> b\\n> %%@relay 1\\n> %%@step work "Work"',
  )
  runner = replace(runner, '[3, 13, 20]', '[6, 11, 18]')
  runner = replace(runner, 'svgCount: 4', 'svgCount: 8')
  runner = replace(
    runner,
    "output('sideGrouped', side);",
    `
    const panel=(await inspect(page,sideSelector)).frame
    const visible=await panel.evaluate(()=>Array.from(document.querySelectorAll('figure'),f=>[
      f.dataset.relayView,Array.from(f.querySelectorAll('svg')).filter(s=>s.clientWidth>0).map(s=>s.querySelectorAll('[data-node]').length)]))
    assert.deepEqual(visible,[['shop',[4]],['shop.payments',[4]],['shop.payments.retry',[4]],['shop.orders',[5]]])
    output('sideGrouped',visible);`,
  )
  runner = replace(
    runner,
    `await delay(1600);
    const closed`,
    `const previous=(await request('status')).trace.at(-1).id;
    await request('relaySpike.preview');
    const again=await until('reopened identical version', async()=>{
      const view=await inspect(page,sideSelector)
      if(view?.result.source===mixed)return view.result
    })
    const current=await request('status')
    const rejected=current.trace.find(row=>row.id>previous&&row.result==='disposed')
    const shown=current.trace.at(-1)
    assert(rejected && shown.id>rejected.id && shown.revision===again.revision)
    output('sameFileReopened',{revision:again.revision,rejected:rejected.id,shown:shown.id})
    await tab.getByLabel('Close').click()
    await until('closed again',async()=>await tab.count()===0)
    const closed`,
  )
  writeFileSync(cwd + '/run.mjs', runner)
  execFileSync(process.execPath, ['run.mjs', 'side-only'], { cwd, stdio: 'inherit' })
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
