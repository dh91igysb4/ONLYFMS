import {createLiveRenderer} from '../live-render.mjs'
import {fishingSample} from './fishing-sample.mjs'
import {drawLiveOverlay} from '../../src/games/fishing/scene.ts'
import {WEATHERS,WEATHER_NAMES,shownWeather} from '../../src/games/fishing/clock.ts'
import {DRILL_MS,drillStage} from '../../src/games/fishing/iceDrill.ts'
import {TILE} from '../../src/games/fishing/map.ts'
import {MAPS} from '../../src/games/fishing/maps/index.ts'
import './weather-review.css'

const root=document.querySelector('#hud-demo')
const places={
  rain:['부두 · 비','village',-24,.54,10],
  snow:['마을 · 눈','village',24,.59,11],
  fog:['늪지 · 안개','swamp',58,.42,10],
  ice:['산정 · 얼음낚시','summit',43,1,3.45],
}
root.innerHTML=`
<header><h1>펨타듀 밸리</h1><nav>${Object.entries(places).map(([id,[name]])=>`<button id="${id}">${name}</button>`).join('')}</nav><a>직접 플레이 ↗</a></header>
<section><canvas aria-label="날씨와 얼음낚시"></canvas><canvas aria-hidden="true"></canvas>
<div id="steps">${['첫 균열','갈라짐','깨지기 직전','구멍','찌'].map((label,i)=>`<button id="step${i}">${label}</button>`).join('')}</div></section>
<footer><button id="pause">정지</button><button id="eye">1인칭</button><button id="night">밤</button><button id="wet"></button>
<span>드래그로 회전 · 휠로 확대</span><button id="reset">시점 초기화</button></footer>`
const el=id=>document.getElementById(id)
const [canvas,overlay]=root.querySelectorAll('canvas')
const renderer=createLiveRenderer(canvas),ctx=overlay.getContext('2d')
let selected,first,night,wet,paused,yaw,pitch,span,drag,last,ms,raf
const times=[160,560,960,1590,3100]
const options=new URLSearchParams(location.search)
// Repeat the same sky view e.g. ?weather=rainbow&first&still&pitch=-20&yaw=-53#rain
const weather=WEATHERS.find(w=>w===options.get('weather'))
const heading=parseFloat(options.get('yaw')),tilt=parseFloat(options.get('pitch'))
const [tx,ty]=options.has('bank')?[34,22]:[21,16]
function active(id,value){el(id).setAttribute('aria-pressed',String(value))}
function redraw(){if(!raf)raf=requestAnimationFrame(draw)}
function draw(now){
  raf=0
  if(!paused&&last)ms+=Math.min(now-last,100)
  last=now
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const ice=selected==='ice',fog=selected==='fog',time=ms%4800
  const step=time<DRILL_MS?drillStage(time):time<2400?3:4
  const fishing=ice&&step===4
  const s=fishingSample(fishing?'waiting':'idle',fishing?time-2400+680:0,undefined,yaw,ms+5820)
  s.map=MAPS[places[selected][1]]
  s.externalHud=true
  s.holding=null
  s.cond={...s.cond,gameMinute:night?1350:700,weather:wet?(weather??'rain'):'sun',season:selected==='snow'&&!weather?'winter':'spring'}
  if(ice||fog)s.player={...s.player,pos:{x:(ice?tx+.5:24.5)*TILE,y:(ice?ty+1.5:11.5)*TILE},facing:'up'}
  if(ice){
    if(step<3)s.drill={tx,ty,ms:time}
    s.dyn={holes:new Set(step>=3?[tx+','+ty]:[])}
    if(fishing)s.bobber={x:(tx+.5)*TILE,y:(ty+.5)*TILE}
    times.forEach((_,i)=>active('step'+i,i===step))
  }
  const size={w:Math.round(288*w/h),h:288}
  if(overlay.width!==size.w||overlay.height!==size.h){overlay.width=size.w;overlay.height=size.h}
  const view={first,pitch,span,connect:false}
  if(!first&&ice){
    const portrait=w/h<.85
    view.focus=[tx+.5,ty+(portrait?.87:.5)]
    if(portrait)view.span=span*.78*h/w
  }
  drawLiveOverlay(ctx,s,size,renderer.render(s,size,view))
  if(!paused)redraw()
}
function reset(){
  yaw=first&&selected==='ice'?-14:places[selected][2]
  pitch=first?(selected==='ice'?.92:.08):places[selected][3]
  if(Number.isFinite(heading))yaw=heading
  if(Number.isFinite(tilt))pitch=Math.max(first?-1:.11,Math.min(1.55,tilt*Math.PI/180))
  span=places[selected][4]
  redraw()
}
function controls(){
  for(const id in places)active(id,id===selected)
  active('night',night);active('wet',wet);active('eye',first)
  el('wet').textContent=weather?WEATHER_NAMES[shownWeather(weather,selected==='ice')]:
    selected==='snow'||selected==='ice'?'눈':'비'
  el('steps').hidden=selected!=='ice'
  el('pause').textContent=paused?'재생':'정지'
  root.querySelector('a').href='hud.html#'+selected
  redraw()
}
function select(id){
  selected=id
  first=options.has('first')
  night=false
  wet=!!weather||id==='rain'||id==='snow'
  ms=960;last=null
  paused=options.has('still')
  controls();reset()
}
for(const id in places)el(id).onclick=()=>{history.replaceState(null,'','#'+id);select(id)}
times.forEach((t,i)=>el('step'+i).onclick=()=>{ms=t;paused=true;controls()})
el('pause').onclick=()=>{paused=!paused;last=null;controls()}
el('night').onclick=()=>{night=!night;controls()}
el('wet').onclick=()=>{wet=!wet;controls()}
el('eye').onclick=()=>{first=!first;controls();reset()}
el('reset').onclick=reset
canvas.onpointerdown=e=>{drag=e;canvas.setPointerCapture(e.pointerId)}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onpointermove=e=>{
  if(drag?.pointerId!==e.pointerId)return
  yaw+=(drag.clientX-e.clientX)*.31
  pitch=Math.max(first?-1:.11,Math.min(1.55,pitch+(e.clientY-drag.clientY)*.006))
  drag=e;redraw()
}
canvas.onwheel=e=>{
  e.preventDefault()
  if(!first)span=Math.max(2,Math.min(20,span*Math.exp(e.deltaY*.001)))
  redraw()
}
new ResizeObserver(redraw).observe(canvas)
select(Object.hasOwn(places,location.hash.slice(1))?location.hash.slice(1):'rain')
