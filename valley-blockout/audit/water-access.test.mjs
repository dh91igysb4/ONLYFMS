import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AREAS} from '../../src/games/fishing/data.ts'
import {LAKE_FLOORS} from '../../src/games/fishing/mine/data.ts'
import {area,ids,source} from '../areas.mjs'
import {canStep,walkGrid} from '../layout.mjs'
import {waterAccess} from './water-access.mjs'

// Independent fixture for the caller's reachability predicate. The production
// scanner must never expand the supplied set or use original tile coordinates.
function tour(id,high=false) {
  const world=area(id,true),map=source(id)
  if (high) world.lowTide=false
  const grid=walkGrid(world), queue=[world.start||[24,19]]
  const seen=new Set([queue[0].join(',')])
  const reachable=(x,z)=>seen.has(x+','+z)
  for (const [x,z] of queue) {
    for (const [u,v] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]) {
      if (!reachable(u,v)&&canStep(grid,x,z,u,v)) {
        queue.push([u,v])
        seen.add(u+','+v)
      }
    }
  }
  return {id,world,map,reachable}
}

test('all ordinary spots and each example mine lake have a reachable stance in the tour',()=>{
  for (const id of ids) {
    const ctx=tour(id),rows=waterAccess(ctx)
    const expect=ctx.map.id==='mine'
      ? (LAKE_FLOORS[Number(id.slice(4))]?Object.values(ctx.map.spots):[])
      : AREAS.find(a=>a.id===ctx.map.id).spots
    assert.deepEqual(rows.map(r=>r.key).sort(),expect.map(s=>'fish/'+s).sort(),id)
    for (const {key,points,note} of rows) {
      assert.ok(points.length,id+' '+key)
      if (ctx.map.id==='mine') assert.match(note,/예시/)
      for (const [x,z,facing] of points) {
        assert.ok(ctx.reachable(x,z))
        assert.ok(['up','down','left','right'].includes(facing))
      }
    }
    const blocked=waterAccess({...ctx,reachable:()=>false})
    assert.deepEqual(blocked.map(r=>r.key),rows.map(r=>r.key))
    assert.ok(blocked.every(r=>r.points.length===0))
  }
})

test('fishing pier, boarding pier and objects covering sea tiles have different effects',()=>{
  const map=source('village')
  const world={
    tiles:[['surf','surf','surf','surf'],['deep','deep','deep','deep']],
    items:[['낚시 부두',0],['선착장',1]].map(([name,x])=>({kind:'pier',name,x,z:0,w:1,d:1})),
  }
  world.items.push({kind:'boat',x:2,z:0,w:1,d:1})
  const rows=waterAccess({world,map,reachable:(x,z)=>z===0&&x<2})
  assert.deepEqual(rows.find(r=>r.key==='fish/pier').points,[[0,0,'down']])
  assert.deepEqual(rows.find(r=>r.key==='fish/shore').points,[[1,0,'down']])
})

test('mud becomes estuary at high tide and creek is low tide only',()=>{
  const map=source('tideflat'),reachable=x=>x===1
  const world={tiles:[['creek','beach','mud']],items:[]}
  const low=waterAccess({map,world,reachable})
  assert.deepEqual(low.find(r=>r.key==='fish/creek').points,[[1,0,'left']])
  assert.deepEqual(low.find(r=>r.key==='fish/estuary').points,[])
  const high=waterAccess({map,world:{...world,lowTide:false},reachable})
  assert.deepEqual(high.map(r=>r.key),['fish/estuary'])
  assert.deepEqual(high[0].points,[[1,0,'right']])
  assert.ok(waterAccess(tour('tideflat',true))[0].points.length)
})

test('ice is a drilling candidate and a hot spring is directly fishable terrain',()=>{
  const world={tiles:[['ice','snow','spring']],items:[]}
  const rows=waterAccess({map:source('summit'),world,reachable:x=>x===1})
  const ice=rows.find(r=>r.key==='fish/ice')
  assert.equal(ice.kind,'얼음 뚫기')
  assert.deepEqual(ice.points,[[1,0,'left']])
  assert.deepEqual(rows.find(r=>r.key==='fish/hotspring').points,[[1,0,'right']])
})
