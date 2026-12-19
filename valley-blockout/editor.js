import {center,moveKey,motion,navigation,speed,walkingHeight} from './free-walk.mjs'
import {makeCoast,makeBanks,dressing} from './coast.mjs'
import {propLibrary,propId,placeProp} from './scenery.mjs'
import {makeAngler} from './shore-walker.mjs'
import {landscape} from './landscape.js'
import * as T from 'three'
import {buildings,makeBuilding} from './buildings.mjs'
import {makeHall} from './hall.mjs'
import {ids,names,groups,area} from './areas.mjs'
import {updateScenery,updateBuildings,updateHall,materials,surface,toggleCottages,floorAt,overlap,walkGrid,route,stops,cells} from './layout.mjs'
const $=s=>document.querySelector(s), canvas=$('canvas'), status=$('#status'), hint=$('#hint')
const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,250)
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const sun=new T.DirectionalLight(0xffeed2,2.2)
sun.position.set(-8,58,38)
sun.target.position.set(24,0,18)
Object.assign(sun.shadow.camera,{left:-42,right:42,top:42,bottom:-42,near:1,far:125})
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
sun.shadow.bias=-.00045
sun.shadow.normalBias=.022
scene.add(sun,sun.target,new T.HemisphereLight(0xfffcf5,0xc4daee,1.83))
const cube=new T.BoxGeometry(),mat=new T.MeshStandardMaterial({roughness:1})
const terrain=new T.InstancedMesh(cube,mat,10000), blocks=new T.InstancedMesh(cube,mat,8500)
const matrix=new T.Matrix4(), tint=new T.Color()
for(const mesh of [terrain,blocks]){
  scene.add(mesh)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.userData.ids=[]
}
function add(mesh,id,x,y,z,w,h,d,c){
  const n=mesh.count++
  mesh.setMatrixAt(n,matrix.makeScale(w,h,d).setPosition(x+w/2,y+h/2,z+d/2))
  mesh.setColorAt(n,tint.setHex(c))
  mesh.userData.ids[n]=id
}
function finish(mesh){
  mesh.instanceMatrix.needsUpdate=true
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  mesh.computeBoundingSphere()
}
const lines=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({transparent:true,opacity:.32,color:0x274f4d}))
lines.visible=false
scene.add(lines)
const storageKey=id=>'valley-relief-2-'+id
const previousKey=id=>id==='village'?'valley-f-layout-1':'valley-area-1-'+id
let current='village',W=48,D=36,world=area(current),history=[],mode='move',brush='path',selected=null,drag=null,grid,points
const sessions=new Map()
function load(id,key=storageKey(id)){
  const fresh=area(id)
  try{
    const saved=JSON.parse(localStorage.getItem(key))
    if(!saved||saved.tiles.length!==fresh.tiles.length||saved.tiles[0].length!==fresh.tiles[0].length)return fresh
    if(id==='village'){
      updateHall(saved)
      for(const a of saved.items)if(/^주택 [ABC]$/.test(a.name))a.kind='cottage'
      updateBuildings(saved,fresh)
      updateScenery(saved,fresh)
      if(!saved.hiddenCottages&&!saved.items.some(a=>a.kind==='cottage')){
        saved.hiddenCottages=fresh.items.filter(a=>a.kind==='cottage')
        if(saved.hiddenCottages.every(a=>cells(a).every(([x,z])=>saved.tiles[z][x]==='grass')))toggleCottages(saved)
      }
    }
    return saved
  }catch{return fresh}
}
const proposals={
  '건조막':'등대 옆 장식 · 생선 가공 기능 없음',
  '쉼터':'큰 나무 아래 모이는 자리 · 회복 기능 없음',
  '벤치':'쉼터 주변의 장식 · 앉기 기능 없음',
  '카페':'거리 풍경용 건물 · 주문 기능 없음',
  '생선 가게':'어촌 분위기용 건물 · 판매는 회관 1층 자판기',
  '창고':'어구 보관소 외관 · 개인 보관은 회관 1층 냉장고',
  '가판대':'야외 장터 분위기용 장식 · 거래 기능 없음'
}
const original={
  '마을회관':'1층 상점·보관함·옷 가게 등 / 2층 전시관',
  '등대':'마을 금고와 공동 기부',
  '동상':'마을 금고 후원 1위 기념',
  '낚시 부두':'부두 낚시',
  '선착장':'섬으로 가는 배 탑승',
  '섬 배':'섬으로 이동',
  '순간이동기':'해금한 지역 사이를 이동'
}
let zoom=1,angle=0,pan=new T.Vector3(),labels=false
const target=new T.Vector3(24,1.6,17),up=new T.Vector3(0,1,0)
const prop=propLibrary()
const coast=new T.Group()
scene.add(coast)
let coastKey=''
function refreshCoast(){
  terrain.visible=current!=='village'
  coast.visible=!terrain.visible
  if(!coast.visible)return
  const key=JSON.stringify([world.tiles,world.items])
  if(coastKey===key)return
  coastKey=key
  coast.traverse(m=>{
    if(m.isInstancedMesh)m.dispose()
    else if(m.isMesh&&!m.userData.shared){m.material.dispose();m.geometry.dispose()}
  })
  coast.clear()
  coast.add(makeCoast(world),makeBanks(world),dressing(world,prop))
}
function ground(){
  refreshCoast()
  terrain.count=0
  const verts=landscape(world,(...args)=>add(terrain,...args))
  finish(terrain)
  lines.geometry.dispose()
  lines.geometry=new T.BufferGeometry()
  lines.geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3))
}
const cream=0xffedcf,brown=0x8c5d46,red=0xe55c41,navy=0x38536a
const hallShell=makeHall()
const models=new Map(buildings.map(([,name])=>[name,makeBuilding(name)]))
const structures=[hallShell,...models.values()]
scene.add(...structures)
const props=[]
function assets(){
  for(const model of structures)model.visible=false
  blocks.count=0
  let used=0
  world.items.forEach((a,id)=>{
    const {x,z,w,d,h,color:c,kind:k}=a
    if(angle===3&&k!=='hall'&&z>=world.items.find(b=>b.kind==='hall').z+4)return
    const y=k==='pier'?0:floorAt(world,a)
    const key=current==='village'&&propId(a)
    if(key){
      const src=prop(key,k==='tree'||k==='rock'?id%4:0)
      let instance=props[used]
      if(!instance){
        instance=src.clone();scene.add(instance);structures.push(instance);props.push(instance)
      }
      used++
      instance.geometry=src.geometry;instance.material=src.material;instance.name=src.name
      placeProp(instance,a,id,y)
      return
    }
    const model=current==='village'&&models.get(a.name)
    if(model){
      model.visible=true
      model.userData.id=id
      model.position.set(x,y,z)
      return
    }
    const box=(l,b,t,width,height,depth,col)=>add(blocks,id,x+l,y+b,z+t,width,height,depth,col)
    const slab=(b,height,col)=>box(0,b,0,w,height,d,col)
    switch(k){
      case 'hall':{
        const scale=w/14
        hallShell.visible=true
        hallShell.userData.id=id
        hallShell.scale.setScalar(scale)
        hallShell.position.set(x,y,z+d-5*scale)
        // The shallow paved apron meets both canopies on the south façade.
        box(0,0,d-.97,w,.03,.97,0xcac6b8)
        break
      }
      case 'house':
        slab(0,h-.62,cream)
        box(-.12,h-.62,-.13,w+.24,.32,d+.26,c)
        box(0,h-.3,.36,w,.3,d-.72,c)
        box(.15,h,.86,w-.3,.26,d-1.72,c)
        box(w*.5-.45,0,d-.02,.9,1.2,.06,brown)
        break
      case 'monument':slab(0,.44,navy);box(.22,.44,.22,.56,.96,.56,0xd89443);break
      case 'pier':
        slab(.18,h-.24,0x835539)
        for(let j=0;j<3*d;j++)box(0,h-.06,j/3,w,.06,.315,[0xc68c59,0xbc7c47,0xc18450,0xb97944][j%4])
        for(let i=0;i<d;i+=3)for(const l of [0,w-.22])box(l,0,i,.22,.79,.23,brown)
        break
      case 'boat':
        slab(0,.42,0x275981);slab(.42,.17,cream)
        box(.55,.59,.25,1.6,.75,1.5,0x87b6bf)
        box(.42,1.34,.18,1.86,.21,1.64,cream);break
      case 'pad':slab(0,.1,navy);box(.16,.1,.16,1.68,.06,1.68,0x41eced);break
      case 'tree':case 'oak':{
        const size=k==='oak'?5.3:h*.68
        box(w*.35,0,d*.35,w*.3,h*.56,d*.3,brown)
        box((w-size)/2,h*.36,(d-size)/2,size,h*.45,size,k==='oak'?0x63973c:c)
        box((w-size*.7)/2,h*.81,(d-size*.7)/2,size*.7,h*.22,size*.7,k==='oak'?0x93ba44:c)
        break
      }
      case 'bench':slab(0,.42,brown);box(0,.42,0,w,.32,.2,brown);break
      case 'rock':slab(0,h,world.id?c:0x718692);break
      case 'pine':
        box(.36,0,.36,.28,h*.45,.28,brown)
        box(-.08,h*.32,-.08,1.16,h*.42,1.16,c===0xe3f3ff?0x478683:c)
        box(.1,h*.74,.1,.8,h*.26,.8,c);break
      case 'palm':
        box(.37,0,.37,.26,h,.26,brown)
        box(-.55,h-.46,.14,2.1,.3,.72,c)
        box(.16,h-.32,-.48,.68,.32,1.96,0x8ab849);break
      case 'reed':
        for(let j=0;j<3;j++)box(.12+j*.3,0,.18+(j%2)*.35,.19,h*(j===1?1:.75),.19,c)
        break
      case 'snag':case 'mast':
        box(.34,0,.34,.32,h,.32,c)
        box(k==='mast'?-1:-.22,h*.65,.39,k==='mast'?3:1.2,.2,.2,c);break
      case 'skiff':
        slab(0,.39,c);slab(.39,.16,cream);box(.2,.55,.2,.6,.4,.6,red);break
      case 'ore':
        box(.08,0,.08,.84,h*.69,.84,0x625d70);box(.2,h*.69,.2,.6,h*.31,.6,c);break
      case 'bed':
        slab(0,.15,c)
        for(let j=0;j<w;j++)box(j+.16,.15,.18,.68,.17,.64,0x75a448)
        break
      case 'gate':
        slab(0,h,c);box(.15,0,.97,.7,h*.78,.05,navy);break
      case 'machine':case 'fixture':case 'furniture':
        slab(0,h*.8,c);slab(h*.8,h*.2,k==='machine'?brown:cream);break
      default:slab(0,h,c)

    }
  })
  finish(blocks)
}
const outline=new T.LineSegments(new T.EdgesGeometry(cube),new T.LineBasicMaterial({color:0x124b50,depthTest:false,transparent:true}))
outline.renderOrder=5
scene.add(outline)
const {pivot:person,pose:poseAngler}=makeAngler()
person.scale.setScalar(1/24)
scene.add(person)
let pos,walkerMotion,frame=0
function positionPlayer(){
  person.visible=!!pos&&angle!==3
  if(pos){
    const [x,z]=pos
    person.position.set(x,walkingHeight(world,grid,pos),z)
    poseAngler(walkerMotion?.angle||0,walkerMotion?.active?Math.sin(Math.PI*walkerMotion.stride/.82):0)
  }
}
function refresh(){
  ground();assets()
  grid=walkGrid(world)
  points=world.id?[world.start]:stops(world)
  pos=grid[points[0][1]]?.[points[0][0]]!=null?points[0]:grid.flatMap((row,z)=>row.map((h,x)=>h==null?null:[x,z])).find(Boolean)
  if(pos)pos=center(pos)
  walkerMotion=null
  positionPlayer()
  info()
  draw()
}
function info(){
  const a=world.items[selected]
  if(world.id){
    const links=world.markers.filter(m=>m.name.endsWith('방향')).map(m=>[m.name,[m.x,m.z]])
    for(const b of world.items)if(b.front&&!b.quiet)links.push([b.name,[b.x+b.front[0],b.z+b.front[1]]])
    const lost=links.filter(([,pt])=>!route(grid,world.start,pt).length)
    const example=/^(mine|home|crescent|twin|farm)/.test(current)
    const ok=grid[world.start[1]][world.start[0]]!=null
    status.textContent=!ok?'시작 지점 막힘':lost.length?'연결 확인 · '+lost[0][0]+(lost.length>1?' 외 '+(lost.length-1)+'곳':''):
      (example?'예시 · ':'')+W+' × '+D+(links.length?'　연결 '+links.length+'곳':'　집 내부')
  }else{
    const names=['회관 동문','낚시 부두','선착장','등대','강','갯벌','회관 서문']
    const paths=points.map(pt=>route(grid,points[0],pt))
    const count=paths[1].length-1
    const lost=names.filter((_,i)=>!paths[i].length)
    status.textContent=lost.length?'연결 확인 · '+(paths[0].length?lost.join(', '):'회관 입구'):'회관 → 부두　'+count+'칸 · '+(count/4.5).toFixed(1)+'초'
  }
  if(a){
    const uneven=new Set(cells(a).map(([x,z])=>surface(world,x,z))).size>1
    const warning=world.items.some(b=>overlap(a,b))?' · 겹침':uneven&&a.kind!=='pier'?' · 단차':''
    const note=world.id?'':a.kind==='cottage'?'마을 장식 · 출입 불가 · 내 섬의 집과 별개':proposals[a.name]?'가안 · '+proposals[a.name]:original[a.name]?'본편 · '+original[a.name]:''
    hint.textContent=a.name+'　'+a.w+' × '+a.d+'칸　 X '+a.x+'　Z '+a.z+warning+(note?'\n'+note:'')
  }else hint.textContent={move:'건물과 소품을 끌어 이동　·　빈 곳을 끌어 화면 이동　·　휠로 확대',paint:'칸을 클릭하거나 끌어서 지형 변경',walk:'WASD · 방향키로 자유 이동　·　갈 곳을 클릭'}[mode]
  $('#catalog').hidden=current!=='village'||angle===3||mode==='paint'
  $('#preview').hidden=$('#catalog').hidden
  $('#nature').hidden=$('#catalog').hidden
  $('#nature').href='scenery.html'+(a&&propId(a)?'#'+propId(a):'')
  $('#catalog').href='buildings.html'+(a&&models.has(a.name)?'#'+buildings.find(b=>b[1]===a.name)[0]:'')
  document.getElementById('review').hidden=angle!==3
  if(angle===3)hint.textContent='마을회관 D안 · 앞쪽 블록 숨김　·　휠로 확대'
  $('#undo').disabled=!history.length
}
function draw(){
  person.visible=!!pos&&angle!==3
  const a=world.items[selected]
  outline.visible=!!a
  if(a){
    const shown=structures.find(m=>m.visible&&m.userData.id===selected)
    const height=shown?shown.geometry.boundingBox.max.y*shown.scale.y:a.h
    outline.position.set(a.x+a.w/2,(a.kind==='pier'?0:floorAt(world,a))+height/2,a.z+a.d/2)
    outline.scale.set(a.w+.1,height+.1,a.d+.1)
  }
  renderer.render(scene,camera)
  $('#labels').hidden=!labels||angle===3
  if(labels&&angle!==3){
    for(const label of $('#labels').children){
      const marker=world.markers?.[label.dataset.mark]
      const obj=world.items[label.dataset.id]
      const v=(marker?new T.Vector3(marker.x+.5,surface(world,marker.x,marker.z)+.2,marker.z+.5):
        new T.Vector3(obj.x+obj.w/2,floorAt(world,obj)+obj.h+.35,obj.z+obj.d/2)).project(camera)
      label.style.left=(1+v.x)*50+'%'
      label.style.top=(1-v.y)*50+'%'
    }
  }
}
function updateLabels(){
  $('#cottages').classList.toggle('active',!world.hiddenCottages)
  $('#cottages').setAttribute('aria-pressed',String(!world.hiddenCottages))
  $('#cottages').hidden=current!=='village'
  $('#tide').hidden=current!=='tideflat'
  $('#tide').textContent=world.lowTide?'썰물 → 밀물':'밀물 → 썰물'
  $('#labels').replaceChildren()
  world.markers?.forEach((m,i)=>{
    const tag=document.createElement('span')
    tag.className='tag';tag.dataset.mark=i;tag.textContent=m.name
    tag.style.background='#246586'
    $('#labels').appendChild(tag)
  })
  world.items.forEach((a,id)=>{
    if(a.quiet||['bench','rock','tree','lantern','fence'].includes(a.kind))return
    const tag=document.createElement('span')
    tag.className='tag';tag.dataset.id=id;tag.textContent=a.name
    if(a.kind==='cottage'){
      tag.textContent+=' · 장식'
      tag.style.background='#456786'
    }else if(proposals[a.name]){
      tag.textContent+=' · 가안'
      tag.style.background='#875121'
    }
    $('#labels').appendChild(tag)
  })
}
$('#tide').onclick=()=>{
  stop()
  const before=JSON.stringify(world)
  world.lowTide=!world.lowTide
  selected=null;remember(before)
}
$('#cottages').onclick=()=>{
  if(drag)return
  const before=JSON.stringify(world)
  const blocked=toggleCottages(world)
  if(blocked){
    hint.textContent=blocked+' 자리에 다른 블록이 있어. 먼저 옮겨 줘.'
    return
  }
  stop();selected=null
  remember(before)
}
$('#labels').hidden=true
function view(){
  const [yaw,pitch]=[[current==='village'?.012:.075,current==='village'?.585:.80],[0,Math.PI/2-.0001],[.56,.57],[-.102,.29]][angle]
  const width=innerWidth,height=innerHeight
  const mapW=W*Math.cos(yaw)+D*Math.sin(yaw)
  const mapH=(D*Math.cos(yaw)+W*Math.sin(yaw))*Math.sin(pitch)+(world.id?4:8)*Math.cos(pitch)
  const units=angle===3?Math.max(16.4/width,8.75/Math.max(160,height-190))/zoom:Math.max(mapW/(width*.96),mapH/Math.max(140,height-(width<=790?225:170)))/zoom
  camera.left=-width*units/2;camera.right=-camera.left
  camera.top=height*units/2;camera.bottom=-camera.top
  camera.updateProjectionMatrix()
  const focus=target.clone().add(pan)
  if(current==='lake'||current==='summit')focus.y+=1.4
  if(angle===3){
    const a=world.items.find(obj=>obj.kind==='hall')
    focus.set(a.x+a.w/2,floorAt(world,a)+2.47,a.z+a.d-1.8).add(pan)
  }
  camera.position.setFromSphericalCoords(100,Math.PI/2-pitch,yaw).add(focus)
  camera.lookAt(focus);camera.updateMatrixWorld()
  $('#scale').textContent=Math.round(zoom*100)+'%'
  draw()
}
function resize(){
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  renderer.setSize(innerWidth,innerHeight,false)
  view()
}
function remember(before){
  if(before===JSON.stringify(world))return
  history.push(before)
  if(history.length>75)history.shift()
  persist()
}
function persist(){
  updateLabels()
  try{localStorage.setItem(storageKey(current),JSON.stringify(world))}catch{}
  refresh()
}
function stop(){
  cancelAnimationFrame(frame);frame=0
  walkerMotion?.stop()
  positionPlayer()
}
function walking(){
  return walkerMotion??=motion(navigation(grid),pos)
}
function animateWalk(now){
  frame=0
  if(!walkerMotion)return
  walkerMotion.tick(now)
  pos=walkerMotion.pos
  positionPlayer();draw()
  if(walkerMotion.active)frame=requestAnimationFrame(animateWalk)
}
function walk(goal){
  const dist=walking().go(goal,performance.now())
  hint.textContent=dist?'이동 거리　'+dist.toFixed(1)+'칸 · '+(dist/speed).toFixed(1)+'초':'갈 수 없는 곳이야. 길과 높이를 확인해 봐.'
  if(!frame)frame=requestAnimationFrame(animateWalk)
}
const ray=new T.Raycaster(), plane=new T.Plane(up,0)
function aim(e){
  ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera)
}
function hit(mesh){
  const r=mesh.count?ray.intersectObject(mesh,false)[0]:null
  if(angle!==3&&mesh===blocks&&current==='village'){
    const wall=ray.intersectObjects(structures.filter(m=>m.visible),false)[0]
    if(wall&&(!r||wall.distance<r.distance))return wall.object.userData.id
  }
  return r?mesh.userData.ids[r.instanceId]:null
}
function onPlane(){return ray.ray.intersectPlane(plane,new T.Vector3())}
function paint(){
  const i=hit(terrain)
  if(i==null)return
  const z=Math.floor(i/W),x=i%W
  if(world.tiles[z][x]!==brush){
    world.tiles[z][x]=brush
    refresh()
  }
}
canvas.onpointerdown=e=>{
  if(drag)return
  canvas.setPointerCapture(e.pointerId)
  aim(e)
  const tile=hit(terrain),id=hit(blocks)
  selected=null
  let type='pan'
  if(e.button===0&&!e.shiftKey&&angle!==3){
    if(mode==='move'&&id!=null){
      selected=id;type='block'
    }else if(mode==='paint'&&tile!=null)type='paint'
    else if(mode==='walk'&&tile!=null){
      const obj=world.items[id]
      const dest=obj?.front?[obj.x+obj.front[0],obj.z+obj.front[1]]:obj?.kind==='pier'?[obj.x,obj.z+obj.d-1]:obj?.kind==='hall'?points[0]:obj?.kind==='beacon'?points[3]:current==='village'&&models.has(obj?.name)?[obj.x+Math.floor(obj.w/2),obj.z+obj.d]:[tile%W,Math.floor(tile/W)]
      if(pos){
        const point=ray.intersectObject(terrain,false)[0]?.point
        walk(obj||!point?center(dest):[point.x,point.z])
      }
      return
    }
  }
  drag={pointer:e.pointerId,type,start:onPlane(),a:{...world.items[selected]},before:JSON.stringify(world)}
  if(type==='paint')paint()
  info();draw()
}
canvas.onpointermove=e=>{
  aim(e)
  if(!drag){
    canvas.style.cursor=mode==='move'?(hit(blocks)!=null?'move':'grab'):mode==='paint'?'crosshair':'pointer'
    return
  }
  if(e.pointerId!==drag.pointer)return
  const delta=onPlane().sub(drag.start)
  if(drag.type==='pan'){
    pan.sub(delta)
    view()
  }else if(drag.type==='block'){
    const a=world.items[selected]
    a.x=T.MathUtils.clamp(drag.a.x+Math.round(delta.x),0,W-a.w)
    a.z=T.MathUtils.clamp(drag.a.z+Math.round(delta.z),0,D-a.d)
    assets();info();draw()
  }else paint()
}
canvas.onlostpointercapture=e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  const d=drag
  drag=null
  if(d.type==='pan')return
  const a=world.items[selected]
  if(a&&world.items.some(b=>overlap(a,b))){
    world=JSON.parse(d.before)
    refresh();hint.textContent='다른 블록과 겹쳐서 원래 위치로 돌렸어.'
    return
  }
  remember(d.before)
}
canvas.oncontextmenu=e=>e.preventDefault()
function magnify(factor){
  zoom=T.MathUtils.clamp(zoom*factor,.65,4)
  view()
}
canvas.onwheel=e=>{e.preventDefault();if(!drag)magnify(Math.exp(-e.deltaY*.0015))}
$('#plus').onclick=()=>magnify(1.22)
$('#minus').onclick=()=>magnify(1/1.22)
function fit(){pan.set(0,0,0);zoom=1;view()}
$('#fit').onclick=fit
function activate(btn){
  for(const el of btn.parentNode.children)el.classList.toggle('active',el===btn)
}
for(const btn of document.querySelectorAll('[data-angle]'))btn.onclick=()=>{
  if(btn.id==='front')$('[data-mode="move"]').click()
  activate(btn);angle=+btn.dataset.angle;assets()
  selected=null;info();fit()
}
function brushes(){
  $('#brush').replaceChildren()
  const choices=new Set([...world.tiles.flat(),...(world.id?['lawn','trail','beach','plank','deep','stone','floor','wall','jetty']:['deep','surf','sand','grass','path','high','lane','step','down','brook','bridge'])])
  brush=world.id?(choices.has('wood')?'wood':world.walls.length?'floor':world.tiles.some(row=>row.includes('stone'))?'stone':'trail'):'path'
  for(const k of choices){
  const [name,,color]=materials[k]
  const btn=document.createElement('button')
  btn.innerHTML='<i style="background:#'+color.toString(16).padStart(6,'0')+'"></i>'+name
  if(k===brush)btn.className='active'
  btn.onclick=()=>{brush=k;activate(btn)}
  $('#brush').appendChild(btn)
  }
}
for(const btn of document.querySelectorAll('[data-mode]'))btn.onclick=()=>{
  if(angle===3)$('[data-angle="0"]').click()
  stop();selected=null;mode=btn.dataset.mode
  activate(btn);$('#brush').hidden=mode!=='paint'
  info();draw()
}
$('#grid').onclick=e=>{lines.visible=e.currentTarget.classList.toggle('active');draw()}
$('#names').onclick=e=>{
  labels=e.currentTarget.classList.toggle('active');$('#labels').hidden=!labels;draw()
}
$('#undo').onclick=()=>{
  if(!history.length||drag)return
  stop();selected=null;world=JSON.parse(history.pop());persist()
}
$('#previous').onclick=()=>{
  if(drag)return
  stop();selected=null
  const before=JSON.stringify(world)
  world=load(current,previousKey(current))
  remember(before);brushes();fit()
}
$('#reset').onclick=()=>{
  stop();selected=null
  const before=JSON.stringify(world)
  world=area(current);remember(before);brushes();refresh();fit()
}
$('#save').onclick=()=>{
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([JSON.stringify(world,null,2)],{type:'application/json'}))
  a.href=url;a.download='pemtadew-'+current+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
window.onkeydown=e=>{
  if(drag||e.target.tagName==='SELECT')return
  if((e.metaKey||e.ctrlKey)&&e.key==='z'){e.preventDefault();$('#undo').click();return}
  if(angle===3||mode!=='walk'||!pos||e.metaKey||e.ctrlKey||e.altKey)return
  const key=moveKey(e)
  if(!key)return
  e.preventDefault()
  if(e.repeat)return
  walking().press(key,performance.now())
  hint.textContent='WASD · 방향키로 자유 이동　·　갈 곳을 클릭'
  if(!frame)frame=requestAnimationFrame(animateWalk)
}
window.onkeyup=e=>{
  const key=moveKey(e)
  if(key&&walkerMotion){
    walkerMotion.release(key,performance.now())
    if(!frame)frame=requestAnimationFrame(animateWalk)
  }
}
window.onblur=stop
document.addEventListener('visibilitychange',stop)
window.onresize=resize
for(const [group,list] of Object.entries(groups)){
  const section=document.createElement('optgroup')
  section.label=group
  for(const id of list)section.appendChild(new Option(names[id],id))
  $('#area').appendChild(section)
}
function switchArea(id){
  if(drag||!ids.includes(id))return
  if(grid){stop();sessions.set(current,{world,history})}
  if(angle===3&&id!=='village'){angle=0;activate($('[data-angle="0"]'))}
  $('#front').hidden=id!=='village'
  current=id
  $('#previous').hidden=true
  try{$('#previous').hidden=!localStorage.getItem(previousKey(id))}catch{}
  const saved=sessions.get(id)
  world=saved?.world||load(id)
  history=saved?.history||[]
  selected=null;mode='move';activate($('[data-mode=move]'));$('#brush').hidden=true
  W=world.tiles[0].length;D=world.tiles.length
  target.set(W/2,world.id?1:1.6,D/2-(world.id?0:1))
  sun.target.position.set(W/2,0,D/2)
  sun.position.set(W/2-32,58,D/2+20)
  $('#area').value=id
  $('small').textContent=names[id]+'  /  '+W+' × '+D
  document.title=names[id]+' · 펨타듀 밸리'
  window.history.replaceState(null,'','#'+id)
  updateLabels();brushes();refresh();fit()
}
$('#area').onchange=e=>{switchArea(e.target.value);e.target.blur()}
$('#back').onclick=()=>switchArea(ids[(ids.indexOf(current)+ids.length-1)%ids.length])
$('#next').onclick=()=>switchArea(ids[(ids.indexOf(current)+1)%ids.length])
window.onhashchange=()=>switchArea(location.hash.slice(1))
switchArea(ids.includes(location.hash.slice(1))?location.hash.slice(1):'village')
resize()
