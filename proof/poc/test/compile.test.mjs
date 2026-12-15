/** Public compiler results through the real sampler. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {examples} from '../examples.mjs'
import {compile} from '../compile.mjs'
import {SourceError} from '../contract.mjs'
import {sample} from '../../../experiments/004/sample.mjs'

test('deliveries change facts atomically, with separate simultaneous and reversed routes',()=>{
  const {root,child} = compile(examples.foreman)
  assert.equal(child,null)
  assert.deepEqual(root.nodes[1].rows,['consoleJob','commands','checks'])
  const {story} = root
  assert.deepEqual([story.poster,story.total],[7800,14900])
  assert.deepEqual(sample(story,3550).flights.map(f=>[f.key,f.routeOffset]),['consoleJob','commands','checks'].map(id=>['board>'+id,.5]))
  for(const [ms,state,detail,lead] of [[7099,'running','Three worktrees','Supervising'],[7100,'waiting','Question held','Supervising'],[7800,'waiting','Question held','Review question'],[11600,'waiting','Answer received','Supervising'],[12300,'running','Three worktrees','Supervising']]){
    const {facts:f}=sample(story,ms)
    assert.deepEqual([f.commands.state,f.board.detail,f.lead.detail,f.checks.state,f.consoleJob.state],[state,detail,lead,'running','running'])
  }
  assert.deepEqual(sample(story,6575).flights.map(f=>[f.key,f.reverse,f.routeOffset]),[['board>commands',true,.75]])
})
test('plain graph and real label edits come from the supplied Markdown',()=>{
  const plain=compile(examples.plain.replace('\n```','\n  board --> docs[Docs]\n```')).root
  assert.equal(plain.story,null)
  assert.deepEqual(plain.edges.map(e=>e.to),['board','consoleJob','commands','checks','docs'])
  const edited=compile(examples.foreman.replaceAll('site-commands','Analytics cluster').replaceAll('\n','\r\n')).root
  assert.equal(edited.nodes.find(n=>n.id==='commands').label,'Analytics cluster')
  assert.match(edited.story.steps.at(-1).caption,/Analytics cluster/)
})
test('Shop boundary identities and the blocked retry survive serialization',()=>{
  const {root,child}=JSON.parse(JSON.stringify(compile(examples.shop)))
  assert.equal(root.nodes.find(n=>n.id==='payments').inside,2)
  assert.deepEqual(child.nodes.map(n=>[n.id,n.outside]),[['orders',true],['api',false],['bank',true],['retry',false]])
  assert.equal(child.story,null)
  assert.equal(root.story.total,10000)
  assert.equal(sample(root.story,3900).outcomes[0].tone,'blocked')
  assert.deepEqual(sample(root.story,10000).outcomes.map(o=>[o.label,o.reverse]),[['Retry',false],['Approved',true],['Paid',true]])
})
test('invalid input never silently loses a fence, and errors offer a repair',()=>{
  const broken=examples.foreman.replace('send lead -> board','send lead -> missing')
  for (const source of [null,123,'',examples.plain.slice(0,-3),broken,examples.plain+'\n'+examples.plain,examples.shop.replace('shop.payments','shop.typo'),examples.shop.replace('```\n\n','```\ntext\n'),examples.plain+'\n```mermaid\nsequenceDiagram\n```']){
    assert.throws(()=>compile(source),e=>e instanceof SourceError && e.diagnostic.line>=1 && e.diagnostic.column>=1 && !!e.diagnostic.repair)
  }
  assert.throws(()=>compile(broken),e=>e.diagnostic.line===broken.split('\n').findIndex(s=>s.includes('missing'))+1)
})
