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
  b.extent=new T.Box3(new T.Vector3(-3,-2,-3),new T.Vector3(p.w+3,12,p.d+3))
  b.margin=b.scene.children.filter(o=>o.userData.border)
  b.edges=0
  b.scene.userData.mapOrigin=new T.Vector2(p.x,p.z)
  sharedEdgeMaterial(b,b.bounds,b.scene.userData.mapOrigin)
}

// The two levels have different shorelines and canopies. Complementary
// screen-door masks let both keep their real depth during a change of LOD.
// Uniforms vary with distance, shader programs do not change at the border.
function dissolve(part){
  const discard=part.distant?'threshold<1.-walkCoverage':'threshold>=walkCoverage'
  const amount=part.coverage={value:1}
  const seen=new Set()
  for(const root of part.scene.children){
    if(root===part.player)continue
    root.traverse(attach)
  }
  function attach(o){
    if(!o.material)return
    for(const mat of Array.isArray(o.material)?o.material:[o.material]){
      if(seen.has(mat))continue
      seen.add(mat)
      const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
      mat.customProgramCacheKey=()=>key+'|walk-lod|'+discard
      mat.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        shader.uniforms.walkCoverage=amount
        shader.fragmentShader='uniform float walkCoverage;\n'+shader.fragmentShader.replace(/void\s+main\s*\([^)]*\)\s*\{/,start=>start+`
          if(walkCoverage<1.){
            float threshold=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
            if(${discard})discard;
          }
        `)
      }
    }
  }
}

// Drop whole outer triangles on permanently shared sides. Otherwise each
// off-map apron would still shade fragments over most of the other maps.
function trimApron(part){
  const g=part.coast.geometry
  if(!g?.index)return
  const pos=g.attributes.position,index=g.index.array,keep=[]
  const {x:left,y:top,z:right,w:bottom}=part.bounds
  const outside=new Uint8Array(pos.count)
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)
    outside[i]=(x<left?1:x>right?2:0)|(z<top?4:z>bottom?8:0)
  }
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    if(!(outside[a]&outside[b]&outside[c]))keep.push(a,b,c)
  }
  g.setIndex(keep)
}

function clip(b,sides,renderer){
  if(sides===b.edges)return
  const {w,d}=places.get(b.id)
  b.bounds.set(sides&1?0:-infinity,sides&4?0:-infinity,sides&2?w:infinity,sides&8?d:infinity)
  for(const mesh of b.margin)mesh.visible=!(mesh.userData.border&sides)
  b.edges=sides
  // Include the outermost aprons at grazing camera angles. Interior edges
  // have no apron, just the occasional overhanging tree crown.
  b.extent.min.set(sides&1?-4:-94,-2,sides&4?-4:-94)
  b.extent.max.set(w+(sides&2?4:94),12,d+(sides&8?4:94))
  if(b.distant)trimApron(b)
  else{
    b.shadowDirty=true
    renderer.shadowMap.needsUpdate=true
  }
}

// Scenes are complete on both sides. The active one owns the only rendered
// player. Visiting the neighbour promotes its existing scene, including LOD,
// light, terrain buffers and animation; returning immediately reuses both.
export function createBorders(build,renderer,buildFar){
  const cache=new Map(),horizon=new Map()
  let current,handOff=null
  function clearFar(){
    for(const part of horizon.values())part.dispose()
    horizon.clear()
  }
  function far(id,valid,t){
    let part=horizon.get(id)
    // A harvest or tide change is visible in the distance too. Avoid
    // reconstructing six sets of live state on every animation frame.
    if(part&&(t<part.checked||t-part.checked>=.4)){
      part.checked=t
      if(!valid(part)){part.dispose();horizon.delete(id);part=null}
    }
    if(!part){
      part=buildFar(id)
      part.checked=t
      prepare(part)
      dissolve(part)
      horizon.set(id,part)
    }
    return part
  }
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
      if(buildFar&&places.has(id))dissolve(b)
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
    if(current.coverage){
      current.coverage.value=1
      current.lastFrame=null
    }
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
      clearFar()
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
    const visible=new Set([b.id])
    const append=(peer,q)=>{
      peer.offset??=new T.Vector3()
      peer.offset.set(q.x-p.x,0,q.z-p.z)
      adjacent.push(peer)
      visible.add(peer.id)
    }
    for(const [id,q] of places){
      if(id===b.id)continue
      const distance=Math.hypot(Math.max(q.x-x,0,x-q.x-q.w),Math.max(q.z-z,0,z-q.z-q.d))
      const other=cache.get(id)
      // Stream in at 11 tiles. On the way out, keep the detailed scene
      // until 14 to avoid repeated builds. Finish the fade even at rest.
      let blend=1
      if(distance<=(other?14:11)){
        const peer=get(id,valid)
        blend=0
        if(buildFar){
          const since=peer.lastFrame
          const first=since==null&&peer!==other&&horizon.has(id)&&distance>7
          const dt=(since==null||t<since) ? .016 : t-since
          const amount=first?0:peer.coverage.value
          peer.lastFrame=t
          peer.coverage.value=distance<=7?1:T.MathUtils.clamp(amount+(distance>12?-1:1)*dt/.22,0,1)
          blend=1-peer.coverage.value
        }
        if(blend<1){
          peer.player.visible=false
          peer.animate(t)
          append(peer,q)
        }
      }else if(other)remove(other)
      if(buildFar&&blend>0){
        const low=far(id,valid,t)
        low.coverage.value=blend
        append(low,q)
      }
    }
    for(const part of [b,...adjacent]){
      let sides=0
      // Keep one apron per column at staggered corners (forest/river
      // end four tiles apart). Visual overlap never creates an exit.
      const a=places.get(part.id)
      for(const key of visible){
        const c=places.get(key)
        if(a.z<c.z+c.d&&a.z+a.d>c.z){
          if(a.x===c.x+c.w)sides|=1
          if(a.x+a.w===c.x)sides|=2
        }
        if(a.x===c.x&&a.z===c.z+c.d)sides|=4
        if(a.x===c.x&&a.z+a.d===c.z)sides|=8
      }
      clip(part,sides,renderer)
    }
  }
  function clear(){
    clearFar()
    for(const part of cache.values())remove(part)
    current=null;handOff=null
  }
  function residents(){
    return [...cache.values(),...horizon.values()].map(b=>b.scene)
  }
  return {enter,update,clear,residents}
}
