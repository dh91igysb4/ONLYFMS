import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {REGION_FLAGS} from '../src/games/fishing/regions.ts'

// Node runs each test file in its own process. Enable the staged catalogue
// here before importing any map constructors, not in the application.
Object.assign(REGION_FLAGS,{gorge:true,cape:true,floe:true})
const {SPECIES,REGION_SPECIES_IDS}=await import('../src/games/fishing/data.ts')
const {catchModel,catchIds}=await import('./catch-model.mjs')
const {MAPS}=await import('../src/games/fishing/maps/index.ts')
const {isWalkable,TILE,castTarget}=await import('../src/games/fishing/map.ts')
const {buildLiveScene}=await import('./live-render.mjs')
const {fishingSample}=await import('./audit/fishing-sample.mjs')
const {mainland}=await import('./seam-view.mjs')

test('신규 40종과 도감 모델이 일치하고 전설 3종은 광택 레이어가 있다',()=>{
  assert.equal(REGION_SPECIES_IDS.size,40)
  assert.deepEqual(new Set(catchIds),new Set(SPECIES.map(s=>s.id)))
  const shapes=new Set()
  let legends=0
  for(const id of REGION_SPECIES_IDS){
    const fish=catchModel(id,true)
    try{
      const {position,color,normal,finish}=fish.model.children[0].geometry.attributes
      for(const a of [position,color,normal])assert.ok(a.array.every(Number.isFinite),id)
      const key=Buffer.from(position.array.buffer).toString('base64')
      assert.ok(!shapes.has(key),id)
      shapes.add(key)
      if(fish.info.rarity==='legend'){
        legends++
        assert.ok(fish.profile&&finish.array.some(n=>n>0),id)
      }
      fish.animate(1)
    }finally{fish.dispose()}
  }
  assert.equal(legends,3)
})

test('세 지역의 보행 가능 칸과 배, 육로 출구가 원작과 일치한다',()=>{
  const places=mainland()
  for(const [id,target] of [['gorge','river'],['cape','village'],['floe',null]]){
    if(target)assert.ok(places.get(id).edges.some(e=>e.id===target))
    const map=MAPS[id],s={...fishingSample('idle',0),map,holding:null}
    const game=buildLiveScene(s)
    try{
      const {world,grid}=game
      for(let z=0;z<map.h;z++)for(let x=0;x<map.w;x++){
        const pass=isWalkable(map,x,z,s.opened)
        assert.equal(Number.isFinite(grid[z][x]),pass,id+' '+x+','+z)
        if(pass)assert.ok(grid[z][x]>0,id+' '+x+','+z)
      }
      for(const d of map.docks){
        assert.ok(world.items.some(a=>a.kind==='skiff'&&a.x===d.boat.tx&&a.z===d.boat.ty))
        assert.ok(MAPS[d.target].docks.some(r=>r.target===id))
      }
    }finally{game.dispose()}
  }
})

test('강과 계곡의 실제 경계 정점에서 길, 여울과 양쪽 둑이 연결된다',()=>{
  function edge(id,x){
    const game=buildLiveScene({...fishingSample('idle',0),map:MAPS[id],holding:null})
    try{
      const g=game.coast.geometry,{position,mask}=g.attributes
      return [6.5,7,7.5,...Array.from({length:29},(_,i)=>14+i*.25)].map(z=>{
        const k=4*((z+6)*(g.parameters.widthSegments+1)+x+6)
        return [position.getY(k),position.getZ(k),mask.getX(k)]
      })
    }finally{game.dispose()}
  }
  const left=edge('river',48),right=edge('gorge',0)
  for(const [i,[h,z,wet]] of left.entries()){
    const [y,v,water]=right[i]
    assert.ok(Math.abs(h-y)<.001&&Math.abs(z-v)<.001&&Math.abs(wet-water)<.005,
      JSON.stringify({h,z,wet,y,v,water}))
    if(z>15&&z<20)assert.ok(wet>.5)
  }
})

test('선미 세 자리에서 짧게, 길게 던질 때 심해까지 선체가 가로막지 않는다',()=>{
  const s={...fishingSample('waiting',1250),map:MAPS.wreck}
  const game=buildLiveScene(s)
  try{
    const hull=game.scene.children.filter(o=>o.name.startsWith('난파선 ·'))
    assert.ok(hull.some(o=>o.name==='난파선 · 열린 선미'))
    for(const x of [22.5,23.5,24.5])for(const power of [0,.5,1]){
      s.player.pos={x:x*TILE,y:30.5*TILE}
      s.bobber=castTarget(s.map,s.player.pos,'down',power)
      game.update(s)
      game.scene.updateMatrixWorld()
      const start=game.player.position.clone().add(new T.Vector3(0,1,0))
      const end=game.landing(s),dir=end.clone().sub(start)
      assert.ok(end.z>=31&&end.y<.25)
      const ray=new T.Raycaster(start,dir.clone().normalize(),0,dir.length())
      assert.deepEqual(ray.intersectObjects(hull).map(hit=>hit.object.name),[])
    }
  }finally{game.dispose()}
})
