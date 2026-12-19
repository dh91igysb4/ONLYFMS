import {createLiveRenderer} from '../live-render.mjs'
import {garden,islandFrame,availableHouse,zoneCells} from './isle-sample.mjs'
import {ISLE_LAYOUTS} from '../../src/games/fishing/data.ts'
import {DECOS,DECO_MAX} from '../../src/games/fishing/deco.ts'
import {HOUSE_NAMES} from '../../src/games/fishing/valley.ts'
import {isleDoorFront} from '../../src/games/fishing/isle.ts'
import {ISLE_ZONES,clearCost,zoneNeeds,houseNeedsCleared} from '../../src/games/fishing/isleEcon.ts'
import {FACILITIES} from '../../src/games/fishing/gallery.ts'
import {TILE} from '../../src/games/fishing/map.ts'
import {CLEAR_MS} from '../../src/games/fishing/isleArt.ts'
import {select,turn,targetAt,targetSpan,targetName,moveTo,buildGhost,moveGhost,brushRotates,targetRotates} from '../../src/games/fishing/placing.ts'

const $=id=>document.getElementById(id),canvas=$('room'),marks=$('marks'),ctx=marks.getContext('2d')
const renderer=createLiveRenderer(canvas)
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
const pressed=(element,on)=>element.setAttribute('aria-pressed',String(on))
const info=text=>$('info').textContent=text
const buttons=[...document.querySelectorAll('[data-mode]')],tools=[...document.querySelectorAll('[data-tool]')]
const [tab,layoutId]=location.hash.slice(1).split('/')
const plans=new Map()
let layout=layoutId==='twin'?'twin':'crescent',mode,night=false,guest=false,built=true,coast='lighthouse'
let lifted=[]
let cleared=ISLE_ZONES,house=4,planted=true,zone=1,after=false,opening,cells=[]
let yaw,pitch,zoom,focus,span,width,y,proj,frame,whole=false,queued=false,last=0
let tool='build',sel,cursor,rot=0,drag,book,logicalWidth
for(const l of ISLE_LAYOUTS)$('layout').add(new Option(l.name,l.id))
$('layout').value=layout
HOUSE_NAMES.forEach((name,i)=>$('house').add(new Option(i+'단계 · '+name,i)))
for(const d of DECOS)$('item').add(new Option(d.name,d.id))
$('item').value='bench'
for(const f of FACILITIES){
  const b=document.createElement('button')
  b.textContent=f.name;b.dataset.site=f.id
  b.onclick=()=>{coast=f.id;reset()}
  $('links').append(b)
}
function schedule(){
  if(!queued){queued=true;requestAnimationFrame(draw)}
}
function update(){
  const key=[layout,cleared,planted].join('/')
  if(!plans.has(key))plans.set(key,{shape:garden(layout,cleared,house,planted),undo:[]})
  book=plans.get(key)
  book.shape.house=house
  const shape=mode==='clear'?garden(layout,zone-(after?0:1),0,false):book.shape
  frame=islandFrame(shape,{guest,night,owned:built?FACILITIES.map(f=>f.id):[]})
  $('zone').value=cleared
  $('level').textContent=cleared+' / '+ISLE_ZONES
  $('house').value=house
  for(const option of $('house').options)option.disabled=houseNeedsCleared(Number(option.value))>cleared
  $('houseNote').textContent=cleared===ISLE_ZONES?'다섯 집 단계와 장식 14종을 비교해 보세요.':'집은 개간 4구역부터, 큰 집은 8구역부터 볼 수 있어요.'
  $('status').textContent=$('layout').selectedOptions[0].textContent+' · '+(mode==='clear'?zone+'구역 '+(after?'개간 후':'개간 전'):guest?'방문 중':mode==='edit'?'장식 '+shape.deco.length+' / '+DECO_MAX:HOUSE_NAMES[house])
  for(const [id,on] of Object.entries({guest,night,planted,built,before:!after,after}))pressed($(id),on)
  $('undo').disabled=!book.undo.length
  $('guest').disabled=mode==='edit'||mode==='clear'
  $('work').disabled=guest
  for(const b of buttons)b.disabled=guest&&b.dataset.mode==='edit'
  if(mode==='clear'){
    cells=zoneCells(layout,zone)
    lifted=cells.map(([tx,ty])=>({tx,ty}))
    const cost=clearCost(zone),need=zoneNeeds(zone)
    $('cost').textContent=cells.length+'칸 · '+cost.gold.toLocaleString('ko-KR')+' JWD\n나무 '+cost.wood+' · 돌 '+cost.stone+(cost.iron?' · 철 '+cost.iron:'')+'\n도끼 '+need.axe+'단계 · 곡괭이 '+need.pick+'단계 · 삽 '+need.shovel+'단계'
    $('prev').disabled=zone===1;$('next').disabled=zone===ISLE_ZONES
    $('step').textContent=zone+' / '+ISLE_ZONES
  }
  schedule()
}
function reset(){
  whole=false;zoom=1;pitch=.686;yaw=16;y=1.4
  const {tx,ty}=isleDoorFront(book.shape)
  focus=[tx+.5,ty+1.1];span=11.17;width=15.6
  if(mode==='clear'){
    const xs=cells.map(p=>p[0]),zs=cells.map(p=>p[1])
    const extent=a=>Math.max(...a)-Math.min(...a)
    const mid=a=>(Math.max(...a)+Math.min(...a)+1)/2
    focus=[mid(xs),mid(zs)];pitch=1.11;yaw=0;span=extent(zs)+7;width=extent(xs)+8
  }
  if(mode==='coast'){
    const f=islandFrame(book.shape,{owned:[coast]}).facilities[0]
    focus=f?[f.tx+1.7,f.ty+1.5]:[24,32]
    span=coast==='lighthouse'?10:7.6;width=10
    pitch=.564;y=coast==='lighthouse'?2.23:1
    for(const button of $('links').children)pressed(button,button.dataset.site===coast)
    pressed($('dock'),!f)
  }
  schedule()
}
function visit(id){
  mode=id
  history.replaceState(null,'','#'+mode+'/'+layout)
  for(const b of buttons)pressed(b,b.dataset.mode===mode)
  for(const panel of ['view','clear','edit','coast'])$(panel+'Panel').hidden=(panel==='view'?'garden':panel)!==mode
  canvas.classList.toggle('edit',mode==='edit')
  if(mode==='clear')guest=false
  sel=cursor=opening=drag=null
  update();reset()
  if(mode==='edit')setTool('build')
  else info(guest?'방문자에게는 농장행 배와 편집 도구가 보이지 않아요.':mode==='coast'?'선착장에서 농장행 배도 확인할 수 있어요.':mode==='clear'?'개간 전후를 같은 시점에서 비교해 보세요.':'드래그로 회전하고 휠이나 화면 단추로 확대·축소할 수 있어요.')
}
function draw(now){
  queued=false
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const edit=mode==='edit'
  const view={focus:whole?[24,18]:focus,span:whole?Math.max(39,52*h/w):zoom*Math.max(span,width*h/w),pitch:whole?1.559:pitch,y:whole?.72:y,hidePlayer:whole||mode==='coast'||mode==='clear'}
  const size={w:w/2,h:h/2}
  frame.tMs=now;frame.rot.deg=whole?0:yaw
  if(edit){
    const across=whole?Math.max(48,36*w/h):Math.max(12,Math.min(24,16*w/h))*zoom
    size.w=TILE*across;size.h=size.w*h/w
    logicalWidth=size.w
    frame.camera={x:(whole?24:focus[0])*TILE-size.w/2,y:(whole?18:focus[1])*TILE-size.h/2}
    frame.edit={ghosts:ghosts()}
  }
  const t=opening==null?1:Math.min(1,(now-opening)/CLEAR_MS)
  frame.island.opening=t<1?{cells:lifted,t}:undefined
  proj=renderer.render(frame,size,view)
  if(marks.width!==w||marks.height!==h){marks.width=w;marks.height=h}
  ctx.clearRect(0,0,w,h)
  if(mode==='clear'&&!after){
    ctx.fillStyle='#ffee4980';ctx.strokeStyle='#ffff90';ctx.lineWidth=1.55
    for(const [x,z] of cells){
      ctx.beginPath()
      for(const [dx,dz] of [[0,0],[1,0],[1,1],[0,1]]){
        const p=proj.at((x+dx)*TILE,(z+dz)*TILE,.04)
        ctx.lineTo(p.x*w/size.w,p.y*h/size.h)
      }
      ctx.closePath();ctx.fill();ctx.stroke()
    }
  }
  last=now
  if(t<1)schedule()
}
function zoneStep(delta){
  zone=clamp(zone+delta,1,ISLE_ZONES);after=false;opening=null;update();reset()
}
$('prev').onclick=()=>zoneStep(-1);$('next').onclick=()=>zoneStep(1)
$('before').onclick=()=>{after=false;opening=null;update()}
$('after').onclick=()=>{after=true;opening=performance.now();update()}
$('layout').onchange=e=>{layout=e.target.value;visit(mode)}
$('night').onclick=()=>{night=!night;update()}
$('guest').onclick=()=>{guest=!guest;visit(mode)}
$('built').onclick=()=>{built=!built;update()}
$('dock').onclick=()=>{coast='dock';reset()}
$('showAll').onclick=()=>{whole=!whole;schedule()}
$('reset').onclick=reset
function zoomBy(factor){whole=false;zoom=clamp(zoom*factor,.38,2.15);schedule()}
$('more').onclick=()=>zoomBy(.82);$('less').onclick=()=>zoomBy(1/.82)
$('house').onchange=e=>{house=Number(e.target.value);update()}
$('planted').onclick=()=>{planted=!planted;update()}
$('work').onclick=()=>visit('edit')
function stage(n){
  if(cleared!==n){cleared=n;house=n===0?0:availableHouse(n);planted=n>=4}
  update();reset()
}
$('zone').oninput=e=>stage(Number(e.target.value))
$('start').onclick=()=>{house=0;planted=false;stage(0)}
$('end').onclick=()=>{house=4;planted=true;stage(ISLE_ZONES)}
for(const b of buttons)b.onclick=()=>visit(b.dataset.mode)
function brush(){return {kind:'deco',id:$('item').value,rot}}
function place(){return {where:'isle',shape:book.shape}}
function setTool(id){
  tool=id;sel=cursor=null;rot=0
  for(const b of tools)pressed(b,b.dataset.tool===tool)
  $('item').hidden=id!=='build';$('accept').hidden=id!=='move';$('turn').hidden=id==='delete'
  $('help').textContent=id==='build'?'원하는 칸을 누르세요. 초록색은 놓을 수 있고 빨간색은 놓을 수 없는 자리예요.':id==='move'?'집, 작업대, 장식 중 하나를 고르고 새 자리를 누른 뒤 이동을 확정하세요.':'장식을 누르면 회수해요. 집과 작업대는 회수할 수 없어요.'
  info('드래그로 지도를 옮기고 ＋, −로 확대·축소하세요.')
  schedule()
}
function ghosts(){
  const p=place(),me=isleDoorFront(book.shape)
  $('turn').disabled=tool==='build'?!brushRotates(brush()):!sel||!targetRotates(sel.target)
  $('accept').disabled=true
  const asGhost=(g,model)=>({...g,tone:g.ok?'ok':'bad',model:g.sprite??model})
  const mark=(target,tone)=>({at:{tx:target.tx,ty:target.ty},span:targetSpan(target),tone})
  if(sel){
    const g=moveGhost(p,sel,me),target=sel.target
    $('accept').disabled=!g.ok
    const out=[mark(target,'sel')]
    if(sel.at.tx!==target.tx||sel.at.ty!==target.ty||sel.rot!==(target.rot??0))
      out.push(asGhost(g,target.kind==='deco'?'deco-'+target.id:target.kind))
    return out
  }
  if(!cursor)return []
  if(tool==='build')return [asGhost(buildGhost(p,brush(),cursor,me),'deco-'+brush().id)]
  const hit=targetAt(p,cursor.tx,cursor.ty)
  return hit?[mark(hit,tool==='delete'?'bad':'aim')]:[{at:cursor,span:[1,1],tone:'aim'}]
}
function save(next,note){
  book.undo.push(book.shape)
  book.shape=next
  sel=cursor=null
  info(note);update()
}
function without(target){
  return book.shape.deco.filter(d=>d.tx!==target.tx||d.ty!==target.ty)
}
function add(entries,id,at,r){
  return [...entries,{id,tx:at.tx,ty:at.ty,...(r===1?{rot:1}:{})}]
}
function tap(at){
  const p=place(),s=book.shape,hit=targetAt(p,at.tx,at.ty)
  cursor=at;schedule()
  if(tool==='build'){
    const b=brush()
    if(s.deco.length>=DECO_MAX)return info('섬의 장식 수가 한도에 도달했어요.')
    if(!buildGhost(p,b,at,isleDoorFront(s)).ok)return info('놓을 수 없는 자리예요. 다른 칸을 골라 보세요.')
    save({...s,deco:add(s.deco,b.id,at,b.rot)},$('item').selectedOptions[0].textContent+' 배치 완료')
  }else if(tool==='delete'){
    if(hit?.kind!=='deco')return info('회수할 장식을 선택해 주세요.')
    save({...s,deco:without(hit)},targetName(hit)+' 회수 완료')
  }else if(sel){
    sel=moveTo(sel,at.tx,at.ty)
    info(moveGhost(p,sel,isleDoorFront(s)).ok?'여기로 이동을 누르면 반영돼요.':'이 자리로 옮길 수 없어요.')
  }else if(hit){
    sel=select(hit)
    info(targetName(hit)+' 선택됨 · '+(hit.kind==='house'?'새 현관문 자리를 누르세요.':'새 자리를 누르세요.'))
  }else info('옮길 물건을 먼저 선택해 주세요.')
}
$('accept').onclick=()=>{
  const s=book.shape
  if(!sel||!moveGhost(place(),sel,isleDoorFront(s)).ok)return
  const {target,at,rot}=sel
  const patch=target.kind==='deco'?{deco:add(without(target),target.id,at,rot)}:
    target.kind==='house'?{housePos:at}:{benchPos:at}
  save({...s,...patch},targetName(target)+' 이동 완료')
}
$('turn').onclick=()=>{if(sel)sel=turn(sel);else if(brushRotates(brush()))rot=1-rot;schedule()}
$('item').onchange=()=>{rot=0;schedule()}
$('cancel').onclick=()=>setTool(tool)
$('undo').onclick=()=>{if(book.undo.length){book.shape=book.undo.pop();setTool(tool);update()}}
for(const b of tools)b.onclick=()=>setTool(b.dataset.tool)
window.addEventListener('keydown',e=>{
  if(mode!=='edit'||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
  if(e.code==='KeyR')$('turn').click()
  if(e.key==='Escape')$('cancel').click()
  if(e.key==='Enter'&&e.target===canvas)$('accept').click()
})
function cell(e){
  const rect=canvas.getBoundingClientRect()
  return proj?.editAt?.((e.clientX-rect.left)*logicalWidth/rect.width,(e.clientY-rect.top)*logicalWidth/rect.width)
}
canvas.onpointerdown=e=>{
  if(drag)return
  canvas.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,focus:[...focus],yaw,pitch,id:e.pointerId}
}
canvas.onpointermove=e=>{
  if(!drag){
    if(mode==='edit'){cursor=cell(e);schedule()}
    return
  }
  if(e.pointerId!==drag.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(Math.hypot(dx,dy)<5&&!drag.moved)return
  drag.moved=true
  if(whole)return
  if(mode==='edit'){
    cursor=null
    const scale=logicalWidth/TILE/canvas.clientWidth
    focus=[clamp(drag.focus[0]-dx*scale,0,48),clamp(drag.focus[1]-dy*scale,0,36)]
  }else{
    yaw=drag.yaw-dx*.31
    pitch=clamp(drag.pitch+dy*.006,.112,1.553)
  }
  schedule()
}
canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return
  if(!drag.moved&&mode==='edit'){const at=cell(e);if(at)tap(at)}
  drag=null
}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onpointerleave=()=>{if(!drag){cursor=null;schedule()}}
canvas.onwheel=e=>{e.preventDefault();zoomBy(Math.exp(e.deltaY*.001))}
new ResizeObserver(schedule).observe(canvas)
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)setInterval(()=>{
  if(!document.hidden&&mode!=='edit'&&performance.now()-last>70)schedule()
},92)
visit(buttons.some(b=>b.dataset.mode===tab)?tab:'garden')
