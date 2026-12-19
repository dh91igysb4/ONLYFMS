import {cases,walkable} from './change-scenes.mjs'
import {drawWorld,releaseSceneCache} from '../../src/games/fishing/scene.ts'
import {TILE} from '../../src/games/fishing/map.ts'
const byId=id=>document.getElementById(id)
const make=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node}
const select=byId('which')
const buttons=new Map()
const nav=document.querySelector('nav')
const two=n=>String(n).padStart(2,'0')
const move=i=>{location.hash=(i+cases.length)%cases.length+1}
cases.forEach(({title,group},i)=>{
  select.add(new Option(two(i+1)+'　'+title,i))
  if(!buttons.has(group)){
    const b=make('button',group)
    b.onclick=()=>move(i)
    buttons.set(group,b)
    nav.append(b)
  }
})
select.onchange=()=>move(select.selectedIndex)
byId('prev').onclick=()=>move(select.selectedIndex-1)
byId('next').onclick=()=>move(select.selectedIndex+1)
function figure(frame,box){
  const {map,label,player}=frame
  const [left,top,cols,rows]=box??[0,0,map.w,map.h]
  const el=make('figure'),caption=make('figcaption'),canvas=make('canvas')
  const w=cols*TILE,h=rows*TILE
  canvas.width=box?w:14*TILE
  canvas.height=box?h:10*TILE
  const context=canvas.getContext('2d')
  // Keep rooms at the same tile scale and align their doorways.
  context.translate((canvas.width-w)/2,canvas.height-h)
  context.beginPath()
  context.rect(0,0,w,h)
  context.clip()
  // The original clock and tide icon stay above the crop.
  const margin=44
  context.translate(0,-margin)
  drawWorld(context,{
    phase:'idle',tMs:1400,gauge:0,bobber:null,bar:null,barParams:null,caughtSpecies:null,hudTop:0,fade:0,
    teleporterOn:false,cond:{gameMinute:720,gameDay:1,season:'spring',weather:'sun'},
    camera:{x:left*TILE,y:top*TILE-margin},...frame,
    player:{facing:'down',pos:{x:-300,y:-300},...player,moving:false,walkMs:0}
  },{w,h:h+margin})
  canvas.setAttribute('aria-label',label)
  const count=walkable(frame)
  caption.append(make('b',label),make('small','통행 '+count.toLocaleString('ko-KR')+'칸'))
  el.append(caption,canvas)
  return el
}
function card(c,i){
  const el=make('article'),meta=make('div'),pair=make('section'),status=make('p')
  meta.className='meta'
  const delta=walkable(c.after)-walkable(c.before)
  const effect=delta===0?'통행 칸 수 동일':'통행 '+(delta>0?'+':'−')+Math.abs(delta)+'칸'
  meta.append(make('h2',c.title),make('strong',effect+'　·　'+two(i+1)+' / '+cases.length))
  pair.append(figure(c.before,c.box),figure(c.after,c.box))
  status.className='status'
  status.append(make('b','연동 전 산책 시안'),c.preview)
  const live=make('a','같은 장면을 3D로 보기 ↗')
  live.href='live.html#'+(i+1)
  status.append('　',live)
  el.append(meta,pair,make('p',c.note),status)
  releaseSceneCache()
  return el
}
function show(){
  const hash=location.hash.slice(1),all=hash==='all'
  const i=cases[Number(hash)-1]?Number(hash)-1:0
  select.selectedIndex=i
  byId('live').href='live.html#'+(i+1)
  for(const [group,b] of buttons)b.setAttribute('aria-pressed',String(!all&&cases[i].group===group))
  byId('all').href=all?'#1':'#all'
  byId('all').textContent=all?'한 장면씩 보기':'모든 비교 펼치기'
  byId('content').replaceChildren(...(all?cases.map(card):[card(cases[i],i)]))
  window.scrollTo(0,0)
}
window.onhashchange=show
show()
