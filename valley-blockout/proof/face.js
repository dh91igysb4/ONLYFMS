import * as T from 'three'
import {makeCandidate} from '../fitting.mjs'
import {fittingStudio} from '../fitting-studio.mjs'
import {renderDensity,mobileProfile} from '../render-budget.mjs'
import {exportPortrait} from '../portrait-export.mjs'
import {preset,normalizeFace,encodeFace,decodeFace,randomFace} from '../portrait-settings.mjs'
import {faceControls} from './face-controls.mjs'
import {icon} from './face-icons.mjs'

const $=s=>document.querySelector(s),canvas=$('#portrait')
const params=new URLSearchParams(location.search)
const initial=decodeFace(params.get('face'))??preset(params.get('from'))
const archiveKey='valley.portraits.v1'
let face=initial,look=params.get('gear')==='1'?'outfit':'base'
let closeup=true,angle=0,tilt=2,drag=null,raf=0,rig,rigKey,lastFace,controls,contextLost=false
const undo=[],redo=[]
let gesture=null,messageTimer
for(const el of document.querySelectorAll('[data-icon]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon))

function message(text){
  const el=$('#message')
  el.hidden=false;el.textContent=text
  clearTimeout(messageTimer)
  messageTimer=setTimeout(()=>{el.hidden=true},2600)
}
const renderer=new T.WebGLRenderer({canvas})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.shadowMap.autoUpdate=false
const quality=mobileProfile?'game':'master'
const studio=fittingStudio(renderer,quality)
function ensureSubject(){
  const key=[look,face.body,face.hair,face.skin,face.hairColor].join('/')
  if(key!==rigKey){
    rig?.dispose()
    rig=makeCandidate(face.body,false,quality,look,face)
    const pole=rig.pivot.getObjectByName('대나무 낚싯대')
    if(pole)pole.visible=false
    rigKey=key
  }else if(lastFace!==face)rig.editFeatures(face)
  lastFace=face
}
function request(){
  if(!raf&&!contextLost)raf=requestAnimationFrame(render)
}
function render(){
  raf=0
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h||contextLost||document.hidden)return
  ensureSubject()
  const density=renderDensity(w,h,Math.max(devicePixelRatio,1.5))
  if(canvas.width!==Math.round(w*density)||canvas.height!==Math.round(h*density))renderer.setSize(Math.round(w*density),Math.round(h*density),false)
  const hat=look==='outfit'
  const framing=closeup?{height:hat?1.056:.936,y:hat?1.242:1.218,minWidth:hat?1.07:.879}:
    {height:h<400?2.54:2.16,y:.837,minWidth:1.48}
  studio.draw({subject:rig,angle,tilt,face:closeup,framing})
}
function view(zoom,spin=0){
  angle=spin;closeup=zoom;tilt=zoom?2:6
  $('#closeup').setAttribute('aria-pressed',String(zoom))
  $('#full').setAttribute('aria-pressed',String(!zoom))
  request()
}
function turn(deg){
  angle=(angle+deg)%360
  request()
}
function update(){
  controls?.sync()
  $('#undo').disabled=undo.length===0
  $('#redo').disabled=redo.length===0
  $('#reset').disabled=encodeFace(face)===encodeFace(initial)
  $('#wear').setAttribute('aria-pressed',String(look==='outfit'))
  $('#wear').innerHTML=icon('coat')+(look==='base'?'우비 입기':'기본복 입기')
  const query='?face='+encodeFace(face)+(look==='outfit'?'&gear=1':'')
  $('#home').href='index.html#'+face.body
  $('#walk').href='../../shore.html'+query+'#walk?tilt=25&yaw=0'
  request()
}
function change(next,group){
  next=normalizeFace(next)
  if(encodeFace(face)===encodeFace(next))return
  if(!group||gesture!==group){
    undo.push(face)
    if(undo.length>100)undo.shift()
  }
  gesture=group;redo.length=0;face=next
  update()
}
function restore(from,to){
  if(!from.length)return
  gesture=null;to.push(face);face=from.pop();update()
}
$('#undo').onclick=()=>restore(undo,redo)
$('#redo').onclick=()=>restore(redo,undo)
$('#random').onclick=()=>{change(randomFace(face));view(true)}
$('#reset').onclick=()=>{change(initial);view(true)}
$('#wear').onclick=()=>{look=look==='base'?'outfit':'base';update()}
$('#left').onclick=()=>turn(-30)
$('#right').onclick=()=>turn(30)
$('#front').onclick=()=>view(closeup)
$('#closeup').onclick=()=>view(true,angle)
$('#full').onclick=()=>view(false,angle)
canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,tilt}
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  angle=drag.angle+(e.clientX-drag.x)*285/canvas.clientWidth
  tilt=T.MathUtils.clamp(drag.tilt+(drag.y-e.clientY)*63/canvas.clientHeight,1,42)
  request()
}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onkeydown=e=>{
  if(e.key==='Home')view(closeup)
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();turn(e.key==='ArrowLeft'?-10:10)
  }
}
document.addEventListener('keydown',e=>{
  if($('#saved').open||!(e.metaKey||e.ctrlKey)||e.altKey)return
  if(e.key.toLowerCase()==='z'){
    e.preventDefault()
    if(e.shiftKey)restore(redo,undo)
    else restore(undo,redo)
  }
})
// A saved face is independent of the camera, current gear and editor history.
function readSlots(){
  const slots=JSON.parse(localStorage.getItem(archiveKey)??'[]')
  if(!Array.isArray(slots))throw Error('Unsupported portrait library')
  return slots.filter(slot=>slot&&decodeFace(slot.code)&&typeof slot.image==='string'&&slot.image.startsWith('data:image/jpeg;base64,'))
}
function preview(){
  const model=makeCandidate(face.body,false,'game','base',face)
  try{
    renderer.setSize(200,200,false)
    studio.draw({subject:model,face:true,tilt:2,framing:{height:.779,y:1.248,minWidth:0}})
    return canvas.toDataURL('image/jpeg',.87)
  }finally{
    model.dispose()
    request()
  }
}
$('#save').onclick=()=>{
  try{
    const slots=readSlots(),code=encodeFace(face)
    if(slots.some(s=>s.code===code))return message('이미 보관함에 있는 얼굴이에요.')
    if(slots.length>=12)return message('보관함이 가득 찼어요. 한 자리를 비워 주세요.')
    slots.unshift({code,image:preview()})
    localStorage.setItem(archiveKey,JSON.stringify(slots))
    message('이 브라우저의 보관함에 저장했어요.')
  }catch{message('저장할 수 없어요. 링크 복사로 얼굴을 보관해 주세요.')}
}
const library=$('#saved')
function showSlots(){
  const slots=readSlots()
  $('#confirm').hidden=true
  $('#storeInfo').textContent=slots.length?'불러올 얼굴을 선택하세요. 이 브라우저에 '+slots.length+'개를 보관하고 있어요.':'아직 저장한 얼굴이 없어요. 이 브라우저에 최대 12개까지 저장할 수 있어요.'
  $('#slots').replaceChildren()
  for(const [i,{code,image}] of slots.entries()){
    const group=document.createElement('div'),load=document.createElement('button'),remove=document.createElement('button')
    const img=document.createElement('img')
    group.className='slot';img.src=image;img.alt=''
    load.append(img,'얼굴 '+(slots.length-i))
    load.onclick=()=>{change(decodeFace(code));view(true);library.close()}
    remove.textContent='삭제'
    remove.setAttribute('aria-label','얼굴 '+(slots.length-i)+' 삭제')
    remove.onclick=()=>{
      $('#confirm').hidden=false
      $('#confirm span').textContent='얼굴 '+(slots.length-i)+'을 지울까요?'
      $('#cancel').focus()
      $('#delete').onclick=()=>{
        try{
          localStorage.setItem(archiveKey,JSON.stringify(readSlots().filter(s=>s.code!==code)))
          showSlots();$('#close').focus()
        }catch{library.close();message('보관함을 변경할 수 없어요.')}
      }
    }
    group.append(load,remove);$('#slots').append(group)
  }
}
$('#cancel').onclick=()=>{$('#confirm').hidden=true;$('#close').focus()}
$('#library').onclick=()=>{
  try{showSlots();library.showModal()}catch{message('이 브라우저에서 보관함을 열 수 없어요.')}
}
$('#close').onclick=()=>library.close()
$('#link').onclick=async()=>{
  const url=new URL(location.href)
  url.search='?face='+encodeFace(face)+(look==='outfit'?'&gear=1':'')
  try{
    await navigator.clipboard.writeText(url.href)
    message('현재 얼굴의 편집 링크를 복사했어요.')
  }catch{window.prompt('이 주소를 복사하세요.',url.href)}
}
$('#toModel').onclick=async()=>{
  const btn=$('#toModel')
  btn.disabled=true
  const attire=look
  let model
  try{
    model=makeCandidate(face.body,false,'game',attire,face)
    const data=await exportPortrait(model,attire)
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
    a.download='valley-'+attire+'.glb'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(err){console.error(err);message('모델 파일을 만들 수 없어요.')}
  finally{model?.dispose();btn.disabled=false}
}
controls=faceControls({current:()=>face,change,view,initial})
new ResizeObserver(request).observe(canvas)
document.addEventListener('visibilitychange',request)
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true})
canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;request()})
update()
