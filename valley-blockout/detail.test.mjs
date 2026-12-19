import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeHall} from './hall.mjs'
import {buildings,makeBuilding} from './buildings.mjs'
import {makeProp} from './scenery.mjs'
import {buildShore} from './shore-world.mjs'
import {village} from './layout.mjs'
import {makeAngler} from './shore-walker.mjs'
import {meshBytes} from './render-budget.mjs'
import {disposeRegion} from './region-world.mjs'

test('near, master and distant silhouettes share the same lot and ground anchor',()=>{
  const entries=[['hall',makeHall],
    ...buildings.map(([key,name])=>[key,q=>makeBuilding(name,q)]),
    ...['broadleaf','oak','pine','blossom','flowers'].map(key=>[key,q=>makeProp(key,15019,q==='game'?true:q==='master'?false:'far')])]
  for(const [id,make] of entries){
    const [far,game,master]=['far','game','master'].map(make)
    const tris=mesh=>mesh.geometry.index.count/3
    assert.ok(tris(far)<=tris(game)&&tris(master)>=tris(game),id)
    for(const m of [game,master,far]){
      const {min,max}=m.geometry.boundingBox
      assert.ok(Number.isFinite(max.length()+min.length()),id)
      assert.ok(min.y<.12,id+' foundation')
      if(!['broadleaf','flowers','blossom','pine','oak'].includes(id)){
        const lot=village().items.find(item=>item.name===(buildings.find(b=>b[0]===id)?.[1]||'마을회관'))
        assert.ok(min.x>=-1e-6&&min.z>=-1e-6&&max.x<=lot.w+.00001&&max.z<=lot.d+.00001,id)
      }
    }
  }
})
test('camera can switch LOD in both directions and releases both sets of buffers',()=>{
  const {scene,models,player}=buildShore(village(),{value:0})
  const hall=models.find(m=>m.userData.item.kind==='hall')
  const normal=hall.geometry,focus=new T.Vector3(11,2,8)
  const choose=scene.userData.chooseDetail
  choose(focus,20,false)
  const distant=hall.geometry
  assert.ok(distant.index.count<normal.index.count*.5)
  choose(focus,100,true)
  assert.equal(hall.geometry,normal)
  choose(new T.Vector3(45,0,31),100,true)
  assert.equal(hall.geometry,distant)
  choose(focus,100,true)
  assert.equal(hall.geometry,normal)
  const released=new Set()
  for(const item of [normal,distant])item.addEventListener('dispose',()=>released.add(item))
  assert.ok(meshBytes(scene)>0)
  disposeRegion(scene,player)
  assert.equal(released.size,2)
})
test('all four pose studies keep an ankle down and the grip aligned',()=>{
  const actor=makeAngler()
  const boots=actor.pivot.getObjectsByProperty('name','갈색 장화')
  const rod=actor.pivot.getObjectByName('대나무 낚싯대')
  const hand=actor.pivot.getObjectByName('낚싯대 든 손')
  for(const mode of ['walk','run','cast','tool'])for(let i=0;i<=48;i++){
    const t=i/48,stride=mode==='walk'||mode==='run'?1.64*(1+t):0
    actor.pose(.55,Math.sin(Math.PI*stride/.82),stride,{mode,t})
    actor.pivot.updateMatrixWorld()
    const soles=boots.map(b=>new T.Box3().setFromObject(b,true).min.y)
    assert.ok(Math.abs(Math.min(...soles))<1e-6,mode+' '+i)
    assert.ok(rod.getWorldPosition(new T.Vector3()).distanceTo(hand.getWorldPosition(new T.Vector3()))<1e-6)
  }
  actor.dispose()
})
