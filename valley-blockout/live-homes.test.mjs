import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {isleMap} from '../src/games/fishing/isle.ts'
import {homeMap,FURNITURE} from '../src/games/fishing/home.ts'
import {DECOS} from '../src/games/fishing/deco.ts'
import {facilityScene} from '../src/games/fishing/facility.ts'
import {FARM_MAP} from '../src/games/fishing/maps/farm.ts'
import {newFarm} from '../src/games/fishing/farm/state.ts'
import {CROPS,FACILITIES} from '../src/games/fishing/farm/data.ts'
import {farmScene} from '../src/games/fishing/farmArt.ts'
import {ALL_AREAS_OPEN,isWalkable} from '../src/games/fishing/map.ts'
import {area} from './areas.mjs'
import {walkGrid} from './layout.mjs'
import {life} from './region-life.mjs'
import {homestead} from './region-homestead.mjs'
import {regionShape} from './region-shape.mjs'
import {applyHomes} from './live-homes.mjs'

function sample(id,map,fields={}){
  const frame={map,...fields}
  const world=applyHomes(area(id,false,frame),frame)
  const grid=walkGrid(world)
  for(let y=0;y<map.h;y++)for(let x=0;x<map.w;x++){
    assert.equal(grid[y][x]!=null,isWalkable(map,x,y,ALL_AREAS_OPEN),id+' '+x+','+y)
  }
  return world
}
function render(world){
  const scene=new Scene(),time={value:0}
  const models=life(world,scene,time)
  const tick=homestead(world,scene,time)
  tick?.(1.4)
  scene.traverse(m=>{
    if(m.geometry){
      const p=m.geometry.attributes.position
      assert.ok(p.count>0,m.name)
      assert.ok(p.array.every(Number.isFinite),m.name)
    }
    assert.ok(m.position.toArray().every(Number.isFinite))
  })
  return models
}
test('both island layouts reflect clearing and owner-only farm boat',()=>{
  for(const id of ['crescent','twin'])for(let i=0;i<=8;i++)for(const owner of [false,true]){
    const w=sample(id,isleMap(id,i,0,[],owner))
    assert.equal(w.items.filter(a=>a.kind==='skiff').length,owner?2:1)
  }
})
test('house moves, all five stages, outdoor props, turned bench and offshore structures',()=>{
  const deco=DECOS.map(({id},i)=>({id,tx:13+2*(i%5),ty:12+2*Math.floor(i/5),rot:id==='bench'?1:0}))
  const facilities=facilityScene('crescent',['lighthouse','spring','observatory'])
  const pos={house:{tx:15,ty:19},bench:{tx:23,ty:20}}
  const sizes=new Set()
  for(let stage=0;stage<=4;stage++){
    const w=sample('crescent',isleMap('crescent',8,stage,deco,true,pos),{facilities})
    const meshes=render(w)
    const house=meshes.find(m=>m.userData.item.stage)
    sizes.add(house.geometry.attributes.position.count)
    const proj=regionShape('crescent')
    const [cx,cz]=proj.point(17.5,20.5),[dx,dz]=proj.point(17.5,21.5)
    assert.ok(Math.abs(house.position.x+cx-15-dx)<1e-6)
    assert.ok(Math.abs(house.position.z+cz-18-dz)<1e-6)
    assert.equal(w.items.find(a=>a.kind==='machine').x,23)
    assert.equal(w.items.filter(a=>a.deco).length,14)
    assert.equal(w.paving.length,1)
    assert.equal(w.items.find(a=>a.deco==='bench').d,2)
    assert.equal(meshes.filter(m=>m.userData.item.kind==='beacon').length,3)
  }
  assert.equal(sizes.size,5)
})
test('all rooms and furniture use the original span and orientation',()=>{
  const placed=FURNITURE.map(({id},i)=>({id,tx:1+2*(i%5),ty:2+3*Math.floor(i/5),rot:1}))
  for(let i=1;i<=4;i++){
    const w=sample('home'+i,homeMap('twin',i,i===4?placed:[]))
    const models=render(w)
    assert.equal(models.length,i===4?10:0)
    if(i===4){
      assert.equal(w.items.find(a=>a.furnishing==='bed').w,2)
      assert.equal(w.items.find(a=>a.furnishing==='table').d,2)
    }
  }
})
test('reserved sites, mixed crops, animals and machine status follow farmScene',()=>{
  const now=900000000
  const empty=newFarm()
  const w=sample('farm',FARM_MAP,{farm:farmScene(empty,now)})
  assert.equal(w.items.filter(a=>a.kind==='site').length,12)
  render(w)
  const grown={...empty,built:FACILITIES.map(f=>f.id),
    plots:Object.keys(CROPS).flatMap(crop=>[1,.5,.2,0].map(f=>({crop,readyAt:now+CROPS[crop].minutes*60000*f}))).concat([null,null,null,null]),
    animals:['cow','pig','chicken','chicken'].map((kind,id)=>({id,kind})),
    queues:{oven:[{doneAt:now+500}],stove:[{doneAt:now-2}]}}
  const world=sample('farm',FARM_MAP,{farm:farmScene(grown,now)})
  assert.equal(world.items.filter(a=>a.kind==='site').length,0)
  assert.equal(world.items.filter(a=>a.crops).flatMap(a=>a.crops).filter(Boolean).length,32)
  const meshes=render(world)
  assert.equal(meshes.filter(m=>m.userData.item.animals).flatMap(m=>m.children).length,4)
  assert.deepEqual(meshes.filter(m=>m.userData.item.state).map(m=>m.children[0].name),['가공 완료','가공 중'])
})
