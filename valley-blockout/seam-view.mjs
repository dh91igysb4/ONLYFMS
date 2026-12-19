import * as T from 'three'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {TILE} from '../src/games/fishing/map.ts'
import {neighboursOf} from '../src/games/fishing/neighbours.ts'
import {sharedEdgeMaterial} from './seam-ground.mjs'

// Derive the common coordinate frame from the actual paired walk exits.
// Doors, boats, teleports and distant mountain passes do not participate.
export function mainland(){
  const places=new Map([['river',{x:0,z:0}]])
  for(const [id,p] of places){
    const map=MAPS[id]
    p.w=map.w;p.d=map.h
    p.edges=[]
    for(const {map:next,ox,oy} of neighboursOf(map)){
      const x=p.x+ox/TILE,z=p.z+oy/TILE
      if(!places.has(next.id))places.set(next.id,{x,z})
      const q=places.get(next.id)
      if(q.x!==x||q.z!==z)throw Error('Inconsistent walking border: '+id+' / '+next.id)
      const edge=map.exits.find(e=>e.target===next.id&&e.edge).edge
      p.edges.push({id:next.id,side:{w:1,e:2,n:4,s:8}[edge]})
    }
  }
  return places
}
const places=mainland()
export const walkingLink=(from,to)=>places.get(from)?.edges.some(e=>e.id===to)??false
const infinity=1000
function prepare(b){
  const p=places.get(b.id)
  b.scene.userData.adjacent=[]
  if(!p)return
  b.bounds=new T.Vector4(-infinity,-infinity,infinity,infinity)
  b.extent=new T.Box3(new T.Vector3(-3,-2,-3),new T.Vector3(p.w+3,10,p.d+3))
  b.margin=b.scene.children.filter(o=>o.userData.border)
  b.edges=0
  sharedEdgeMaterial(b,b.bounds,new T.Vector2(p.x,p.z))
}
function clip(b,sides,renderer){
  if(sides===b.edges)return
  const {w,d}=places.get(b.id)
  b.bounds.set(sides&1?0:-infinity,sides&4?0:-infinity,sides&2?w:infinity,sides&8?d:infinity)
  for(const mesh of b.margin)mesh.visible=!(mesh.userData.border&sides)
  b.edges=sides
  b.shadowDirty=true
  renderer.shadowMap.needsUpdate=true
}

// Scenes are complete on both sides. The active one owns the only rendered
// player. Visiting the neighbour promotes its existing scene, including LOD,
// light, terrain buffers and animation; returning immediately reuses both.
export function createBorders(build,renderer){
  const cache=new Map()
  let current,handOff=null
  function remove(b){
    b.scene.userData.adjacent.length=0
    b.dispose()
    cache.delete(b.id)
  }
  function get(id,valid){
    let b=cache.get(id)
    if(b&&!valid(b)){remove(b);b=null}
    if(!b){
      b=build(id)
      prepare(b)
      cache.set(id,b)
      b.shadowDirty=true
    }
    return b
  }
  function enter(id,valid=()=>true){
    const src=current,dest=places.get(id)
    const walking=src&&dest&&walkingLink(src.id,id)
    if(!walking&&src?.id!==id)clear()
    current=get(id,valid)
    if(src!==current){
      handOff=null
      renderer.shadowMap.needsUpdate=true
      if(walking){
        const start=places.get(src.id)
        if(current.world.live){
          const offset=src.player.position.clone().add(new T.Vector3(start.x-dest.x,0,start.z-dest.z))
          handOff={offset,start:null}
        }
        src.player.visible=false
        src.shadowDirty=true
        src.scene.userData.adjacent.length=0
      }
      current.player.visible=true
    }
    return current
  }
  function update(pos,t,valid=()=>true){
    const b=current,p=places.get(b.id)
    if(!p)return
    const adjacent=b.scene.userData.adjacent
    adjacent.length=0
    if(!pos){
      clip(b,0,renderer)
      for(const other of cache.values())if(b!==other)remove(other)
      handOff=null
      return
    }
    const feet=b.player.position
    // The original movement keeps half a foot inside each map. Ease just
    // that gap, not subsequent input. Ignore unrelated teleports and warps.
    if(handOff){
      if(handOff.start===null){
        handOff.offset.sub(feet)
        handOff.start=t-.016
      }
      const elapsed=t-handOff.start
      if(elapsed>=.135||elapsed<0||handOff.offset.lengthSq()>1.65**2)handOff=null
      else feet.addScaledVector(handOff.offset,1-T.MathUtils.smoothstep(elapsed,0,.135))
    }
    const x=p.x+pos[0],z=p.z+pos[1]
    const visible=new Map([[b.id,b]])
    for(const [id,q] of places){
      if(id===b.id)continue
      const distance=Math.hypot(Math.max(q.x-x,0,x-q.x-q.w),Math.max(q.z-z,0,z-q.z-q.d))
      const other=cache.get(id)
      if(distance>(other?14:11)){
        if(other)remove(other)
        continue
      }
      const peer=get(id,valid)
      peer.player.visible=false
      peer.animate(t)
      peer.offset??=new T.Vector3()
      peer.offset.set(q.x-p.x,0,q.z-p.z)
      visible.set(id,peer)
      adjacent.push(peer)
    }
    for(const [id,part] of visible){
      let sides=0
      // Keep one apron per column at staggered corners (forest/river
      // end four tiles apart). Visual overlap never creates an exit.
      const a=places.get(id)
      for(const key of visible.keys()){
        const c=places.get(key)
        if(a.x===c.x+c.w)sides|=1
        if(a.x+a.w===c.x)sides|=2
        if(a.x===c.x&&a.z===c.z+c.d)sides|=4
        if(a.x===c.x&&a.z+a.d===c.z)sides|=8
      }
      clip(part,sides,renderer)
    }
  }
  function clear(){
    for(const part of cache.values())remove(part)
    current=null;handOff=null
  }
  return {enter,update,clear}
}
