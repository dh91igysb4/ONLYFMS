import * as T from 'three'
import {buildings,makeBuilding} from './buildings.mjs'
import {scenery,makeProp} from './scenery.mjs'
import {village} from './layout.mjs'

const $=s=>document.querySelector(s),grid=$('#grid'),detail=$('#detail'),stage=$('#stage')
const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,90)
const sun=new T.DirectionalLight(0xffefdb,2.24)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:1,far:48})
sun.shadow.mapSize.set(1024,1024)
sun.shadow.normalBias=.013
sun.shadow.bias=-.00021
const ground=new T.Mesh(new T.PlaneGeometry(45,45),new T.ShadowMaterial({opacity:.145,color:0x3a3521}))
ground.rotation.x=-Math.PI/2
ground.receiveShadow=true
scene.add(ground,sun,sun.target,new T.HemisphereLight(0xfffcf5,0xc4daee,1.83))

const lots=village().items
const nature=location.pathname.endsWith('/scenery.html')
if(nature){
  document.title='펨타듀 밸리 · 풍경 도감'
  document.body.classList.add('nature')
  $('h1').textContent='풍경 도감'
  $('#other').href='buildings.html';$('#other').textContent='건물 도감'
  const terrain=document.createElement('a')
  terrain.href='models/coast.glb';terrain.download='coast.glb';terrain.textContent='지형 GLB ↓'
  $('#other').before(terrain)
}
const entries=(nature?scenery:buildings).map(([id,name,width,depth],i)=>{
  const mesh=nature?makeProp(id):makeBuilding(name)
  const {w,d}=nature?{w:width,d:depth}:lots.find(a=>a.name===name)
  const center=mesh.geometry.boundingBox.getCenter(new T.Vector3())
  mesh.position.set(-center.x,0,-center.z)
  center.x=center.z=0
  const card=document.createElement('a')
  card.href='#'+id
  card.className='card'
  card.innerHTML='<span class="num">'+String(i+1).padStart(2,'0')+'</span><canvas></canvas><span class="label">'+name+'<b>'+w+' × '+d+'칸</b><i>↗</i></span>'
  grid.append(card)
  return {id,mesh,name,center,canvas:card.querySelector('canvas')}
})
// Project the actual silhouette, including asymmetric roofs, for tight framing.
function render(entry,canvas,yaw,pitch,zoom=1){
  const {mesh,center}=entry
  const density=Math.min(2,Math.max(1.5,devicePixelRatio))
  const w=Math.round(canvas.clientWidth*density),h=Math.round(canvas.clientHeight*density)
  if(!w||!h)return
  scene.add(mesh)
  ground.position.y=mesh.geometry.boundingBox.min.y-.005
  mesh.updateMatrixWorld()
  camera.position.setFromSphericalCoords(28,Math.PI/2-pitch,yaw).add(center)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  const matrix=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld)
  const box=new T.Box3(),p=new T.Vector3(),pos=mesh.geometry.attributes.position
  for(let i=0;i<pos.count;i++)box.expandByPoint(p.fromBufferAttribute(pos,i).applyMatrix4(matrix))
  const mid=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
  const unit=Math.max(size.x/w,size.y/h)*1.145/zoom
  Object.assign(camera,{left:mid.x-w*unit/2,right:mid.x+w*unit/2,top:mid.y+h*unit/2,bottom:mid.y-h*unit/2})
  camera.updateProjectionMatrix()
  sun.target.position.copy(center)
  sun.position.setFromSphericalCoords(21,.75,yaw-.67).add(center)
  renderer.setSize(w,h,false)
  renderer.render(scene,camera)
  canvas.width=w;canvas.height=h
  canvas.getContext('2d').drawImage(renderer.domElement,0,0)
  scene.remove(mesh)
}
const views=[['입체',.47,.325],['정면',0,0],['좌측',-Math.PI/2,0],['후면',Math.PI,0],['우측',Math.PI/2,0],['위',0,Math.PI/2-.00001]]
let current,yaw,pitch,zoom,drag,frame
function draw(){
  if(current)render(current,stage,yaw,pitch,zoom)
  else for(const e of entries){
    const long=['jetty','landing','bridge'].includes(e.id),flat=['portal','shells','shoal'].includes(e.id)
    render(e,e.canvas,long?1.04:e.id==='west'?-.49:.44,flat?.95:long?.58:.328)
  }
}
function refresh(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
function setView(i){
  for(const [j,b] of [...$('#views').children].entries())b.classList.toggle('active',i===j)
  if(i>=0){yaw=views[i][1];pitch=views[i][2];zoom=1}
  if(i===0&&['shoal','shells','portal'].includes(current?.id))pitch=.935
  if(i===0&&['jetty','landing'].includes(current?.id)){pitch=.627;yaw=1.03}
  refresh()
}
views.forEach(([label],i)=>{
  const b=document.createElement('button')
  b.textContent=label;b.onclick=()=>setView(i)
  $('#views').append(b)
})
function select(){
  current=entries.find(e=>e.id===location.hash.slice(1))
  grid.hidden=!!current;detail.hidden=!current
  if(current){
    $('h2').textContent=current.name
    $('#download').href='models/'+current.id+'.glb'
    const i=entries.indexOf(current)
    $('#prev').href='#'+entries.at(i-1).id
    $('#next').href='#'+entries[(i+1)%entries.length].id
    scrollTo(0,0)
  }
  setView(0)
}
function resize(factor){zoom=T.MathUtils.clamp(zoom*factor,.62,3.5);refresh()}
stage.onpointerdown=e=>{drag=e;stage.setPointerCapture(e.pointerId)}
stage.onpointermove=e=>{
  if(!drag||drag.pointerId!==e.pointerId)return
  yaw-=(e.clientX-drag.clientX)*.01
  pitch=T.MathUtils.clamp(pitch+(e.clientY-drag.clientY)*.009,0,Math.PI/2-.00001)
  drag=e;setView(-1)
}
stage.onlostpointercapture=()=>{drag=null}
stage.onwheel=e=>{e.preventDefault();resize(Math.exp(-e.deltaY*.001))}
$('#minus').onclick=()=>resize(.8)
$('#plus').onclick=()=>resize(1.25)
$('#fit').onclick=()=>{zoom=1;refresh()}
window.onkeydown=e=>{
  if(!current)return
  if(e.key==='Escape')location.hash='all'
  if(e.key==='ArrowLeft')$('#prev').click()
  if(e.key==='ArrowRight')$('#next').click()
}
window.onresize=refresh
window.onhashchange=select
select()
