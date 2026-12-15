/** Geometry invariants shared by desktop and phone. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {board,pair} from './fixture.mjs'
import {layout} from '../layout.mjs'
import {SourceError} from '../contract.mjs'

for (const width of [328,960]) test('separate ordered peers and terminals at '+width,async()=>{
  for (const view of [board,pair]){
    const g=await layout(view,width)
    assert.equal(g.width,width)
    const boxes=new Map(g.boxes.map(b=>[b.id,b]))
    assert.deepEqual([...boxes.keys()].sort(),view.nodes.map(n=>n.id).sort())
    for(const b of g.boxes){
      assert.ok(b.x>=0 && b.y>=0 && b.x+b.w<=width && b.y+b.h<=g.height)
      for (const c of g.boxes) if(b!==c) assert.ok(b.x+b.w<c.x||c.x+c.w<b.x||b.y+b.h<c.y||c.y+c.h<b.y)
    }
    assert.deepEqual(g.routes.map(r=>r.key).sort(),view.edges.map(e=>e.from+'>'+e.to).sort())
    const starts=new Set()
    for(const r of g.routes){
      const [from,to]=r.key.split('>').map(id=>boxes.get(id))
      for(const [p,b] of [[r.points[0],from],[r.points.at(-1),to]]){
        assert.ok(p.x>=b.x && p.x<=b.x+b.w && p.y>=b.y && p.y<=b.y+b.h)
        assert.ok([b.x,b.x+b.w].includes(p.x)||[b.y,b.y+b.h].includes(p.y))
      }
      const start=JSON.stringify(r.points[0])
      assert.ok(!starts.has(start))
      starts.add(start)
    }
    if(view===board) assert.deepEqual(boxes.get('b').rows.map(r=>r.id),['c','d','e'])
    else assert.ok(Number.isFinite(g.routes[0].label.x))
  }
})
test('unreadable widths yield actionable layout diagnostics',async()=>{
  for(const width of [null,NaN,-1,42]) await assert.rejects(async()=>layout(pair,width),SourceError)
})
