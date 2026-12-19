import {sceneAvatar} from './audit/scene-avatar.mjs'
import {decodeOutfit} from '../src/games/fishing/outfit.ts'
import {decodeFace} from './portrait-settings.mjs'
import {makeCandidate,castIds} from './fitting.mjs'
import {frameMeter,renderDensity,mobileProfile} from './render-budget.mjs'
import * as T from 'three'
import {walkGrid,stops} from './layout.mjs'
import {area,ids,names} from './areas.mjs'
import {exits} from './travel.mjs'
import {atlas} from './atlas.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {regionShape} from './region-shape.mjs'
import {regionViews,regionFrame,regionLimit,nearView} from './region-views.mjs'
import {center,joystickVector,moveKey,navigation,walkingHeight} from './free-walk.mjs'
import {tourMotion,tourShift} from './shore-routes.mjs'
import {createBorders} from './seam-view.mjs'
import {buildShore} from './shore-world.mjs'
import {mineVault} from './mine-vault.mjs'
import {eyeHeight} from './shore-walker.mjs'
import {makePainter} from './shore-look.mjs'
import {viewpoints as villageViews,follow,frameView,limitFocus as villageLimit,groundAxes,footprint,orbitRig,placeEye,arrivalYaw,mapBounds,overheadFrame,panExtent,placeOrbit} from './shore-camera.mjs'
import {cameraGestures} from './shore-gestures.mjs'
import {mouseLook} from './mouse-look.mjs'

const $=s=>document.querySelector(s),canvas=$('canvas'),hint=$('#hint')
let current,world,grid,points,nav,walker,scene,player,animate,viewpoints,shape
let region,links,triggers,nearby,guided,layout='crescent',home='home4'
const enter=$('#enter'),panel=$('#atlas')
document.body.classList.toggle('compactPlay',mobileProfile)
const options=new URLSearchParams(location.search)
const customFace=decodeFace(options.get('face'))
const casting=customFace?.body??options.get('fit'),attire=options.get('gear')==='1'?'outfit':'base'
const walkOutfit=options.has('wear')||!castIds.includes(casting)?decodeOutfit(options.get('wear')??'{}'):null
const editParams=new URLSearchParams()
if(customFace)editParams.set('face',options.get('face'))
else if(castIds.includes(casting))editParams.set('from',casting)
if(attire==='outfit')editParams.set('gear','1')
if($('#faceLink')&&editParams.size)$('#faceLink').href+='?'+editParams
const wardrobeLink=$('#wardrobeLink')
if(wardrobeLink&&options.size)wardrobeLink.href+='?'+options
const time={value:0}
const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
const showBudget=frameMeter(renderer)
const mapCamera=new T.OrthographicCamera(-1,1,1,-1,.1,180)
const walkCamera=new T.PerspectiveCamera(28,1,.12,140)
const eyeCamera=new T.PerspectiveCamera(66,1,.028,155)
const perspective=$('#perspective')
let eyeZoom=1,enteredEye=false
let camera=mapCamera
const paint=makePainter(renderer,time),ray=new T.Raycaster()
const borders=createBorders(makeBundle,renderer)
ray.layers.enable(1)
const lens=new T.Vector3()
const villageHashes=['overview','hall','shops','park','harbor']
let zoom=1,index=0,walking=false
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const orbit=orbitRig(),bearing=$('#bearing'),needle=$('#needle'),topView=$('#topView')
const mouse=mouseLook(canvas,{
  move(dx,dy){
    if(!orbit.firstPerson||panel.open)return
    orbit.mouse(dx,dy)
    dirty=true
  },
  change(locked){
    if(!walking||!orbit.firstPerson)return
    if(!locked)rememberView()
    if(!guided)walkHint()
  }
})
let paused=reduced.matches,dirty=true
let width,height,framing,pitch,bounds
const clamp=T.MathUtils.clamp,walkPitch=.61
const limitFocus=(...args)=>world.id?regionLimit(world,...args):villageLimit(...args)
function basePitch(){
  if(walking)return walkPitch
  return world.id&&!index&&width/height<1.35?.91:viewpoints[index][5]
}
function orient(){
  pitch=orbit.pitch(basePitch())
  const top=String(pitch===Math.PI/2)
  if(topView.getAttribute('aria-pressed')!==top)topView.setAttribute('aria-pressed',top)
  if(walking)walker.setView(orbit.yaw,pitch,orbit.firstPerson)
  const heading=orbit.heading+'°'
  if(bearing.textContent!==heading){
    bearing.textContent=heading
    needle.style.transform='rotate('+orbit.heading+'deg)'
  }
}
function placePlayer(){
  const [x,z]=shape?shape.point(...walker.pos):walker.pos,phase=Math.sin(Math.PI*walker.stride/.82)
  player.position.set(x,walkingHeight(world,grid,walker.pos),z)
  if(orbit.firstPerson)return
  if(player.stride!==walker.stride||player.model.rotation.y!==walker.angle)renderer.shadowMap.needsUpdate=true
  player.stride=walker.stride
  player.pose(walker.angle,phase,walker.stride)
}
function focusWalker(){
  placePlayer()
  borders.update(walker.pos,elapsed)
  lens.copy(player.position);lens.y+=.84
}
function resize(){
  width=canvas.clientWidth;height=canvas.clientHeight
  const density=renderDensity(width,height,devicePixelRatio)
  renderer.setSize(Math.round(width*density),Math.round(height*density),false)
  dirty=true
}
function rememberView(){
  const key=walking?(world.id?'walk/'+region:'walk'):world.id?'region/'+region+'/'+index:villageHashes[index]
  const params=new URLSearchParams()
  if(layout==='twin'||home!=='home4'){params.set('isle',layout);params.set('home',home)}
  orbit.save(params)
  const hash=!$('#compare').hidden?'#compare':'#'+key+(params.size?'?'+params:'')
  if(location.hash!==hash)history.replaceState(null,'',hash)
}
function updateCamera(dt){
  const yaw=orbit.yaw,s=Math.sin(yaw),c=Math.cos(yaw),up=Math.sin(pitch)
  if(scene.userData.orientRoom?.(yaw,pitch,orbit.firstPerson))renderer.shadowMap.needsUpdate=true
  if(orbit.firstPerson){
    camera=eyeCamera
    placeEye(camera,player.position,player.model.userData.eyeHeight??eyeHeight,yaw,pitch,width/height,eyeZoom,dt)
    lens.copy(camera.position)
    return
  }
  // Keep the shot's magnification and pivot stable as the view turns.
  const span=walking?Math.min(14,10.4*width/height,world.tiles[0].length+3):viewpoints[index][4]
  const fitPitch=scene.userData.orientRoom?pitch:basePitch()
  framing=!walking&&world.id?regionFrame(world,index,width/height,span,fitPitch,zoom,yaw):frameView(width,height,span,pitch,zoom)
  if(!walking){
    if(!index)framing=overheadFrame(framing,bounds,pitch,yaw,zoom)
    const [sx,sz]=panExtent(framing,basePitch(),index||zoom>1?pitch:basePitch(),yaw)
    const p=limitFocus(lens.x,lens.z,sx,sz,Math.PI/2)
    lens.x=p.x;lens.z=p.z
  }
  const {w,h}=framing
  camera=walking?walkCamera:mapCamera
  let distance=90
  if(walking){
    // A gentle perspective at walking distance. Keep the far ray aimed
    // down at shallow pitch so it still intersects the ground.
    const fov=Math.min(29*Math.PI/180,pitch*.79)
    walkCamera.fov=fov*180/Math.PI
    walkCamera.aspect=w/h
    distance=h/(2*Math.tan(fov/2))
    const {x,y,z}=player.position
    const [sx,sz]=footprint(w,h,pitch,yaw)
    const u=x-.34*s,v=z-.34*c
    // The five contiguous regions have scenery on both sides of their
    // shared edges. A per-map camera clamp would push in opposite directions.
    const goal=walker.region?{x:u,z:v}:limitFocus(u,v,sx,sz,Math.PI/2)
    // At a diagonal corner do not push the player off the short side of
    // the screen just to keep the whole backdrop inside the terrain.
    const shift=Math.hypot(goal.x-u,goal.z-v)
    const k=Math.min(1,.15*Math.min(w,h/up)/Math.max(.001,shift))
    lens.x=follow(lens.x,u+(goal.x-u)*k,dt)
    lens.z=follow(lens.z,v+(goal.z-v)*k,dt)
    lens.y=follow(lens.y,y+.84,dt*.65)
  }else Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2})
  camera.updateProjectionMatrix()
  placeOrbit(camera,lens,distance,yaw,pitch)
}
function compare(active){
  $('#compare').hidden=!active
  perspective.hidden=active
  $('#orbit').hidden=active
  $('#split').classList.toggle('active',active)
  $('#split').setAttribute('aria-pressed',String(active))
  $('#split').textContent=active?'비교 닫기':'원화 비교'
  if(active)hint.textContent='경계선을 좌우로 움직여 비교해 봐'
  else viewHint()
}
function viewHint(){
  hint.textContent=innerWidth<800||matchMedia('(pointer:coarse)').matches?'드래그로 회전 · 두 손가락으로 이동 및 확대':'드래그로 회전 · 우클릭 드래그로 이동 · 휠로 확대'
}
function focusShot(){
  const [,x,z,y]=viewpoints[index]
  const [u,v]=shape&&index?shape.point(x,z):[x,z]
  lens.set(u,y,v)
}
function syncPerspective(){
  const first=orbit.firstPerson
  if(!first)mouse.release()
  topView.hidden=first
  if(first)enteredEye=true
  perspective.classList.toggle('first',first)
  perspective.querySelector('span').textContent=first?'3인칭':'1인칭'
  perspective.title=first?'3인칭으로 돌아가기 (V)':'1인칭으로 걷기 (V)'
  player.visible=walking&&!first
  const data=scene.userData
  if(data.treeClearance)data.treeClearance.value=first?(region==='summit'?1.14:.77):0
  if(first&&data.mineLight&&!data.vault){
    data.vault=mineVault(world,data.mineLight)
    scene.add(data.vault)
  }
  if(data.vault)data.vault.visible=first
  renderer.shadowMap.needsUpdate=true
  dirty=true
}
function togglePerspective(event){
  cancelGesture()
  orbit.setFirstPerson(!orbit.firstPerson)
  if(orbit.firstPerson&&event.pointerType!=='touch')mouse.request()
  if(orbit.firstPerson&&!enteredEye&&!index&&!walker.active&&(!orbit.heading||region.startsWith('mine')&&Math.cos(orbit.yaw)>.75)){
    const [u,v]=center(world.start||[24,19])
    if(walker.pos[0]===u&&walker.pos[1]===v)faceEntrance()
  }
  if(!walking){show(0,true);return}
  // Preserve held controls, active routes and the player's exact coordinates.
  syncPerspective()
  orient();focusWalker()
  updateCamera(1)
  if(!guided)walkHint()
  rememberView()
}
perspective.onclick=togglePerspective
function faceEntrance(){
  orbit.arrive(arrivalYaw(grid,walker.pos,shape,nav))
  eyeZoom=1
}
function show(i,walk=false){
  resetStick()
  cancelGesture()
  clearRoute()
  if(walk&&!walking&&index!==0){
    const start=world.id?nearView(world,grid,viewpoints[index]):[null,points[0],[24,19],[37,7],points[2]][index]
    walker=tourMotion(region,center(start),nav,shape)
  }
  walking=walk;index=i;zoom=1;walker.stop()
  if(!walk){orbit.setFirstPerson(false);eyeZoom=1}
  syncPerspective()
  compare(false)
  document.body.classList.toggle('walk',walk)
  $('#walk').textContent=walk?'산책 종료':'산책 시작'
  $('#walk').setAttribute('aria-pressed',String(walk))
  for(const [j,b] of [...$('nav').children].entries())b.classList.toggle('active',!walk&&i===j)
  resize();orient()
  if(walk){
    walkHint()
    focusWalker()
  }else focusShot()
  updateCamera(1);checkExit()
  rememberView()
}
const mountAtlas=atlas({cancel:cancelInput,travel:id=>loadArea(id,walking,null,0,true),approach})
function makeBundle(id){
  const world=area(id,true),grid=walkGrid(world),links=exits(id,world,layout,home)
  const build=world.id?buildRegion:buildShore
  // Keep legacy face-only links intact. The outfit preview uses the same
  // fitted garments and joints as the live character, with tour movement.
  let rig
  if(walkOutfit){
    const avatar=sceneAvatar('game',customFace,true)
    avatar.setFrame({player:{pos:{x:0,y:0},facing:'down'},phase:'idle',outfit:walkOutfit})
    rig={pivot:avatar.pivot,pose:avatar.walkPose,dispose:avatar.dispose}
  }else rig=makeCandidate(casting,true,'game',attire,customFace)
  const view=build(world,time,links,undefined,rig)
  const points=world.id?[]:stops(world),triggers=links.slice()
  // The brook bed is visible to a ray through the planks. Use the same
  // walkable plane as the player's boots when picking the bridge deck.
  let deck=null
  if(id==='village'){
    const j=world.tiles.findIndex(row=>row.includes('bridge'))
    if(j>=0){
      const i=world.tiles[j].indexOf('bridge')
      deck=new T.Plane(new T.Vector3(0,1,0),-walkingHeight(world,grid,[i+.5,j+.5]))
    }
  }
  const pad=world.items.find(a=>a.kind==='pad')
  if(pad){
    const [dx,dz]=pad.front||[0,pad.d]
    triggers.push({x:pad.x+dx,z:pad.z+dz,kind:'pad',label:'지역 지도'})
  }
  return {...view,id,world,grid,links,points,triggers,deck,shape:regionShape(id),dispose:()=>disposeRegion(view.scene,view.player)}
}
function enterArea(id){
  region=id
  current=borders.enter(id)
  ;({world,grid,links,scene,player,animate,points,triggers,shape}=current)
  nav=navigation(grid)
  bounds=mapBounds(world,shape)
  viewpoints=world.id?regionViews(world,links):villageViews
  nearby=null;guided=null
  $('h1').textContent=names[id]
  document.title='펨타듀 밸리 · '+names[id]
  canvas.setAttribute('aria-label',names[id]+' 3D 전경')
  $('#split').hidden=!!world.id
  $('#edit').href='village.html#'+id
  $('nav').replaceChildren()
  viewpoints.forEach(([name],i)=>{
    const b=document.createElement('button')
    b.textContent=name;b.onclick=()=>show(i)
    $('nav').append(b)
  })
  mountAtlas(id,links,home)
}
function loadArea(id,walk=false,spawn=null,view=0,arriving=false){
  if(scene)cancelInput()
  if(id==='crescent'||id==='twin')layout=id
  if(id.startsWith('home'))home=id
  enteredEye=false
  enterArea(id)
  walker=tourMotion(id,center(spawn||world.start||[24,19]),nav,shape)
  if(walk&&orbit.firstPerson&&arriving)faceEntrance()
  walking=false;index=0
  show(viewpoints[view]?view:0,walk)
}
function followCrossing(){
  if(!walker.region||walker.region===region)return
  const [ox,oz]=tourShift(region,walker.region)
  lens.x-=ox;lens.z-=oz
  enterArea(walker.region)
  syncPerspective()
  walkHint()
  rememberView()
}
function clearRoute(){
  guided=null
  for(const b of $('#paths').children)b.classList.remove('active')
}
function approach(e){
  if(!walking)show(0,true)
  cancelInput()
  const target=center([e.x,e.z])
  if(walker.go(target,performance.now())||Math.hypot(target[0]-walker.pos[0],target[1]-walker.pos[1])<.01){
    guided=e
    $('#paths').children[links.indexOf(e)].classList.add('active')
    hint.textContent=e.label+' 쪽으로 걷는 중 · 방향키로 취소'
  }
  checkExit()
}
function checkExit(){
  let closest=null,min=1.46
  if(walking)for(const e of triggers){
    if(guided&&guided!==e)continue
    const dest=center([e.x,e.z])
    const dist=Math.hypot(dest[0]-walker.pos[0],dest[1]-walker.pos[1])
    if(dist<min&&(walker.canReach?.(dest)??nav.clear(walker.pos,dest))){closest=e;min=dist}
  }
  enter.hidden=!closest
  if(closest&&nearby!==closest){
    const action=closest.kind==='pad'?' 열기':tourShift(region,closest.to)?'까지 걷기':' 이동'
    enter.textContent=closest.label+action+(stick.offsetWidth?'':'  [E]')
  }
  nearby=closest
  if(guided&&closest&&!walker.active){clearRoute();walkHint()}
}
function cross(){
  if(!nearby||!walking)return
  if(nearby.kind==='pad')$('#atlasButton').click()
  else if(tourShift(region,nearby.to)){
    // The button takes the same walk as an uninterrupted key or stick.
    // Keep boats, distant passes and indoor doors on their original routes.
    if(walker.go(center(nearby.spawn),performance.now(),nearby.to)){
      clearRoute()
      walkHint()
      dirty=true
    }
  }
  else loadArea(nearby.to,true,nearby.spawn,0,true)
}
enter.onclick=cross
$('#split').onclick=()=>{
  const open=$('#compare').hidden
  orbit.reset()
  show(0);compare(open)
  if(open){$('#slider').value=50;$('#slider').oninput()}
  rememberView()
}
$('#slider').oninput=()=>$('#compare').style.setProperty('--cut',$('#slider').value+'%')
$('#walk').onclick=()=>show(0,!walking)
function pause(value){
  paused=value
  $('#pause').textContent=value?'움직임 켜기':'일시 정지'
  $('#pause').setAttribute('aria-pressed',String(value))
  dirty=true
}
$('#pause').onclick=()=>pause(!paused)
function scale(f){
  compareIfNeeded()
  if(orbit.firstPerson)eyeZoom=clamp(eyeZoom*f,.84,2.2)
  else zoom=clamp(zoom*f,walking?.62:1,walking?2.25:3.8)
  dirty=true
}
function compareIfNeeded(){if(!$('#compare').hidden){compare(false);rememberView()}}
$('#minus').onclick=()=>scale(.83)
$('#plus').onclick=()=>scale(1.21)
canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.0016))}
function turn(direction){
  orbit.turn(direction,reduced.matches)
  rememberView()
  dirty=true
}
function resetCamera(){
  cancelGesture()
  orbit.reset(undefined,orbit.firstPerson);zoom=eyeZoom=1
  if(!walking)focusShot()
  rememberView()
  dirty=true
}
$('#turnLeft').onclick=()=>turn(-1)
$('#turnRight').onclick=()=>turn(1)
$('#resetCamera').onclick=resetCamera
function toggleTop(){
  cancelGesture()
  orbit.toggleTop()
  rememberView()
  dirty=true
}
topView.onclick=toggleTop
window.onkeydown=e=>{
  if(panel.open)return
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(e.key==='Escape'&&document.pointerLockElement===canvas){mouse.release();return}
  if(e.key==='Escape'){orbit.reset();show(0);return}
  if((e.code==='KeyV'||e.code==='KeyF')&&$('#compare').hidden){
    if(!e.repeat)togglePerspective(e)
    return
  }
  if(e.code==='KeyT'&&$('#compare').hidden&&!orbit.firstPerson){
    if(!e.repeat)toggleTop()
    return
  }
  if($('#compare').hidden&&['KeyZ','KeyX','KeyR'].includes(e.code)){
    if(!e.repeat){
      if(e.code==='KeyR')resetCamera()
      else turn(e.code==='KeyZ'?-1:1)
    }
    return
  }
  if(e.code==='KeyE'&&!e.repeat){cross();return}
  const key=moveKey(e)
  if(!key||e.metaKey||e.ctrlKey||e.altKey||!$('#compare').hidden)return
  e.preventDefault()
  if(e.repeat)return
  if(!walking)show(0,true)
  clearRoute();walker.press(key,performance.now());dirty=true
  walkHint()
}
window.onkeyup=e=>{
  const key=moveKey(e)
  if(walking&&key){walker.release(key,performance.now());dirty=true}
}
const stick=$('#stick'),knob=$('#stick span')
let touch=null
function walkHint(){
  if(orbit.firstPerson){
    hint.textContent=stick.offsetWidth?'조이스틱으로 걷기 · 드래그로 둘러보기 · 두 손가락으로 확대':
      document.pointerLockElement===canvas?'WASD로 걷기 · 마우스로 둘러보기 · Esc 마우스 해제 · F로 3인칭 · E로 지역 이동':
      'WASD로 걷기 · 클릭해 마우스 고정 · 드래그로 둘러보기 · F로 3인칭'
    return
  }
  hint.textContent=stick.offsetWidth?'조이스틱·터치로 걷기 · 드래그로 회전 · 두 손가락으로 확대':'WASD·클릭으로 걷기 · 드래그로 회전 · E로 지역 이동'
}
function resetStick(){
  if(!touch)return
  const {id}=touch
  touch=null
  if(stick.hasPointerCapture(id))stick.releasePointerCapture(id)
  stick.classList.remove('held')
  knob.style.transform=''
  walker.steer(0,0,performance.now())
  dirty=true
}
stick.onpointerdown=e=>{
  if(!walking||touch||e.button!==0)return
  e.preventDefault()
  stick.setPointerCapture(e.pointerId)
  touch={id:e.pointerId,x:e.clientX,y:e.clientY,radius:stick.clientWidth*.34}
  stick.classList.add('held')
  clearRoute()
  walker.steer(0,0,performance.now())
  walkHint();dirty=true
}
stick.onpointermove=e=>{
  if(e.pointerId!==touch?.id)return
  const v=joystickVector(e.clientX-touch.x,e.clientY-touch.y,touch.radius)
  knob.style.transform='translate('+v.x*touch.radius+'px,'+v.y*touch.radius+'px)'
  walker.steer(v.x,v.y,performance.now())
  dirty=true
}
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
  if(e.pointerId===touch?.id)resetStick()
}
stick.oncontextmenu=e=>e.preventDefault()
function cancelInput(){mouse.release();resetStick();walker?.stop();clearRoute();cancelGesture();dirty=true}
window.onblur=cancelInput
document.addEventListener('visibilitychange',cancelInput)
function destination(e){
  const rect=canvas.getBoundingClientRect()
  const pointer={x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height}
  // Each layer has its own local camera. A shader trims the ground apron
  // at the shared edge, so reject the same hidden triangles on CPU picks.
  let hit,part
  for(const b of [current,...scene.userData.adjacent]){
    const {coast,models,bounds}=b
    ray.setFromCamera(pointer,camera)
    if(b!==current)ray.ray.origin.sub(b.offset)
    if(b.deck){
      const point=ray.ray.intersectPlane(b.deck,new T.Vector3())
      if(point&&b.world.tiles[Math.floor(point.z)]?.[Math.floor(point.x)]==='bridge'){
        const distance=point.distanceTo(ray.ray.origin)
        if(!hit||distance<hit.distance){hit={point,distance,object:coast};part=b}
      }
    }
    for(const pick of ray.intersectObjects([coast,...models,coast.userData.detail].filter(Boolean),false)){
      if(hit&&pick.distance>=hit.distance)break
      const {x,z}=pick.point
      if(pick.object===coast&&bounds&&(x<bounds.x||x>bounds.z||z<bounds.y||z>bounds.w))continue
      hit=pick;part=b;break
    }
  }
  if(!hit)return
  const {shape,world,links,points,triggers}=part
  const a=hit.object.userData.item
  let goal=shape?shape.inverse(hit.point.x,hit.point.z):[hit.point.x,hit.point.z]
  if(a&&!hit.object.userData.terrain){
    if(a.kind==='pier')goal=[clamp(hit.point.x,a.x+.42,a.x+a.w-.42),clamp(hit.point.z,a.z+.22,a.z+a.d-.22)]
    else if(a.kind==='boat')goal=points[2]
    else if(a.kind==='pad')goal=[triggers.at(-1).x,triggers.at(-1).z]
    else if(a.kind==='hall')goal=hit.point.x<11?points[6]:points[0]
    else if(a.kind==='gate'){
      const exit=links.find(e=>Math.abs(e.x-a.x)+Math.abs(e.z-a.z)===1)
      if(exit&&part===current){approach(exit);return}
      goal=exit?[exit.x,exit.z]:[a.x+a.front[0],a.z+a.front[1]]
    }
    else if(world.id&&a.front)goal=[a.x+a.front[0],a.z+a.front[1]]
    else goal=[a.x+Math.floor(a.w/2),a.z+a.d]
    if(a.kind!=='pier')goal=center(goal)
  }
  if(walker.go(goal,performance.now(),part.id)){
    clearRoute()
    walkHint()
    dirty=true
  }else hint.textContent='거기까지 이어진 길이 없어. 가까운 길을 눌러 봐.'
}
const cancelGesture=cameraGestures(canvas,{
  rotate(dx,dy){
    orbit.drag(dx,dy,width,height,basePitch())
    dirty=true
  },
  pan(dx,dy,pinching){
    if(orbit.firstPerson&&!pinching){orbit.drag(dx,dy,width,height);dirty=true}
    if(walking)return
    const [x,z]=groundAxes(dx*framing.w/width,dy*framing.h/height/Math.sin(pitch),orbit.yaw)
    lens.x-=x;lens.z-=z;dirty=true
  },
  scale,
  finish:rememberView,
  tap(e){
    if(orbit.firstPerson&&e.pointerType==='mouse')mouse.request()
    else if(walking&&!touch)destination(e)
  }
})
let last=0,elapsed=0,tail=0
function tick(now){
  requestAnimationFrame(tick)
  if(document.hidden||!dirty&&!walking&&paused)return
  if(!dirty&&!walking&&now-last<30)return
  const dt=last?Math.min(.104,(now-last)/1000):0
  last=now
  const turning=orbit.advance(dt)
  orient()
  if(walking){
    if(walker.active||dirty)tail=.94
    else tail=Math.max(0,tail-dt)
    if(paused&&!tail&&!dirty)return
    walker.tick(now);followCrossing();placePlayer();checkExit()
  }
  if(!paused)elapsed+=dt
  animate(elapsed)
  borders.update(walking?walker.pos:null,elapsed)
  updateCamera(dt)
  if(showBudget)renderer.info.reset()
  paint(scene,camera,pitch,orbit.yaw,lens,player)
  showBudget?.(now,scene)
  dirty=turning
}
window.addEventListener('resize',()=>{
  resetStick();cancelGesture();resize()
  if(walking)walkHint()
  else if($('#compare').hidden)viewHint()
})
new ResizeObserver(resize).observe(canvas)
pause(paused)
function fromAddress(){
  const [path,query]=location.hash.slice(1).split('?')
  const params=new URLSearchParams(query)
  const oldLayout=layout,oldHome=home
  layout=params.get('isle')==='twin'?'twin':'crescent'
  home=/^home[1-4]$/.test(params.get('home'))?params.get('home'):'home4'
  if(layout!==oldLayout||home!==oldHome)borders.clear()
  orbit.reset(params);eyeZoom=1
  const [mode,key,shot]=path.split('/')
  const start=villageHashes.indexOf(mode)
  const id=key||mode
  if(panel.open)panel.close()
  const view=mode==='region'&&/^\d$/.test(shot)?Number(shot):Math.max(0,start)
  loadArea(start<0&&ids.includes(id)?id:'village',mode==='walk',null,view,!params.has('yaw')&&!params.has('look'))
  // Gallery links may include a camera pivot or a legal walking tile.
  // Validate again here so a stale link cannot put a walker inside a wall.
  if((world.id||walking)&&params.has('frame')){
    const [scale,...target]=params.get('frame').split(',').map(Number)
    if(scale>=.62&&scale<=3.8&&target.every(Number.isFinite)){
      if(walking&&target.length===2&&target.every(Number.isInteger)&&grid[target[1]]?.[target[0]]!=null){
        const goal=center(target)
        if(nav.path(walker.pos,goal).length){
          walker=tourMotion(region,goal,nav,shape)
          orient();focusWalker()
          checkExit()
        }
      }else if(!walking&&target.length===3&&target[1]>=-1&&target[1]<=8)lens.set(...target)
      zoom=clamp(scale,.62,walking?2.25:3.8)
      updateCamera(1);dirty=true
      const address=new URL(location.href)
      const [current,query]=address.hash.split('?')
      const search=new URLSearchParams(query)
      search.set('frame',params.get('frame'))
      history.replaceState(null,'',current+'?'+search)
    }
  }
  if(mode==='compare')$('#split').click()
}
window.addEventListener('hashchange',fromAddress)
fromAddress()
requestAnimationFrame(tick)
