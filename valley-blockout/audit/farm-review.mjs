import {createLiveRenderer} from '../live-render.mjs'
import {MAPS} from '../../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN,TILE} from '../../src/games/fishing/map.ts'
import {CROPS,MACHINES,RECIPES,FACILITIES} from '../../src/games/fishing/farm/data.ts'
import {FARM_SITES} from '../../src/games/fishing/maps/farm.ts'
import {farmSample,crops,sampleAction} from './farm-sample.mjs'

const $=id=>document.getElementById(id)
const canvas=$('room'),view=createLiveRenderer(canvas)
const places={
  fields:['텃밭',11.48,15.5,10.61,.856,.74,16,4],
  bed:['작물 한 줄',8,11.5,3.51,.502,.786,7.35,8],
  coop:['닭장',25,13.28,5.1,.55,1.49,7.4,9],
  barn:['외양간',32,13.36,5.26,.602,1.44,7.2,-8],
  pen:['돼지우리',32,20,5.03,.487,1.48,7.2,-9],
  store:['창고',24.5,20.7,4.21,.454,1.25,5.6,16],
  all:['농장 전경',20,15,25,.97,.24,41.9,4],
  sow:['파종',8,12,3.93,.55,.93,7.3,-36],
  harvest:['수확',8,12,4.12,.568,.94,7.3,39],
  feed:['먹이 주기',24.5,14.58,4.12,.497,1.04,6.1,25],
  load:['재료 투입',11.5,8.21,3.58,.488,1.36,5.1,48],
  collect:['완성품 수령',11.5,8.21,3.58,.488,1.36,5.1,-51]
}
for(const id of MACHINES){
  const site=FARM_SITES[id]
  const name=FACILITIES.find(f=>f.id===id).label
  places[id]=[name,site.tx+1.5,7,id==='mill'?5.1:4.46,site.tx>20?.661:.492,id==='mill'?1.98:1.64,5.1,id==='oven'?-12:9]
}
const ids=['all','fields','bed','coop','barn','pen',...MACHINES,'store','sow','harvest','feed','load','collect']
for(const id of ids)$('places').add(new Option(places[id][0],id))
for(const id of crops)$('crop').add(new Option(CROPS[id].label,id))
const initial=location.hash.slice(1).split('/')
let focus=ids.includes(initial[0])?initial[0]:'fields'
if(crops.includes(initial[1]))$('crop').value=initial[1]
else $('crop').value='tomato'
if([...$('stage').options].some(o=>o.value===initial[2]))$('stage').value=initial[2]
let batch=Number(initial[3])>>>0,frame,action,eye=false,yaw,tilt,zoom,queued=false
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches,ms=1640,last
function request(){
  if(queued)return
  queued=true
  requestAnimationFrame(draw)
}
function draw(now){
  queued=false
  if(!paused&&last!=null)ms+=Math.min(92,now-last)
  last=now
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const [,x,z,span,pitch,y,width]=places[focus]
  const t=ms%1720/960
  frame.tMs=ms
  frame.rot.deg=yaw
  frame.farmAction=action&&t<1?{...action,t}:undefined
  view.render(frame,{w:w/2,h:h/2},eye?{first:true,connect:false}:
    {focus:[x,z],y,hidePlayer:!action,pitch:Math.max(.112,Math.min(1.564,pitch+tilt)),span:zoom*Math.max(span,width*h/w)})
  if(!paused)request()
}
function select(){
  const crop=$('crop').value,stage=$('stage').value
  action=sampleAction(focus,crop)
  const mode=action?focus:stage
  const farm=farmSample(mode,crop,action?0:batch)
  const site=FARM_SITES[focus]
  const [px,pz]=site?[site.tx+(site.w===6?2.5:1.5),site.ty+site.h+.5]:
    focus==='feed'?[24.5,15.5]:focus==='load'||focus==='collect'?[11.5,8.5]:
    focus==='all'?[20.5,25.5]:focus==='store'?[24.5,22.5]:[7.5,12.5]
  frame={map:MAPS.farm,farm,tMs:ms,phase:'idle',opened:ALL_AREAS_OPEN,rot:{deg:yaw},
    player:{pos:{x:px*TILE,y:pz*TILE},facing:'up',walkMs:0,moving:false},
    cond:{gameMinute:720,gameDay:1,weather:'sun',season:'spring'}}
  const group=focus==='bed'?'fields':['barn','pen'].includes(focus)?'coop':MACHINES.includes(focus)?'oven':focus
  for(const b of document.querySelectorAll('[data-go]'))b.setAttribute('aria-pressed',String(b.dataset.go===group))
  $('places').value=focus
  $('eye').setAttribute('aria-pressed',String(eye))
  $('status').textContent=places[focus][0]+' · '+(action?'반복 재생':farm.soil.length*6+'칸')
  const jobs=farm.jobs.filter(j=>j.id===focus),machine=MACHINES.includes(focus)
  $('note').textContent=action?'본편에서는 서버가 확인한 작업만 메뉴를 닫은 뒤 한 번 재생해요. 여기서는 동작을 반복해서 볼 수 있어요.':
    site&&farm.footprints.some(p=>p.tx===site.tx&&p.ty===site.ty)?'건설 예정지예요. 농장 상태를 바꾸면 완공된 모습을 볼 수 있어요.':
    machine?jobs.map(j=>({working:'가공 중',done:'수령 가능',waiting:'대기 중'})[j.state]+' · '+RECIPES[j.recipe].label).join('　/　')||'대기열이 비어 있어요. 가공 중인 재료와 완료품은 작업이 있을 때만 나타나요.':
    mode==='empty'||mode==='start'?'비어 있는 이랑과 건물을 살펴보세요. 아직 열리지 않은 자리는 말뚝과 표지판으로 표시해요.':
    group==='coop'?'먹이를 먹은 동물은 고개를 숙이고, 수령할 생산물이 있으면 동물 위에 해당 품목이 떠요.':
    focus==='store'?'창고의 도르래와 작업 도구, 출입문 경첩을 가까이에서 볼 수 있어요.':
    focus==='all'?'왼쪽은 밭, 오른쪽은 축사와 창고예요. 북쪽 물가를 따라 가공시설이 있어요.':
    mode==='ripe'?'모든 작물이 수확할 때까지 자랐어요.':CROPS[farm.crops[0]?.crop]?.label+' 이랑을 왼쪽부터 보면 씨앗, 새싹, 자라는 작물, 수확기 순서예요.'
  history.replaceState(null,'','#'+[focus,crop,stage,batch].join('/'))
  request()
}
function reset(){
  eye=false;yaw=places[focus][7];tilt=0;zoom=1
  $('eye').setAttribute('aria-pressed','false')
  request()
}
function visit(id){
  focus=id
  reset()
  if(sampleAction(id,$('crop').value))ms=paused?506:0
  select()
}
$('places').onchange=e=>visit(e.target.value)
for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>visit(b.dataset.go)
$('back').onclick=()=>visit(ids[(ids.indexOf(focus)+ids.length-1)%ids.length])
$('next').onclick=()=>visit(ids[(ids.indexOf(focus)+1)%ids.length])
$('reset').onclick=reset
$('eye').onclick=()=>{
  if(eye)reset()
  else{eye=true;yaw=0;$('eye').setAttribute('aria-pressed','true');request()}
}
$('crop').onchange=()=>{
  if(['empty','start','middle'].includes($('stage').value))$('stage').value='mixed'
  visit('bed')
}
$('stage').onchange=()=>visit(action?'fields':focus)
$('batch').onclick=()=>{
  batch++
  $('stage').value='mixed'
  visit(MACHINES.includes(focus)?focus:'oven')
}
function setZoom(factor){if(eye)reset();zoom=Math.min(1.8,Math.max(.43,zoom*factor));request()}
$('plus').onclick=()=>setZoom(.84)
$('minus').onclick=()=>setZoom(1/.84)
function playback(){
  $('pause').textContent=paused?'재생':'일시정지'
  last=undefined
  request()
}
$('pause').onclick=()=>{paused=!paused;playback()}
canvas.onwheel=e=>{e.preventDefault();setZoom(Math.exp(.001*e.deltaY))}
canvas.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault()
  yaw+=e.key==='ArrowLeft'?-9:e.key==='ArrowRight'?9:0
  tilt+=e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0
  request()
}
const contacts=new Map()
function pinch(){
  const [a,b]=contacts.values()
  return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);contacts.set(e.pointerId,e)}
canvas.onpointermove=e=>{
  const old=contacts.get(e.pointerId)
  if(!old)return
  const before=contacts.size===2?pinch():0
  contacts.set(e.pointerId,e)
  if(before)return setZoom(before/pinch())
  yaw+=(old.clientX-e.clientX)*.38
  tilt=Math.min(1.44,Math.max(-1,tilt+(e.clientY-old.clientY)*.006))
  request()
}
canvas.onlostpointercapture=e=>contacts.delete(e.pointerId)
new ResizeObserver(request).observe(canvas)

visit(focus)
playback()
