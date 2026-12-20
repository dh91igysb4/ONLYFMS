// Distant walking neighbours. Use the same tiles, excavation state, heights
// and warped coordinates as the playable scene. No actors, particles,
// shadow maps or interaction state are instantiated for this tier.
import * as T from 'three'
import {nightLevel,isWet} from '../src/games/fishing/clock.ts'
import {CAPE_LIGHTHOUSE} from '../src/games/fishing/maps/cape.ts'
import {liveWorld,sceneKey} from './live-world.mjs'
import {floorAt,surface} from './layout.mjs'
import {regionShape} from './region-shape.mjs'
import {liveAnchor} from './region-lots.mjs'
import {seamHeight,gradeShore} from './seam-ground.mjs'
import {workshop,makeHall} from './hall.mjs'
import {capeLight} from './frontier.mjs'
import {terrainField} from './region-ground.mjs'
import {makeCoast} from './coast.mjs'
import {lightWorld} from './shore-look.mjs'
import {packForestFloor} from './scene-detail.mjs'
import {prepareStands} from './mobile-culling.mjs'
import {projectRegion} from './region-project.mjs'
import {berth} from './ferry.mjs'
import {footbridges,deckAt} from './watershed.mjs'

const noise=(x,z)=>.5+.5*Math.sin(7.2*x+4.8*z+Math.sin(13.7*z-3.1*x))
// Pre-light the simplified meshes once. Retain just positions, 8-bit linear
// colours and indices; tint for night/rain at draw time without rebuilding.
function bake(g){
  const {color,normal}=g.attributes
  const light=new T.Vector3(-.81,1.35,.61).normalize(),n=new T.Vector3()
  const colors=new Uint8Array(color.count*3)
  for(let i=0;i<color.count;i++){
    n.fromBufferAttribute(normal,i)
    const value=.52+.22*n.y+.63*Math.max(0,n.dot(light))
    for(let j=0;j<3;j++)colors[3*i+j]=Math.round(Math.min(255,255*value*color.array[3*i+j]))
  }
  for(const key of Object.keys(g.attributes))if(key!=='position')g.deleteAttribute(key)
  g.setAttribute('color',new T.BufferAttribute(colors,3,true))
  return g
}
function geometry(mesh){
  mesh.material.dispose()
  return bake(mesh.geometry)
}
function crown(pine){
  const k=workshop()
  k.round(0x825239,0,.36,0,.084,.84,.045,6)
  for(let i=0;i<7;i++){
    const a=i*2.4,r=(pine?.17:.235)*(1-i/7),s=(pine?.24:.302)*(1-i*.062)
    k.leaf((pine?[0x306250,0x41775b,0x549164,0x78a651]:[0x417936,0x59963c,0x78ad43,0x9bc34e])[i>>1],
      Math.cos(a)*r,(pine?.43:.53)+i*(pine?.079:.052),Math.sin(a)*r,s,.226,s)
  }
  return geometry(k.finish())
}

export function buildHorizon(frame,time={value:0}){
  const {map}=frame,{id}=map
  const {world,links}=liveWorld(frame),shape=regionShape(id)
  const point=shape?.point??((x,z)=>[x,z])
  const scene=new T.Scene(),material=new T.MeshBasicMaterial({vertexColors:true})
  // Keep the same procedural water and road masks. A one-tile sample
  // interval cuts the number of triangles by 16x (36x in the village).
  const coast=world.id?terrainField(world,time,links,true):makeCoast(world,1,11,time)
  scene.add(coast)
  if(world.id)projectRegion(scene,world,coast)
  gradeShore(scene,world,coast)
  if(world.id)packForestFloor(coast.geometry)
  coast.receiveShadow=false
  lightWorld(scene,world)
  const lights=scene.children.filter(o=>o.isLight).map(o=>{
    o.castShadow=false
    return [o,o.intensity]
  })
  const trees=[[],[]],kit=workshop()
  const add=(name,g,x=0,y=0,z=0)=>{
    const m=new T.Mesh(g,material)
    m.name=name;m.position.set(x,y,z)
    scene.add(m)
  }
  for(const a of world.items){
    if(a.stump)continue
    const tree=a.kind==='tree'||a.kind==='pine'||['oak','blossom','broadleaf'].includes(a.type)
    const [x,z]=tree&&world.id?liveAnchor(world,a):[a.x+a.w/2,a.z+a.d/2]
    const [u,v]=point(x,z)
    const y=seamHeight(id,x,z,floorAt(world,a))
    if(tree){
      const n=noise(a.x,a.z),pine=a.kind==='pine'&&n<(id==='swamp'?.12:.49)
      const height=(a.type?3.1:a.h)*(1.01+.42*n)*(a.trim??1)
      const size=new T.Vector3(height*(pine?.85:1),height,height)
      const transform=new T.Matrix4().makeRotationY(7*n).scale(size).setPosition(u,y-.08,v)
      const color=a.type==='blossom'?new T.Color(3,.53,1.74):new T.Color(1,.98,.92).multiplyScalar(.72+.4*noise(a.z,a.x))
      trees[+pine].push({transform,color})
    }else if(a.kind==='hall')add(a.name,geometry(makeHall('far',true)),a.x,y,a.z)
    else if(a.kind==='beacon'&&a.stage>=3)add(a.name,geometry(a.liveBuild(a)),a.x,y,a.z)
    else if(a.kind==='pier')kit.box(0xb77b49,u,a.h-.12,v,a.w,.24,a.d)
    else if(a.kind==='boat'||a.kind==='skiff'){
      const [cx,cz]=point(...berth(world.tiles,a))
      kit.leaf(0x8c4629,cx,.21,cz,2.07,.53,1.03)
      kit.box(0xffe6bf,cx-.46,1.02,cz,1.59,1.12,1.46)
      kit.box(0x315467,cx-.46,1.19,cz,1.61,.52,1.49)
      kit.box(0xd57d38,cx-.46,1.63,cz,1.84,.18,1.72)
      kit.round(0x75462b,cx-.43,2.18,cz,.065,1.16,.057,5)
    }
    else if(a.kind==='rock')kit.leaf(0x857e73,u,y+.08,v,.61,a.h*.73,.57)
    else if(['timber','mill','watch','fishrack'].includes(a.type)){
      const rise=a.type==='mill'?1.74:1.18
      for(const s of [-1,1]){
        for(const r of [-1,1])kit.box(0x754433,u+s*a.w*.39,y+rise/2,v+r*a.d*.38,.18,rise,.18)
        kit.box(a.type==='mill'?0xb34829:0x875438,u,y+rise,v+s*a.d*.265,a.w+.23,.22,a.d*.63,
          new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),s*.39))
      }
      if(a.type==='mill')kit.box(0xdeb488,u,y+.74,v,a.w*.88,1.54,a.d*.85)
    }
  }
  if(id==='cape'){
    const k=workshop()
    capeLight(k)
    const {tx,ty}=CAPE_LIGHTHOUSE
    const [u,v]=point(tx+.5,ty+.5)
    add('방파제 등대',geometry(k.finish()),u-tx-.5,0,v-ty-.5)
  }
  world.tiles.forEach((row,z)=>row.forEach((tile,x)=>{
    if(tile!=='plank'&&tile!=='jetty')return
    const [u,v]=point(x+.5,z+.5)
    kit.box(0xb77744,u,surface(world,x,z)-.096,v,1.1,.21,1.1)
  }))
  for(const [area,x,z,w,d] of footbridges)if(area===id){
    const [u,v]=point(x,z)
    kit.box(0xb77744,u,deckAt(id,x,z)-.14,v,w,.21,d)
  }
  add('원경 구조물',geometry(kit.finish()))
  trees.forEach((batch,i)=>{
    if(!batch.length)return
    const m=new T.InstancedMesh(crown(i),material,batch.length)
    batch.forEach(({transform,color},k)=>{
      m.setMatrixAt(k,transform)
      m.setColorAt(k,color)
    })
    m.name=i?'원경 침엽수':'원경 활엽수'
    scene.add(m)
  })
  prepareStands(scene,true)
  return {id,map,key:sceneKey(frame),scene,coast,distant:true,
    light(cond){
      const dark=nightLevel(cond.gameMinute),wet=isWet(cond.weather)?.2:0
      material.color.setScalar(1-.48*dark-wet)
      for(const [light,base] of lights)light.intensity=base*(1-(light.isHemisphereLight?.19:.54)*dark-wet)
    },
    dispose(){
      for(const m of scene.children){
        m.geometry?.dispose()
        m.shadow?.dispose()
        if(m.isInstancedMesh)m.dispose()
      }
      coast.material.dispose()
      material.dispose()
      scene.clear()
    }}
}
