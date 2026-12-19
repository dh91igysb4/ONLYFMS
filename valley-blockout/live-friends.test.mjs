import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {TILE,STATIC_DYNAMIC,tileAt} from '../src/games/fishing/map.ts'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {FOOTPRINT_MAX,FOOTPRINT_LIFE_MS} from '../src/games/fishing/footprints.ts'
import {friendsSample} from './audit/friends-sample.mjs'
import {garden,islandFrame} from './audit/isle-sample.mjs'
import {buildLiveScene} from './live-render.mjs'
import {roomAvatars} from './live-peers.mjs'
import {sandTrail} from './live-sand.mjs'

function camera(){
  const camera=new PerspectiveCamera(29,1.55,.05,180)
  camera.position.set(25,6,40)
  camera.lookAt(25,1,24)
  camera.updateMatrixWorld()
  return camera
}
const ground=(x,z)=>new Vector3(x,.35,z)

test('crossing players keep their own body, tool and face even if the book reverses order',()=>{
  const scene=new Scene(),peers=roomAvatars(scene,ground)
  const s=friendsSample('friends',230)
  peers.update(s)
  const rev=peers.revision
  const a=peers.get('friend-0'),b=peers.get('friend-1')
  const jacket=a.rig.pivot.getObjectByName('top:flannel')
  const hair=b.rig.pivot.getObjectByName('hair:long')
  assert.ok(jacket&&hair)
  peers.update({...s,others:s.others.slice().reverse(),tMs:410})
  assert.equal(peers.revision,rev)
  assert.equal(peers.get('friend-0').rig.pivot.getObjectByName('top:flannel'),jacket)
  peers.update(friendsSample('friends',570,{change:true}))
  assert.ok(a.rig.pivot.getObjectByName('top:gold-robe'))
  assert.equal(b.rig.pivot.getObjectByName('hair:long'),hair)
  assert.equal(b.rig.tool.userData.id,'rodSkin:ice')
  peers.update({...s,map:{id:'mine'}})
  assert.equal(scene.children.length,0)
})

test('a diagonal heading survives the room, but casting and swings still face the target',()=>{
  const scene=new Scene(),peers=roomAvatars(scene,ground),s=friendsSample('pier',1223)
  const o=s.others[0]
  const show=patch=>peers.update({...s,others:[{...o,act:'walk',heading:3,...patch}]})
  show({moving:true})
  const {pivot}=peers.get(o.id).rig
  assert.equal(pivot.rotation.y,-Math.PI/4)
  show({held:'pick',swingMs:85})
  assert.equal(pivot.rotation.y,0)
  show({act:'fish'})
  assert.equal(pivot.rotation.y,0)
  peers.clear()
})

test('a fishing visitor gets a line only with an actual float and releases resources on leave',()=>{
  const scene=new Scene(),peers=roomAvatars(scene,ground),c=camera()
  const f=friendsSample('pier',1210)
  const line=()=>scene.getObjectByName('낚시 · 찌와 줄')
  peers.update({...f,others:[{...f.others[0],cast:undefined,bobber:undefined}]})
  peers.fishing(c)
  assert.ok(!line())
  for(const [i,phase] of ['charging','waiting','waiting','bite','fighting'].entries()){
    const s=friendsSample('pier',2000+700*i,{phase})
    peers.update(s);peers.fishing(c)
    if(phase==='charging')continue
    assert.ok(line().visible)
    assert.equal(peers.get(s.others[0].id).motion.phase,phase)
    assert.equal(tileAt(s.map,Math.floor(s.others[0].bobber.x/TILE),Math.floor(s.others[0].bobber.y/TILE)),'water')
    scene.updateMatrixWorld()
    scene.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite)))
  }
  let disposed=0
  line().traverse(m=>m.geometry?.addEventListener('dispose',()=>disposed++))
  peers.update({...f,others:[]})
  assert.ok(disposed>0)
  assert.equal(scene.children.length,0)
})

test('tags track the current camera and rise above the trophy, including a vertical view',()=>{
  const f=friendsSample('friends',1750),part=buildLiveScene(f),size={w:528,h:350},c=camera()
  const tag=()=>part.nameAt('friend-2',c,size)
  try{
    part.update(f);part.fishing(f,c,null,false)
    const normal=tag()
    const s=friendsSample('brag',1800)
    part.update(s);part.fishing(s,c,null,false)
    assert.ok(tag().y<normal.y)
    c.position.set(25,16,24);c.lookAt(25,0,24);c.updateMatrixWorld()
    part.fishing(s,c,null,false)
    assert.ok(Number.isFinite(tag().y))
    c.lookAt(25,30,24);c.updateMatrixWorld()
    assert.equal(tag(),null)
    part.backdrop(4,f)
    assert.equal(tag(),null)
  }finally{part.dispose()}
})

test('sand follows the original cap and expiry, no accumulating meshes on a long walk',()=>{
  const f=friendsSample('sand',0),part=buildLiveScene(f)
  try{
    for(let i=0;i<35;i++)part.update({...f,tMs:i*50,player:{...f.player,pos:{x:(22+i*.44)*TILE,y:24.5*TILE}}})
    const traces=part.scene.children.filter(m=>m.name==='모래 발자국')
    assert.equal(traces.length,1)
    const m=traces[0],{color,position}=m.geometry.attributes
    assert.ok(position.array.every(Number.isFinite))
    const count=()=>Array.from({length:FOOTPRINT_MAX},(_,j)=>color.getW(j*color.count/FOOTPRINT_MAX)).filter(v=>v>0).length
    assert.equal(count(),FOOTPRINT_MAX)
    part.update({...f,tMs:1800+FOOTPRINT_LIFE_MS,player:{...f.player,pos:{x:(22+34*.44)*TILE,y:24.5*TILE}}})
    assert.equal(m.visible,false)
    part.update(f)
    assert.equal(count(),1)
    part.backdrop(3,f)
    assert.equal(m.visible,false)
  }finally{part.dispose()}
})

test('mud records bootprints only at low tide',()=>{
  const map=MAPS.tideflat
  const y=map.rows.findIndex((r,y)=>[...r].some((_,x)=>tileAt(map,x,y)==='mud'))
  const x=[...map.rows[y]].findIndex((_,i)=>tileAt(map,i,y)==='mud')
  for(const tide of ['high','low']){
    const f={map,dyn:{...STATIC_DYNAMIC,tide},tMs:0,player:{pos:{x:(x+.5)*TILE,y:(y+.5)*TILE}}}
    const scene=new Scene()
    sandTrail(scene,f,ground)?.update(f)
    assert.equal(!!scene.getObjectByName('모래 발자국'),tide==='low')
  }
})

test('only built island facilities produce steam or a night beam, also on friend visits',()=>{
  for(const [layout,night,guest,built] of [['crescent',true,false,true],['twin',false,true,true],['twin',true,true,true],['crescent',true,false,false]]){
    const f=islandFrame(garden(layout,8,4,false),{night,guest,owned:built?['lighthouse','spring']:[]})
    const p=buildLiveScene(f)
    let released=false
    try{
      p.update(f)
      const mist=p.scene.getObjectByName('온천 수증기'),beam=p.scene.getObjectByName('등대 회전 광선')
      assert.equal(!!beam,night&&built)
      assert.equal(!!mist,built)
      if(!built)continue
      mist.material.map.addEventListener('dispose',()=>{released=true})
      const before=mist.geometry.attributes.position.array.slice()
      const yaw=beam?.rotation.y
      p.update({...f,tMs:f.tMs+700})
      assert.notDeepEqual(mist.geometry.attributes.position.array,before)
      if(beam)assert.ok(Math.abs(beam.rotation.y-yaw-1)<1e-5)
    }finally{p.dispose()}
    assert.equal(released,built)
  }
})
