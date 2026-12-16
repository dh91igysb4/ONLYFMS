import * as T from 'three'
import {WIDTH,HEIGHT,PIPE,sides} from './constants.ts'

// The campus batches both goals and the fence by material. Replace just the
// near goal so the trailing camera can look through it without slicing players.
export function matchGoal(scene:T.Scene,field:T.Group){
  const ranges:{geo:T.BufferGeometry;always:number;all:number}[]=[]
  for(const obj of scene.children){
    if(!(obj instanceof T.Mesh)||!obj.name.startsWith('field-det-'))continue
    const geo=obj.geometry as T.BufferGeometry
    const pos=geo.getAttribute('position'),keep:number[]=[],fence:number[]=[]
    // Green steel posts (batch 6) overlap the rear net braces in depth.
    // The remaining fence panels and wires are all at least 1.82 m behind
    // the goal line, and even the furthest net braces stop before 1.80 m.
    const posts=obj.name==='field-det-6'
    if(geo.index)continue
    for(let i=0;i<pos.count;i+=3){
      const dz=pos.getZ(i)-field.position.z
      if((posts&&dz< -1.40)||dz< -1.80)fence.push(i,i+1,i+2)
      else if(dz>.22||Math.abs(pos.getX(i)-field.position.x)>WIDTH+.24)keep.push(i,i+1,i+2)
    }
    if(keep.length===pos.count)continue
    geo.setIndex(keep.concat(fence))
    geo.setDrawRange(0,keep.length+fence.length)
    if(fence.length)ranges.push({geo,always:keep.length,all:keep.length+fence.length})
  }
  const frame=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,18),
    new T.MeshStandardMaterial({color:0xf8fafc,roughness:.4,transparent:true}),10)
  frame.count=0
  const o=new T.Object3D()
  const tube=(x:number,y:number,z:number,r:number,length:number,tilt=0,roll=0)=>{
    o.position.set(x,y,z)
    o.rotation.set(tilt,0,roll)
    o.scale.set(r,length,r)
    o.updateMatrix()
    frame.setMatrixAt(frame.count++,o.matrix)
  }
  tube(0,HEIGHT,0,PIPE,2*(WIDTH+PIPE),0,Math.PI/2)
  tube(0,HEIGHT,-1.49,.02,2*WIDTH,0,Math.PI/2)
  for(const side of sides){
    tube(side*WIDTH,HEIGHT/2,0,PIPE,HEIGHT)
    tube(side*WIDTH,HEIGHT,-.745,.025,1.49,Math.PI/2)
    tube(side*WIDTH,HEIGHT/2,-1.61,.022,Math.hypot(HEIGHT,.24),Math.atan2(.24,HEIGHT))
    tube(side*WIDTH,.026,-.865,.026,1.73,Math.PI/2)
  }
  const threads:number[]=[]
  const line=(x:number,y:number,z:number,X:number,Y:number,Z:number)=>threads.push(x,y,z,X,Y,Z)
  for(let i=0;i<=60;i++){
    const x=WIDTH*(i/30-1)
    line(x,0,-1.73,x,HEIGHT,-1.49)
    line(x,HEIGHT,-1.49,x,HEIGHT,0)
  }
  for(let i=0;i<=20;i++){
    const y=HEIGHT*i/20,z=-1.73+.24*i/20
    line(-WIDTH,y,z,WIDTH,y,z)
    for(const side of sides)line(side*WIDTH,y,0,side*WIDTH,y,z)
  }
  for(let i=1;i<=13;i++){
    const z=-1.49*i/13
    line(-WIDTH,HEIGHT,z,WIDTH,HEIGHT,z)
    for(const side of sides)line(side*WIDTH,HEIGHT,z,side*WIDTH,0,-1.73*i/13)
  }
  const net=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({
    color:0xc7d5ec,depthWrite:false,transparent:true,opacity:.34
  }))
  net.geometry.setAttribute('position',new T.Float32BufferAttribute(threads,3))
  field.add(frame,net)
  function setBehind(behind:boolean){
    for(const {geo,always,all} of ranges)geo.setDrawRange(0,behind?always:all)
    net.visible=!behind
    frame.material.opacity=behind?.105:1
    frame.material.depthWrite=!behind
  }
  return {frame,net,setBehind}
}
