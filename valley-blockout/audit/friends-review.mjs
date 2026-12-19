import {friendsSample,angles} from './friends-sample.mjs'
import {createLiveRenderer} from '../live-render.mjs'
import {syncTags} from '../../src/games/fishing/peerTags.ts'
import {bragCard} from '../../src/games/fishing/show.ts'

const $=id=>document.getElementById(id),canvas=$('view'),renderer=createLiveRenderer(canvas)
const buttons=[...document.querySelectorAll('[data-view]')]
const press=(b,on)=>b.setAttribute('aria-pressed',String(on))
const info={
  friends:'노란 우비가 내 캐릭터예요. 친구의 옷을 바꾸거나 참돔을 들어 보세요.',
  walk:'두 친구의 앞뒤 순서가 바뀌어도 이름과 옷차림이 그대로 따라가요.',
  pier:'친구가 던진 낚싯줄을 따라 찌와 물결을 확인해 보세요.',
  sand:'모래를 밟으면 발자국이 남고 3초에 걸쳐 사라져요.',
  lighthouse:'밤이 되면 등대에서 빛이 나와 바다를 한 바퀴씩 비춰요.',
  spring:'대나무 물길 아래에서 온천 김이 세 줄기로 피어올라요.'
}
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
let mode,time,zoom,yaw,pitch,drag,last=0,dirty=true
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches
const options={names:true,change:false,brag:false,alone:false,night:false}
function reset(){
  zoom=1
  pitch=angles[mode][3];yaw=angles[mode][4]
  dirty=true
}
function refresh(){
  const together=['friends','walk','pier'].includes(mode)
  $('names').hidden=!together
  $('night').hidden=mode!=='lighthouse'&&mode!=='spring'
  $('cast').hidden=mode!=='pier'
  $('change').hidden=!['friends','walk'].includes(mode)||options.alone
  $('alone').hidden=!['friends','walk'].includes(mode)
  $('brag').hidden=mode!=='friends'||options.alone
  $('again').hidden=together&&mode!=='pier'
  $('pause').textContent=paused?'재생':'일시정지'
  for(const [key,value] of Object.entries(options))press($(key),value)
  $('hint').textContent=options.alone?'혼자 보는 중이에요. 다시 누르면 친구들이 돌아와요.':info[mode]
  dirty=true
}
function select(next){
  mode=next
  for(const b of buttons)press(b,b.dataset.view===mode)
  history.replaceState(null,'','#'+mode)
  options.night=mode==='lighthouse'
  options.alone=false
  time=mode==='sand'?0:mode==='lighthouse'?1020:1450
  reset();refresh()
}
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const [x,z,span,,,y]=angles[mode]
  const phaseTime=time%7200
  const phase=mode!=='pier'?'waiting':$('cast').value!=='auto'?$('cast').value:
    phaseTime<850?'charging':phaseTime<3650?'waiting':phaseTime<4500?'bite':'fighting'
  const state=friendsSample(mode==='friends'&&options.brag?'brag':mode,time,{...options,phase})
  const width={friends:11.85,walk:10.7,pier:8.65,sand:10.55,lighthouse:10.5,spring:7.24}[mode]
  state.rot.deg=yaw
  const projection=renderer.render(state,{w:w/2,h:h/2},{
    focus:[x,z],pitch,y,span:zoom*Math.max(span,width*h/w),
    hidePlayer:['pier','lighthouse','spring'].includes(mode),
  })
  const tags=[]
  if(options.names)for(const o of state.others??[]){
    const p=projection.nameAt(o.id)
    if(!p)continue
    const tag={id:o.id,handle:o.name,x:p.x*2,y:p.y*2,visible:p.x>0&&p.x<w/2&&p.y<h/2}
    if(mode==='friends'&&o.id==='friend-3')tag.emote='🎣'
    if(mode==='friends'&&!options.brag&&o.id==='friend-0')tag.say='같이 낚시할래?'
    if(o.holding)tag.card=bragCard({species:o.holding,kind:'brag',sizeCm:68,perfect:true})
    tags.push(tag)
  }
  syncTags($('namesLayer'),tags,w)
}
function tick(now){
  if(!document.hidden&&(dirty||(!paused&&now-last>=32))){
    if(!paused&&last)time+=Math.min(120,now-last)
    last=now
    draw();dirty=false
  }
  requestAnimationFrame(tick)
}
for(const key of Object.keys(options))$(key).onclick=()=>{options[key]=!options[key];refresh()}
for(const b of buttons)b.onclick=()=>select(b.dataset.view)
$('pause').onclick=()=>{paused=!paused;refresh()}
$('again').onclick=()=>{time=0;paused=false;refresh()}
$('cast').onchange=()=>{time=0;paused=false;refresh()}
$('reset').onclick=reset
function adjust(f){zoom=clamp(zoom*f,.43,2.15);dirty=true}
$('in').onclick=()=>adjust(.83);$('out').onclick=()=>adjust(1/.83)
canvas.onwheel=e=>{e.preventDefault();adjust(Math.exp(e.deltaY*.001))}
canvas.onpointerdown=e=>{
  if(!e.isPrimary)return
  canvas.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,yaw,pitch}
}
canvas.onpointermove=e=>{
  if(!drag||!e.isPrimary)return
  yaw=drag.yaw-(e.clientX-drag.x)*.32
  pitch=clamp(drag.pitch+(e.clientY-drag.y)*.006,.1,1.558)
  dirty=true
}
canvas.onlostpointercapture=()=>{drag=null}
new ResizeObserver(()=>{dirty=true}).observe(canvas)
select(buttons.find(b=>b.dataset.view===location.hash.slice(1))?.dataset.view??'friends')
requestAnimationFrame(tick)
