/** Real SVG projection without a server or a fixture-specific drawing. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pair} from './fixture.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

test('a waiting target opens by keyboard and a reverse packet follows the actual bent route',async t=>{
  const browser=await chromium.launch({args:['--allow-file-access-from-files']})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  await page.goto(pathToFileURL(resolve('public/')).href)
  const answer=await page.evaluate(async view=>{
    const {draw}=await import('./draw.mjs')
    document.body.replaceChildren()
    const boxes=view.nodes.map((n,i)=>({id:n.id,x:10+i*340,y:10+i*60,w:160,h:112,lines:[n.label],subtitle:[],details:[],detailY:70,rows:[]}))
    const geometry={width:530,height:200,boxes,routes:[{key:'a>b',points:[{x:170,y:66},{x:250,y:66},{x:250,y:126},{x:350,y:126}],label:{x:210,y:56}}]}
    view.nodes[1].status=true
    const opened=[]
    const paint=draw(document.body,{...view,geometry,story:{steps:[]}},id=>opened.push(id))
    const reply={from:'b',to:'a',key:'a>b',reverse:true,label:'Approved',tone:'',length:1}
    const frame={facts:{a:{state:'idle',detail:''},b:{state:'waiting',detail:''}},outcomes:[],flights:[{...reply,routeOffset:.75,distance:.25}]}
    paint(frame)
    const point=document.querySelector('[data-packet]')
    const location=['cx','cy'].map(k=>Number(point.getAttribute(k)))
    const target=document.querySelector('[data-node="b"]')
    target.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
    const text=target.textContent
    paint({...frame,facts:{...frame.facts,b:{state:'done',detail:''}},flights:[],outcomes:[reply]})
    return {location,opened,text,after:document.querySelector('[data-node="b"]').textContent,packet:!!document.querySelector('[data-packet]')}
  },pair)
  assert.match(answer.text,/Waiting/)
  assert.match(answer.after,/Done/)
  assert.doesNotMatch(answer.after,/Waiting/)
  assert.deepEqual(answer.opened,['b'])
  assert.equal(answer.packet,false)
  assert.ok(Math.abs(answer.location[0]-290)<3 && answer.location[1]===126)
})
