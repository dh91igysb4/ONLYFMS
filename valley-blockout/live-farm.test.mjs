import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Box3,Vector3} from 'three'
import {area} from './areas.mjs'
import {FARM_MAP} from '../src/games/fishing/maps/farm.ts'
import {ALL_AREAS_OPEN} from '../src/games/fishing/map.ts'
import {newFarm} from '../src/games/fishing/farm/state.ts'
import {farmScene} from '../src/games/fishing/farmArt.ts'
import {ANIMALS,MACHINES,RECIPES,CROPS} from '../src/games/fishing/farm/data.ts'
import {tend} from '../src/games/fishing/farm/animals.ts'
import {farmGestures,playFarmGesture} from '../src/games/fishing/farmMotion.ts'
import {farmSample,sampleAction} from './audit/farm-sample.mjs'
import {applyHomes} from './live-homes.mjs'
import {life} from './region-life.mjs'
import {homestead} from './region-homestead.mjs'
import {workshop} from './hall.mjs'
import {serving} from './farm-stations.mjs'
import {sowRow} from './farm-plants.mjs'
import {sceneKey} from './live-world.mjs'
import {farmEffects} from './farm-effects.mjs'

function house(mode){
  const frame={map:FARM_MAP,farm:farmSample(mode,'tomato')}
  const world=applyHomes(area('farm',false,frame),frame)
  const scene=new Scene(),models=life(world,scene,{value:0}),tick=homestead(world,scene)
  return {scene,models,tick,find:id=>models.find(m=>m.userData.item.site===id)}
}

test('All 32 growth models and 15 outputs are finite, separate geometries',()=>{
  const shots=new Set(),goods=new Set()
  const sig=m=>{
    const array=m.geometry.attributes.position.array
    assert.ok(array.length&&array.every(Number.isFinite))
    return array.length+'-'+array.reduce((n,v,i)=>n+v*(1+i%37),0)
  }
  for(const crop of Object.keys(CROPS))for(let stage=0;stage<4;stage++){
    const k=workshop()
    sowRow(k,{crops:[{crop,stage}]},1)
    shots.add(sig(k.finish(crop)))
  }
  assert.equal(shots.size,32)
  for(const id of Object.keys(RECIPES)){
    const k=workshop()
    serving(k,id,0,0,0)
    const m=k.finish(id)
    goods.add(sig(m)+'-'+m.geometry.attributes.color.array.reduce((a,v)=>a+v,0))
  }
  assert.equal(goods.size,15)
})

test('Fully stocked pens keep pets apart over an entire cycle and never add pets to empty lots',()=>{
  const empty=house('empty')
  const {tick,find}=house('working')
  for(const {facility,limit} of Object.values(ANIMALS)){
    assert.equal(empty.find(facility).children.length,0)
    const pen=find(facility)
    assert.equal(pen.children.length,limit)
    pen.position.set(0,0,0)
    pen.updateMatrixWorld(true)
    let gap=Infinity
    for(let i=0;i<250;i++){
      tick(.054*i)
      const bounds=pen.children.map(p=>new Box3().setFromObject(p,true))
      for(const box of bounds){
        assert.ok(box.min.x>.219&&box.max.x<5.75&&box.max.z<3.816,facility+' '+JSON.stringify(box))
      }
      for(let j=1;j<bounds.length;j++)gap=Math.min(gap,bounds[j].min.x-bounds[j-1].max.x)
    }
    assert.ok(gap>.01,facility+' '+gap)
  }
})

test('Finished work can coexist with ongoing production, only a running mill spins',()=>{
  for(const mode of ['idle','working','mixed','done']){
    const {find,tick}=house(mode)
    for(const id of MACHINES){
      const rack=find(id).children.find(m=>m.userData.jobs)
      const jobs=rack?.userData.jobs??[]
      assert.deepEqual(jobs.map(j=>j.state),({idle:[],working:['working','waiting'],mixed:['done','working'],done:['done','done']})[mode])
      assert.equal(!!find(id).getObjectByName('완성 표시'),mode==='done'||mode==='mixed')
    }
    const wheel=find('mill').getObjectByName('풍차 날개')
    tick(0)
    const before=wheel.rotation.z
    tick(.5)
    assert.equal(wheel.rotation.z!==before,mode==='working'||mode==='mixed')
  }
})

test('Second pig cycle, available stock and affordability decide collection and feed gestures',()=>{
  const farm=newFarm()
  farm.built=['pen']
  farm.animals=[{kind:'pig',id:27,fedAt:10,ready:0,cycles:0}]
  const now=10+ANIMALS.pig.minutes*60000,action={type:'farmTend',facility:'pen'}
  assert.equal(farmScene(farm,now).animals[0].care,'hungry')
  assert.deepEqual(farmGestures(farm,tend(farm,'pen',now,0).farm,action),[])
  const fed=tend(farm,'pen',now,9999).farm
  assert.equal(farmGestures(farm,fed,action)[0].kind,'feed')
  assert.equal(farmScene(fed,now).animals[0].care,'fed')
  assert.equal(farmScene(fed,2*now).animals[0].care,'ready')
  const shipped=tend(fed,'pen',2*now,9999).farm
  assert.deepEqual(farmGestures(fed,shipped,action).map(c=>c.kind),['collect'])
  assert.equal(farmScene(shipped,2*now).animals.length,0)
})

test('Only acknowledged plots play once after closing. Movement cancels animation without changing the render key',()=>{
  const before=newFarm(),after=newFarm()
  after.plots[8]={crop:'wheat',readyAt:496}
  before.plots[9]=after.plots[9]={crop:'radish',readyAt:171}
  const cue=farmGestures(before,after,{type:'farmPlant',crop:'wheat',bed:1})
  assert.deepEqual(cue,[{kind:'sow',targets:[{x:14.5,z:11.5,item:'wheat'}]}])
  assert.deepEqual(farmGestures(after,after,{type:'farmHarvest',bed:1}),[])
  assert.equal(farmGestures(after,before,{type:'farmHarvest',bed:1})[0].targets.length,1)
  const play={queue:cue}
  assert.equal(playFarmGesture(play,0,false,true),undefined)
  assert.equal(playFarmGesture(play,5000,false,false).t,0)
  const s={map:FARM_MAP,farm:farmScene(after,0),opened:ALL_AREAS_OPEN}
  assert.equal(sceneKey(s),sceneKey({...s,farmAction:playFarmGesture(play,5470,false,false)}))
  assert.equal(playFarmGesture(play,5510,true,false),undefined)
  assert.equal(play.queue.length,0)
})

test('Machine pickup and refill stay ordered. Effects reuse models, dispose when interrupted',()=>{
  const a=newFarm(),b=newFarm(),job={recipe:'bread',startAt:12,doneAt:23}
  a.queues.oven=[job]
  b.queues.oven=[{...job,startAt:24,doneAt:38}]
  assert.deepEqual(farmGestures(a,b,{type:'farmMachine',facility:'oven'}).map(c=>c.kind),['collect','load'])
  const scene=new Scene(),fx=farmEffects(scene,{handPosition:v=>v.set(7,1,12)},(x,z)=>new Vector3(x,0,z))
  for(const kind of ['sow','harvest','feed','load','collect']){
    const cue=sampleAction(kind)
    fx.update({...cue,t:.469})
    const mesh=scene.children[0]
    assert.ok(mesh.visible&&mesh.position.toArray().every(Number.isFinite))
    fx.update({...cue,t:.536})
    assert.equal(scene.children[0],mesh)
    fx.update(undefined)
    assert.equal(scene.children.length,0)
  }
})
