import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {area} from './areas.mjs'
import {exits} from './travel.mjs'
import {regionShape} from './region-shape.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {buildLiveScene} from './live-render.mjs'
import {fishingSample} from './audit/fishing-sample.mjs'
import {homeMap} from '../src/games/fishing/home.ts'
import {mineLight} from './mine-light.mjs'

function uniforms(mesh){
  const shader={...T.ShaderLib.standard,uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  return shader.uniforms
}

function volume(scene,clock){
  const light=scene.getObjectByName('틈새 빛줄기'),dust=scene.getObjectByName('빛 속 먼지')
  for(const batch of [light,dust]){
    assert.ok(batch.isInstancedMesh&&batch.count>0)
    assert.ok(batch.instanceMatrix.array.every(Number.isFinite))
    const {material:m}=batch
    assert.equal(m.uniforms.clock,clock)
    assert.ok(m.depthTest&&!m.depthWrite&&!batch.castShadow)
    assert.equal(m.blendSrcAlpha,T.ZeroFactor)
    assert.equal(m.blendDstAlpha,T.OneFactor)
  }
  assert.equal(dust.material.uniforms.exposure,light.material.uniforms.exposure)
  return light
}

test('the forecast, trophy wall, tide chart and fish tanks never cast window-shaped beams',()=>{
  const matrix=new T.Matrix4()
  for(const [id,windows] of [['hall',[2,10]],['hall2',[2,10,22,26,34]]]){
    const world=area(id,true),time={value:0}
    const {scene,player,coast}=buildRegion(world,time,exits(id,world))
    const light=volume(scene,time)
    const {roomWindows,roomSun}=uniforms(coast)
    assert.equal(light.count,windows.length)
    assert.equal(roomWindows.value,windows.reduce((bits,x)=>bits|(1<<(x>>2)),0))
    assert.equal(roomSun,light.material.uniforms.exposure)
    for(const [i,x] of windows.entries()){
      light.getMatrixAt(i,matrix)
      const origin=new T.Vector3(0,0,-1).applyMatrix4(matrix)
      assert.ok(origin.distanceTo(new T.Vector3(x+.29,2.226,.73))<1e-5)
    }
    scene.userData.orientRoom(Math.PI,.6)
    assert.equal(roomSun.value,0)
    scene.userData.orientRoom(Math.PI,0,true)
    assert.equal(roomSun.value,1)
    assert.equal(uniforms(scene.getObjectByName('실내 천장과 출입문')).roomSun,roomSun)
    disposeRegion(scene,player)
  }
})

test('placed lamp and stove illuminate different cells as daylight fades without a rebuild',()=>{
  const map=homeMap('crescent',4,[{id:'lamp',tx:3,ty:2},{id:'stove',tx:10,ty:2}])
  const frame={...fishingSample('idle',0),map,holding:null,player:{...map.spawn,moving:false,walkMs:0}}
  const clock={value:0},live=buildLiveScene(frame,clock)
  const {roomLamps,roomSun}=uniforms(live.coast)
  const light=volume(live.scene,clock)
  const {data,width,height}=roomLamps.value.image
  const at=(x,z,channel)=>data[4*(Math.floor(z*height/map.h)*width+Math.floor(x*width/map.w))+channel]
  assert.ok(at(3.5,2.5,0)>240&&at(3.5,2.5,1)===0)
  assert.ok(at(10.5,2.89,1)>240&&at(10.5,2.89,0)===0)
  const sun=(gameMinute,weather)=>{
    live.update({...frame,cond:{...frame.cond,gameMinute,weather}})
    return roomSun.value
  }
  assert.equal(sun(720,'sun'),1)
  assert.ok(sun(720,'rain')<.3)
  assert.equal(sun(1140,'sun'),.5)
  assert.equal(sun(1230,'sun'),0)
  assert.equal(sun(720,'sun'),1)
  let disposed=0
  for(const res of [roomLamps.value,light,light.geometry,light.material])
    res.addEventListener('dispose',()=>disposed++)
  live.dispose()
  assert.equal(disposed,4)
})

test('the shafts use projected cave and mine positions on every floor',()=>{
  const matrix=new T.Matrix4(),end=new T.Vector3()
  for(let i=0;i<=40;i++){
    const id=i?'mine'+i:'cave',world=area(id,true),clock={value:0}
    const shape=regionShape(id),scene=new T.Scene()
    scene.userData.sources=[]
    mineLight(scene,world,clock)
    const light=volume(scene,clock)
    assert.equal(light.count,i?2:4)
    for(let j=0;j<light.count;j++){
      light.getMatrixAt(j,matrix)
      assert.ok(Math.abs(matrix.determinant())>0)
      end.set(0,0,matrix.elements[9]>0?-1:1).applyMatrix4(matrix)
      const [x,z]=shape.inverse(end.x,end.z).map(Math.floor)
      const tile=world.tiles[z]?.[x]
      assert.ok(tile&&tile!=='cavern',id+' beam '+j)
    }
    scene.userData.mineLight.dispose()
    for(const m of scene.children){m.dispose();m.geometry.dispose();m.material.dispose()}
  }
})
