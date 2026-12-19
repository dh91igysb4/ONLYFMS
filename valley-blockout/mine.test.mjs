import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {area} from './areas.mjs'
import {walkGrid,route} from './layout.mjs'
import {regionShape} from './region-shape.mjs'
import {exits} from './travel.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {mineModel,mineAssets} from './mine-models.mjs'
import {railShelves} from './mine-path.mjs'
import {railInset} from './mine-geology.mjs'
import {meshBytes} from './render-budget.mjs'

test('all mine studies export finite game meshes and editable high resolution counterparts',()=>{
  assert.equal(new Set(mineAssets).size,19)
  for(const key of mineAssets){
    const game=mineModel(key),master=mineModel(key,'master')
    assert.ok(master.geometry.index.count>game.geometry.index.count,key)
    for(const {geometry:g,material} of [game,master]){
      for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite),key)
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count),key)
      g.dispose();material.dispose()
    }
  }
})

test('all forty original mine previews retain their gates, reachable ladders and ore cells',()=>{
  let shelves=0,lifts=0
  for(let n=1;n<=40;n++){
    const w=area('mine'+n,true),links=exits(w.id,w),grid=walkGrid(w)
    for(const {x,z} of links)assert.ok(route(grid,w.start,[x,z]).length,w.id)
    assert.deepEqual(links.map(e=>e.to),[n===1?'cave':'mine'+(n-1),...(n<40?['mine'+(n+1)]:[]),...(n%5?[]:['cave'])])
    for(const a of w.items.filter(a=>a.kind==='ore'||a.kind==='gate'))assert.equal(grid[a.z][a.x],null)
    lifts+=links.filter(a=>a.kind==='lift').length
    const track=railShelves(w)
    for(const a of track)for(let i=-2;i<=2;i++)assert.equal(w.tiles[a.z][a.x+i],'cavern')
    shelves+=track.length
  }
  assert.equal(shelves,40)
  assert.equal(lifts,8)
})

test('cart wheels meet both rail heads on both axles and the door clears a standing angler',()=>{
  for(const q of ['game','master']){
    const [cart,deck,door]=['cart','siding','door'].map(key=>mineModel(key,q))
    const ray=new T.Raycaster()
    function cast(m,x,y,z,dy){
      ray.set(new T.Vector3(x,y,z),new T.Vector3(0,dy,0))
      return ray.intersectObject(m)[0]?.point.y
    }
    for(const m of [cart,deck,door])m.material.side=T.DoubleSide
    for(const s of [-1,1])for(const d of [-1,1]){
      const z=.36*s-.015
      assert.ok(Math.abs(cast(cart,.44*d,0,z,1)-cast(deck,1.04*d,.36,z,-1))<.003,q)
    }
    for(let i=-6;i<=6;i++){
      const x=.056*i
      assert.ok(cast(door,x,.65,.21,1)-cast(door,x,.65,.21,-1)>2,q)
    }
    for(const m of [cart,deck,door]){m.geometry.dispose();m.material.dispose()}
  }
})

test('projected cart beds, lamp disposal, ore instancing and LOD in each depth band',()=>{
  for(const id of ['cave','mine1','mine10','mine20','mine25','mine40']){
    const w=area(id,true),s=regionShape(id)
    const {scene,coast,player}=buildRegion(w,{value:0},exits(id,w))
    const spots=new Map()
    for(const a of w.items)if(['ore','rock'].includes(a.kind))spots.set([a.x,a.z].join(),a.name)
    const mtx=new T.Matrix4()
    for(const m of scene.children)if(m.isInstancedMesh&&m.geometry.userData.farMine){
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,mtx)
        const cell=s.inverse(mtx.elements[12],mtx.elements[14]).map(Math.floor).join()
        assert.equal(spots.get(cell),m.name,id+' '+cell);spots.delete(cell)
      }
    }
    assert.equal(spots.size,0)
    scene.updateMatrixWorld(true)
    const bed=scene.children.filter(o=>o.name==='갱도 암반')
    for(const a of railShelves(w)){
      const [u,v]=s.point(a.x+.5,a.z+.5)
      for(const x of [-2.06,-1.1,0,1.1,2.06])for(const z of [-.36,.36]){
        const ray=new T.Raycaster(new T.Vector3(u+x,6,v+z-railInset(id)),new T.Vector3(0,-1,0))
        const height=ray.intersectObjects(bed,false)[0]?.point.y
        assert.ok(height>1.69&&height<1.94,id+' '+height)
      }
    }
    const train=scene.getObjectByName('광차와 인입선'),near=train.geometry
    scene.userData.chooseDetail(train.position,10,false)
    const far=train.geometry
    assert.ok(far.index.count<near.index.count)
    scene.userData.chooseDetail(train.position,120,true)
    assert.equal(train.geometry,near)
    assert.ok(coast.geometry.attributes.mask.normalized)
    if(id==='mine1')assert.ok(meshBytes(scene)<5*1048576)
    if(id==='mine10'||id==='mine25'||id==='mine40'){
      const field=coast.geometry.attributes.mask,kind=id==='mine40'?1:id==='mine25'?.5:0
      for(let i=0;i<field.count;i++)if(field.getX(i)>.2)assert.ok(Math.abs(field.getY(i)-kind)<.003)
    }
    let freed=0
    for(const obj of [near,far,scene.userData.mineLight])obj.addEventListener('dispose',()=>freed++)
    disposeRegion(scene,player)
    assert.equal(freed,3)
  }
})
