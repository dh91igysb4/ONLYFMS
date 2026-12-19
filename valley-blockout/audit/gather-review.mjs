import {createElement} from 'react'
import {createRoot} from 'react-dom/client'
import {ChopPanel} from '../../src/games/fishing/ChopPanel.tsx'
import {playerSprites} from '../../src/games/fishing/outfit.ts'
import {DEFAULT_OUTFIT} from '../../src/games/fishing/wardrobe.ts'
import {MAT_CAP,MAT_LABEL} from '../../src/games/fishing/isleEcon.ts'
import {OBJ_HP,GEMS} from '../../src/games/fishing/mine/data.ts'
import {replayChop,woodFor} from '../../src/games/fishing/chopGame.ts'
import {createLiveRenderer} from '../live-render.mjs'
import {seed,sequence,kinds,hitsFor,fieldPick} from './gather-sample.mjs'

const $=id=>document.getElementById(id)
const canvas=$('room')
const names={rock:'돌',hard:'단단한 돌',iron:'철광석',crystal:'수정',goldOre:'금광석',gem:'보석',weed:'잡초',bomb:'폭파',tree:'오늘의 나무'}
for(const id of kinds)$('places').add(new Option(names[id],id))
let renderer,root,focus,stage=0,ms=0,last,yaw,tilt,zoom,eye=false,queued=false,paused=true
const isOre=()=>kinds.includes(focus)
const duration=()=>focus==='bomb'?3530:1540
const stepCount=()=>hitsFor(focus)
const sprites=playerSprites(DEFAULT_OUTFIT,'axe')
const hero={idle:sprites['player-idle-side'],raise:sprites['player-cast-side'],strike:sprites['player-reel-side']}
function practice(){
  if(root)root.unmount()
  root=createRoot($('play'))
  root.render(createElement(ChopPanel,{
    hero,seed,axe:1,wood:0,woodCap:MAT_CAP,models:{outfit:DEFAULT_OUTFIT},onClose:practice,
    onSubmit:async log=>{
      const sim=replayChop(seed,log)
      if(!sim)return null
      const base=woodFor(sim.cuts)
      return {base,n:base,cuts:sim.cuts,misses:sim.misses}
    }
  }))
}
function request(){
  if(queued||focus==='play')return
  queued=true
  requestAnimationFrame(draw)
}
function draw(now){
  queued=false
  if(focus==='play')return
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  if(!paused&&last!=null){
    ms+=Math.min(102,now-last)
    if(ms>duration()){
      if(stage+1<stepCount()){ms=0;stage++}
      else {ms=duration();paused=true;$('pause').textContent='재생'}
    }
  }
  last=now
  $('time').value=String(ms+stage*duration())
  const wood=focus==='tree',bomb=focus==='bomb'
  const {frame,x,z,result}=sequence(focus,stage,ms)
  frame.rot.deg=yaw
  const settings=wood?[4.61,.414,1.541,6.11]:bomb?[5.48,.739,.696,7.33]:[3.376,.436,.863,4.83]
  const [span,pitch,y,width]=settings
  renderer??=createLiveRenderer(canvas)
  renderer.render(frame,{w:w/2,h:h/2},eye?{first:true,connect:false}:
    {focus:[x,z+(wood?.18:-.315)],y,pitch:Math.max(.093,Math.min(1.562,pitch+tilt)),span:zoom*Math.max(span,width*h/w)})
  const label=wood?(ms<325?'벌목 전':'벌목 후'):bomb?(ms<1600?'점화':ms<2000?'발파':'통로 개방'):
    '내구도 '+(result?.hp??OBJ_HP[focus]-stage*fieldPick)+' / '+OBJ_HP[focus]
  $('hint').textContent=label
  $('status').textContent=wood?'숲 · 오늘의 나무':'폐광 39층 · '+names[focus]
  const collected=frame.gathering?.goods.map(id=>MAT_LABEL[id]??GEMS[id]?.name)
  $('info').textContent=wood?'청록색 띠가 달린 나무가 오늘의 벌목 대상이에요. 직접 벌목을 누르면 미니게임을 해 볼 수 있어요.':
    bomb?'원작의 폭파 범위 안에서 다섯 개가 부서지고 40층으로 이어지는 사다리가 드러나는 예시예요.':
    collected?.length?'가방에 들어온 품목　'+collected.join(' · '):
    focus==='weed'?'잡초를 제거할 때는 체력을 쓰지 않아요.':`39층에서는 ${fieldPick}단계 곡괭이를 써요. 아래 단추로 타격 전후를 비교해 보세요.`
  if(!paused)request()
}
function reset(){
  eye=false;yaw=focus==='tree'?-25:focus==='bomb'?32:46;tilt=0;zoom=1
  $('eye').setAttribute('aria-pressed','false')
  request()
}
function seek(n,play=false){
  stage=Math.min(stepCount()-1,Math.floor(n/duration()))
  ms=n-stage*duration();paused=!play
  playback()
}
function visit(id){
  focus=id
  history.replaceState(null,'','#'+id)
  const panel=id==='play'
  $('play').hidden=!panel
  $('display').hidden=panel
  $('ores').hidden=!isOre()
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===(isOre()?'ore':id)))
  if(panel){
    $('info').textContent='가지가 없는 쪽을 눌러 보세요. 키보드 ← → 또는 A D와 화면 단추를 쓸 수 있어요. 이 연습은 여러 번 할 수 있어요.'
    practice()
    return
  }
  if(root){root.unmount();root=null}
  if(isOre())$('places').value=id
  $('time').max=String(duration()*stepCount())
  $('steps').replaceChildren()
  const cues=id==='bomb'?[['점화',680],['폭파',1774],['획득',2367],['사다리 발견',3200]]:
    id==='tree'?[['오늘의 나무',0],['도끼질',178],['목재 획득',603],['그루터기',1340]]:
    [['타격 전',0],...Array.from({length:stepCount()},(_,i)=>[(i+1)+'타',duration()*i+224]),['채광 후',(stepCount()-1)*duration()+518]]
  for(const [label,t] of cues){
    const button=document.createElement('button')
    button.textContent=label;button.onclick=()=>seek(t)
    $('steps').append(button)
  }
  reset()
  seek(id==='bomb'?600:id==='tree'?0:96)
}
$('places').onchange=e=>visit(e.target.value)
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>visit(b.dataset.view==='ore'?'goldOre':b.dataset.view)
$('back').onclick=()=>visit(kinds[(kinds.indexOf(focus)+kinds.length-1)%kinds.length])
$('next').onclick=()=>visit(kinds[(kinds.indexOf(focus)+1)%kinds.length])
$('reset').onclick=reset
$('eye').onclick=()=>{
  if(eye)reset()
  else{eye=true;yaw=focus==='tree'?0:180;$('eye').setAttribute('aria-pressed','true');request()}
}
$('again').onclick=()=>seek(0,true)
$('time').oninput=e=>seek(Number(e.target.value))
function setZoom(factor){if(eye)reset();zoom=Math.min(1.8,Math.max(.43,zoom*factor));request()}
$('plus').onclick=()=>setZoom(.84)
$('minus').onclick=()=>setZoom(1/.84)
function playback(){
  $('pause').textContent=paused?'재생':'일시정지'
  last=undefined
  request()
}
$('pause').onclick=()=>{
  if(paused&&ms>=duration()&&stage+1===stepCount())return seek(0,true)
  paused=!paused;playback()
}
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


const start=location.hash.slice(1)
visit([...kinds,'play','tree','bomb'].includes(start)?start:'goldOre')
