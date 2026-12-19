import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {area} from './areas.mjs'
import {walkGrid,route} from './layout.mjs'
import {regionShape,trailField} from './region-shape.mjs'
import {exits} from './travel.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {forestCollection,forestAssets} from './forest-models.mjs'
import {meshBytes} from './render-budget.mjs'

test('the 15 forest study models have finite surfaces at both resolutions',()=>{
  const play=forestCollection(),sculpt=forestCollection('master')
  assert.equal(new Set(forestAssets).size,15)
  for(const key of forestAssets){
    const lo=play(key),hi=sculpt(key)
    assert.ok(hi.geometry.index.count>=lo.geometry.index.count,key)
    for(const m of [lo,hi]){
      const g=m.geometry
      assert.ok(g.attributes.position.array.every(Number.isFinite),key)
      assert.ok(g.attributes.normal.array.every(Number.isFinite),key)
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count),key)
      m.geometry.dispose();m.material.dispose()
    }
  }
})

test('the warped cave tunnel clears the cap and keeps its threshold open',()=>{
  for(const quality of ['game','master']){
    const gate=forestCollection(quality)('cavern'),shape=regionShape('forest')
    gate.material.side=T.DoubleSide
    const ray=new T.Raycaster(),up=new T.Vector3(0,1,0)
    let hits=0
    for(let i=-3;i<=3;i++)for(let j=0;j<17;j++){
      const [x,z]=shape.point(35.5+.12*i,4.46+.08*j)
      ray.set(new T.Vector3(x,.811,z),up)
      const roof=ray.intersectObject(gate)[0]
      if(roof){hits++;assert.ok(roof.distance>=2,quality)}
    }
    assert.ok(hits>=40)
    gate.geometry.dispose();gate.material.dispose()
  }
})

test('the forest keeps its exits, timber, shore and camera while the trees change detail',()=>{
  const w=area('forest',true),grid=walkGrid(w),links=exits('forest',w),shape=regionShape('forest')
  const {scene,player,animate,coast}=buildRegion(w,{value:0},links)
  assert.deepEqual(links.map(e=>e.to).sort(),['cave','river','swamp','tideflat'])
  for(const point of [[20,11],[19,26],[35,5],[35,8],[37,12],[41,28],[14,23],[23,11]])
    assert.ok(route(grid,w.start,point).length,point.toString())
  const trees=w.items.filter(a=>a.kind==='pine')
  assert.equal(trees.length,322)
  assert.equal(trees.filter(a=>a.name==='벌목 나무').length,31)
  const positions=new Set(),matrix=new T.Matrix4()
  for(const batch of scene.children.filter(o=>o.isInstancedMesh&&o.name==='pine')){
    for(let i=0;i<batch.count;i++){
      batch.getMatrixAt(i,matrix)
      positions.add(shape.inverse(matrix.elements[12],matrix.elements[14]).map(Math.floor).join())
    }
  }
  for(const a of trees)assert.ok(positions.has([a.x,a.z].join()))
  const lane=trailField('forest',241,201,6,4)
  for(const a of w.items)assert.ok(lane[241*(a.z*4+26)+4*a.x+26]<.46,a.name)
  assert.ok(coast.geometry.attributes.mask.normalized)
  const batch=scene.children.find(m=>m.geometry?.userData.groveVariant===0)
  const near=batch.geometry,center=batch.boundingSphere.center
  scene.userData.chooseDetail(center,15,false)
  const far=batch.geometry
  assert.ok(far.index.count<near.index.count)
  scene.userData.chooseDetail(center,110,true)
  assert.equal(batch.geometry,near)
  const insect=scene.getObjectByName('고추잠자리')
  animate(1);const at=insect.position.clone()
  animate(2);assert.ok(at.distanceTo(insect.position)>.01)
  animate(1);assert.deepEqual(insect.position,at)
  assert.ok(meshBytes(scene)<9.4*1048576)
  let released=0
  for(const asset of [near,far])asset.addEventListener('dispose',()=>released++)
  disposeRegion(scene,player)
  assert.equal(released,2)
})
