import {SPECIES,AREAS,RARITY_NAMES,REGION_SPECIES_IDS} from '../../src/games/fishing/data.ts'
import {decodeOutfit} from '../../src/games/fishing/outfit.ts'
import {spriteDataUrl} from '../../src/games/fishing/sprites.ts'
import {drawLiveOverlay} from '../../src/games/fishing/scene.ts'
import {createLiveRenderer} from '../live-render.mjs'
import {mountCatchView} from '../catch-view.mjs'
import {fishingSample,stages} from './fishing-sample.mjs'
const $=id=>document.getElementById(id)
const [mode,id]=location.hash.slice(1).split('/')
const spotlight=!mode||mode==='treasures'
const prized=s=>s.rarity==='mythic'||s.rarity==='legend'
if(spotlight)$('rarity').value='prized'
const options=new URLSearchParams(location.search)
const outfit=decodeOutfit(options.get('wear')??'{}')
const faceCode=options.get('face')
const areas=new Map(AREAS.map(a=>[a.id,a.name]))
const sea=$('sea'),hud=$('hud'),ctx=hud.getContext('2d'),turn=$('turn')
let selected=SPECIES.find(s=>s.id===id)??SPECIES.find(s=>s.id===(spotlight?'dragon-king':'clownfish'))
let clay=false,magnify=false
let replay=!spotlight&&mode!=='model',first=false,yaw=57,pitch=.51,drag,preview,renderer
const base=SPECIES.filter(s=>!REGION_SPECIES_IDS.has(s.id)).map(s=>s.id)
const frontier=[...REGION_SPECIES_IDS]
let list=SPECIES,changed=true,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
let moment=0,current=-1,last=0,loss=false
const offsets=[]
let duration=0
for(const [phase,label,ms] of stages){
  offsets.push(duration)
  const index=offsets.length-1
  duration+=ms
  const b=document.createElement('button')
  b.textContent=label
  b.onclick=()=>{loss=false;seek(offsets[index]+(phase==='waiting'?270:phase==='caught'?540:ms*.31))}
  $('steps').append(b)
}
const buttons=[...$('steps').children]
const limit=()=>loss?offsets[4]+1200:duration
const press=(name,on)=>$(name).setAttribute('aria-pressed',String(on))
function seek(ms){
  moment=ms;current=-1;changed=true
  $('scrub').max=limit()
  press('loss',loss)
}
function select(s){
  selected=s
  $('sprite').src=spriteDataUrl('fish-'+s.id,4)
  $('name').textContent=s.name
  $('desc').textContent=[areas.get(s.area),RARITY_NAMES[s.rarity],s.minCm+'–'+s.maxCm+'cm'].join(' · ')
  for(const b of $('choices').children)b.setAttribute('aria-pressed',String(b.dataset.id===s.id))
  preview?.select(s.id)
  const page=replay?'play':$('rarity').value==='prized'?'treasures':'model'
  history.replaceState(null,'','#'+page+'/'+s.id)
  changed=true
}
function filter(){
  const query=$('search').value.trim().toLowerCase()
  const rarity=$('rarity').value
  list=SPECIES.filter(s=>(!$('area').value||$('area').value===s.area)&&
    (rarity==='prized'?prized(s):!rarity||rarity===s.rarity)&&(s.name.includes(query)||s.id.includes(query)))
  if(rarity==='prized')list.sort((a,b)=>Number(b.rarity==='mythic')-Number(a.rarity==='mythic'))
  $('count').textContent=list.length+' / '+SPECIES.length+'종'
  $('empty').hidden=!!list.length
  $('choices').replaceChildren()
  for(const s of list){
    const regional=REGION_SPECIES_IDS.has(s.id)
    const i=(regional?frontier:base).indexOf(s.id),cols=regional?8:13,rows=regional?5:14
    const b=document.createElement('button'),photo=document.createElement('span')
    if(regional)photo.className='frontier'
    photo.style.backgroundPosition=(i%cols)*100/(cols-1)+'% '+Math.floor(i/cols)*100/(rows-1)+'%'
    b.append(photo,document.createTextNode(s.name))
    b.dataset.id=s.id
    b.onclick=()=>{select(s);if(replay){loss=false;seek(offsets[4]+370)}}
    $('choices').append(b)
  }
  $('choices').scrollTop=0
  select(!list.length||list.includes(selected)?selected:list[0])
}
function reveal(){
  const choice=$('choices').querySelector('[aria-pressed=true]')
  if(choice)$('choices').scrollTop+=choice.getBoundingClientRect().top-$('choices').getBoundingClientRect().top-3
}
function step(n){
  if(!list.length)return
  select(list[(list.indexOf(selected)+n+list.length)%list.length])
  reveal()
  if(replay){loss=false;seek(offsets[4]+370)}
}
for(const [id,name] of areas)if(SPECIES.some(s=>s.area===id))$('area').add(new Option(name,id))
for(const [key,name] of Object.entries(RARITY_NAMES))$('rarity').add(new Option(name,key))
$('dress').href+=location.search
$('search').oninput=filter
$('area').onchange=$('rarity').onchange=filter
$('next').onclick=()=>step(1)
$('prev').onclick=()=>step(-1)
function setPause(value){
  paused=value
  $('play').textContent=paused?'재생':'일시정지'
  preview?.pause(paused)
}
function hint(){
  press('first',first)
  $('hint').textContent=replay?(first?'1인칭은 낚싯대를 따라 시선이 움직여요.':'화면을 드래그해 부두를 다른 각도에서 보세요.'):magnify?'드래그로 확대할 곳을 옮기고 방향키로 회전하세요.':'드래그하거나 방향키로 돌려서 원작 그림과 비교하세요.'
}
function inspect(){
  press('clay',clay);press('zoom',magnify)
  preview?.inspect(clay,magnify)
  hint()
}
$('clay').onclick=()=>{clay=!clay;inspect()}
$('zoom').onclick=()=>{magnify=!magnify;inspect()}
function switchMode(play){
  replay=play
  sea.hidden=hud.hidden=$('steps').hidden=$('tools').hidden=$('scrub').hidden=$('phase').hidden=!play
  turn.hidden=$('inspectTools').hidden=play
  press('replay',play);press('inspect',!play)
  $('error').hidden=true
  try{
    if(play){
      preview?.dispose();preview=null
      renderer??=createLiveRenderer(sea)
    }else preview??=mountCatchView(turn,selected.id)
  }catch(e){$('error').hidden=false;console.error(e)}
  inspect();select(selected);setPause(paused);seek(moment)
}
$('first').onclick=()=>{first=!first;hint();changed=true}
$('reset').onclick=()=>{first=false;yaw=57;pitch=.51;hint();changed=true}
$('loss').onclick=()=>{loss=true;seek(offsets[4]+130)}
$('play').onclick=()=>setPause(!paused)
$('scrub').oninput=()=>{setPause(true);seek(Number($('scrub').value))}
$('replay').onclick=()=>switchMode(true)
$('inspect').onclick=()=>switchMode(false)
sea.onpointerdown=e=>{if(!e.isPrimary||first)return;sea.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]}
sea.onpointermove=e=>{
  if(!drag)return
  yaw=drag[2]+(drag[0]-e.clientX)*.51
  pitch=Math.max(.23,Math.min(1.31,drag[3]+(e.clientY-drag[1])*.004))
  changed=true
}
sea.onlostpointercapture=()=>{drag=null}
function render(){
  if(!renderer||!sea.clientWidth)return
  const i=offsets.findLastIndex(start=>moment>=start)
  const lost=loss&&i===4
  if(current!==i){
    $('phase').textContent=lost?'놓침':stages[i][1]
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i&&!lost)))
    current=i
  }
  $('scrub').value=moment
  const s=fishingSample(lost?'lost':stages[i][0],moment-offsets[i],selected.id,yaw,moment+5000)
  s.outfit=outfit;s.faceCode=faceCode
  const w=sea.clientWidth,h=sea.clientHeight,k=Math.max(1.5,Math.min(3,h/156,w/205))
  const size={w:Math.round(w/k),h:Math.round(h/k)}
  if(size.w!==hud.width||size.h!==hud.height){hud.width=size.w;hud.height=size.h}
  const projection=renderer.render(s,size,{pitch,first,span:6.25,connect:false})
  drawLiveOverlay(ctx,s,size,projection)
}
function frame(now){
  const dt=Math.min(80,now-last)
  if(replay&&!document.hidden&&(changed||(!paused&&dt>23))){
    if(!paused)moment+=dt
    if(moment>=limit()&&!paused){loss=false;seek(0)}
    try{render()}catch(e){$('error').hidden=false;console.error(e);setPause(true)}
    changed=false
    last=now
  }
  requestAnimationFrame(frame)
}
new ResizeObserver(()=>{changed=true}).observe(sea)
filter();switchMode(replay);reveal()
if(paused)seek(offsets[4]+780)
requestAnimationFrame(frame)
