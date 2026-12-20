import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {SPECIES} from '../src/games/fishing/data.ts'
import {catchModel,catchIds} from './catch-model.mjs'
import {fishingSample} from './audit/fishing-sample.mjs'
import {catchDisplay,fishingFX,castPosition} from './live-fishing.mjs'
import {buildLiveScene} from './live-render.mjs'
import {regionShape} from './region-shape.mjs'
import {terrainSampler} from './watershed.mjs'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {TILE} from '../src/games/fishing/map.ts'
import {sceneAvatar} from './audit/scene-avatar.mjs'
import {fishingMotion} from './fishing-motion.mjs'

test('원작 215종의 ID와 입체 모델이 일대일로 대응한다',()=>{
  assert.equal(SPECIES.length,215)
  assert.deepEqual([...catchIds].sort(),SPECIES.map(s=>s.id).sort())
  assert.equal(catchModel('constructor'),null)
  for(const s of SPECIES){
    const fish=catchModel(s.id)
    assert.equal(fish.info,s)
    assert.equal(fish.model.children.length,1)
    assert.ok(Math.min(...fish.size.toArray())>.017,s.name)
    assert.ok(Math.abs(Math.max(...fish.size.toArray())-1)<1e-5,s.name)
    const geometry=fish.model.children[0].geometry
    for(const key of ['position','normal','color'])assert.ok(geometry.attributes[key].array.every(Number.isFinite),s.id+' '+key)
    assert.ok(geometry.index.count>90,s.id)
    fish.animate(12)
    fish.dispose()
    assert.equal(fish.model.children.length,0)
  }
})

test('같은 어종을 연속으로 들어도 일반색과 이로치가 서로 바뀐다',()=>{
  for(const local of [true,false]){
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(),feet=new T.Vector3()
    const display=catchDisplay(scene,local)
    for(const shiny of [false,true,false]){
      display.update('grouper',camera,feet,1,false,{shiny})
      assert.equal(display.trophy.name,(shiny?'이로치':'어획')+' · 다금바리')
      assert.deepEqual(scene.children.map(o=>o.name),[display.trophy.name,'물빛 · 다금바리'])
    }
    display.clear()
    assert.equal(scene.children.length,0)
  }
})

test('릴을 감는 중 캐릭터, 낚싯대, 줄이 함께 움직이고 대기 때 원위치로 돌아간다',()=>{
  const scene=new T.Scene(),avatar=sceneAvatar(),cam=new T.PerspectiveCamera()
  const fx=fishingFX(scene),water=new T.Vector3(0,.05,3)
  const draw=s=>{
    avatar.setFrame(s)
    avatar.pose()
    fx.update(s,avatar,cam,avatar.pivot.position,water,false)
    return avatar.tool.localToWorld(new T.Vector3(...avatar.tool.userData.lineTip))
  }
  const idle={...fishingSample('idle',0),holding:null}
  const rest=draw(idle),tool=avatar.tool
  const stock=tool.children[0].geometry.attributes.position.array.slice()
  for(const phase of ['charging','waiting','bite','fighting','lost']){
    for(const ms of [0,130,210,341,830]){
      const state=fishingSample(phase,ms),before=JSON.stringify(state)
      const tip=draw(Object.freeze(state))
      const line=scene.getObjectByName('낚싯줄').geometry.attributes.position
      const from=new T.Vector3().fromBufferAttribute(line,0).lerp(new T.Vector3().fromBufferAttribute(line,1),.5)
      assert.ok(tip.distanceTo(from)<1e-5,phase)
      assert.equal(JSON.stringify(state),before)
      assert.equal(avatar.tool,tool)
    }
  }
  const pull=fishingSample('fighting',490)
  assert.ok(draw({...pull,reeling:true}).distanceTo(draw({...pull,reeling:false}))>.015)
  assert.ok(rest.distanceTo(draw(idle))<1e-6)
  assert.deepEqual(tool.children[0].geometry.attributes.position.array,stock)
  assert.equal(scene.getObjectByName('낚시 · 찌와 줄').visible,false)
  fx.dispose();avatar.dispose()
  assert.equal(scene.children.length,0)
})

test('어획 전에는 결과를 노출하지 않으며 자랑 중인 어종을 우선해 하나만 표시한다',()=>{
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(),feet=new T.Vector3()
  const current=catchDisplay(scene,true)
  for(const phase of ['charging','waiting','bite','fighting','lost']){
    assert.equal(fishingMotion({...fishingSample(phase,40),caughtSpecies:'imugi'}).trophy,null)
  }
  const m=fishingMotion({...fishingSample('caught',480,'imugi'),holding:'octopus'})
  assert.equal(m.trophy,'octopus')
  current.update(m.trophy,cam,feet,1,false)
  const shown=scene.children[0]
  assert.equal(shown.children[0].layers.mask,1)
  current.update('octopus',cam,feet,2,true)
  assert.equal(scene.children[0],shown)
  current.update('white-dragon',cam,feet,3,true)
  assert.equal(shown.parent,null)
  assert.equal(shown.children.length,0)
  current.update('invalid',cam,feet,5,false)
  assert.equal(scene.children.length,0)
  current.clear()
})

test('얼음낚시 찌는 원작 좌표를 바꾸지 않고 뚫은 구멍의 수면 안에 놓인다',()=>{
  const dyn={holes:new Set(['17,14']),tide:'low'}
  const s={...fishingSample('waiting',930),map:MAPS.summit,dyn,
    player:{pos:{x:15.5*TILE,y:14.5*TILE},facing:'right',moving:false,walkMs:0},
    bobber:Object.freeze({x:17*TILE,y:14.5*TILE})}
  const scene=buildLiveScene(s)
  try{
    const hole=scene.ground(17.5,14.5)
    hole.y+=.047
    assert.ok(scene.landing(s).distanceTo(hole)<1e-6)
    for(const fishPos of [0,1]){
      const state={...s,phase:'fighting',bar:{fishPos}}
      const p=castPosition(state,scene.ground,null,2.2)
      assert.ok(p.distanceTo(hole)<.15)
      assert.equal(p.y,hole.y)
    }
    assert.deepEqual([...dyn.holes],['17,14'])
  }finally{scene.dispose()}
})

test('동굴 철로 옆에 던진 찌가 원작의 대상 칸 안에서 수면에 닿는다',()=>{
  const s={...fishingSample('waiting',1300),map:MAPS.cave,
    player:{pos:{x:25.5*TILE,y:29.5*TILE},facing:'up',moving:false,walkMs:0},
    bobber:Object.freeze({x:25.5*TILE,y:28*TILE})}
  const scene=buildLiveScene(s)
  try{
    const shape=regionShape('cave'),sample=terrainSampler(scene.coast.geometry,shape)
    const p=scene.landing(s),[x,z]=shape.inverse(p.x,p.z)
    assert.deepEqual([Math.floor(x),Math.floor(z)],[25,28])
    assert.ok(sample(x,z,true)>.65)
    assert.ok(Math.abs(sample(x,z)-p.y)<.005)
  }finally{scene.dispose()}
})

test('프레임을 건너뛰거나 중간부터 재생해도 투척 궤적이 같다',()=>{
  function throwAt(times){
    const scene=new T.Scene(),rig=sceneAvatar(),cam=new T.PerspectiveCamera(),fx=fishingFX(scene)
    const target=new T.Vector3(0,0,3)
    for(const time of times){
      const s=fishingSample('waiting',time)
      rig.setFrame(s);rig.pose()
      fx.update(s,rig,cam,rig.pivot.position,target,false)
    }
    const p=scene.getObjectByName('바다찌').position.clone()
    fx.dispose();rig.dispose()
    return p
  }
  assert.ok(throwAt([0,96,119,178,287]).distanceTo(throwAt([287]))<1e-6)
})
