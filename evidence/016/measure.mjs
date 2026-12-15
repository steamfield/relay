/** Cold import and first solve in a fresh Node process per graph, then 30 warm pairs. */
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {cpus} from 'node:os'
import {writeFileSync} from 'node:fs'
import {cases,value} from '../../tests/fixtures.mjs'

const key=process.argv[2]
if(key){
  const start=performance.now()
  const {compile,renderSvg}=await import('relay-diagrams')
  const loaded=performance.now()
  const first=value(await compile(cases[key]))
  const cold=performance.now()
  const svg=value(renderSvg(first))
  const warm=[],exports=[]
  for(let i=0;i<30;i++){
    const t=performance.now()
    const scene=value(await compile(cases[key]))
    const ready=performance.now()
    const output=value(renderSvg(scene))
    warm.push(ready-t)
    exports.push(performance.now()-ready)
    if(output!==svg)throw new Error('Output drifted in '+key)
  }
  const p95=times=>times.toSorted((a,b)=>a-b)[Math.ceil(times.length*.95)-1]
  console.log(JSON.stringify({loadMs:loaded-start,firstCompileMs:cold-loaded,compileP95:p95(warm),svgP95:p95(exports),warm,exports}))
}else{
  const report={node:process.version,cpu:cpus()[0].model,graphs:{}}
  for(const name of ['rr','foreman','billing','checkout','platform']){
    const json=execFileSync(process.execPath,[fileURLToPath(import.meta.url),name],{encoding:'utf8'})
    report.graphs[name]=JSON.parse(json)
  }
  writeFileSync(new URL('times.json',import.meta.url),JSON.stringify(report,(k,v)=>typeof v==='number'?+v.toFixed(2):v,2)+'\n')
  console.table(Object.fromEntries(Object.entries(report.graphs).map(([id,{warm,exports,...summary}])=>[id,summary])))
}
