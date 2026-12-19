// The tour does not use the live player's save, but its contiguous coast
// follows the same paired edges. Keep the actor in one coordinate system so
// tapping, releasing a key and sliding along an obstacle all survive a seam.
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN,isWalkable} from '../src/games/fishing/map.ts'
import {area} from './areas.mjs'
import {canStep,walkGrid} from './layout.mjs'
import {motion,navigation} from './free-walk.mjs'
import {regionShape} from './region-shape.mjs'
import {mainland} from './seam-view.mjs'

const regions=new Map([...mainland()].map(([id,p])=>[id,{...p,map:MAPS[id],shape:regionShape(id)}]))
const places=[...regions.values()]
const left=Math.min(...places.map(p=>p.x)),north=Math.min(...places.map(p=>p.z))
for(const p of places){p.x-=left;p.z-=north}
const width=Math.max(...places.map(p=>p.x+p.map.w)),height=Math.max(...places.map(p=>p.z+p.map.h))
const placeAt=(x,z)=>places.find(p=>x>=p.x&&x<p.x+p.map.w&&z>=p.z&&z<p.z+p.map.h)

export function tourShift(id,to){
  const from=regions.get(id),next=regions.get(to)
  return from?.edges.some(e=>e.id===to)?[next.x-from.x,next.z-from.z]:null
}

// Keep each preview's own obstacles, cliffs and low-tide paths. Only remove
// the shared wall where BOTH original banks and both preview cells are open.
// Elevation changes inside a map still use canStep. The renderer grades the
// border itself, so a numeric difference in the two local datums is fine.
let joined
function shoreline(){
  if(joined)return joined
  const grid=Array.from({length:height},()=>Array(width).fill(null))
  grid.walls=new Set()
  for(const {map,x,z} of places){
    const local=walkGrid(area(map.id,true))
    for(let j=0;j<map.h;j++)for(let i=0;i<map.w;i++){
      if(local[j][i]==null)continue
      const u=x+i,v=z+j
      grid[v][u]=1
      for(const [dx,dz,key] of [[1,0,'v:'],[0,1,'h:']]){
        if(canStep(local,i,j,i+dx,j+dz))continue
        const next=placeAt(u+dx,v+dz)
        if(next&&tourShift(map.id,next.map.id)&&isWalkable(map,i,j,ALL_AREAS_OPEN)&&
             isWalkable(next.map,u+dx-next.x,v+dz-next.z,ALL_AREAS_OPEN))continue
        grid.walls.add(key+(u+dx)+','+(v+dz))
      }
    }
  }
  joined=navigation(grid)
  return joined
}

// Use the same shear as the scenery. A bent coast can be outside the map's
// unprojected rectangle, so resolve the inverse from the previous logical
// position, never from the warped coordinate.
const shape={
  point(x,z){
    const p=placeAt(x,z)
    if(!p?.shape)return [x,z]
    const [u,v]=p.shape.point(x-p.x,z-p.z)
    return [p.x+u,p.z+v]
  },
  inverse(x,z,pos){
    const p=placeAt(...pos)
    if(!p?.shape)return [x,z]
    const [u,v]=p.shape.inverse(x-p.x,z-p.z)
    return [p.x+u,p.z+v]
  }
}

export function tourMotion(id,start,nav,localShape){
  const origin=regions.get(id)
  if(!origin)return motion(nav,start,localShape)
  const actor=motion(shoreline(),[start[0]+origin.x,start[1]+origin.z],shape)
  const here=()=>placeAt(...actor.pos)
  const goal=([x,z],p)=>[p.x+x,p.z+z]
  return {
    get region(){return here().map.id},
    get pos(){const p=here();return [actor.pos[0]-p.x,actor.pos[1]-p.z]},
    get angle(){return actor.angle},
    get stride(){return actor.stride},
    get active(){return actor.active},
    tick:actor.tick,stop:actor.stop,press:actor.press,release:actor.release,
    steer:actor.steer,setView:actor.setView,
    canReach(dest){return shoreline().clear(actor.pos,goal(dest,here()))},
    go(dest,now,to){return actor.go(goal(dest,to?regions.get(to):here()),now)}
  }
}
