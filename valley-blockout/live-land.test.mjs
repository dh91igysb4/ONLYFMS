import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {area,source,mineFloor} from './areas.mjs'
import {applyLand,drawLand} from './live-land.mjs'
import {mineFixture} from './mine-fixtures.mjs'
import {mineMapOf} from '../src/games/fishing/mine/floors.ts'
import {forestMap,treeOfDay} from '../src/games/fishing/chop.ts'
import {ALL_AREAS_OPEN} from '../src/games/fishing/map.ts'
import {walkGrid} from './layout.mjs'

function sample(id,options={}){
  const frame={map:source(id),opened:ALL_AREAS_OPEN,...options}
  const w=area(id,false,frame),scene=new T.Scene()
  applyLand(w,frame)
  const tick=drawLand(w,scene,{value:0},frame)
  for(const m of scene.children){
    assert.ok(m.position.toArray().every(Number.isFinite))
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
  }
  return {w,scene,tick}
}

test('seven progress gates follow only the original opened set, including a missing bridge deck',()=>{
  const looks=[]
  for(const id of ['village','river','forest','lake']){
    const map=source(id)
    for(const g of map.gates){
      const opened=new Set(ALL_AREAS_OPEN)
      opened.delete(g.area)
      const locked=sample(id,{opened}),open=sample(id)
      assert.deepEqual(locked.w.liveGates,[g])
      assert.equal(locked.scene.children[0].userData.gate,g.look)
      looks.push(g.look)
      assert.equal(open.w.liveGates.length,0)
      if(g.look==='broken-bridge')for(let x=24;x<=25;x++)for(let z=2;z<=3;z++){
        assert.equal(locked.w.tiles[z][x],'river')
        assert.equal(open.w.tiles[z][x],'plank')
      }
    }
  }
  assert.equal(looks.length,7)
  assert.equal(new Set(looks).size,5)
})

test('forest ready state depends on island ownership and cutting leaves solid stumps',()=>{
  const date='2026-12-19',tree=treeOfDay(date)
  const map=forestMap(date)
  assert.equal(sample('forest',{map}).scene.getObjectByName('채집 가능'),undefined)
  const before=sample('forest',{map,readyNodes:map.nodes})
  assert.ok(before.scene.getObjectByName('채집 가능').count>0)
  const after=sample('forest',{map:forestMap(date,[tree.id]),readyNodes:[]})
  assert.ok(after.scene.getObjectByName('벌목한 그루터기'))
  assert.equal(after.scene.getObjectByName('채집 가능'),undefined)
  assert.deepEqual(walkGrid(before.w),walkGrid(after.w))
})

test('cave repair removes boarding and mine floor uses supplied nodes rather than preview path',()=>{
  const door=mineOpen=>{
    const {w}=sample('cave',{mineOpen})
    return mineFixture(w.items.find(a=>a.kind==='gate'),w)
  }
  assert.ok(door(false).geometry.index.count>door(true).geometry.index.count)
  for(let n=1;n<=40;n++){
    const id='mine'+n,map=source(id)
    const {w}=sample(id,{map,readyNodes:map.nodes})
    assert.equal(w.items.filter(a=>a.kind==='ore').length,map.nodes.length)
    assert.equal(w.items.filter(a=>a.name==='사다리').length,1)
  }
})

test('damaged nodes, discovered hole, fuse and blast render from scene state only',()=>{
  const f=mineFloor('mine30',true)
  const map=mineMapOf({...f,exit:{...f.exit,kind:'hole'},objs:f.objs.map(([x,z,k])=>[x,z,k,1])})
  const {w,scene,tick}=sample('mine30',{map})
  assert.ok(w.items.some(a=>a.damage>0))
  const exit=w.items.find(a=>a.hole)
  assert.equal(mineFixture(exit,w).name,'폐광 구멍')
  const charge=scene.getObjectByName('점화된 폭탄'),blast=scene.getObjectByName('폭발')
  tick(.12,{bombAt:f.up})
  assert.equal(charge.visible,true)
  assert.equal(blast.visible,false)
  tick(.38,{blast:{...f.up,t:.4}})
  assert.equal(charge.visible,false)
  assert.equal(blast.visible,true)
  tick(.9,{})
  assert.equal(blast.visible,false)
})
