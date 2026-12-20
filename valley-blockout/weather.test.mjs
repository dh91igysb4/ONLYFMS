import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {liveWeather,weatherState} from './weather.mjs'
import {makePainter} from './shore-look.mjs'
import {regionShape} from './region-shape.mjs'
import {sceneKey} from './live-world.mjs'
import {buildLiveScene} from './live-render.mjs'
import {fishingSample} from './audit/fishing-sample.mjs'
import {addHole,TILE} from '../src/games/fishing/map.ts'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {DRILL_MS,drillStage} from '../src/games/fishing/iceDrill.ts'

const sun={gameDay:1,gameMinute:720,season:'summer',weather:'sun'}
const rain={...sun,weather:'rain'}
const snow={...rain,season:'winter'}

test('지역·계절·밤마다 원작과 동일한 강수 및 늪 안개를 선택한다',()=>{
  const channels=(id,c)=>weatherState(MAPS[id],c).toArray()
  assert.deepEqual(channels('village',rain),[1,0,0,0])
  assert.deepEqual(channels('village',snow),[0,1,0,0])
  assert.deepEqual(channels('summit',sun),[0,0,0,0])
  assert.deepEqual(channels('summit',rain),[0,1,0,0])
  assert.deepEqual(channels('swamp',sun),[0,0,.35,0])
  assert.deepEqual(channels('swamp',rain),[1,0,.5,0])
  assert.deepEqual(channels('swamp',{...snow,gameMinute:0}),[0,1,.75,1])
  for(const id of ['hall','hall2','cave'])assert.deepEqual(channels(id,snow),[0,0,0,0])
})

test('무지개·안개·눈보라 전환은 한 장면의 셰이더 상태만 바꾸며 산정 폭우도 눈보라로 보인다',()=>{
  const scene=new T.Scene(),p=new T.Vector3()
  const fx=liveWeather(scene,MAPS.summit,{value:0})
  const effect=weather=>{
    fx.update({...sun,weather},p)
    return scene.userData.airFx.toArray()
  }
  assert.deepEqual(effect('rainbow'),[1,0,0])
  assert.deepEqual(effect('fog'),[0,1,0])
  assert.equal(scene.children.length,0)
  assert.deepEqual(effect('downpour'),[0,0,1])
  const flakes=scene.getObjectByName('강수')
  assert.equal(flakes.material.uniforms.airFx.value,scene.userData.airFx)
  assert.equal(scene.userData.weather.y,1)
  assert.deepEqual(effect('blizzard'),[0,0,1])
  assert.deepEqual(effect('rain'),[0,0,0])
  assert.equal(flakes.visible,true)
  assert.deepEqual(effect('sun'),[0,0,0])
  assert.equal(flakes.visible,false)
  assert.equal(scene.children.length,1)
})

test('서로 다른 지역을 그릴 때 원점과 하늘 효과는 현재 맵만 따르며 실내에 남지 않는다',()=>{
  const time={value:0},player=new T.Group(),camera=new T.PerspectiveCamera(64,1,.1,90)
  const town=new T.Scene(),hall=new T.Scene(),effects=[]
  town.userData.mapOrigin=new T.Vector2(15,-38)
  town.userData.updateCover=hall.userData.updateCover=()=>false
  const weather=liveWeather(town,MAPS.village,time)
  const paint=makePainter({extensions:{has:()=>false},capabilities:{maxSamples:1},shadowMap:{},
    domElement:{width:320,height:180},setRenderTarget(){},
    render(world){
      if(world===town||world===hall)return
      const {airFx,mapOrigin}=world.children[0].material.uniforms
      effects.push([...airFx.value.toArray(),...mapOrigin.value.toArray()])
    }},time)
  try{
    weather.update({...sun,weather:'fog'},player.position)
    paint(town,camera,.5,0,player.position,player,false)
    weather.update({...sun,weather:'rainbow'},player.position)
    paint(town,camera,-.2,0,player.position,player,true)
    paint(hall,camera,-.2,0,player.position,player,true)
    assert.deepEqual(effects,[[0,1,0,15,-38],[1,0,0,15,-38],[0,0,0,0,0]])
  }finally{paint.dispose()}
})

test('강수는 한 번만 만들고 시점과 지역 변경 시 중복해서 그리지 않는다',()=>{
  const scene=new T.Scene(),time={value:0},p=new T.Vector3(7,2,3)
  assert.equal(liveWeather(scene,MAPS.cave,time),null)
  const fx=liveWeather(scene,MAPS.swamp,time)
  fx.update(sun,p)
  assert.equal(scene.children.length,0)
  fx.update(rain,p)
  const m=scene.getObjectByName('강수')
  assert.ok(m.visible&&m.geometry.isInstancedBufferGeometry)
  assert.equal(m.material.depthTest,true)
  assert.equal(m.material.depthWrite,false)
  assert.equal(m.material.uniforms.time,time)
  fx.hide()
  assert.equal(m.visible,false)
  p.set(4,5,8)
  fx.update(snow,p)
  assert.equal(m.visible,true)
  assert.equal(scene.children.length,1)
  assert.deepEqual(m.material.uniforms.center.value,p)
  assert.equal(m.material.uniforms.weather.value.y,1)
  fx.update(sun,p)
  assert.equal(m.visible,false)
  assert.equal(scene.userData.weather.z,.35)
})

test('균열 세 단계는 수면과 분리되며 넷째 구멍에서 첫 칸의 지형과 충돌이 복구된다',()=>{
  assert.equal(DRILL_MS,1200)
  const s={...fishingSample('idle',0),map:MAPS.summit,holding:null,cond:sun,
    player:{pos:{x:21.5*TILE,y:17.5*TILE},facing:'up',walkMs:0,moving:false},
    dyn:{holes:new Set(),tide:'high'}}
  const part=buildLiveScene(s),{scene,grid}=part
  try{
    const height=grid[16][21]
    const drill=scene.getObjectByName('얼음 깨기')
    const open=()=>scene.children.filter(o=>o.name==='얼음낚시 구멍'&&o.visible)
    assert.ok(Number.isFinite(height))
    assert.equal(scene.getObjectByName('눈발'),undefined)
    for(const [ms,stage] of [[0,0],[399,0],[400,1],[799,1],[800,2],[1199,2]]){
      assert.equal(drillStage(ms),stage)
      part.update({...s,drill:{tx:21,ty:16,ms}})
      assert.equal(drill.visible,true)
      assert.equal(drill.children.slice(0,3).filter(m=>m.visible).length,stage+1)
      assert.equal(open().length,0)
      assert.equal(grid[16][21],height)
      assert.ok(drill.position.equals(part.ground(21.5,16.5)))
    }
    let holes=[]
    for(const x of [21,22,23,24]){
      holes=addHole(holes,x,16)
      const next={...s,dyn:{...s.dyn,holes:new Set(holes)}}
      assert.equal(sceneKey(next),sceneKey(s))
      part.update(next)
      assert.equal(drill.visible,false)
      assert.equal(open().length,holes.length)
      assert.equal(grid[16][x],null)
      assert.ok(open().some(o=>o.position.equals(part.ground(x+.5,16.5))))
      assert.equal(open().at(-1).children[0].material.uniforms.clock.value,s.tMs/1000)
    }
    assert.equal(grid[16][21],height)
    assert.equal(open().length,3)
    part.update(s)
    assert.equal(open().length,0)
    assert.ok(part.coast.material.userData.bores.every(p=>p.x<0&&p.y<0))
    for(const x of [21,22,23,24])assert.ok(Number.isFinite(grid[16][x]))
  }finally{part.dispose()}
})

test('호숫가 경사에서도 균열은 얼음 위에 있고 수면과 찌는 같은 높이에 있다',()=>{
  const map=MAPS.summit,shape=regionShape('summit')
  const frame={...fishingSample('idle',0),map,holding:null,player:{...map.spawn,moving:false,walkMs:0}}
  const part=buildLiveScene(frame)
  try{
    const drill=part.scene.getObjectByName('얼음 깨기')
    const hole=part.scene.getObjectByName('얼음낚시 구멍')
    const point=new T.Vector3()
    let count=0
    for(const [ty,row] of map.rows.entries())for(const [tx,tile] of [...row].entries()){
      if(tile!=='i')continue
      count++
      part.update({...frame,drill:{tx,ty,ms:920}})
      drill.updateMatrixWorld(true)
      for(const m of drill.children){
        if(m.isInstancedMesh)continue
        const attr=m.geometry.attributes.position
        for(let i=0;i<attr.count;i++){
          point.fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld)
          const ground=part.ground(...shape.inverse(point.x,point.z))
          assert.ok(point.y>ground.y&&point.y-ground.y<.05)
        }
      }
      const dyn={holes:new Set([tx+','+ty]),tide:'high'}
      part.update({...frame,dyn})
      const bore=part.coast.material.userData.bores[0]
      assert.equal(bore.x,hole.position.x)
      assert.equal(bore.y,hole.position.z)
      const bobber={x:(tx+.5)*TILE,y:(ty+.5)*TILE}
      const target=part.landing({...frame,bobber,dyn})
      const water=hole.children[0].geometry.attributes.position
      for(let i=0;i<water.count;i++)assert.ok(Math.abs(hole.position.y+water.getY(i)-target.y)<1e-6)
    }
    assert.equal(count,453)
  }finally{part.dispose()}
})

test('늪지 등불은 밤에 켜지고 배경 지역으로 전환하면 숨는다',()=>{
  const scene=new T.Scene()
  scene.userData.marshLights=[[14,1,11],[22,1,12]]
  const weather=liveWeather(scene,MAPS.swamp,{value:0}),p=new T.Vector3()
  const lights=scene.getObjectByName('물안개 속 등불')
  weather.update(sun,p)
  assert.equal(lights.visible,false)
  weather.update({...rain,gameMinute:0},p)
  assert.equal(lights.visible,true)
  assert.equal(lights.count,2)
  weather.hide()
  assert.equal(lights.visible,false)
})
