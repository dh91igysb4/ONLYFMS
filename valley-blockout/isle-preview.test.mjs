import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {isleMap} from '../src/games/fishing/isle.ts'
import {ISLE_ZONES} from '../src/games/fishing/isleEcon.ts'
import {newlyCleared} from '../src/games/fishing/isleArt.ts'
import {facilityScene} from '../src/games/fishing/facility.ts'
import {isleLens,zoneEdges} from './isle-preview.mjs'

test('each before/after pair shares a lens and fits every island zone at both scales',()=>{
  for(const layout of ['crescent','twin']){
    const facilities=facilityScene(layout,['spring','lighthouse','observatory'])
    for(let i=0;i<ISLE_ZONES;i++)for(const zoom of [false,true]){
      const map=isleMap(layout,i,2,[],true),next=isleMap(layout,i+1,2,[],true)
      const cells=newlyCleared(map,next)
      const opts={map,layout,cells,facilities,zoom}
      const {camera,shape}=isleLens(opts),after=isleLens({...opts,map:next}).camera
      assert.deepEqual(camera.projectionMatrix.elements,after.projectionMatrix.elements)
      assert.deepEqual(camera.matrixWorldInverse.elements,after.matrixWorldInverse.elements)
      for(const [x,z] of zoneEdges(cells)){
        const [u,v]=shape.point(x,z)
        const point=new Vector3(u,.65,v).project(camera)
        assert.ok(Math.max(...point.toArray().map(Math.abs))<.99,layout+' '+i)
      }
    }
  }
})

test('outline excludes shared edges but preserves corner contacts and isolated spots',()=>{
  const cells=[{tx:2,ty:4},{tx:3,ty:4},{tx:4,ty:5},{tx:20,ty:9}]
  const edges=zoneEdges(cells)
  assert.equal(edges.length,14)
  assert.ok(!edges.some(([x,z,u,v])=>x===3&&u===3&&Math.min(z,v)===4))
  assert.equal(edges.filter(([x])=>x>=20).length,4)
})

test('overhead projects north up and includes both boats and built facilities',()=>{
  for(const layout of ['crescent','twin']){
    const map=isleMap(layout,8,4,[],true)
    const facilities=facilityScene(layout,['spring','lighthouse','observatory'])
    const {camera,shape}=isleLens({layout,map,cells:[],facilities,top:true})
    const p=(x,z)=>new Vector3(x,0,z).project(camera)
    assert.ok(p(24,3).y>p(24,25).y)
    // Full-sized stern, bow and seaward edge, including the southern rail.
    for(const [x,z] of [[23,36.06],[26.5,36.06],[29.06,33.5]]){
      const v=p(...shape.point(x,z))
      assert.ok(Math.abs(v.x)<.99&&Math.abs(v.y)<.99)
    }
    for(const {tx,ty} of [...map.docks.map(d=>d.boat),...facilities]){
      const v=p(...shape.point(tx,ty))
      assert.ok(Math.abs(v.x)<1&&Math.abs(v.y)<1)
    }
  }
})
