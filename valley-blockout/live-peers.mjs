import * as T from 'three'
import {TILE} from '../src/games/fishing/map.ts'
import {sceneAvatar} from './audit/scene-avatar.mjs'
import {castPosition,catchDisplay,fishingFX} from './live-fishing.mjs'

// peersAt sorts by the interpolated y coordinate. Clothing, animation clocks
// and equipment belong to the person, never to a place in that array.
export function roomAvatars(scene,ground,water){
  const actors=new Map()
  let revision=0,frame=0
  function remove(id,actor){
    actor.tackle?.dispose()
    actor.display.clear()
    scene.remove(actor.rig.pivot)
    actor.rig.dispose()
    actors.delete(id)
    revision++
  }
  function clear(){
    for(const [id,actor] of actors)remove(id,actor)
  }
  function update(s){
    frame++
    const others=s.map.id==='mine'?[]:s.others??[]
    for(const [index,o] of others.entries()){
      const id=o.id??index
      let a=actors.get(id)
      if(!a){
        a={rig:sceneAvatar(),display:catchDisplay(scene)}
        a.rig.pivot.name='같은 지역의 친구'
        actors.set(id,a)
        scene.add(a.rig.pivot)
      }
      a.frame=frame
      const phase=o.act==='fish'?(o.cast??'waiting'):'idle'
      const previous=a.rig.revision
      // A visitor entering mid-cast sees a settled float. Only replay the
      // launch when a change to waiting was received while both were here.
      if(a.phase!==phase||s.tMs<a.start){
        a.start=s.tMs-(!a.phase&&phase==='waiting'?1100:0)
        a.phase=phase
      }
      const motion={...o,player:o,map:s.map,dyn:s.dyn,phase,tMs:s.tMs,phaseMs:s.tMs-a.start}
      a.motion=motion
      const state=a.rig.setFrame(motion)
      a.rig.pivot.position.copy(ground(state.x,state.z))
      a.rig.pose()
      if(a.rig.revision!==previous||a.yaw!==state.yaw||a.action!==phase||a.holding!==o.holding||a.holdingShiny!==o.holdingShiny)revision++
      a.yaw=state.yaw;a.action=phase;a.holding=o.holding;a.holdingShiny=o.holdingShiny
    }
    for(const [id,a] of actors)if(a.frame!==frame)remove(id,a)
  }
  function fishing(camera){
    for(const a of actors.values()){
      const {rig,motion:s}=a,feet=rig.pivot.position
      if(s.act==='fish'&&!s.holding&&s.bobber&&rig.motion){
        a.tackle??=fishingFX(scene)
        const target=castPosition(s,ground,water,rig.pivot.rotation.y)
        a.tackle.update(s,rig,camera,feet,target,false)
      }else a.tackle?.hide()
      a.display.update(s.holding,camera,feet,s.tMs/1000,false,{shiny:s.holdingShiny})
    }
  }
  return {update,clear,fishing,get:id=>actors.get(id),get revision(){return revision}}
}

// Derive the label from this frame's camera and the actual head and catch.
// Screen-up clearance also works when looking straight down into a hat.
export function nameProjector(){
  const box=new T.Box3(),point=new T.Vector3(),clip=new T.Matrix4()
  return (actor,camera,size,first)=>{
    if(!actor)return null
    const {rig,display}=actor
    const trophy=display.trophy
    if(first&&!trophy)return {x:size.w*.5,y:size.h*.26}
    const head=rig.head
    head.updateWorldMatrix(true,true)
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const at=trophy?trophy.position:point.setFromMatrixPosition(head.matrixWorld)
    point.copy(at).applyMatrix4(camera.matrixWorldInverse)
    if(point.z>=-camera.near||point.z<-camera.far)return null
    point.applyMatrix4(camera.projectionMatrix)
    if(Math.abs(point.x)>1||Math.abs(point.y)>1.15)return null
    const x=point.x
    box.setFromObject(head).applyMatrix4(clip)
    const top=trophy?Math.max(first?-1:box.max.y,point.y+display.halfHeight(camera)):box.max.y
    return {x:(1+x)*size.w/2,y:(1-top)*size.h/2-3}
  }
}
