// Read-only preview. Use the same state adapter and camera as the game.
import {createLiveRenderer} from '../live-render.mjs'
import {MAPS} from '../../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN,TILE} from '../../src/games/fishing/map.ts'
import {galleryScene} from '../../src/games/fishing/scene.ts'
import {THEMES,THEME_LOOK,THEME_PARTS,SPECIAL_IDS} from '../../src/games/fishing/gallery.ts'
import {HALL2_PEDESTALS} from '../../src/games/fishing/maps/hall2.ts'
import {SPECIES} from '../../src/games/fishing/data.ts'
import {fishDisplayName} from '../../src/games/fishing/fishName.ts'

const $=id=>document.getElementById(id)
const canvas=$('room'),view=createLiveRenderer(canvas)
const ids=Object.keys(HALL2_PEDESTALS)
const fishOptions=new Map()
const themes=[{id:'base',name:'기본'},...THEMES]
const shots={
  myth:[17.5,3.5,3.48,.266,1.96,6.49],
  legends:[17.5,9,7.73,.71,1.55,22.35],
  room:[17.5,9,17.82,1.17,.74,35.7]
}
for(const id of ids){
  const {tx,ty}=HALL2_PEDESTALS[id]
  const species=SPECIES.find(s=>s.id===id)
  const royal=species.rarity==='mythic'
  const option=new Option(species.name,id)
  fishOptions.set(species,option)
  $('fish').add(option)
  shots[id]=[tx+.5,ty+.5,royal?2.95:2.35,royal?.22:.32,royal?2.02:1.77,2.2,ty===10?18:0]
}
for(const {id,name} of themes){
  const button=document.createElement('button'),dot=document.createElement('span')
  button.dataset.theme=id
  dot.className='dot'
  dot.style.background=THEME_LOOK[id]?.wallDark??'#cba86e'
  button.append(dot,name)
  $('themes').append(button)
}
const [spot,look,progress,variant]=location.hash.slice(1).split('/')
const shiny=new Set(variant==='shiny'?ids:ids.filter(id=>variant?.split(',').includes(id)))
let focus=Object.hasOwn(shots,spot)?spot:'legends',theme=themes.some(t=>t.id===look)?look:'abyss'
let stage=['empty','mid'].includes(progress)?progress:'full'
let yaw=0,tilt=0,zoom=1,frame,queued=false
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches,ms=1640,last
function request(){
  if(queued)return
  queued=true
  requestAnimationFrame(draw)
}
function draw(now){
  queued=false
  if(!paused&&last!=null)ms+=Math.min(88,now-last)
  last=now
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const [x,z,height,pitch,y,width,angle=0]=shots[focus]
  frame.tMs=ms;frame.rot.deg=yaw+angle
  view.render(frame,{w:w/2,h:h/2},{focus:[x,z],y,hidePlayer:true,
    pitch:Math.max(.085,Math.min(1.565,pitch+tilt)),span:zoom*Math.max(height,width*h/w)})
  if(!paused)request()
}
function reset(){yaw=0;tilt=0;zoom=1;request()}
function select(){
  const complete=stage==='full',themeId=complete&&theme!=='base'?theme:null
  const exhibits=complete?SPECIAL_IDS:stage==='empty'?[]:['imugi','grouper','fire-dragonfish','thousand-turtle','oarfish']
  const expansions=complete?5:stage==='empty'?0:2
  const gallery=galleryScene({exhibits,shinyExhibits:[...shiny],expansions,theme:themeId,projects:themeId?THEME_PARTS.map(p=>themeId+'-'+p.part):[]})
  const [x,z]=shots[focus]
  frame={map:MAPS.hall2,opened:ALL_AREAS_OPEN,phase:'idle',rot:{deg:yaw},
    player:{pos:{x:x*TILE,y:z*TILE},facing:'up',moving:false,walkMs:0},
    cond:{gameMinute:720,gameDay:1,weather:'sun',season:'spring'},gallery}
  const selected={theme:themeId??'base',view:focus,stage}
  for(const key in selected)for(const el of document.querySelectorAll('[data-'+key+']'))
    el.setAttribute('aria-pressed',el.dataset[key]===selected[key])
  for(const [species,option] of fishOptions){
    option.text=fishDisplayName(species.name,exhibits.includes(species.id)&&shiny.has(species.id))
  }
  $('fish').value=ids.includes(focus)?focus:''
  $('status').textContent='전시 '+exhibits.length+' / '+ids.length+'　·　확장 '+expansions+'단계'
  $('note').textContent=ids.includes(focus)&&!exhibits.includes(focus)?
    '아직 전시하지 않은 자리야. 전시 완료를 누르면 이 어종을 볼 수 있어.':
    complete?'전시를 마친 예시야. 테마를 고르면 배경과 바닥, 조명이 함께 바뀌어.':
    '기증과 전시료 납부를 마친 자리에만 물고기가 나타나. 테마를 누르면 전시 완료 상태로 넘어가.'
  const single=ids.includes(focus)
  const all=(single?[focus]:exhibits).every(id=>shiny.has(id))
  $('shiny').disabled=single?!exhibits.includes(focus):!exhibits.length
  $('shiny').textContent=(single?'':'전체 ')+(all?'일반색으로':'✦ 다른 색으로')
  const hash=[focus,theme,stage]
  if(shiny.size)hash.push(shiny.size===ids.length?'shiny':[...shiny].join(','))
  history.replaceState(null,'','#'+hash.join('/'))
  request()
}
$('shiny').onclick=()=>{
  const targets=ids.includes(focus)?[focus]:frame.gallery.exhibits.map(e=>e.species)
  const all=targets.every(id=>shiny.has(id))
  for(const id of targets)all?shiny.delete(id):shiny.add(id)
  select()
}
function visit(id){focus=id||'myth';reset();select()}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>visit(b.dataset.view)
for(const b of document.querySelectorAll('[data-theme]'))b.onclick=()=>{theme=b.dataset.theme;stage='full';select()}
for(const b of document.querySelectorAll('[data-stage]'))b.onclick=()=>{
  stage=b.dataset.stage
  if(!ids.includes(focus)&&focus!=='room'){focus='room';reset()}
  select()
}
$('fish').onchange=e=>visit(e.target.value)
function step(delta){
  const i=ids.indexOf(focus)
  visit(ids[i<0?(delta<0?ids.length-1:0):(i+delta+ids.length)%ids.length])
}
$('back').onclick=()=>step(-1)
$('next').onclick=()=>step(1)
$('reset').onclick=reset
function setZoom(factor){zoom=Math.min(1.8,Math.max(.43,zoom*factor));request()}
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
select()
playback()
