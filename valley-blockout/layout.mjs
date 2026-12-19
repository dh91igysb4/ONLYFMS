import {relief} from './relief.mjs'
import {isWalkable} from '../src/games/fishing/map.ts'
// Coordinates are tile edges, with north at z = 0. One unit is one original 16px tile.
export const W=48, D=36
export const materials={
  deep:['바다',0,0x378eae], surf:['얕은 물',0,0x52b9c3], sand:['해변',.35,0xf4d59b],
  grass:['잔디',1,0x9fca77], path:['마을길',1,0xe8b678],
  high:['언덕',1.75,0x89bb68], lane:['언덕길',1.75,0xe8b678],
  step:['경사로',1.37,0xdeb384], down:['해변길',.67,0xf1c689],
  court:['회관 앞마당',1.75,0xdacbb0],brook:['개울',1.48,0x54b9c2], bridge:['다리',1.78,0xbb8456]
}
export const level=t=>materials[t][1]
// The three forecast cards share one wall panel. Keep the wall solid.
export const HALL_FORECAST_X=6
export function forecastBoardAt(world,x,z){
  return world.id==='hall' && z===0 && Math.abs(x-HALL_FORECAST_X)<=1 &&
    world.tiles[z][HALL_FORECAST_X]==='wall'
}
const hallHeight=5.6
// Saved layouts retain their original door row, including the older six-tile lot.
export function updateHall(s){
  s.items.find(a=>a.kind==='hall').h=hallHeight
}
export function village(){
  const tiles=Array.from({length:D},(_,z)=>Array.from({length:W},(_,x)=>{
    const beach=21+Math.round(Math.sin(x*.46))
    const sea=26+Math.round(1.25*Math.cos(x*.32))+(x>38?2:0)
    if(z>=sea) return z<sea+2+Math.round(Math.sin(x*.8))?'surf':'deep'
    if(z>=beach)return 'sand'
    return z<12?'high':'grass'
  }))
  function fill(x,z,w,d,type){
    for(let j=z;j<z+d;j++)tiles[j].fill(type,x,x+w)
  }
  // The brook meets both edges and passes under the north crossing.
  for(let x=0;x<W;x++){
    const start=x<6?2:x<15?1:x<21?2:x<29?1:x<34?2:x<41?1:2
    fill(x,start,1,2,'brook')
  }
  fill(24,0,3,12,'lane')
  fill(24,1,3,2,'bridge')
  fill(10,9,3,3,'lane')
  fill(5,10,13,2,'lane')
  fill(18,10,4,1,'lane')
  fill(21,9,4,2,'lane')
  fill(26,8,12,2,'lane')
  fill(37,9,3,2,'lane')
  fill(38,11,3,1,'lane')
  for(const x of [10,24,38]){
    fill(x,12,3,1,'step')
    fill(x,13,3,7,'path')
  }
  for(let x=2;x<46;x++)fill(x,x<8||x>40?19:18,1,2,'path')
  fill(42,17,3,2,'path')
  fill(5,17,2,2,'path')
  fill(14,17,9,1,'path')
  fill(28,17,10,1,'path')
  fill(10,20,3,1,'down')
  fill(39,20,4,1,'path')
  fill(40,21,3,1,'down')
  fill(0,20,3,1,'down')
  fill(0,19,3,1,'path')
  fill(21,18,8,3,'path')
  fill(23,21,4,1,'down')
  fill(23,22,4,4,'sand')
  fill(4,22,6,4,'sand')
  fill(41,25,3,3,'sand')
  fill(41,28,6,3,'surf')
  fill(34,22,4,3,'sand')
  // Flat approach to both ground floor doors, extending to the main steps.
  fill(4,9,14,2,'court')
  const items=[]
  function put(kind,name,x,z,w=1,d=1,h=1,color=0xfff3d9){
    items.push({kind,name,x,z,w,d,h,color})
  }
  put('hall','마을회관',4,5,14,5,hallHeight)
  put('beacon','등대',6,22,3,3,6.9)
  put('shed','건조막',9,21,2,2,1.98)
  put('monument','동상',9,24,1,1,1.4)
  put('pier','낚시 부두',24,25,2,7,.42)
  put('pier','선착장',41,27,2,4,.42)
  put('boat','섬 배',43,28,4,2,1.55)
  put('pad','순간이동기',35,22,2,2,.15)
  put('house','카페',19,14,4,3,3.12,0xe47854)
  put('house','생선 가게',28,14,6,3,4.51,0x4d799e)
  put('house','창고',35,15,3,2,2.63,0x528d84)
  put('oak','쉼터',36,4,3,3,4.1)
  put('stall','가판대',43,8,2,2,1.85)
  put('bench','벤치',33,6,2,1,.65)
  put('bench','벤치',40,6,2,1,.65)
  for(const [x,z] of [[2,29],[3,30],[12,31],[14,32],[20,27],[31,32],[32,31],[38,29],[46,34],[1,24],[45,24]])
    put('rock','바위',x,z,1,1,.42+(x%3)*.21)
  for(const [x,z] of [[2,0],[5,0],[7,3],[11,0],[14,3],[16,0],[19,0],[22,0],[28,0],[33,0],[36,3],[39,0],[42,0],[45,1],[47,4],[1,4],[1,7],[2,10],[0,12],[1,15],[2,17],[19,5],[21,4],[20,8],[22,7],[28,5],[31,4],[29,7],[31,6],[45,5],[46,10],[47,15],[3,11],[18,12],[36,12],[3,16],[14,20],[31,20],[46,19]]){
    put('tree','나무',x,z,1,1,2.1+((x*37+z*19)%13)/10,[0x35795c,0x58964f,0x438767,0x74a940][(z*7+x)%4])
  }
  // Place freestanding scenery on unused verges, away from the ramps.
  put('blossom','꽃나무 화단',18,20,2,2,2.06)
  for(const [x,z] of [[4,11],[18,9],[23,4],[27,4],[9,17],[13,17],[23,17],[27,17],[38,17],[20,20],[33,21],[43,21],[5,24]])
    put('lantern','가로등',x,z,1,1,2.82)
  for(const [x,z] of [[29,11],[31,11],[33,11],[35,11],[41,11],[43,11],[45,11],[41,4],[43,4],[3,21],[15,20],[29,20]])
    put('fence','울타리',x,z,2,1,.94)
  for(const a of items)if(a.kind==='tree'&&a.z<6&&(a.x+a.z)%3===1)a.variant='pine'
  // Decorative streetscape only. No ownership, interior, or island-house binding.
  put('cottage','주택 A',4,14,5,3,3.19,0x498ba1)
  put('cottage','주택 B',14,14,4,3,2.92,0x566581)
  put('cottage','주택 C',42,13,4,4,2.97,0x577990)
  return {tiles,items,revision:3}
}
export function updateScenery(saved,fresh){
  if(saved.revision>=3)return
  const taken=saved.items.concat(saved.hiddenCottages||[])
  for(const a of fresh.items){
    if(!['blossom','lantern','fence'].includes(a.kind))continue
    if(taken.some(b=>overlap(a,b))||!cells(a).every(([x,z])=>saved.tiles[z][x]===fresh.tiles[z][x]))continue
    saved.items.push({...a})
  }
  for(const a of saved.items)if(a.kind==='tree'&&a.z<6&&(a.x+a.z)%3===1)a.variant='pine'
  saved.revision=3
}
// Add the decorative drying shed only if the original patch of sand is free.
export function updateBuildings(saved,fresh){
  for(const a of saved.items.concat(saved.hiddenCottages||[])){
    const model=fresh.items.find(b=>b.name===a.name&&b.kind===a.kind)
    if(model&&['cottage','house','beacon','stall','shed'].includes(a.kind))a.h=model.h
  }
  const shed=fresh.items.find(a=>a.kind==='shed')
  if(!saved.items.some(a=>a.kind==='shed')&&cells(shed).every(([x,z])=>saved.tiles[z][x]==='sand')
    &&!saved.items.concat(saved.hiddenCottages||[]).some(a=>overlap(a,shed)))saved.items.push({...shed})
}
export function toggleCottages(s){
  if(s.hiddenCottages){
    const blocked=s.hiddenCottages.find(a=>s.items.some(b=>overlap(a,b)))
    if(blocked)return blocked.name
    s.items.push(...s.hiddenCottages)
    delete s.hiddenCottages
  }else{
    s.hiddenCottages=s.items.filter(a=>a.kind==='cottage')
    s.items=s.items.filter(a=>a.kind!=='cottage')
  }
  return null
}
export const cells=a=>Array.from({length:a.w*a.d},(_,i)=>[a.x+i%a.w,a.z+Math.floor(i/a.w)])
export function surface(s,x,z){
  const t=s.tiles[z][x]
  return t==='mud'&&s.lowTide===false?0:level(t)+relief(s,x,z,t)
}
export const floorAt=(s,a)=>Math.max(...cells(a).map(([x,z])=>surface(s,x,z)))
export const overlap=(a,b)=>a!==b&&a.x<b.x+b.w&&a.x+a.w>b.x&&a.z<b.z+b.d&&a.z+a.d>b.z
export function walkGrid(s){
  if(s.live){
    const {map,opened,dyn}=s.live
    const grid=s.tiles.map((row,z)=>row.map((_,x)=>isWalkable(map,x,z,opened,dyn)?surface(s,x,z):null))
    grid.walls=map.walls
    if(map.id==='village')for(const pier of s.items.filter(a=>a.kind==='pier')){
      for(const [x,z] of cells(pier))if(grid[z]?.[x]!=null)grid[z][x]=pier.h
    }
    return grid
  }
  const grid=s.tiles.map((row,z)=>row.map((t,x)=>!level(t)||materials[t][3]||t==='brook'||(t==='mud'&&s.lowTide===false)?null:surface(s,x,z)))
  grid.walls=new Set(s.walls)
  for(const [x,z] of s.streamBeds||[])grid[z][x]=null
  for(const a of s.items)for(const [x,z] of cells(a)){
    if(a.kind==='pier')grid[z][x]=a.h
    else if(!(a.door&&x===a.x+2&&z===a.z+2))grid[z][x]=null
  }
  return grid
}
export function canStep(g,x,z,u,v){
  if(g[z]?.[x]==null||g[v]?.[u]==null||Math.abs(g[v][u]-g[z][x])>.41)return false
  return !g.walls?.has(x===u?'h:'+x+','+Math.max(z,v):'v:'+Math.max(x,u)+','+z)
}
// Single tile clearance; cliffs require an intermediate ramp.
export function route(g,start,end){
  const W=g[0].length
  const [sx,sz]=start,[ex,ez]=end
  if(g[sz]?.[sx]==null||g[ez]?.[ex]==null)return []
  const q=[start], prev=new Map([[sz*W+sx,null]])
  for(let i=0;i<q.length;i++){
    const [x,z]=q[i]
    if(x===ex&&z===ez){
      const result=[]
      for(let t=q[i];t;t=prev.get(t[1]*W+t[0]))result.push(t)
      return result.reverse()
    }
    for(const [u,v] of [[x,z+1],[x+1,z],[x-1,z],[x,z-1]]){
      const key=v*W+u
      if(prev.has(key)||!canStep(g,x,z,u,v))continue
      prev.set(key,q[i])
      q.push([u,v])
    }
  }
  return []
}
export function stops(s){
  const p=s.items.filter(a=>a.kind==='pier')
  const hall=s.items.find(a=>a.kind==='hall')
  const beacon=s.items.find(a=>a.kind==='beacon')
  return [[hall.x+11,hall.z+hall.d],...[...p].map(a=>[a.x,a.z+a.d-1]),[beacon.x+1,beacon.z+3],[25,0],[0,21],[hall.x+2,hall.z+hall.d]]
}
