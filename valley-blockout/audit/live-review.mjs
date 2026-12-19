import {cases,walkable} from './change-scenes.mjs'
import {createLiveRenderer} from '../live-render.mjs'
import {drawLiveOverlay} from '../../src/games/fishing/scene.ts'
const el=id=>document.getElementById(id)
const canvas=el('terrain'),hud=el('hud'),selector=el('which'),ctx=hud.getContext('2d')
const renderer=createLiveRenderer(canvas)
const camera={
  farm:[20,13,25,1.04],crescent:[23,18,37,1.17],twin:[24,17,38,1.17],
  '4':[19,18,15,.89],'5':[0,0,11,1.1], '6':[22,19,39,1.16],
  '7':[2,20.5,6,.92],'8':[25,3,7,1.02],'9':[35.5,5.5,6,.72],
  '10':[1.5,12,5.4,1.02],'11':[46,2,7,.97],'12':[43,29,9,.75],
  '13':[20.5,1.7,6,.69],'14':[36,21,6,.69],'15':[29.5,7.5,6,.88],
  '16':[23,18,34,1.25],'17':[24,11,10,1.04],'18':[14,10,14,.79],
  '19':[4,3.5,7,.94],'20':[8,23,10,.72,2.45],'21':[19,1.6,6,.56,1.8],
  '22':[17.5,9,22,1.12]
}
let i=0,after=false,yaw=0,tilt=0,zoom=1,active=false,frame,config
const number=n=>String(n).padStart(2,'0')
cases.forEach((c,j)=>selector.add(new Option(number(j+1)+'　'+c.title,j)))
function select(j,side=false,reset=true){
  i=(j+cases.length)%cases.length;after=side
  const c=cases[i],s=side?c.after:c.before
  if(reset){yaw=tilt=0;zoom=1}
  const layout=c.title.includes('쌍둥이')?'twin':'crescent'
  config=camera[i+1]??camera[s.map.id==='isle'?layout:s.map.id]
  frame={phase:'idle',player:{...s.map.spawn,walkMs:0,moving:false},layout,floor:1,
    cond:{gameMinute:720,gameDay:1,weather:'sun',season:'spring'},gauge:0,hudTop:0,fade:0,...s}
  if(s.map.id==='home')config=[s.map.w/2,s.map.h/2,11,1.16]
  selector.selectedIndex=i
  el('title').textContent=c.title
  el('state').textContent=s.label
  el('count').textContent='통행 가능 '+walkable(s).toLocaleString('ko-KR')+'칸'
  el('before').setAttribute('aria-pressed',String(!side))
  el('after').setAttribute('aria-pressed',String(side))
  el('notes').textContent=c.note
  el('num').textContent=number(i+1)+' / '+cases.length
  el('original').href='world-changes.html#'+(i+1)
  const hash='#'+(i+1)+(side?'-after':'')
  if(location.hash!==hash)history.replaceState(null,'',hash)
  draw()
}
function draw(ms=1610){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const [x,z,v,p,y]=config
  const size={w:Math.round(w/2),h:Math.round(h/2)}
  if(size.w!==hud.width||size.h!==hud.height){hud.width=size.w;hud.height=size.h}
  const s={...frame,tMs:ms,rot:{deg:yaw}}
  const projection=renderer.render(s,size,{focus:[x,z],span:v*zoom*Math.max(1,1.45*h/w),pitch:Math.min(1.57,Math.max(.42,p+tilt)),hidePlayer:true,y})
  drawLiveOverlay(ctx,s,size,{...projection,foot:{x:size.w/2,y:size.h/2}})
}
selector.onchange=()=>select(selector.selectedIndex)
el('prev').onclick=()=>select(i-1)
el('next').onclick=()=>select(i+1)
el('before').onclick=()=>select(i,false,false)
el('after').onclick=()=>select(i,true,false)
el('reset').onclick=()=>select(i,after)
let drag=null
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,tilt]}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onpointermove=e=>{
  if(!drag)return
  yaw=drag[2]+(drag[0]-e.clientX)*.45
  tilt=drag[3]+(e.clientY-drag[1])*.005
  draw()
}
function magnify(scale){zoom=Math.max(.33,Math.min(2,zoom*scale));draw()}
canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(e.deltaY*.001))}
el('in').onclick=()=>magnify(.8)
el('out').onclick=()=>magnify(1.25)
function animate(t){
  if(!active)return
  draw(t)
  requestAnimationFrame(animate)
}
el('play').onclick=()=>{
  active=!active
  el('play').textContent=active?'정지':'재생'
  if(active)requestAnimationFrame(animate)
}
window.onresize=()=>draw()
const [seq,side]=location.hash.slice(1).split('-')
select(cases[Number(seq)-1]?Number(seq)-1:0,side==='after')
