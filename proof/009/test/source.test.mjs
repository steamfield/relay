/** Contract tests for the document compiler and the UTF-16 editing boundary. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sample} from '../../../experiments/004/sample.mjs'
import {SourceError} from '../contract.mjs'
import {compileDocument} from '../source/document.mjs'
import {editToken, tokenAt} from '../source/edit.mjs'
import {blocks} from '../source/markdown.mjs'

const read = name => readFileSync(new URL('../../../' + name, import.meta.url),'utf8')
const platform = read('Examples/platform.md')
const shop = read('Examples/shop.md')
const scenarios = read('Scenarios.md')
const fence = graph => '~~~mermaid\n' + graph + '\n~~~'
const single = (markdown,options) => {
  const {roots,diagnostics}=compileDocument(markdown,options)
  assert.deepEqual(diagnostics, [])
  return roots[0].views[0]
}
const inventory = root => root.views.map(v=>[v.path,v.title,v.nodes.filter(n=>n.outside).map(n=>n.id)])
const trees = {
  platform:[['shop','Shop platform',[]],['shop.orders','Orders',['gateway','payments','db','events']],
    ['shop.orders.payclient','Payment client',['http','payments']]],
  shop:[['shop','Shop',[]],['shop.payments','Payments',['orders','bank']],
    ['shop.payments.retry','Retries',['api','bank']],['shop.orders','Orders',['checkout','payments']]]
}
const hosts = ['markdown-it','remark']
const fails = code => error => error instanceof SourceError && error.diagnostic.code === code

for (const host of hosts) {
  test(host+' resolves same-name roots in both orders and keeps identical copies separate',()=>{
    for (const order of [['platform','shop'],['shop','platform'],['shop','shop']]) {
      const text = order.map(name=>({shop,platform})[name]).join('\n\nSecond system.\n\n')
      const {roots,diagnostics}=compileDocument(text,{host})
      assert.deepEqual(diagnostics,[])
      assert.deepEqual(roots.map(inventory),order.map(name=>trees[name]))
      assert.notEqual(roots[0].id,roots[1].id)
      assert.notEqual(compileDocument('!\n\n'+text,{host}).roots[0].id,roots[0].id)
      for (const {views} of roots) for(const {range} of views) {
        assert.match(text.slice(range.start,range.end),/^```mermaid\n[^]*\n```$/)
      }
    }
  })

  test(host+' preserves Orders, diagnoses a broken Payments branch and rejects strict builds',()=>{
    const text = shop.replace('api[Charge API]','api[Charge API') + '\n\n' + platform
    const {roots,diagnostics}=compileDocument(text,{host})
    assert.deepEqual(roots.map(inventory),[[trees.shop[0],trees.shop[3]],trees.platform])
    assert.deepEqual(roots[0].views[0].nodes.map(n=>[n.id,n.inside]),
      [['checkout',0],['orders',3],['payments',0],['bank',0]])
    assert.deepEqual(diagnostics.map(d=>[d.code,d.line,d.column]),[['E_SYNTAX',34,25],['E_REFERENCE',51,16]])
    assert.equal(diagnostics[0].path,'shop.payments')
    assert.deepEqual(diagnostics[1].related,diagnostics[0].range)
    assert.throws(()=>compileDocument(text,{host,strict:true}),e=>{
      assert.deepEqual(e.diagnostic,diagnostics[0])
      return e instanceof SourceError
    })
    assert.deepEqual(compileDocument(text.replace('api[Charge API\n','api[Charge API]\n'),{host}).roots.map(inventory),
      [trees.shop,trees.platform])
  })

  test(host+' never infers a child through a broken declaration, prose or parent change',()=>{
    const malformed=compileDocument(shop.replace('%%@view shop.payments\n','%%@view shop..payments\n'),{host})
    assert.equal(malformed.diagnostics[0].code,'E_SYNTAX')
    assert.equal(malformed.diagnostics[0].path,undefined)
    assert.deepEqual(malformed.roots.map(inventory),[[trees.shop[0]]])
    const root=fence('graph LR\na\n%%@relay 1\n%%@view demo "D"')
    const child=fence('graph LR\nb\n%%@relay 1\n%%@view demo.a')
    for (const next of ['Prose\n\n'+child,child.replace(/^/gm,'> '),fence('sequenceDiagram')+'\n'+child]) {
      const {roots,diagnostics}=compileDocument(root+'\n\n'+next,{host})
      assert.deepEqual(roots.map(inventory),[[['demo','D',[]]]])
      assert.deepEqual(diagnostics.map(d=>d.code),['E_REFERENCE'])
    }
  })

  test(host+' inverts verified UTF-16 token offsets and rejects a stale second copy',()=>{
    const nested="> - ~~~mermaid\r\n>   flowchart LR\r\n>   A[😀] --> B\r\n>   %%@relay 1\r\n>   ~~~\r\n"
    const repeat="> > ~~~mermaid\n> > flowchart LR\n> >\n> > B[😀] --> B  \n> > %%@relay 1\n> > ~~~"
    const tab="- ```mermaid\n\tflowchart LR\n\tA[😀] --> B\n\t%%@relay 1\n  ```\n"
    const cases = {nested,repeat,tab,duplicate:nested+'\r\n'+nested,cycle:repeat.replace('--> B','--> C --> B')}
    const expected=JSON.parse(read('evidence/005/ranges.json')).filter(row=>row.host===host)
    for (const [name,source] of Object.entries(cases)) {
      const fences=blocks(source,host)
      const index=fences.length-1
      const body=fences[index].body
      const offset=body.lastIndexOf('B')
      const token=tokenAt(source,host,index,offset,offset+1)
      const {start,end,line,column}=token.range
      if (name!=='cycle') {
        const reference=expected.find(row=>row.name===name)
        assert.deepEqual([[start,end],line,column],[reference.mapped,reference.line,reference.column])
      }
      const result=compileDocument(source,{host})
      assert.deepEqual(result.diagnostics.map(d=>d.code),name==='repeat'?['E_CONFLICT']:[])
      const edited=editToken(source,token,'Z')
      assert.deepEqual(Buffer.from(edited),Buffer.from(source.replace(/B(?![^]*B)/,'Z')))
      const updated=compileDocument(edited,{host,strict:true}).roots
      assert.equal(updated.at(-1).views[0].edges.at(-1).to,'Z')
      if (name==='duplicate') {
        assert.equal(updated[0].views[0].edges[0].to,'B')
        assert.throws(()=>editToken(source+'!',token,'Z'),fails('E_CONFLICT'))
      }
      assert.equal(tokenAt(source,host,index,0,body.length),null)
      const emoji=body.indexOf('😀')
      assert.equal(tokenAt(source,host,index,emoji,emoji+1),null)
      assert.equal(tokenAt(source,host,index,emoji,emoji+2).text,'😀')
    }
    assert.equal(tokenAt(tab,host,0,0,1),null)
  })
}

test('portable graph syntax differentiates fallback from malformed and orphaned commands',()=>{
  for(const statement of ['a-->b','a[team@dev] --> n','a -->|team@dev| n','a -->|"name"| n',
    'style["style"] --> b','subgraph s[team@dev]\na\nend','subgraph s[App (US)]\na\nend','subgraph s["App (US)"]\na\nend']){
    const body='flowchart LR\n'+statement
    assert.deepEqual(compileDocument(fence(body),{mode:'marker'}),{roots:[],diagnostics:[]})
    for(const [mode,text,level] of [['plain',fence(body),'warning'],['marker',fence(body+'\n%%@relay 1'),'error'],['direct',body,'error']]){
      const {roots,diagnostics}=compileDocument(text,{mode})
      assert.deepEqual(roots,[])
      assert.deepEqual(diagnostics.map(d=>[d.code,d.severity,d.line]),[['E_UNSUPPORTED',level,mode==='direct'?2:3]],statement)
    }
  }
  assert.equal(single('graph LR\na["team@dev"] --> b',{mode:'direct'}).nodes[0].label,'team@dev')
  for (const mode of ['plain','direct','marker']) {
    const wrap = body => mode==='direct'?body:fence(body)
    const missing = compileDocument(wrap('graph LR\na -->'),{mode})
    assert.deepEqual(missing.diagnostics.map(d=>d.code),mode==='marker'?[]:['E_SYNTAX'])
    const orphan = compileDocument(wrap('graph LR\na-->b\n%%@realy 1\n%%@step x "Oops"'),{mode})
    assert.deepEqual(orphan.diagnostics.map(d=>[d.code,d.line]),[['E_SYNTAX',mode==='direct'?4:5]])
  }
})

test('Platform projection retains shapes, groups, secondary names and authored emphasis',()=>{
  const view=single(platform)
  assert.equal(view.direction,'TB')
  assert.deepEqual(view.groups.map(g=>[g.label,g.nodes]),[
    ['Services',['auth','orders','catalog','search']],['Background work',['fulfil','notify','indexer']]])
  assert.deepEqual(view.nodes.filter(n=>n.label==='Orders').map(n=>[n.id,n.shape,n.subtitle,n.inside]),
    [['orders','square','Kotlin',6],['db','cylinder','Postgres',0]])
  assert.deepEqual(view.edges.filter(e=>e.heavy).map(e=>e.from+'>'+e.to),
    ['web>cdn','mobile>cdn','cdn>gateway','gateway>orders','orders>db','orders>events'])
  assert.deepEqual(view.edges.filter(e=>e.label).map(e=>[e.from,e.to,e.label,e.style]),
    [['notify','events','retry','dotted'],['db','replica','replication','dotted']])
  assert.equal(view.edges.length,25)
})

test('group entry uses only outside neighbors and diagnoses ambiguous boundary identity',()=>{
  const root=fence('graph TB\nsubgraph people[Staff]\na --> b\nend\nc --> a\nb --> d\n%%@relay 1\n%%@view x "Root"')
  const child=fence('graph TB\nc[Colleague] --> a --> b --> d\n%%@relay 1\n%%@view x.people')
  const detached=fence('graph TB\nz\n%%@relay 1\n%%@view x.people.c')
  const {roots,diagnostics}=compileDocument([root,child,detached,child].join('\n\n'))
  assert.deepEqual(roots.map(inventory),[[['x','Root',[]],['x.people','Staff',['c','d']]]])
  assert.equal(roots[0].views[0].groups[0].inside,2)
  assert.deepEqual(diagnostics.map(d=>[d.code,d.severity,d.related?.line]),
    [['W_BOUNDARY','warning',6],['E_REFERENCE','error',14],['E_CONFLICT','error',16]])
})

test('rr keeps a completed host locked until release, then refuses a competing claim',()=>{
  const rr=single(scenarios)
  assert.deepEqual(rr.nodes.filter(n=>n.owners.length).map(n=>[n.id,n.owners]),
    [['mini',['one','two']],['linux',['one','three']],['spare',['one','four']]])
  assert.deepEqual(sample(rr.story,350).flights.map(f=>[f.key,f.routeOffset]),[['one>mini',.5],['one>linux',.5],['one>spare',.5]])
  for (const [t,state,owner] of [[699,'idle',null],[700,'running','one'],[3200,'done','one'],[7700,'idle',null],[15500,'running','three']]) {
    const {linux}=sample(rr.story,t).facts
    assert.deepEqual([linux.state,linux.owner],[state,owner])
  }
  const retry=sample(rr.story,14800)
  assert.deepEqual([retry.outcomes[0].tone,retry.flights[0].to,retry.facts.mini.owner,retry.facts.three.state],
    ['blocked','linux','two','waiting'])
  assert.deepEqual(sample(rr.story,9900).outcomes.map(o=>[o.key,o.reverse]),[['one>mini',true],['one>linux',true],['one>spare',true]])
})

test('Foreman, billing, checkout and the walkthrough preserve all authored phases',()=>{
  const [rr,foreman,billing]=compileDocument(scenarios).roots.map(root=>root.views[0])
  const checkout=single(read('Language.md'))
  assert.deepEqual([rr,foreman,billing,checkout].map(v=>[v.story.poster,v.story.total]),
    [[3200,20500],[7800,14900],[7800,14100],[3900,9600]])
  assert.deepEqual(foreman.nodes[1].rows,['consoleJob','commands','checks'])
  assert.equal(sample(foreman.story,11600).facts.commands.state,'waiting')
  assert.equal(sample(foreman.story,12300).facts.commands.state,'running')
  const audit=sample(billing.story,7800)
  assert.deepEqual(sample(billing.story,7100).facts.archive,{owner:'writer',state:'done',detail:'Stored'})
  assert.deepEqual([audit.facts.archive,audit.facts.audit,audit.outcomes.at(-1).tone],
    [{owner:null,state:'done',detail:'Stored'},{owner:null,state:'waiting',detail:'Retry pending'},'blocked'])
  assert.deepEqual(compileDocument(read('Examples/relay-walkthrough.md')).roots.map(r=>r.views[0].story?.total),
    [undefined,9600,3200])
})

test('document errors, bad metadata and invalid input preserve their failure policy',()=>{
  for(const [source,options] of [[null],[''],[{}],['x',null],['x',{host:[] }],['x',{mode:'maybe'}],['x',{strict:1}]]){
    assert.throws(()=>compileDocument(source,options),fails('E_INPUT'))
  }
  assert.throws(()=>compileDocument('😀'.repeat(524289)),fails('E_LIMIT'))
  assert.throws(()=>compileDocument((fence('graph TB\na')+'\n').repeat(51)),fails('E_LIMIT'))
  for(const [source,code] of [['~~~mermaid\ngraph TB\na','E_SYNTAX'],[fence('graph TB\na[a\0]'),'E_SYNTAX'],
    [fence('graph TB\na\n%%@relay 1\n%%@kind a potato'),'E_UNSUPPORTED'],
    [fence('graph TB\na\n%%@relay 1\n%%@subtitle b "Missing"'),'E_REFERENCE'],
    [fence('graph TB\na\n%%@relay 1\n%%@step a "Test"\n%%@owner a a'),'E_CONFLICT']]){
    assert.throws(()=>compileDocument(source,{strict:true}),fails(code))
  }
})

test('source edits preserve boundaries, title inheritance and colliding local IDs',()=>{
  const renamed = platform.replace('orders[Orders]','orders[Purchases]')
  const local = renamed.replace('req --> keys','req --> events[New local part]\n  req --> keys')
  const [root,orders,client]=compileDocument(local,{strict:true}).roots[0].views
  assert.deepEqual([orders.title,root.nodes.find(n=>n.id==='orders').inside],['Purchases',6])
  assert.equal(orders.nodes.find(n=>n.id==='payclient').inside,5)
  assert.equal(client.nodes.find(n=>n.id==='events').outside,false)
  const repeated=platform.replace('writer ==> db[(Orders)]','writer ==> db[(Orders)]\n  db[Different store]')
  const {diagnostics}=compileDocument(repeated)
  assert.equal(diagnostics[0].code,'E_CONFLICT')
  assert.equal(diagnostics[0].related.line,diagnostics[0].line-1)
})

test('graph-only examples keep their geometry metadata without invented story emphasis',()=>{
  const graphs=[...scenarios.matchAll(/^```mermaid\n([^]*?)^```$/gm)].map(match=>match[1].replace(/^[ \t]*%%@.*$/gm,''))
  for (const graph of graphs) {
    const plain=single(fence(graph))
    assert.equal(plain.story,null)
    assert.deepEqual(plain.edges.filter(e=>e.heavy),[])
    assert.ok(plain.nodes.every(n=>!n.status && n.owners.length===0 && n.kind==='service'))
  }
  const direct=body=>single('flowchart LR\n'+body,{mode:'direct'})
  assert.deepEqual(direct('a --> b --> c').edges.map(e=>e.heavy),[true,true])
  assert.deepEqual(direct('a --> b ==> c').edges.map(e=>e.heavy),[false,true])
  const view=direct('constructor ==> toString\n%%@relay 1\n%%@step hello "Read"\n%%@owner toString constructor')
  assert.deepEqual(view.edges.map(e=>[e.heavy,e.weight]),[[false,'thick']])
  assert.equal(sample(view.story,0).facts.toString.owner,'constructor')
})

test('a strict child compilation keeps a valid local graph without document linkage',()=>{
  const direct = single('graph TB\na --> b\n%%@relay 1\n%%@view shop.orders',{mode:'direct',strict:true})
  assert.deepEqual([direct.path,direct.nodes.map(node=>[node.id,node.outside])],['shop.orders',[['a',false],['b',false]]])
})

test('both hosts ignore quoted examples and reject unclosed selected fences at their opening',()=>{
  for(const host of hosts) {
    const content = '~~~~text\n'+fence('graph LR\na --> b')+'\n~~~~\n\n> ~~~mermaid\n> graph LR\n> a --> b'
    const {roots,diagnostics}=compileDocument(content,{host})
    assert.deepEqual(roots,[])
    assert.deepEqual(diagnostics.map(d=>[d.code,d.line,d.column]),[['E_SYNTAX',8,3]])
  }
})
