// Adapter from an authoritative WorldScene to the 3D scenery. No preview
// generator, fast travel, player save, currency or network requests here.
import {area} from './areas.mjs'
import {walkGrid} from './layout.mjs'
import {liveLots} from './region-lots.mjs'
import {applyHomes} from './live-homes.mjs'
import {applyLand} from './live-land.mjs'
import {applyTown} from './live-town.mjs'
import {HOME_ROOMS} from '../src/games/fishing/home.ts'
import {nightLevel} from '../src/games/fishing/clock.ts'

export function liveId({map,layout,floor}){
  switch(map.id){
    case 'home':return 'home'+(1+HOME_ROOMS.findIndex(([w])=>map.w===w+2))
    case 'isle':
      if(layout!=='crescent'&&layout!=='twin')throw Error('Missing island layout')
      return layout
    case 'mine':
      if(!Number.isInteger(floor)||floor<1||floor>40)throw Error('Missing mine floor')
      return 'mine'+floor
    default:return map.id
  }
}

// Map constructors return immutable cached maps. Compare those by identity
// separately. Never include tMs, the local player, peers or a ticking clock.
export function sceneKey(s){
  const id=s.map.id
  const state=[liveId(s),s.teleporterOn,...s.map.gates.map(g=>s.opened.has(g.area)),
    ...s.map.exits.map(e=>s.opened.has(e.target)),...s.map.docks.map(d=>s.opened.has(d.target))]
  switch(id){
    case 'village':state.push(s.vault);break
    case 'farm':state.push(s.farm);break
    case 'isle':state.push(s.island?.cleared,s.facilities,nightLevel(s.cond.gameMinute)>.2);break
    case 'hall':state.push(s.fame);break
    case 'hall2':state.push(s.gallery);break
    case 'forest':state.push(s.readyNodes);break
    case 'cave':state.push(s.mineOpen);break
    case 'tideflat':state.push(s.dyn?.tide);break
  }
  return JSON.stringify(state)
}

function villageGround(world,map){
  // Keep the art direction of the promenade, but register the two doors,
  // beacon, shore, landing and both paths to the real player's interaction cells.
  const {tiles,items}=world
  const hall=items.find(a=>a.kind==='hall')
  const door=map.exits.find(e=>e.target==='hall').at
  hall.x=door.tx
  hall.z=door.ty+1-hall.d
  hall.liveHall=true
  const pad=items.find(a=>a.kind==='pad'),{tiles:p}=map.teleporter
  pad.x=p.tx;pad.z=p.ty
  // Scenic shops and cottages belong on the skyline. Keep the playable
  // promenade free of fictitious colliders and retain the original grove.
  const outskirts=items.filter(a=>['house','cottage','stall','shed'].includes(a.kind))
  world.backdropLots=outskirts
  world.items=items.filter(a=>['hall','pad','pier','boat','beacon','monument'].includes(a.kind))
  for(let x=hall.x;x<hall.x+hall.w;x+=2){
    world.items.push({kind:'tree',name:'회관 뒤뜰',x,z:hall.z-2,w:1,d:1,h:2.3,color:0x57854e,quiet:true})
    world.items.push({kind:'fence',name:'뒤뜰 울타리',x,z:hall.z-1,w:2,d:1,h:.94,color:0xa26a42})
  }
  for(const [z,row] of map.rows.entries())for(let x=0;x<row.length;x++){
    const c=row[x]
    if(c==='~'||c==='#'||c==='K'||(c==='o'&&z>=26)){
      tiles[z][x]=z<28?'surf':'deep'
      continue
    }
    if(c==='.'||c==='V')tiles[z][x]='sand'
    else if(c==='='&&z>=8)tiles[z][x]=z<=11?'lane':z===12?'step':z===21?'down':'path'
    else if(tiles[z][x]==='bridge')tiles[z][x]='lane'
    else if(['deep','surf','brook'].includes(tiles[z][x]))tiles[z][x]=z<12?'high':'grass'
    if(c==='T'||c==='o'){
      const rock=c==='o',variant=(x*23+z*11)%13
      world.items.push({kind:rock?'rock':'tree',name:rock?'바위':'나무',x,z,w:1,d:1,
        h:rock?.5:2.05+variant*.09,color:rock?0x697782:0x57854e,quiet:true})
    }
    if(c==='|'&&row[x+1]==='|'&&x%2===0)world.items.push({kind:'fence',name:'울타리',x,z,w:2,d:1,h:.94,color:0xa26a42})
  }
  for(let z=8;z<=10;z++)tiles[z].fill('court',3,17)
}

// Only draw direction marks where the actual map has an exit. A locked
// cave mouth still needs its stone arch behind the removable rock pile.
function liveLinks({map,opened,mineOpen}){
  const links=[]
  for(const e of map.exits){
    const middle=Math.floor((e.from+e.to)/2)
    const [x,z]=e.at?[e.at.tx,e.at.ty]:({n:[middle,0],s:[middle,map.h-1],w:[0,middle],e:[map.w-1,middle]})[e.edge]
    const locked=!opened.has(e.target)&&!['home','farm','hall2'].includes(e.target)
    if(!locked||e.target==='cave')links.push({x,z,to:e.target,kind:e.edge?'path':'door',locked})
  }
  for(const d of map.docks)if(opened.has(d.target)||d.target==='farm')
    links.push({x:d.front.tx,z:d.front.ty,kind:'boat',to:d.target})
  for(const {front,act} of map.fixtures){
    if(act.kind==='mineDoor'&&!mineOpen)continue
    if(['mineDoor','mineLift','ladder','elevator'].includes(act.kind))
      links.push({x:front.tx,z:front.ty,kind:act.kind,to:act.dir==='up'?'cave':act.kind})
  }
  return links
}

export function liveWorld(frame){
  const {map}=frame,id=liveId(frame)
  const world=area(id,false,frame)
  if(id==='village')villageGround(world,map)
  if(['isle','home','farm'].includes(map.id))applyHomes(world,frame)
  else liveLots(world)
  applyLand(world,frame)
  applyTown(world,frame)
  const grid=walkGrid(world),links=liveLinks(frame)
  return {world,grid,links}
}
