// North-up orthographic drafting on the same curved island as walking.
// The input camera and ghost spans always stay in original map coordinates.
import * as T from 'three'
import {TILE} from '../src/games/fishing/map.ts'
import {DECOS,decoWalkable} from '../src/games/fishing/deco.ts'
import {FURNITURE} from '../src/games/fishing/home.ts'
import {regionShape} from './region-shape.mjs'
import {lotModel} from './region-life.mjs'
import {gardenTile} from './isle-garden.mjs'
import {workshop} from './hall.mjs'

const tone={aim:0xffffff,sel:0xffc431,ok:0x59f399,bad:0xff4a4a}
export function editProjection(camera,id,origin,size,pivot){
  const shape=regionShape(id)
  const w=size.w/TILE,h=size.h/TILE,x=origin.x/TILE,z=origin.y/TILE
  pivot.set(x+w/2,.7,z+h/2)
  Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2})
  camera.position.copy(pivot).y+=36
  camera.up.set(0,0,-1)
  camera.lookAt(pivot)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return (sx,sy)=>{
    const u=x+sx/TILE,v=z+sy/TILE
    const [a,b]=shape?.inverse(u,v)??[u,v]
    return {tx:Math.floor(a),ty:Math.floor(b)}
  }
}

function placement(g,world,scene){
  const tag=g.model??g.sprite
  if(!tag)return
  const [w,d]=g.span
  if(tag==='house'||tag==='bench'){
    const lot=world.items.find(a=>a.kind===(tag==='house'?'house':'machine'))
    // Keep regional roofs, porch joinery and workbench canvas on the preview.
    // The editor owns its copy and can dispose it without touching the lot.
    if(lot){
      const source=scene.children.find(m=>m.userData.item===lot)
      return source?new T.Mesh(source.geometry.clone()):lotModel(lot)
    }
    return
  }
  const outdoor=tag.startsWith('deco-'),id=tag.slice(5).replace(/-r$/,'')
  const def=(outdoor?DECOS:FURNITURE).find(v=>v.id===id)
  if(!def)return
  if(outdoor&&decoWalkable(id)){
    const k=workshop()
    gardenTile(k,id,0,0,0)
    return k.finish(def.name)
  }
  return lotModel({kind:'furniture',name:def.name,x:0,z:0,w,d,rotated:tag.endsWith('-r'),
    deco:outdoor?id:null,furnishing:outdoor?null:id})
}

// Project the perimeter as well as the tile centre. Straight boxes would
// slip off the grid at the outside of a bend, particularly for the 5×3 house.
export function isleEditor(scene,world,ground){
  const {map}=world.live,shape=regionShape(world.id)
  const layer=new T.Group()
  layer.name='꾸미기 도면'
  const points=[]
  const vertex=(x,z)=>{const [u,v]=shape?.point(x,z)??[x,z];return [u,4.8,v]}
  for(let x=0;x<=map.w;x++)for(let z=0;z<=map.h;z++){
    if(x<map.w)points.push(...vertex(x,z),...vertex(x+1,z))
    if(z<map.h)points.push(...vertex(x,z),...vertex(x,z+1))
  }
  const grid=new T.BufferGeometry()
  grid.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const overlay={transparent:true,depthTest:false,depthWrite:false}
  const lines=new T.LineSegments(grid,new T.LineBasicMaterial({...overlay,color:0xfff6d9,opacity:.41}))
  lines.renderOrder=101
  layer.add(lines)
  scene.add(layer)
  function marker(){
    const shape=new T.PlaneGeometry(1,1,10,6)
    const fill=new T.Mesh(shape,new T.MeshBasicMaterial({...overlay,opacity:.24,side:T.DoubleSide}))
    const rim=new T.Mesh(new T.RingGeometry(.91,1,48),new T.MeshBasicMaterial({...overlay,side:T.DoubleSide}))
    // Two concentric rectangles sampled at half-tile intervals.
    fill.renderOrder=102;rim.renderOrder=104
    fill.frustumCulled=rim.frustumCulled=false
    layer.add(fill,rim)
    let previous
    return g=>{
      fill.visible=rim.visible=!!g
      if(!g)return
      const {tx:x,ty:z}=g.at,[w,h]=g.span
      fill.material.color.setHex(tone[g.tone])
      rim.material.color.copy(fill.material.color)
      const key=[x,z,w,h].join(',')
      if(previous===key)return
      previous=key
      const p=shape.attributes.position,uv=shape.attributes.uv
      for(let i=0;i<p.count;i++)p.setXYZ(i,...vertex(x+uv.getX(i)*w,z+uv.getY(i)*h))
      const ring=rim.geometry.attributes.position
      const corners=[[0,0],[1,0],[1,1],[0,1],[0,0]]
      for(let i=0;i<ring.count;i++){
        const j=i%49,t=j/12,a=Math.min(3,Math.floor(t)),pad=i<49?.067:.009
        const at=d=>corners[a][d]+(corners[a+1][d]-corners[a][d])*(t-a)
        ring.setXYZ(i,...vertex(x+pad+(w-2*pad)*at(0),z+pad+(h-2*pad)*at(1)))
      }
      p.needsUpdate=ring.needsUpdate=true
    }
  }
  const slots=[marker(),marker()]
  let ghost,last
  return edit=>{
    layer.visible=!!edit
    if(!edit)return
    slots.forEach((show,i)=>show(edit.ghosts[i]))
    const g=edit.ghosts.find(a=>a.model||a.sprite)
    if(ghost)ghost.visible=!!g
    if(!g)return
    const key=g.model??g.sprite
    if(last!==key){
      if(ghost){layer.remove(ghost);ghost.geometry.dispose();ghost.material.dispose()}
      ghost=placement(g,world,scene)
      last=key
      if(ghost){
        ghost.material.dispose()
        ghost.material=new T.MeshStandardMaterial({...overlay,vertexColors:true,roughness:.71,opacity:.86})
        ghost.castShadow=ghost.receiveShadow=false
        ghost.renderOrder=103
        layer.add(ghost)
      }
    }
    if(ghost){
      const [w,h]=g.span
      // Match the finished house on the curved shore by anchoring its door.
      const dz=key==='house'?h-.5:h/2
      ghost.position.copy(ground(g.at.tx+w/2,g.at.ty+dz))
      ghost.position.x-=w/2;ghost.position.z-=dz;ghost.position.y+=.052
      ghost.material.color.setHex(g.tone==='bad'?0xff7669:0xffffff)
    }
  }
}
