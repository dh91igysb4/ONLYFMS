import {route} from './layout.mjs'

// Preview only. Follow the generated floor to the ore hiding the ladder.
// Keep the original walls, lakes and all ore off this one path intact.
export function openMinePath(floor){
  const {rows,up,hidden}=floor
  const ground=rows.map(row=>[...row].map(ch=>ch==='_'?1:null))
  // On the last floor the destination is the far bank of the lava lake.
  let goal=hidden
  if(!goal){
    for(let z=rows.length-1;z>0&&!goal;z--){
      const x=ground[z].findIndex((h,x)=>h&&rows[z-1][x]==='L')
      if(x>=0)goal=[x,z]
    }
  }
  if(!goal)return floor
  const path=route(ground,[up.tx,up.ty],goal)
  if(!path.length)return floor
  const clear=new Set(path.map(([x,z])=>z*rows[0].length+x))
  const objs=floor.objs.filter(([x,z])=>!clear.has(z*rows[0].length+x))
  const exit=hidden?{tx:hidden[0],ty:hidden[1],kind:'ladder',to:floor.floor+1}:null
  return {...floor,objs,exit}
}

export function railShelves(world){
  const {id,tiles}=world,H=tiles.length,W=tiles[0].length,cave=id==='cave'
  const wall=(x,z)=>(tiles[z]?.[x]??'cavern')==='cavern'
  // Cart shelves occupy uninterrupted wall, parallel to an existing gallery.
  const shelves=[]
  for(let z=0;z<H-1;z++)for(let x=2;x<W-2;x++){
    if(![-2,-1,0,1,2].every(d=>wall(x+d,z)&&wall(x+d,z-1)))continue
    if(![-1,0,1].every(d=>tiles[z+1]?.[x+d]==='stone'))continue
    if(world.items.some(a=>a.kind==='gate'&&Math.hypot(a.x-x,a.z-z)<4))continue
    if(shelves.some(a=>Math.hypot(a.x-x,a.z-z)<12))continue
    if(shelves.length<(cave?2:1))shelves.push({x,z})
  }
  return shelves
}
