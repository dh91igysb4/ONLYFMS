import {createLiveRenderer} from '../live-render.mjs'
import {ALL_AREAS_OPEN} from '../../src/games/fishing/map.ts'
import {HALL} from '../../src/games/fishing/maps/hall.ts'
import {SPECIES} from '../../src/games/fishing/data.ts'
import {fameFrames} from '../../src/games/fishing/fame.ts'
import {boards,site} from './profile-sample.ts'
import './fame-review.css'

const root=document.getElementById('hud-demo')
root.innerHTML=`
<header><h1>명예의 전당</h1><span>마을회관 1층 · 예시 기록</span>
<label>최대어 <select id="species" aria-label="최대어"></select></label></header>
<canvas aria-label="마을회관 기록 진열장"></canvas>
<footer><nav aria-label="시점 선택"></nav><span>드래그로 회전 · 휠로 확대</span>
<label class="zoom">배율<input type="range" min="57" max="152" value="100" aria-label="화면 배율"></label>
<button id="clear" aria-pressed="false">빈 진열장</button></footer>`
const canvas=root.querySelector('canvas'),list=root.querySelector('select')
const nav=root.querySelector('nav'),clear=root.querySelector('#clear')
const scale=root.querySelector('input')
const views=[
  ['전체',18.25,1.42,2.82,6.15,.19],
  ['박제',17,1.46,1.36,2.32,.1],
  ['초상',19.5,1.46,1.75,3.46,.08],
  ['북쪽 벽',15.5,.92,1.83,1.7,.09],
]
for(const f of SPECIES)list.add(new Option(f.name,f.id))
list.value=SPECIES.some(s=>s.id===location.hash.slice(1))?location.hash.slice(1):'bluefin'
const renderer=createLiveRenderer(canvas)
const frame={map:HALL, phase:'idle',player:{...HALL.spawn,walkMs:0,moving:false},opened:ALL_AREAS_OPEN,
  cond:{gameMinute:720,gameDay:1,weather:'sun',season:'spring'},gauge:0,hudTop:0,fade:0,tMs:1610}
let active=0,zoom=1,yaw=0,pitch=0,drag,raf
function draw(){
  raf=0
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const [,x,z,height,width]=views[active]
  frame.rot={deg:yaw}
  renderer.render(frame,{w,h},{focus:[x,z],y:2.04,span:zoom*Math.max(height,width*h/w),pitch,hidePlayer:true})
}
function schedule(){if(!raf)raf=requestAnimationFrame(draw)}
function update(){
  const fish=SPECIES[list.selectedIndex]
  const records=boards.map(b=>b.key!=='biggest'||fish.name===b.rows[0].detail?b:
    {...b,rows:[{...b.rows[0],detail:fish.name,text:fish.maxCm+'cm'}]})
  const empty=clear.getAttribute('aria-pressed')==='true'
  frame.fame=fameFrames(empty?{records:records.map(b=>({...b,rows:[]})),site:site.map(b=>({...b,rows:[]}))}:{records,site},'fishing')
  schedule()
}
function choose(i){
  active=i;zoom=1;scale.value=100;yaw=0;pitch=views[i][5]
  Array.from(nav.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  schedule()
}
views.forEach(([name],i)=>{
  const b=document.createElement('button');b.textContent=name
  b.onclick=()=>choose(i);nav.append(b)
})
list.onchange=()=>{clear.setAttribute('aria-pressed','false');choose(1);update()}
clear.onclick=()=>{clear.setAttribute('aria-pressed',String(clear.getAttribute('aria-pressed')!=='true'));update()}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]}
canvas.onpointermove=e=>{
  if(!drag)return
  yaw=Math.max(-66,Math.min(66,drag[2]+.27*(drag[0]-e.clientX)))
  pitch=Math.min(1.18,Math.max(-.12,drag[3]+.004*(e.clientY-drag[1])))
  schedule()
}
canvas.onlostpointercapture=()=>{drag=null}
scale.oninput=()=>{zoom=100/scale.valueAsNumber;schedule()}
canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.66,Math.min(1.75,zoom*Math.exp(.001*e.deltaY)));scale.value=100/zoom;schedule()}
new ResizeObserver(schedule).observe(canvas)
choose(matchMedia('(orientation:portrait)').matches||SPECIES.some(s=>s.id===location.hash.slice(1))?1:0);update()
