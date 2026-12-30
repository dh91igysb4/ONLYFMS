import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {TILE,tileAt} from '../src/games/fishing/map.ts'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {FOOTPRINT_LIFE_MS,FOOTPRINT_MAX} from '../src/games/fishing/footprints.ts'
import {area} from './areas.mjs'
import {terrainField} from './region-ground.mjs'
import {coastPaint} from './coast-paint.mjs'
import {sharedEdgeMaterial} from './seam-ground.mjs'
import {mainland} from './seam-view.mjs'
import {sandTrail} from './live-sand.mjs'

test('joined beaches and streams use the same map origin and clock in both shader stages',()=>{
  const clock={value:3.25},places=mainland()
  for(const id of ['village','tideflat','river','forest']){
    const coast=id==='village'?{material:coastPaint(clock)}:terrainField(area(id,true),clock,[],true)
    const {x,z}=places.get(id),origin=new T.Vector2(x,z),limits=new T.Vector4()
    const shader={...T.ShaderLib.standard,uniforms:{}}
    try{
      sharedEdgeMaterial({coast},limits,origin)
      coast.material.onBeforeCompile(shader)
      assert.equal(shader.uniforms.seasonTime,clock)
      assert.equal(shader.uniforms.walkOrigin.value,origin)
      assert.equal(shader.uniforms.walkLimits.value,limits)
      for(const stage of [shader.vertexShader,shader.fragmentShader]){
        assert.match(stage,/#define SHARED_EDGE/)
        assert.match(stage,/return p\+walkOrigin/)
      }
      assert.match(shader.vertexShader,/waveHeight\(position\.xz,seasonTime\)/)
      assert.match(shader.fragmentShader,/wave=waveNormal\(/)
      const normal=shader.fragmentShader.indexOf('normal=groundNormal(')
      assert.ok(normal>shader.fragmentShader.indexOf('relief=mix(relief,'))
      assert.ok(normal<shader.fragmentShader.indexOf('#include <lights_fragment_begin>'))
    }finally{coast.material.dispose();coast.geometry?.dispose()}
  }
})

test('snow holds lit imprints along the slope while solid ice stays clear',()=>{
  for(const map of [MAPS.summit,MAPS.floe]){
    const scene=new T.Scene()
    const slope=(x,z)=>.73+.23*x-.09*z
    const ground=(x,z)=>new T.Vector3(x,0,z)
    const trail=sandTrail(scene,{map},ground,slope)
    const walk=(kind,tMs)=>{
      const y=map.rows.findIndex((row,z)=>[...row].some((_,x)=>tileAt(map,x,z)===kind))
      const x=[...map.rows[y]].findIndex((_,x)=>tileAt(map,x,y)===kind)
      trail.update({tMs,player:{pos:{x:(x+.5)*TILE,y:(y+.5)*TILE}}})
    }
    walk('ice',0)
    assert.equal(scene.children.length,0)
    walk('snow',100)
    const print=scene.getObjectByName('눈 발자국')
    assert.ok(print.receiveShadow&&print.material.isMeshStandardMaterial)
    const {position:p,normal:n,color}=print.geometry.attributes
    const up=new T.Vector3(-.23,1,.09).normalize(),v=new T.Vector3()
    let steep=0
    for(let i=0;i<n.count/FOOTPRINT_MAX;i++){
      v.fromBufferAttribute(n,i)
      assert.ok(Math.abs(v.length()-1)<1e-5)
      assert.ok(Math.abs(p.getY(i)-slope(p.getX(i),p.getZ(i))-.009)<1e-5)
      if(v.dot(up)<.95)steep++
    }
    assert.ok(steep>0&&steep<n.count/FOOTPRINT_MAX)
    assert.ok(color.getZ(0)>color.getX(0))
    walk('ice',100+FOOTPRINT_LIFE_MS)
    assert.equal(print.visible,false)
    print.geometry.dispose()
    print.material.dispose()
  }
})
