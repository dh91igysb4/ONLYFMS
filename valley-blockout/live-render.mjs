import * as T from 'three'
import {createBorders} from './seam-view.mjs'
import {buildHorizon} from './horizon.mjs'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {isWalkable,TILE} from '../src/games/fishing/map.ts'
import {nightLevel,isWet} from '../src/games/fishing/clock.ts'
import {liveWorld,sceneKey} from './live-world.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {buildShore} from './shore-world.mjs'
import {regionShape} from './region-shape.mjs'
import {walkingHeight} from './free-walk.mjs'
import {surface} from './layout.mjs'
import {installWindowLight} from './hall-paint.mjs'
import {makeBuilding} from './buildings.mjs'
import {placeOrbit,placeEye} from './shore-camera.mjs'
import {eyeHeight} from './shore-walker.mjs'
import {makePainter} from './shore-look.mjs'
import {daylightRig} from './day-cycle.mjs'
import {renderDensity,frameMeter,mobileProfile,withRenderBudget} from './render-budget.mjs'
import {terrainSampler} from './watershed.mjs'
import {catchDisplay,fishingFX,castPosition} from './live-fishing.mjs'
import {sandTrail} from './live-sand.mjs'
import {roomAvatars,nameProjector} from './live-peers.mjs'
import {ease} from './fishing-motion.mjs'
import {openingLeaves} from './isle-garden.mjs'
import {editProjection,isleEditor} from './isle-edit.mjs'
import {gatherEffects} from './gather-effects.mjs'
import {farmEffects} from './farm-effects.mjs'
import {sceneAvatar} from './audit/scene-avatar.mjs'
import {drawLand} from './live-land.mjs'
import {drawTown} from './live-town.mjs'
import {mineVault} from './mine-vault.mjs'
import {iceFishing} from './ice-fishing.mjs'
import {liveWeather} from './weather.mjs'
import {isleSnapshots} from './isle-preview.mjs'
import {shadowCache} from './shadow-cache.mjs'

const {clamp}=T.MathUtils

export function buildLiveScene(frame,time={value:0}){
  const {world,grid,links}=liveWorld(frame)
  const shape=regionShape(world.id)
  const rig=sceneAvatar()
  rig.setFrame(frame)
  const build=world.id?buildRegion:buildShore
  const {scene,coast,player,animate}=build(world,time,links,undefined,rig)
  const ground=(x,z)=>{
    x=clamp(x,0,frame.map.w-.001);z=clamp(z,0,frame.map.h-.001)
    const [u,v]=shape?shape.point(x,z):[x,z]
    const y=walkingHeight(world,grid,[x,z])??surface(world,Math.floor(x),Math.floor(z))
    return new T.Vector3(u,y,v)
  }
  for(const [i,a] of (world.backdropLots??[]).entries()){
    const model=makeBuilding(a.name)
    model.position.set([1,10,18,29,36,42,49,56][i],2.2,-5.4-(i%2))
    model.userData.border=4
    scene.add(model)
  }
  const water=coast.geometry?.attributes.mask||coast.geometry?.attributes.coast?terrainSampler(coast.geometry,shape):null
  const trail=sandTrail(scene,frame,ground,water)
  const landing=s=>castPosition(s,ground,water,rig.pivot.rotation.y)
  const land=drawLand(world,scene,time,frame)
  const town=drawTown(world,scene,time,frame)
  const weather=liveWeather(scene,frame.map,time)
  if(weather)installWindowLight(scene)
  const ice=world.id==='summit'?iceFishing(scene,ground,time,shape,coast.material.userData.bores):null
  // Everything built so far is scenery for the shadow cache. The player and
  // what is added below (friends, tackle, catches, effects) moves.
  scene.userData.fixedShadow=new Set(scene.children.filter(o=>o!==player))
  let oldHoles=frame.dyn?.holes
  function updateIce(s){
    // Game replaces the immutable set on opening/refreezing. Update only
    // the affected terrain samples, without rebuilding the mountain.
    const next=s.dyn?.holes
    if(oldHoles!==next){
      for(const key of new Set([...(oldHoles??[]),...(next??[])])){
        const [x,z]=key.split(',').map(Number)
        grid[z][x]=isWalkable(frame.map,x,z,s.opened,s.dyn)?surface(world,x,z):null
      }
      world.live={...world.live,dyn:s.dyn}
      oldHoles=next
    }
    ice(s)
  }
  const daylight=frame.map.indoor?null:daylightRig(scene)
  // Reuse the effects on the current map. A neighbouring map needs no
  // tackle, actors or catch until it becomes the active scene.
  let tackle
  const display=catchDisplay(scene,true)
  const gathering=frame.map.id==='mine'||frame.map.id==='forest'?gatherEffects(scene,rig,ground):null
  const farm=frame.map.id==='farm'?farmEffects(scene,rig,ground):null
  const opening=frame.map.id==='isle'?openingLeaves(scene,ground):null
  let editor
  const peers=roomAvatars(scene,ground,water)
  const local={rig,display},tag=nameProjector()
  function landscape(t,s){
    animate(t)
    land?.(t,s)
    town?.(t,s)
    if(ice)updateIce(s)
    const dark=nightLevel(s.cond.gameMinute),wet=isWet(s.cond.weather)
    scene.userData.roomWeather?.(dark,wet)
    scene.userData.windowLight?.(dark,wet?1:0)
    daylight?.(s.cond)
  }
  function update(s){
    landscape(s.tMs/1000,s)
    const state=rig.setFrame(s)
    player.position.copy(ground(state.x,state.z))
    weather?.update(s.cond,player.position)
    rig.pose()
    farm?.update(s.farmAction)
    gathering?.update(s)
    if(s.edit)editor??=isleEditor(scene,world,ground)
    editor?.(s.edit)
    opening?.(s.island?.opening)
    peers.update(s)
    trail?.update(s)
  }
  function fishing(s,camera,target,first){
    const m=rig.motion
    if(m&&!m.trophy&&!tackle)tackle=fishingFX(scene)
    tackle?.update(s,rig,camera,player.position,target,first)
    display.update(m?.trophy,camera,player.position,s.tMs/1000,first,{
      landing:target,lift:m?.lift,age:s.phase==='caught'?s.phaseMs:undefined,
      shiny:s.holding?s.holdingShiny:s.caughtShiny
    })
    peers.fishing(camera)
  }
  function dispose(){
    display.clear()
    gathering?.clear()
    farm?.clear()
    tackle?.dispose()
    peers.clear()
    disposeRegion(scene,player)
  }
  return {id:frame.map.id,scene,coast,player,world,grid,links,update,dispose,ground,rig,fishing,landing,
    get peerRevision(){return peers.revision},
    nameAt(id,camera,size,first){return tag(id===null?local:peers.get(id),camera,size,first&&id===null)},
    backdrop(t,s){
      display.clear()
      gathering?.clear()
      farm?.clear()
      tackle?.hide()
      peers.clear()
      weather?.hide()
      trail?.clear()
      landscape(t,s)
    }}
}

function adjacentFrame(s,id,region){
  if(id===s.map.id)return s
  return {map:MAPS[id],opened:s.opened,cond:s.cond,dyn:s.dyn,teleporterOn:false,
    phase:'idle',player:MAPS[id].spawn,tMs:s.tMs,...region?.(id)}
}

// A single renderer lives for the duration of a mounted game. The game owns
// requestAnimationFrame, inputs, transitions and the server view throughout.
export function createLiveRenderer(canvas,quality=mobileProfile?'low':'high'){
  let low=quality==='low'
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  const shadows=shadowCache(renderer)
  // /world/fishing?stats=1 shows FPS, frame time and draw calls on the device.
  const meter=frameMeter(renderer)
  const time={value:0}
  const createPainter=()=>withRenderBudget(low,()=>makePainter(renderer,time))
  let paint=createPainter()
  const orbit=new T.PerspectiveCamera(29,1,.05,180)
  const plan=new T.OrthographicCamera(-1,1,1,-1,.05,88)
  const pivot=new T.Vector3()
  let active,key,map,width,height,first,previousPose,previousScenery,settle,frame,region
  const forArea=id=>adjacentFrame(frame,id,region)
  const borders=createBorders(id=>{
    const state=forArea(id)
    const part=buildLiveScene(state,time)
    part.key=sceneKey(state)
    part.animate=t=>part.backdrop(t,frame)
    return part
  },renderer,id=>buildHorizon(forArea(id),time))
  function matches(part){
    const state=forArea(part.id)
    return state.map===(part.distant?part.map:part.world.live.map)&&sceneKey(state)===part.key
  }
  function drop(){
    borders.clear()
    active=map=key=frame=region=null
  }
  function render(s,size,view={}){
    if(renderer.getContext().isContextLost())throw Error('WebGL context lost')
    if(meter)renderer.info.reset()
    frame=s;region=view.region
    const next=sceneKey(s)
    if(!active||map!==s.map||key!==next){
      active=borders.enter(s.map.id,matches)
      map=s.map;key=next
      renderer.shadowMap.needsUpdate=true
    }
    const {scene,player,ground,world,rig}=active
    const w=canvas.clientWidth||size.w,h=canvas.clientHeight||size.h
    if(width!==w||height!==h){
      width=w;height=h
      // Only reduce the 3D surface. The text, controls and hit tests stay at native scale.
      const dpr=low?Math.min(1.5,devicePixelRatio*.85):devicePixelRatio
      const density=renderDensity(w,h,dpr)
      renderer.setSize(Math.round(w*density),Math.round(h*density),false)
    }
    active.update(s)
    const camera=s.edit?plan:orbit
    let yaw=s.edit?0:(s.rot?.deg??0)*Math.PI/180
    const eye=!s.edit&&!!view.first&&!view.focus
    const cast=rig.motion&&!rig.motion.trophy
    const target=active.landing(s)
    const striking=s.swingMs!=null&&(s.held==='axe'||s.held==='pick')
    // The game supplies a manual lens. Only unattended previews follow the cast or tool.
    const autoEye=eye&&view.pitch==null
    let pitch=view.pitch??(eye?.22:.81)
    if(autoEye&&striking)pitch+=(s.held==='axe'?.162:.336)*Math.sin(Math.PI*s.swingMs/300)**2
    if(autoEye&&s.farmAction){
      const bend=s.farmAction.kind==='sow'||s.farmAction.kind==='harvest'
      pitch+=(bend?.503:.176)*Math.sin(Math.PI*s.farmAction.t)**2
    }
    if(autoEye&&(cast||s.phase==='caught')){
      const p=player.position
      yaw=target?Math.atan2(p.x-target.x,p.z-target.z):rig.pivot.rotation.y+Math.PI
      const drop=p.y+(player.model.userData.eyeHeight??eyeHeight)-(target?.y??p.y)
      pitch=target?clamp(Math.atan2(drop,Math.hypot(p.x-target.x,p.z-target.z))*.77,.29,.95):.345
    }
    const x=s.player.pos.x/TILE,z=s.player.pos.y/TILE
    borders.update(!s.edit&&(view.connect??!view.focus)?[x,z]:null,s.tMs/1000,matches)
    for(const part of scene.userData.adjacent)if(part.distant)part.light(s.cond)
    const p=player.position
    // A stationary angler's arms and rod still cast a moving shadow.
    const castingPose=rig.motion||s.farmAction?Math.floor(s.tMs/(w<720?220:110)):0
    // Farm machines turn inside the scenery itself, so they redraw it all.
    const turning=scene.userData.farmMotion?.length?Math.floor(s.tMs/(w<720?400:211)):0
    const pose=[p.x,p.z,s.player.facing,s.player.heading,s.phase,rig.revision,active.peerRevision,castingPose].join(',')
    const scenery=[eye,!!s.edit,turning].join(',')
    if(scenery!==previousScenery){
      renderer.shadowMap.needsUpdate=true
      previousScenery=scenery
      first=eye
    }
    if(pose!==previousPose||s.swingMs!=null||s.others?.some(o=>o.moving||o.swingMs!=null)){
      // Only the people and their gear moved: redraw them over the cached
      // scenery. Once they settle, redraw everything once, so any change to
      // the scenery during the action (a felled tree, a broken rock) shows.
      renderer.shadowMap.movers=scene
      previousPose=pose
      settle=true
    }else if(settle){
      renderer.shadowMap.needsUpdate=true
      settle=false
    }
    rig.setEye(eye)
    player.visible=(!eye||!!cast||!!s.farmAction||striking)&&!view.hidePlayer
    const data=scene.userData
    if(data.treeClearance)data.treeClearance.value=eye?.8:0
    if(eye&&data.mineLight&&!data.vault){
      data.vault=mineVault(world,data.mineLight)
      scene.add(data.vault)
    }
    if(data.vault)data.vault.visible=eye
    if(s.edit)pitch=Math.PI/2
    if(data.orientRoom?.(yaw,pitch,eye))renderer.shadowMap.needsUpdate=true
    pivot.copy(p)
    pivot.y+=.78
    if(!eye&&!view.focus&&target&&(cast||s.phase==='caught')){
      // Keep the water clear of the HUD even on a narrow phone.
      const move=s.phase==='waiting'?ease(rig.motion.ms/440):s.phase==='lost'||s.phase==='caught'?1-ease((s.phaseMs??600)/485):1
      pivot.lerp(target,.38*move)
    }
    if(view.focus){
      pivot.copy(ground(...view.focus))
      pivot.y=view.y??pivot.y+.4
    }
    let editAt
    if(s.edit)editAt=editProjection(camera,world.id,s.camera,size,pivot)
    else if(eye){
      placeEye(camera,p,player.model.userData.eyeHeight??eyeHeight,yaw,pitch,w/h,1,1)
      const back=s.phase==='charging'?ease((s.phaseMs??0)/245):s.phase==='waiting'?1-ease((s.phaseMs??600)/222):0
      if(autoEye&&back){
        camera.position.x+=Math.sin(yaw)*.22*back
        camera.position.z+=Math.cos(yaw)*.22*back
        camera.updateMatrixWorld()
      }
    }else{
      camera.fov=29
      camera.aspect=w/h
      const span=view.span??clamp(size.h/TILE*.8,9.2,16)
      const across=target?Math.abs((target.x-p.x)*Math.cos(yaw)-(target.z-p.z)*Math.sin(yaw)):0
      const vertical=Math.max(span,across*1.99/(w/h))
      const distance=vertical/(2*Math.tan(camera.fov*Math.PI/360))
      camera.updateProjectionMatrix()
      placeOrbit(camera,pivot,distance,yaw,pitch)
    }
    active.fishing(s,camera,target,eye)
    paint(scene,camera,pitch,yaw,pivot,player,eye)
    meter?.(performance.now(),scene,borders.residents)
    const project=v=>{
      const a=v.project(camera)
      return {x:(1+a.x)*size.w/2,y:(1-a.y)*size.h/2}
    }
    const at=(x,y,dy=0)=>{
      const v=ground(x/TILE,y/TILE)
      v.y+=dy
      return project(v)
    }
    const tip=rig.tool?.userData.lineTip
    const headY=eye?size.h*.32:project(p.clone().add(new T.Vector3(0,1.89,0))).y
    const nameAt=id=>active.nameAt(id,camera,size,eye)
    return {at,editAt,nameAt,fishing3D:true,weather3D:true,headY:Math.round(headY),tip:tip&&!eye?project(rig.tool.localToWorld(new T.Vector3(...tip))):null,
      foot:eye?{x:size.w/2,y:size.h*.72}:project(p.clone()),first:eye}
  }
  const preview=isleSnapshots(renderer)
  function setGraphicsQuality(value){
    const next=value==='low'
    if(next===low)return
    // Sample counts, shadow maps and geometry detail are fixed at creation.
    // Retain the context, cameras and game loop, but rebuild all resident areas.
    preview.clear()
    drop()
    paint.dispose()
    low=next
    paint=createPainter()
    width=height=0
    renderer.shadowMap.movers=null
    renderer.shadowMap.needsUpdate=true
  }
  return {
    render:(s,size,view)=>withRenderBudget(low,()=>render(s,size,view)),
    previewIsle:options=>withRenderBudget(low,()=>preview(options)),
    setGraphicsQuality,drop,
    dispose(){
      meter?.dispose()
      preview.clear()
      drop()
      shadows.dispose()
      paint.dispose()
      renderer.dispose()
    }
  }
}
