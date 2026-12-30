import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {workshop} from './hall.mjs'
import {installWindowLight} from './hall-paint.mjs'
import {sprout,canopyWind} from './flora-sculpt.mjs'
import {makeForestTree} from './forest-grove.mjs'
import {makeProp} from './scenery.mjs'
import {makeBuilding} from './buildings.mjs'
import {prepareDetail} from './scene-detail.mjs'

function assemble(mesh){
  const shader={...T.ShaderLib.standard,uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  return shader
}

test('folded sprays carry base, tip and midrib through rotation and the compact runtime layout',()=>{
  const k=workshop()
  sprout(k,0x709852,0,0,0,0,0,1,.25)
  k.facade(2,4,1.26)
  sprout(k,0x709852,0,1,0,.58,.74,.31,.075)
  const {array}=k.finish().geometry.attributes.paint
  const first=array.slice(0,array.length/2)
  assert.deepEqual(first,array.slice(first.length))
  assert.ok(first.includes(128)&&first.includes(143)) // midrib at base and tip
  assert.ok(first.some(n=>n>>4===1)&&first.some(n=>n>>4===15))

  const time={value:2},headroom={value:.8}
  const scene=new T.Scene()
  scene.add(makeForestTree(0),makeForestTree(4),makeProp('blossom',15019,true),makeProp('pine',15019,true))
  prepareDetail(scene,[])
  for(const m of scene.children){
    const {index,attributes:{boxEdges,paint}}=m.geometry
    assert.equal(boxEdges,undefined)
    assert.equal(paint.array.BYTES_PER_ELEMENT,1)
    assert.ok(paint.array.some(n=>n>=16))
    // A flower and a branch must never interpolate across their finishes.
    for(let i=0;i<index.count;i+=3){
      const kind=j=>paint.getX(index.getX(i+j))>=16
      assert.equal(kind(0),kind(1))
      assert.equal(kind(1),kind(2))
    }
    canopyWind(m.material,time,false,headroom)
    const shader=assemble(m)
    assert.equal(shader.uniforms.breeze,time)
    assert.equal(shader.uniforms.headroom,headroom)
    assert.match(shader.fragmentShader,/RE_Direct_Physical\(/)
    assert.match(shader.fragmentShader,/#include <lights_fragment_begin>/)
  }
})

test('exterior windows share the local weather across LODs and keep an unfinished lighthouse dark',()=>{
  const scene=new T.Scene(),other=new T.Scene()
  scene.userData.outdoors=true
  const cafe=makeBuilding('카페'),house=makeBuilding('주택 B','far'),tower=makeBuilding('등대')
  tower.userData.item={kind:'beacon',stage:4}
  scene.add(cafe,house,tower)
  other.add(makeBuilding('창고'))
  installWindowLight(scene)
  installWindowLight(other)
  assert.equal(other.userData.windowLight,undefined)
  for(const mesh of [cafe,house]){
    const paint=mesh.geometry.attributes.paint.array
    assert.ok(paint.includes(1)&&paint.includes(2))
  }
  const at=mesh=>assemble(mesh).uniforms.windowWeather.value
  const live=at(cafe)
  scene.userData.windowLight(.85,1)
  assert.equal(at(house),live)
  assert.deepEqual(live.toArray(),[.85,1])
  assert.deepEqual(at(tower).toArray(),[0,0])
  assert.deepEqual(at(other.children[0]).toArray(),[0,0])
  scene.userData.windowLight(0,0)
  assert.deepEqual(live.toArray(),[0,0])
})
