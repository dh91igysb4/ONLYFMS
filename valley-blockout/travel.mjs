import {area,mineFloor,names,source} from './areas.mjs'
import {route,stops,village,walkGrid} from './layout.mjs'
import {homeArrival} from '../src/games/fishing/home.ts'
import {isleArrival} from '../src/games/fishing/isle.ts'
import {HALL_ELEVATOR_ENTRY} from '../src/games/fishing/maps/hall.ts'
import {MINE_DOOR_FRONT} from '../src/games/fishing/mine/nav.ts'

const tile=({tx,ty})=>[tx,ty]
const link=([x,z],to,spawn,kind,label=names[to])=>({x,z,to,spawn,kind,label})

function gate(m,e){
  if(e.at)return [e.at.tx+Math.floor(e.at.w/2),e.at.ty+Math.floor(e.at.h/2)]
  const mid=Math.floor((e.from+e.to)/2)
  return {n:[mid,0],s:[mid,m.h-1],e:[m.w-1,mid],w:[0,mid]}[e.edge]
}

// The 3D town moved both doors and has a single dock with two boarding
// positions. The fishing pier and decorative houses have no travel links.
function fromVillage(world,layout){
  const [eastHall,,pier,,north,west,westHall]=stops(world)
  const m=source('village')
  const [westDoor,eastDoor]=m.exits.filter(e=>e.target==='hall')
  return [
    link(north,'river',tile(m.exits.find(e=>e.target==='river').entry),'path'),
    link(west,'tideflat',tile(m.exits.find(e=>e.target==='tideflat').entry),'path'),
    ...m.exits.filter(e=>e.target==='cape').map(e=>link(gate(m,e),e.target,tile(e.entry),'path')),
    link(westHall,'hall',tile(westDoor.entry),'door','마을회관 서문'),
    link(eastHall,'hall',tile(eastDoor.entry),'door','마을회관 동문'),
    link([pier[0]+1,pier[1]-1],'island',tile(m.docks[0].entry),'boat'),
    link(pier,layout,tile(isleArrival(layout)),'boat','내 섬 · '+names[layout])
  ]
}

// A ladder can have up to four fronts. Loose ore can isolate individual
// fronts, so use the same reachable one for both departure and return.
function downPad(m,world){
  const grid=walkGrid(world)
  const ladder=m.fixtures.find(f=>f.act.dir==='down'&&route(grid,world.start,tile(f.front)).length)
  return tile(ladder.front)
}

function fromMine(id,world,m){
  const n=Number(id.slice(4)),prev='mine'+(n-1),next='mine'+(n+1)
  const up=tile(m.fixtures.find(f=>f.act.dir==='up').front)
  const links=[n===1
    ?link(up,'cave',tile(MINE_DOOR_FRONT),'stairs')
    :link(up,prev,downPad(source(prev,true),area(prev,true)),'stairs')]
  if(m.mineExit)links.push(link(downPad(m,world),next,tile(mineFloor(next).up),'stairs'))
  const lift=m.fixtures.find(f=>f.act.kind==='mineLift')
  if(lift)links.push(link(tile(lift.front),'cave',tile(MINE_DOOR_FRONT),'lift','동굴 · 승강기'))
  return links
}

// Pass area(id,true) for the traversable mine preview. Coordinates are tile
// indices. The caller centers the player once on arrival.
export function exits(id,world,layout='crescent',home='home4'){
  if(id==='village')return fromVillage(world,layout)
  const m=source(id,true)
  if(m.id==='mine')return fromMine(id,world,m)
  const town=id==='hall'?stops(village()):null
  const links=m.exits.map(e=>{
    const pos=gate(m,e)
    if(e.target==='home')return link(pos,home,tile(homeArrival(Number(home.slice(4)))),'door')
    if(e.target==='isle'){
      const b=source(layout).building
      return link(pos,layout,[b.doorTx,b.ty+b.h],'door')
    }
    if(town&&e.target==='village'){
      const [x,z]=pos[0]<m.w/2?town[6]:town[0]
      return link(pos,'village',[x,z+1],'door',pos[0]<m.w/2?'바닷가 마을 · 서문':'바닷가 마을 · 동문')
    }
    const kind=e.edge?'path':id==='forest'?'door':'stairs'
    const label=kind==='stairs'?names[e.target]+' · 계단':names[e.target]
    return link(pos,e.target,tile(e.entry),kind,label)
  })
  for(const d of m.docks){
    links.push(link(tile(d.front),d.target==='isle'?layout:d.target,tile(d.entry),'boat'))
  }
  if(id==='hall'||id==='hall2'){
    const to=id==='hall'?'hall2':'hall'
    links.push(link(tile(HALL_ELEVATOR_ENTRY),to,tile(HALL_ELEVATOR_ENTRY),'lift',names[to]+' · 승강기'))
  }
  if(id==='cave')links.push(link(tile(MINE_DOOR_FRONT),'mine1',tile(mineFloor('mine1').up),'door'))
  return links
}
