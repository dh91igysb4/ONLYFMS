import * as T from 'three'
import {TILE,tileAt} from '../src/games/fishing/map.ts'
import {computeGround} from '../src/games/fishing/ground.ts'
import {NO_FOOTPRINTS,FOOTPRINT_MAX,stepFootprints,footprintAlpha} from '../src/games/fishing/footprints.ts'

// The pressed centre slopes up towards a raised lip. Store its slope in
// sole space and rotate it onto the actual terrain at each step.
function sole(){
  const vertices=[],indices=[]
  for(const [along,width,length] of [[.047,.081,.093],[-.095,.066,.045]]){
    const start=vertices.length
    for(const r of [0,.74,1,1.23]){
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6,x=Math.cos(a),z=Math.sin(a)
        const u=width*r*Math.sign(x)*Math.abs(x)**.83
        const v=length*r*Math.sign(z)*Math.abs(z)**.83+along
        const tilt=r===.74?-.72:r===1?.39:0
        vertices.push({u,v,nx:tilt*x,nz:tilt*z,lip:r===1,alpha:r===0?.66:r===.74?.77:r===1?.71:0})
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
const pigment={
  sand:[new T.Color(0x975f39),new T.Color(0xffe7ad)],
  mud:[new T.Color(0x623f32),new T.Color(0xc8a37b)],
  snow:[new T.Color(0x87a7c8),new T.Color(0xf5fcff)]
}

export function sandTrail(scene,frame,ground,sample){
  const {map}=frame
  if(map.indoor)return
  const cells=computeGround(map,frame.dyn?.tide??'high')
  if(!cells.includes('sand')&&!cells.includes('snow'))return
  function substrate(x,y){
    const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE),tile=tileAt(map,tx,ty)
    // Ground classification groups ice with snow. Only loose powder
    // compresses, and the tide must expose the mud before it holds a print.
    if(tile==='snow')return 'snow'
    if(cells[ty*map.w+tx]==='sand')return tile==='mud'?'mud':'sand'
    return null
  }
  const holdsPrint=(x,y)=>substrate(x,y)!==null
  let state=NO_FOOTPRINTS,mesh,positions,colors,normals
  const slots=new Map()
  const right=new T.Vector3(),forward=new T.Vector3(),up=new T.Vector3(),normal=new T.Vector3()
  function allocate(){
    const g=new T.BufferGeometry()
    positions=new T.BufferAttribute(new Float32Array(FOOTPRINT_MAX*n*3),3).setUsage(T.DynamicDrawUsage)
    colors=new T.BufferAttribute(new Float32Array(FOOTPRINT_MAX*n*4),4).setUsage(T.DynamicDrawUsage)
    normals=new T.BufferAttribute(new Float32Array(FOOTPRINT_MAX*n*3),3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',positions)
    g.setAttribute('color',colors)
    g.setAttribute('normal',normals)
    g.setIndex(Array.from({length:FOOTPRINT_MAX},(_,i)=>indices.map(k=>i*n+k)).flat())
    mesh=new T.Mesh(g,new T.MeshStandardMaterial({roughness:.81,transparent:true,depthWrite:false,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    mesh.name=map.snowy?'눈 발자국':'모래 발자국'
    scene.add(mesh)
  }
  function imprint(f,last,i){
    const {x,y}=f,angle=last?Math.atan2(x-last.x,y-last.y):0
    const dx=Math.sin(angle),dz=Math.cos(angle),side=f.side?.109:-.109
    const colorsAtFoot=pigment[substrate(x,y)]
    for(let j=0;j<n;j++){
      const {u,v,lip}=vertices[j]
      const a=x/TILE+(u+side)*dz+v*dx,b=y/TILE-(u+side)*dx+v*dz
      const p=ground(a,b)
      positions.setXYZ(i*n+j,p.x,(sample?.(a,b)??p.y)+.009,p.z)
      const c=colorsAtFoot[+lip]
      colors.setXYZ(i*n+j,c.r,c.g,c.b)
    }
    // Opposing points on the raised ring of the toe give both the
    // incline and the heading after applying the regional shear.
    const ring=i*n+24
    function axis(vector,j){
      vector.fromBufferAttribute(positions,ring+j)
      return vector.sub(normal.fromBufferAttribute(positions,ring+j+6)).normalize()
    }
    axis(right,0)
    axis(forward,3)
    up.crossVectors(forward,right).normalize()
    forward.crossVectors(right,up)
    for(let j=0;j<n;j++){
      const {nx,nz}=vertices[j]
      normal.copy(up).addScaledVector(right,nx).addScaledVector(forward,nz).normalize()
      normals.setXYZ(i*n+j,normal.x,normal.y,normal.z)
    }
    positions.needsUpdate=normals.needsUpdate=true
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
    state=stepFootprints(prev,s.player.pos,s.tMs,holdsPrint)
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
      for(let j=0;j<n;j++)colors.setW(i*n+j,alpha*vertices[j].alpha)
    }
    colors.needsUpdate=true
  }
  return {update,clear}
}
