import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {mapFor} from '../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN} from '../src/games/fishing/map.ts'
import {buildLiveScene} from './live-render.mjs'
import {regionShape} from './region-shape.mjs'
import {berth} from './ferry.mjs'
import {garden,islandFrame} from './audit/isle-sample.mjs'

test('all docks use the village hull and leave boarding and neighbouring boats clear',()=>{
  let reference
  const frames=['village','island','wreck','farm'].map(id=>{
    const map=mapFor(id)
    return {map,opened:ALL_AREAS_OPEN,player:map.spawn,cond:{gameMinute:720},tMs:0}
  })
  for(const id of ['crescent','twin'])for(const guest of [false,true]){
    frames.push(islandFrame(garden(id,8,3,false),{guest}))
  }
  for(const frame of frames){
    const part=buildLiveScene(frame)
    const {scene,world}=part
    try{
      const hulls=[]
      scene.traverse(m=>{if(['boat','skiff'].includes(m.userData.item?.kind))hulls.push(m)})
      assert.equal(hulls.length,frame.map.docks.length)
      const boxes=[]
      for(const hull of hulls){
        hull.updateWorldMatrix(true,false)
        const item=hull.userData.item
        const box=new T.Box3().setFromObject(hull,true)
        const size=box.getSize(new T.Vector3())
        reference??=size
        assert.ok(size.distanceTo(reference)<1e-5,frame.map.id)
        assert.ok(hull.getWorldScale(new T.Vector3()).equals(new T.Vector3(1,1,1)))
        const centre=berth(world.tiles,item)
        const [x,z]=regionShape(world.id)?.point(...centre)??centre
        assert.ok(Math.hypot(x-hull.parent.position.x,z-hull.parent.position.z)<.001)
        for(const {front} of frame.map.docks){
          const pt=new T.Vector3(front.tx+.5,.55,front.ty+.5)
          assert.ok(box.distanceToPoint(pt)>.42,frame.map.id)
        }
        for(const other of boxes)assert.ok(!box.intersectsBox(other))
        boxes.push(box)
      }
    }finally{part.dispose()}
  }
})
