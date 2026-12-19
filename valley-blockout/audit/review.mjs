import {accessView} from './access-view.mjs'
import * as T from 'three'
import {drawWorld} from '../../src/games/fishing/scene.ts'
import {cameraFor} from '../../src/games/fishing/walk.ts'
import {VILLAGE} from '../../src/games/fishing/maps/village.ts'
import {DEFAULT_AREAS} from '../../src/games/fishing/data.ts'
import {WEAR,DEFAULT_OUTFIT} from '../../src/games/fishing/wardrobe.ts'
import {TOOLS,SWING_BEAT_MS,swings} from '../../src/games/fishing/tools.ts'
import {SPRITES} from '../../src/games/fishing/sprites.ts'
import {fittingStudio} from '../fitting-studio.mjs'
import {sceneAvatar} from './scene-avatar.mjs'

const $=id=>document.getElementById(id)
const {rows,maps,groups,totals,counts,labels,rev}=REPORT
const number=n=>n.toLocaleString('ko-KR')
function tag(el,text,css){
  const node=document.createElement(el)
  if(text!==undefined)node.textContent=text
  if(css)node.className=css
  return node
}
function button(el,text,fn){
  const b=tag('button',text)
  b.onclick=fn;el.append(b)
  return b
}
function pressed(btn,is){
  btn.setAttribute('aria-pressed',String(is))
  btn.classList.toggle('active',is)
}
function option(el,text,id){el.append(new Option(text,id))}
const screens=['gear','maps','list']
const tabs=[...document.querySelectorAll('nav button')]
function show(){
  const view=screens.find(s=>location.hash==='#'+s)||'gear'
  screens.forEach(s=>{$(s).hidden=s!==view})
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)))
  if(view==='gear')requestAnimationFrame(update)
  if(view==='maps')mapView()
  if(view==='list')listing()
}
function openView(id){history.pushState(null,'','#'+id);show();window.scrollTo(0,0)}
tabs.forEach(b=>b.onclick=()=>openView(b.dataset.view))
window.addEventListener('popstate',show)
$('version').textContent='로컬 원작 '+rev+' · src/games/fishing  /  산책 시안 · valley-blockout'

let held='rod',desk,avatar,renderer,neutral=false
const clay=new T.MeshStandardMaterial({color:0xd5c9b7,roughness:.8})
const model=$('new'),original=$('old')
for(const {slot,id,name} of WEAR){
  if(slot==='hat'||slot==='rodSkin')option($(slot),name,id)
}
function toolOptions(){
  const gesture=$('gesture'),previous=gesture.value
  gesture.replaceChildren()
  option(gesture,'대기','idle');option(gesture,'걷기 한 걸음','walk')
  if(swings(held)){
    option(gesture,'들어 올리기','raise');option(gesture,'내리치기','strike')
  }
  if([...gesture.options].some(o=>o.value===previous))gesture.value=previous
  $('rodSkin').disabled=held!=='rod'
  for(const b of $('tool').children)pressed(b,b.dataset.tool===held)
}
for(const {id,name} of TOOLS){
  button($('tool'),name,()=>{held=id;toolOptions();update()}).dataset.tool=id
}
toolOptions()
const openAreas=new Set(DEFAULT_AREAS)
function sample(size){
  const motion=$('gesture').value
  const player={...VILLAGE.spawn,moving:motion==='walk',walkMs:motion==='walk'?106:0}
  const swingMs=motion==='raise'?Math.round(SWING_BEAT_MS*.68):motion==='strike'?SWING_BEAT_MS*1.5:null
  return {map:VILLAGE,phase:'idle',tMs:1400,gauge:0,player,camera:cameraFor(VILLAGE,{x:player.pos.x,y:player.pos.y-10},size),
    bobber:null,bar:null,barParams:null,caughtSpecies:null,cond:{gameMinute:720,gameDay:1,season:'spring',weather:'sun'},
    hudTop:0,fade:0,opened:openAreas,teleporterOn:false,held,swingMs,
    outfit:{...DEFAULT_OUTFIT,hat:$('hat').value,rodSkin:$('rodSkin').value}}
}
function update(){
  if($('gear').hidden||!model.clientHeight)return
  const angle=Number($('angle').value)
  $('degrees').value=angle+'°'
  const size={w:Math.max(32,Math.round(54*original.clientWidth/original.clientHeight)),h:54}
  const scene=sample(size)
  $('outfit').textContent='hat:'+scene.outfit.hat+'  /  '+(held==='rod'?'rodSkin:'+scene.outfit.rodSkin:held)
  try{
    // Crop the original renderer to the player. Keep all of its state and
    // pose selection, including tool overlays, on the existing code path.
    const sizeWithMargin={w:size.w+40,h:size.h+54}
    original.width=size.w;original.height=size.h
    const context=original.getContext('2d')
    context.setTransform(1,0,0,1,-20,-27)
    const frame={...scene,camera:{x:scene.camera.x-20,y:scene.camera.y-27}}
    drawWorld(context,frame,sizeWithMargin)
    if(!renderer){
      renderer=new T.WebGLRenderer({canvas:model,antialias:true})
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false
      desk=fittingStudio(renderer);avatar=sceneAvatar()
    }
    const scale=Math.min(2,Math.max(1.5,window.devicePixelRatio))
    renderer.setSize(Math.round(model.clientWidth*scale),Math.round(model.clientHeight*scale),false)
    avatar.setFrame(frame)
    const originals=[]
    if(neutral)avatar.pivot.traverse(o=>{if(o.isMesh){originals.push([o,o.material]);o.material=clay}})
    try{
      desk.draw({subject:avatar,angle,tilt:7,framing:{height:2.21,minWidth:held==='rod'?2.18:1.92,y:.93}})
    }finally{for(const [o,m] of originals)o.material=m}
    $('problem').hidden=true
  }catch(e){
    $('problem').hidden=false
    $('problem').textContent='미리보기를 불러올 수 없어. 아래 비교 이미지에서 확인해 줘. '+e.message
    console.error(e)
  }
}
for(const id of ['hat','rodSkin','gesture','angle'])$(id).oninput=update
function rotate(angle){$('angle').value=String(angle);update()}
$('straight').onclick=()=>rotate(0)
$('reverse').onclick=()=>rotate(180)
$('clay').onclick=()=>{neutral=!neutral;pressed($('clay'),neutral);update()}
let drag
model.onpointerdown=e=>{model.setPointerCapture(e.pointerId);drag={x:e.clientX,a:Number($('angle').value)}}
model.onpointermove=e=>{
  if(!drag||!model.hasPointerCapture(e.pointerId))return
  rotate(Math.round(((drag.a+(e.clientX-drag.x)*.83+540)%360+360)%360-180))
}
model.onlostpointercapture=()=>{drag=null}
new ResizeObserver(update).observe(model)
for(const [id,title] of Object.entries({tools:'도구 4종',hats:'모자 10종',rods:'낚싯대 외형 11종',poses:'도구 동작',angles:'다각도와 단색'})){
  const link=tag('a',undefined,'card')
  link.href=id+'.jpg';link.target='_blank'
  const img=tag('img');img.src=link.href;img.alt=title+' 비교 이미지'
  link.append(img,tag('span',title+' ↗'));$('gallery').append(link)
  if(['tools','hats','poses'].includes(id))for(const first of [true,false]){
    const a=tag('a',title+(first?' · 첫 렌더':' · 수정 후'))
    a.href=id+(first?'-first':'')+'.jpg';a.target='_blank';$('versions').append(a)
  }
}

const place=$('place'),grid=$('grid'),point=$('point'),unit=24
const symbols={'.':'양쪽 통행','#':'양쪽 차단','-':'원작 통행 · 3D 차단','+':'원작 차단 · 3D 통행'}
const face={left:'왼쪽',right:'오른쪽',up:'위',down:'아래'}
const ink={'.':'#c8e3c7','#':'#466662','-':'#ef7956','+':'#60caf0'}
const selected=()=>maps.find(m=>m.id===place.value)
for(const [title,ids] of Object.entries(groups)){
  const opt=tag('optgroup');opt.label=title
  for(const id of ids)option(opt,maps.find(m=>m.id===id).name,id)
  place.append(opt)
}
const useMap=accessView({data:REPORT,place,grid,unit,point,face,refresh:mapView})
function mapView(){
  const m=selected(),mode=$('filter').value,ctx=grid.getContext('2d')
  grid.width=m.width*unit;grid.height=m.height*unit
  ctx.scale(unit,unit)
  if(useMap.draw(ctx))return
  ctx.fillStyle='#193e3d';ctx.fillRect(0,0,m.width,m.height)
  m.tiles.forEach((row,y)=>[...row].forEach((t,x)=>{
    const mark=mode==='both'?t:(mode==='original'?'.-':'.+').includes(t)?'.':'#'
    ctx.fillStyle=ink[mark];ctx.fillRect(x+.026,y+.026,.948,.948)
  }))
  if($('casts').checked){
    const dots=new Set()
    for(const {x,y,kind} of m.casts){
      const key=x+'-'+y+kind
      if(dots.has(key))continue
      dots.add(key)
      ctx.save();ctx.translate(x+.5,y+.5);ctx.beginPath()
      if(kind==='fish')ctx.arc(0,0,.249,0,2*Math.PI)
      else{ctx.rotate(Math.PI/4);ctx.rect(-.197,-.197,.394,.394)}
      ctx.strokeStyle='#103d46';ctx.lineWidth=.1;ctx.stroke();ctx.restore()
    }
  }
  for(const [x,y,u,v,allowed] of m.edges){
    if(mode!=='both'&&(mode==='original'?allowed:!allowed))continue
    ctx.fillStyle='#753e1f'
    const rect=u===x?[x,y+1-.145,1,.29]:[x+1-.145,y,.29,1]
    ctx.fillRect(...rect);ctx.fillStyle='#ffc44c'
    ctx.fillRect(rect[0]+.04,rect[1]+.04,rect[2]-.08,rect[3]-.08)
  }
  $('tiles').textContent=m.width+' × '+m.height+'칸  ·  3D에서 '+m.blocked+'칸 막힘, '+m.opened+'칸 열림  ·  경계 차이 '+m.edges.length+'곳'
  point.textContent='좌표는 참고용이야. 이동한 기능의 실제 자리는 기능별 접근 경로에서 확인해 봐.'
  $('tileInfo').textContent='원작의 기존 위치를 3D 격자와 비교한 결과야. 기능 누락 여부를 판정하는 수치에는 포함되지 않아.'
}
grid.onpointermove=grid.onpointerdown=e=>{
  const m=selected(),r=grid.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*m.width/r.width),y=Math.floor((e.clientY-r.top)*m.height/r.height)
  if(!m.tiles[y]?.[x]||useMap.hit(x,y))return
  const entries=['('+x+', '+y+')',symbols[m.tiles[y][x]]]
  for(const c of m.casts)if(c.x===x&&c.y===y)entries.push((c.kind==='drill'?'얼음 뚫기':c.spot)+' '+face[c.facing])
  for(const [a,b,u,v,allowed] of m.edges){
    if((a===x&&b===y)||(u===x&&v===y))entries.push('('+a+', '+b+') ↔ ('+u+', '+v+') '+(allowed?'3D 차단':'원작 차단'))
  }
  point.textContent=entries.join(' · ')
}
place.onchange=()=>{$('highTide').checked=false;mapView()}
$('casts').onchange=mapView
$('detail').onclick=()=>{reset();$('query').value='walk/'+place.value;openView('list')}

let status='',page=0
const pageSize=20
const group=$('group'),q=$('query')
$('total').textContent='총 '+rows.length+'개 비교 항목이야. 도구, 스킨, 배치와 동작을 따로 집계했어.'
option(group,'모든 분류','')
for(const [g,items] of Object.entries(Object.groupBy(rows,r=>r.group)))option(group,g+' · '+items.length,g)
for(const [k,title] of Object.entries({'':'전체',...labels})){
  const b=button($('states'),title,()=>{status=k;page=0;listing()})
  b.dataset.state=k;b.append(tag('span',k?counts[k]:rows.length))
}
function reset(){group.value='';q.value='';status='';page=0}
$('reset').onclick=()=>{reset();listing()}
group.onchange=q.oninput=()=>{page=0;listing()}
function fish(id){
  const spr=SPRITES['fish-'+id],c=tag('canvas')
  if(!spr)return c
  c.width=spr.w;c.height=spr.h
  const ctx=c.getContext('2d')
  spr.rows.forEach((row,i)=>[...row].forEach((ch,j)=>{
    if(ch!=='.'){ctx.fillStyle=spr.palette[ch];ctx.fillRect(j,i,1,1)}
  }))
  return c
}
function listing(){
  for(const b of $('states').children)pressed(b,status===b.dataset.state)
  const text=q.value.toLowerCase().trim()
  const hits=rows.filter(r=>(!status||r.status===status)&&(!group.value||group.value===r.group)
    &&(!text||(text.startsWith('walk/')?r.id===text:Object.values(r).join(' ').toLowerCase().includes(text))))
  const pages=Math.max(1,Math.ceil(hits.length/pageSize)),list=$('listing'),pager=$('pager')
  const head=tag('div',undefined,'entry head')
  for(const s of ['이름과 원작 ID','대응 상태','원작 근거 / 3D 시안','비교 결과'])head.append(tag('div',s))
  list.replaceChildren(head);pager.replaceChildren()
  $('summary').textContent=hits.length+'개 항목 · '+(page+1)+' / '+pages+'쪽'
  for(const r of hits.slice(page*pageSize,(page+1)*pageSize)){
    const row=tag('div',undefined,'entry'),name=tag('div'),state=tag('div'),ref=tag('div')
    if(r.group==='어종')name.append(fish(r.id))
    name.append(tag('small',r.group),tag('strong',r.name),tag('code',r.id))
    if(r.id.startsWith('walk/'))button(name,'기능 지도 열기',()=>{place.value=r.id.slice(5);$('filter').value='access';$('highTide').checked=false;openView('maps')})
    state.append(tag('span',labels[r.status],'pill '+r.status))
    ref.append(tag('small','원작  ·  '+r.source),tag('small','3D  ·  '+(r.target||'—')))
    row.append(name,state,ref,tag('div',r.note));list.append(row)
  }
  if(!hits.length)list.append(tag('p','조건에 맞는 항목이 없어. 검색어나 분류를 바꿔 봐.','entry'))
  if(pages>1){
    const flip=n=>{page+=n;listing();$('states').scrollIntoView({block:'start'})}
    button(pager,'← 이전',()=>flip(-1)).disabled=!page
    pager.append(tag('span',(page+1)+' / '+pages))
    button(pager,'다음 →',()=>flip(1)).disabled=page===pages-1
  }
}
show()
