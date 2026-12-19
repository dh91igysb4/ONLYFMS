import * as T from 'three'
import {portraits,castIds} from '../fitting.mjs'
import {fittingStudio} from '../fitting-studio.mjs'
import {renderDensity} from '../render-budget.mjs'

const $=s=>document.querySelector(s),canvas=$('canvas'),still=$('#still'),screen=$('#screen')
const pressed=(item,on)=>item.setAttribute('aria-pressed',String(on))
const controls=[...document.querySelectorAll('[data-mode]')]
const letters=castIds.map(id=>{
  const tab=document.createElement('button')
  tab.innerHTML='<b>'+id+'</b><span>'+portraits[id][0]+'</span>'
  tab.onclick=()=>choose(id)
  $('#choices').append(tab)
  return tab
})
let who='B',look='base',page='all',mode='idle',angle=0,clay=false,face=false
let frame=0,begin=0,drag=null,studio,contextLost=false
const renderer=new T.WebGLRenderer({canvas})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.shadowMap.autoUpdate=false
studio=fittingStudio(renderer)

function request(){
  if(!frame&&page!=='town'&&!contextLost)frame=requestAnimationFrame(draw)
}
function draw(now){
  frame=0
  if(page==='town'||document.hidden||contextLost)return
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const d=renderDensity(w,h,Math.max(devicePixelRatio,1.5))
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d))renderer.setSize(Math.round(w*d),Math.round(h*d),false)
  const rod=mode==='cast'
  studio.draw({look,ids:page==='all'?castIds:[who],angle,clay,face,rod,mode,tilt:face?2:6,t:(now-begin)*.001})
  if(mode!=='idle')request()
}
function update(){
  const one=page==='single',town=page==='town',base=look==='base'
  pressed($('#base'),base);pressed($('#outfit'),!base)
  const file=base?'angler':'outfit'
  const pack=$('#archive')
  pack.href=file+'s.zip'
  pack.querySelector('span').textContent=(base?'기본형':'우비')+' GLB 5종'
  if(town)still.src=base?'after/village.jpg':'after/outfit-town.jpg'
  $('[data-mode="cast"]').hidden=base
  $('#raw').href=base?'after/lineup.jpg':'after/outfit.jpg'
  $('#faceFile').href=base?'after/faces.jpg':'after/outfit-faces.jpg'
  $('#motions').href=base?'after/stride.jpg':'after/motions.jpg'
  canvas.hidden=town;still.hidden=!town
  $('#pose').hidden=town;$('.modes').hidden=town
  screen.classList.toggle('single',one);screen.dataset.faces=String(face)
  for(const name of ['all','single','town'])pressed($('#'+name),page===name)
  pressed($('#clay'),clay);pressed($('#face'),face)
  const rear=Math.cos(angle*Math.PI/180)<-.99
  pressed($('#back'),rear)
  $('#back').textContent=rear?'앞모습':'뒷모습'
  $('#face').textContent=face?'전신 보기':'얼굴 확대'
  letters.forEach((tab,i)=>pressed(tab,castIds[i]===who))
  controls.forEach(tab=>pressed(tab,tab.dataset.mode===mode))
  $('#hint').textContent=town?'바닷가 마을 광장 · 캐릭터를 누르면 3D로 확대':one?'드래그 또는 방향키로 회전':'드래그로 회전 · 캐릭터를 누르면 확대'
  $('h1').textContent=who+' · '+portraits[who][0]
  $('p').textContent=portraits[who][1]
  $('#makeFace').href='face.html?from='+who+(base?'':'&gear=1')
  $('#model').href='models/'+file+'-'+who+'.glb'
  $('#model').textContent=who+' GLB 받기'
  $('#walk').href='../../shore.html?fit='+who+(base?'':'&gear=1')+'#walk?tilt=25&yaw=0'
  $('#walk').textContent=who+'로 마을 걷기 ↗'
  const prefix=base?'after/':'after/outfit-'
  $('#sheet').href=prefix+'model-'+who.toLowerCase()+'.jpg'
  $('#sheet').textContent=who+' 여섯 각도 ↗'
  $('#plain').href=prefix+'clay-'+who.toLowerCase()+'.jpg'
  $('#plain').textContent=who+' 무채색 조형 ↗'
  request()
}
function choose(id){
  if(page==='town'){face=clay=false;angle=0;mode='idle'}
  who=id;page='single';update()
}
function reset(view){
  page=view;angle=0;mode='idle';clay=face=false;update()
}
function turn(deg){angle=(angle+deg)%360;update()}
for(const attire of ['base','outfit'])$('#'+attire).onclick=()=>{
  look=attire
  if(mode==='cast'){mode='idle';angle=0}
  update()
}
$('#all').onclick=()=>reset('all')
$('#town').onclick=()=>reset('town')
$('#single').onclick=()=>choose(who)
$('#face').onclick=()=>{face=!face;mode='idle';angle=0;update()}
$('#back').onclick=()=>{angle=Math.cos(angle*Math.PI/180)<-.99?0:180;update()}
$('#clay').onclick=()=>{clay=!clay;update()}
$('#left').onclick=()=>turn(-45)
$('#right').onclick=()=>turn(45)
for(const btn of controls)btn.onclick=()=>{
  const prev=mode
  mode=btn.dataset.mode
  if(mode==='cast'){page='single';angle=58}
  else if(mode==='idle'||prev==='cast')angle=0
  else if(angle===0)angle=34
  face=false;begin=performance.now();update()
}
function pick(event){
  const box=event.currentTarget.getBoundingClientRect()
  const i=Math.floor(5*(event.clientX-box.left)/box.width)
  choose(castIds[Math.max(0,Math.min(4,i))])
}
still.onclick=pick
canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  drag={id:e.pointerId,x:e.clientX,start:angle,moved:false}
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const dx=e.clientX-drag.x
  drag.moved||=Math.abs(dx)>4
  if(drag.moved){
    angle=drag.start+dx*320/Math.min(620,canvas.clientWidth)
    request()
  }
}
canvas.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return
  if(!drag.moved&&page==='all')pick(e)
  else update()
  drag=null
}
canvas.onlostpointercapture=()=>{drag=null}
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return
  const id=e.key.toUpperCase()
  if(castIds.includes(id))choose(id)
  if(e.key==='Escape')reset('all')
  if(page!=='town'&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();turn(e.key==='ArrowLeft'?-15:15)
  }
})
document.addEventListener('visibilitychange',request)
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true})
canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;request()})
new ResizeObserver(request).observe(canvas)
if(castIds.includes(location.hash.slice(1)))choose(location.hash.slice(1))
else update()
