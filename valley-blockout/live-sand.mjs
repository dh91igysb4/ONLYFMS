import * as T from 'three'
import {TILE} from '../src/games/fishing/map.ts'
import {computeGround} from '../src/games/fishing/ground.ts'
import {NO_FOOTPRINTS,FOOTPRINT_MAX,stepFootprints,footprintAlpha} from '../src/games/fishing/footprints.ts'

// Rounded sole and heel, with a bevel of lighter pushed-up sand on each side.
// Each imprint is projected once onto the actual triangles below it.
function sole(){
  const vertices=[],indices=[]
  for(const [along,width,length] of [[.047,.081,.093],[-.095,.066,.045]]){
    const start=vertices.length
    for(const r of [0,.74,1,1.23]){
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6,x=Math.cos(a),z=Math.sin(a)
        const u=width*r*Math.sign(x)*Math.abs(x)**.83
        const v=length*r*Math.sign(z)*Math.abs(z)**.83+along
        vertices.push([u,v,r===1?0xffdd95:0x7b4827,r===0?.61:r===.74?.52:r===1?.42:0])
      }
    }
    for(let k=0;k<3;k++)for(let j=0;j<12;j++){
      const a=start+k*12+j,b=start+k*12+(j+1)%12
      indices.push(a,b,a+12,b,b+12,a+12)
    }
  }
  return {vertices,indices}
}
const {vertices,indices}=sole(),n=vertices.length

export function sandTrail(scene,frame,ground,sample){
  const {map}=frame
  if(map.indoor)return
  const cells=computeGround(map,frame.dyn?.tide??'high')
  if(!cells.includes('sand'))return
  const isSand=(x,y)=>cells[Math.floor(y/TILE)*map.w+Math.floor(x/TILE)]==='sand'
  let state=NO_FOOTPRINTS,mesh,positions,colors
  const slots=new Map()
  function allocate(){
    const g=new T.BufferGeometry()
    positions=new T.BufferAttribute(new Float32Array(FOOTPRINT_MAX*n*3),3).setUsage(T.DynamicDrawUsage)
    colors=new T.BufferAttribute(new Float32Array(FOOTPRINT_MAX*n*4),4).setUsage(T.DynamicDrawUsage)
    const tint=new T.Color()
    g.setAttribute('position',positions)
    g.setAttribute('color',colors)
    for(let j=0;j<colors.count;j++){
      tint.setHex(vertices[j%n][2])
      colors.setXYZW(j,tint.r,tint.g,tint.b,0)
    }
    g.setIndex(Array.from({length:FOOTPRINT_MAX},(_,i)=>indices.map(k=>i*n+k)).flat())
    mesh=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,side:T.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
    mesh.frustumCulled=false
    mesh.name='모래 발자국'
    scene.add(mesh)
  }
  function imprint(f,last,i){
    const {x,y}=f,angle=last?Math.atan2(x-last.x,y-last.y):0
    const dx=Math.sin(angle),dz=Math.cos(angle),side=f.side?.109:-.109
    for(let j=0;j<n;j++){
      const [u,v]=vertices[j]
      const a=x/TILE+(u+side)*dz+v*dx,b=y/TILE-(u+side)*dx+v*dz
      const p=ground(a,b)
      positions.setXYZ(i*n+j,p.x,(sample?.(a,b)??p.y)+.009,p.z)
    }
    positions.needsUpdate=true
  }
  function hide(){
    if(!mesh||!mesh.visible)return
    mesh.visible=false
    for(const i of slots.values())for(let j=0;j<n;j++)colors.setW(i*n+j,0)
    slots.clear()
  }
  function clear(){
    state=NO_FOOTPRINTS
    hide()
  }
  function update(s){
    const prev=state
    state=stepFootprints(prev,s.player.pos,s.tMs,isSand)
    if(!state.prints.length){hide();return}
    if(!mesh)allocate()
    mesh.visible=true
    if(prev.prints!==state.prints){
      for(const [f,i] of slots)if(!state.prints.includes(f)){
        slots.delete(f)
        for(let j=0;j<n;j++)colors.setW(i*n+j,0)
      }
      const f=state.prints.at(-1)
      if(!slots.has(f)){
        const used=new Set(slots.values())
        let i=0
        while(used.has(i))i++
        slots.set(f,i)
        imprint(f,prev.last&&s.tMs>=prev.last.t?prev.last:null,i)
      }
    }
    for(const [f,i] of slots){
      const alpha=footprintAlpha(f,s.tMs)
      for(let j=0;j<n;j++)colors.setW(i*n+j,alpha*vertices[j][3])
    }
    colors.needsUpdate=true
  }
  return {update,clear}
}
