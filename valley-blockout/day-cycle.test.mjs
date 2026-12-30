import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {lightWorld,makePainter} from './shore-look.mjs'
import {daylightRig} from './day-cycle.mjs'
import {buildLiveScene} from './live-render.mjs'
import {fishingSample} from './audit/fishing-sample.mjs'
import {WEATHERS} from '../src/games/fishing/clock.ts'

test('sunlight and cloud cover change without moving shadows or accumulating colour',()=>{
  const scene=new T.Scene()
  lightWorld(scene,{id:'forest',tiles:[[0]]})
  const source=scene.children.find(o=>o.castShadow)
  const noon=[source.intensity,...source.color.toArray()]
  const shadow=source.shadow,position=source.position.clone()
  const update=daylightRig(scene)
  const {air,arc}=scene.userData
  update({gameMinute:1080,weather:'sun'})
  assert.ok(air.x>.9&&arc.y<.2)
  const warm=source.color.b
  update({gameMinute:1080,weather:'thunder'})
  assert.ok(air.x<.1&&air.y===1&&source.color.b>warm)
  for(const weather of WEATHERS)for(let gameMinute=0;gameMinute<1440;gameMinute+=15){
    update({gameMinute,weather})
    assert.ok(Math.abs(1-arc.length())<1e-6&&arc.y>0)
    assert.ok(air.toArray().every(n=>n>=0&&n<=1))
    assert.ok(source.intensity>0)
  }
  update({gameMinute:720,weather:'sun'})
  assert.deepEqual([source.intensity,...source.color.toArray()],noon)
  assert.equal(source.shadow,shadow)
  assert.ok(source.position.equals(position))
  shadow.dispose()
})

test('night windows and reflected light follow live time, release the light field and reset indoors',()=>{
  const frame=fishingSample('idle',0)
  const part=buildLiveScene(frame)
  const {scene,player}=part
  const {pavement}=scene.userData
  assert.ok(pavement.image.data.some(x=>x>0))
  let disposed=false
  pavement.addEventListener('dispose',()=>{disposed=true})
  const room=new T.Scene()
  room.userData.updateCover=scene.userData.updateCover=()=>false
  const camera=new T.PerspectiveCamera(29,1.5,.05,180)
  camera.position.set(15,14,18)
  camera.lookAt(11,1,7)
  camera.updateMatrixWorld()
  const captured=[]
  const paint=makePainter({extensions:{has:()=>false},capabilities:{maxSamples:1},
    domElement:{width:300,height:200},shadowMap:{},setRenderTarget(){},
    render(world){
      if(world===scene||world===room)return
      const u=world.children[0].material.uniforms
      captured.push([u.weather.value.w,u.hasPavement.value,u.pavement.value===pavement,u.air.value.y])
      const clip=new T.Vector3(5,1,9).applyMatrix4(u.worldToClip.value)
      assert.ok(clip.applyMatrix4(u.inverseWorld.value).distanceTo(new T.Vector3(5,1,9))<.0001)
    }},{value:0})
  try{
    for(const gameMinute of [720,1320]){
      part.update({...frame,cond:{...frame.cond,gameMinute,weather:'sun'}})
      paint(scene,camera,.6,0,player.position,player)
    }
    paint(room,camera,.6,0,player.position,player)
    assert.deepEqual(captured,[[0,true,true,0],[1,true,true,0],[0,false,false,0]])
  }finally{part.dispose();paint.dispose()}
  assert.ok(disposed)
})
