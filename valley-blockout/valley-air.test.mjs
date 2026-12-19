import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {valleyAir} from './valley-air.mjs'
import {village,walkGrid} from './layout.mjs'
import {navigation} from './navigation.mjs'
import {streetBend} from './village-lanes.mjs'
import {makeCoast} from './coast.mjs'

test('wildlife and snow are batched and share the pausable clock, away from rooms',()=>{
  const clock={value:1.5}
  for(const id of ['village','farm','lake','tideflat','summit','river','forest','swamp','island','wreck','twin','crescent','mine40','home4','cave','hall']){
    const scene=new T.Scene()
    valleyAir(scene,id,clock)
    assert.equal(scene.children.length,id==='village'?2:/^(mine|home|cave|hall)/.test(id)?0:1)
    for(const mesh of scene.children){
      assert.ok(mesh.isInstancedMesh&&mesh.count>0&&!mesh.castShadow)
      if(mesh.name==='눈발')assert.equal(mesh.material.uniforms.clock,clock)
      else{
        const shader={vertexShader:T.ShaderLib.standard.vertexShader,uniforms:{}}
        mesh.material.onBeforeCompile(shader)
        assert.equal(shader.uniforms.flightTime,clock)
        assert.ok(mesh.boundingSphere.radius>Math.max(...shader.uniforms.radii.value.toArray()))
      }
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    }
  }
})
test('east switchback and bowed market lanes stay walkable right through their joins',()=>{
  const world=village(),nav=navigation(walkGrid(world))
  const mask=makeCoast(world,6).geometry.attributes.coast
  const check=(x,z)=>{
    assert.ok(nav.clear([x,z],[x,z]),'blocked at '+[x,z])
    assert.ok(mask.getW(Math.round(z*6)*289+Math.round(x*6))>.72,'unpainted at '+[x,z])
  }
  for(let i=0;i<=96;i++){
    const t=i/96,s=1-t
    check(s*s*35.7+(1-s*s)*39.5,9+t*t*3)
    for(const [x,z] of [[27+8.7*t,9],[12+12*t,18.5],[26+13*t,18.5]])check(x,z+streetBend(x,z))
  }
  assert.equal(streetBend(25.5,3),0)
  assert.ok(streetBend(18,18.5)>.24)
  assert.ok(streetBend(33,18.5)<-.24)
})
