// Build a portable animated GLB from a temporary character rig. Node runs
// additional round-trip checks, while the editor can download bytes directly.
import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {fabric} from './angler-finish.mjs'

function check(condition,message){
  if(!condition)throw new Error(message)
}

const finishes={
  [fabric.matte]:['Matte',.78], [fabric.shell]:['Rain shell',.475],
  [fabric.knit]:['Knit',.936], [fabric.boot]:['Boots',.59],
  [fabric.denim]:['Denim',.936], [fabric.metal]:['Metal',.32,.47]
}
const travel=[['Walk',1,24],['Run',.6,24]]
export const sets={
  base:{prefix:'angler',motions:travel},
  outfit:{prefix:'outfit',motions:[...travel,['Cast',1.5,36]]}
}

function portablePart(node,materials){
  const g=node.geometry.clone()
  const {position,normal,color,fabric:cloth}=g.attributes
  check(position&&normal&&color&&cloth,node.name+' needs position, normal, color and fabric')
  const parts=new Map(),count=g.index?.count??position.count
  for(let i=0;i<count;i+=3){
    const a=g.index?.getX(i)??i,b=g.index?.getX(i+1)??i+1,c=g.index?.getX(i+2)??i+2
    const key=cloth.getX(a)
    check(key===cloth.getX(b)&&key===cloth.getX(c)&&finishes[key],node.name+' has inconsistent fabric')
    if(!parts.has(key))parts.set(key,[])
    parts.get(key).push(a,b,c)
  }
  const norm=new T.Vector3()
  for(let i=0;i<position.count;i++){
    norm.fromBufferAttribute(normal,i)
    if(norm.lengthSq()<1e-12)norm.set(0,1,0)
    norm.normalize()
    normal.setXYZ(i,norm.x,norm.y,norm.z)
  }
  for(const name of Object.keys(g.attributes))if(!['position','normal','color'].includes(name))g.deleteAttribute(name)
  for(const attr of Object.values(g.attributes))check(attr.array.every(Number.isFinite),node.name+' invalid vertex')
  g.clearGroups()
  const indices=[],surfaces=[]
  for(const [type,bucket] of parts){
    const side=node.material.side,key=type+'-'+side
    if(!materials.has(key)){
      const [name,roughness,metalness=0]=finishes[type]
      materials.set(key,new T.MeshStandardMaterial({name,roughness,metalness,vertexColors:true,side}))
    }
    g.addGroup(indices.length,bucket.length,surfaces.length)
    surfaces.push(materials.get(key))
    for(const i of bucket)indices.push(i)
  }
  g.setIndex(indices)
  node.geometry=g
  node.material=surfaces.length===1?surfaces[0]:surfaces
  return count/3
}

export function poseAt(rig,name,f){
  const stride=name==='Cast'?0:1.64*(1+f)
  rig.pose(0,Math.sin(Math.PI*stride/.82),stride,{mode:name.toLowerCase(),t:f})
}
function sample(rig,nodes,rest,name,duration,frames){
  const times=[],samples=nodes.map(()=>({position:[],quaternion:[],scale:[]}))
  for(let i=0;i<=frames;i++){
    times.push(duration*i/frames)
    // Match the two endpoints bit for bit, including the grounded boot.
    poseAt(rig,name,i===frames?0:i/frames)
    for(const [j,m] of nodes.entries()){
      const row=samples[j]
      for(const prop of Object.keys(row))row[prop].push(...m[prop].toArray())
    }
  }
  const tracks=[]
  for(const [j,row] of samples.entries()){
    for(const [prop,data] of Object.entries(row)){
      const width=prop==='quaternion'?4:3
      const neutral=rest[j][prop].toArray()
      if(data.every((v,i)=>Math.abs(v-neutral[i%width])<1e-8))continue
      const Track=width===4?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack
      tracks.push(new Track(rest[j].uuid+'.'+prop,times,data))
    }
  }
  check(tracks.length,name+' needs moving joints')
  return new T.AnimationClip(name,duration,tracks)
}

export async function exportPortrait(rig,style,{id='custom',verify}={}){
  const rod=rig.pivot.getObjectByName('대나무 낚싯대')
  style??=rod?.visible?'outfit':'base'
  if(!Object.hasOwn(sets,style))throw new RangeError('unknown outfit '+style)
  const {prefix,motions}=sets[style]
  rig.pose(0)
  const sourceNodes=[],exportNodes=[],materials=new Map()
  let triangles=0
  // Exclude hidden accessories from both the model and the animation tracks.
  function copyPart(source){
    const n=source.clone(false)
    const joint=exportNodes.length
    sourceNodes.push(source)
    exportNodes.push(n)
    // Duplicate left/right part names would bind both tracks to the same arm.
    n.name=prefix+'_'+id+'_'+String(joint).padStart(2,'0')+'_'+T.PropertyBinding.sanitizeNodeName(n.name)
    if(n.isMesh)triangles+=portablePart(n,materials)
    for(const child of source.children)if(child.visible)n.add(copyPart(child))
    return n
  }
  const root=copyPart(rig.pivot)
  root.userData={variant:id,style,unit:'tile',front:'+Z'}
  const scene=new T.Scene()
  scene.name=prefix+'_'+id
  scene.add(root)
  const exporter=new GLTFExporter().register(()=>({
    writeMesh(mesh,definition){definition.name=mesh.name+'_surface'}
  }))
  try{
    check(sourceNodes.includes(rod)===(style==='outfit'),id+' '+style+' rod mismatch')
    const animations=motions.map(args=>sample(rig,sourceNodes,exportNodes,...args))
    const bytes=await exporter.parseAsync(scene,{binary:true,animations})
    if(verify)await verify(bytes,rig,sourceNodes,exportNodes,triangles,motions)
    return new Uint8Array(bytes)
  }finally{
    rig.pose(0)
    root.traverse(n=>n.geometry?.dispose())
    materials.forEach(m=>m.dispose())
  }
}
