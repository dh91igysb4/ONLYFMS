import {makeForestTree} from './forest-grove.mjs'
import * as T from 'three'
import {makeProp,propId} from './scenery.mjs'
import {makeHall} from './hall.mjs'
import {makeBuilding} from './buildings.mjs'
import {mobileProfile} from './render-budget.mjs'
import {prepareStands} from './mobile-culling.mjs'

// The sculpt/export path retains float geometry. In play only normals, linear
// vertex colours and bevel coordinates are packed. Position stays full precision
// for pointer hits, terrain seams, the depth pass and moving shadow casters.
function pack(geometry,foliage){
  const attr=geometry.attributes
  if(!attr.boxEdges||attr.boxEdges.isFloat16BufferAttribute)return
  if(foliage)geometry.deleteAttribute('boxEdges')
  else{
    const edges=attr.boxEdges.array,packed=new Uint16Array(edges.length)
    for(let i=0;i<edges.length;i++)packed[i]=T.DataUtils.toHalfFloat(edges[i])
    geometry.setAttribute('boxEdges',new T.Float16BufferAttribute(packed,4))
  }
  packNormal(geometry)
  const source=attr.color.array,col=new Uint16Array(source.length)
  for(let i=0;i<col.length;i++)col[i]=Math.round(Math.min(1,source[i])*65535)
  geometry.setAttribute('color',new T.BufferAttribute(col,3,true))
}

// Normalisation in the lighting shader keeps the angular error below half
// a degree. Keep linear RGB at 16 bits to preserve the dark timber tones.
function packNormal(geometry){
  const source=geometry.attributes.normal.array
  const out=mobileProfile?new Int8Array(source.length):new Int16Array(source.length)
  const hi=mobileProfile?127:32767
  for(let i=0;i<out.length;i++)out[i]=Math.round(Math.max(-1,Math.min(1,source[i]))*hi)
  geometry.setAttribute('normal',new T.BufferAttribute(out,3,true))
}

// A single instance buffer spanning the entire island survives every camera
// cull. Partition large stands before the visibility system numbers the trees.
function groupStands(source){
  const groups=new Map(),m=new T.Matrix4()
  const span=source.geometry.userData.groveVariant!=null?13:source.geometry.userData.horizon?25:source.name==='flowers'?10:15
  for(let i=0;i<source.count;i++){
    source.getMatrixAt(i,m)
    const x=m.elements[12],z=m.elements[14]
    const side=source.userData.margin?((x<0?1:x>=48?2:0)|(z<0?4:z>=source.userData.margin?8:0)):0
    const key=side+':'+Math.floor(x/span)+','+Math.floor(z/span)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(i)
  }
  if(groups.size<2){
    if(groups.size)source.userData.border=parseInt(groups.keys().next().value,10)
    return
  }
  const parent=source.parent
  for(const [key,indices] of groups){
    const cell=new T.InstancedMesh(source.geometry,source.material,indices.length)
    cell.name=source.name
    cell.userData.border=parseInt(key,10)
    cell.castShadow=source.castShadow;cell.receiveShadow=source.receiveShadow
    indices.forEach((index,i)=>{source.getMatrixAt(index,m);cell.setMatrixAt(i,m)})
    cell.computeBoundingSphere()
    parent.add(cell)
  }
  parent.remove(source);source.dispose()
}
// Only run after the map warp. These weights are bounded in the forest
// and need no full-precision copy once the shoreline and trail are baked.
export function packForestFloor(geometry){
  for(const k of ['cover','mask','ink','normal']){
    if(k==='normal'){packNormal(geometry);continue}
    // Sand is encoded as negative alpha. Preserve its sign in the packed field.
    const a=geometry.attributes[k],signed=k==='ink',hi=signed?32767:255
    const data=signed?new Int16Array(a.array.length):new Uint8Array(a.array.length)
    for(let i=0;i<data.length;i++)data[i]=Math.round(hi*Math.max(signed?-1:0,Math.min(1,a.array[i])))
    geometry.setAttribute(k,new T.BufferAttribute(data,a.itemSize,true))
  }
}
export function prepareDetail(scene,models,village=false){
  const patches=[],jobs=[],levels=new Map()
  scene.traverse(m=>{
    if(!m.isMesh)return
    if(mobileProfile&&m.geometry.attributes.coast){
      // Shore masks can be negative and exceed 1 where surf meets sand.
      const values=m.geometry.attributes.coast.array
      const half=new T.Float16BufferAttribute(values.length,4)
      for(let i=0;i<values.length;i++)half.array[i]=T.DataUtils.toHalfFloat(values[i])
      m.geometry.setAttribute('coast',half)
      packNormal(m.geometry)
    }
    pack(m.geometry,!!m.material.defines?.SOFT_FOLIAGE)
    if(m.isInstancedMesh&&!m.instanceColor&&(m.userData.margin||m.count>=38||m.geometry.userData.groveVariant!=null)&&['flowers','pine','woodland','grass','fern'].includes(m.name))
      patches.push(m)
  })
  patches.forEach(groupStands)
  if(mobileProfile)prepareStands(scene)
  const grove=scene.children.some(m=>m.geometry?.userData.groveVariant!=null)
  if(!village&&!grove&&!scene.userData.sources)return
  const slots=new Set(['blossom','oak','broadleaf','pine'])
  function detail(mesh,make,x,z,size,bias){
    const near=mesh.geometry
    if(!levels.has(near))levels.set(near,{make,far:null})
    jobs.push({mesh,near,level:levels.get(near),x,z,size,bias,distant:false})
  }
  if(village)for(const mesh of models){
    const a=mesh.userData.item,key=propId(a)
    if(key&&!slots.has(key))continue
    const seed=15019+(a.kind==='tree'?mesh.userData.id%4:0)*2347
    detail(mesh,()=>key?makeProp(key,seed,'far'):a.kind==='hall'?makeHall('far',a.liveHall):makeBuilding(a.name,'far'),
      a.x+a.w/2,a.z+a.d/2,Math.hypot(a.w,a.d)/2,key?1:.8)
  }
  scene.traverse(m=>{
    const farMine=m.userData.farMine||m.geometry?.userData.farMine
    if(farMine){
      const {center,radius}=new T.Box3().setFromObject(m).getBoundingSphere(new T.Sphere())
      detail(m,farMine,center.x,center.z,radius,1.31)
      return
    }
    if(!m.isInstancedMesh)return
    const variant=m.geometry.userData.groveVariant
    if(variant!=null){
      if(!m.boundingSphere)m.computeBoundingSphere()
      const {center,radius}=m.boundingSphere
      detail(m,()=>makeForestTree(variant,'far'),center.x,center.z,radius,.92)
      return
    }
    if(!village||m.name!=='flowers')return
    m.computeBoundingSphere()
    const {center,radius}=m.boundingSphere
    detail(m,()=>makeProp('flowers',15019,'far'),center.x,center.z,radius,.92)
  })
  // At walking distance, retain fine silhouettes around the player. In the
  // aerial view, a pixel threshold also works for an orthographic projection.
  scene.userData.chooseDetail=(pivot,pxPerTile,walking)=>{
    let changed=false
    for(const job of jobs){
      const range=walking?Math.max(0,Math.hypot(pivot.x-job.x,pivot.z-job.z)-job.size):0
      const scale=Math.min(pxPerTile,280/Math.max(1,range))
      const far=scale<(job.distant?34:29)*job.bias
      if(far===job.distant)continue
      const {mesh,near,level}=job
      if(!level.far){
        const proxy=level.make()
        level.far=proxy.geometry
        pack(level.far,!!mesh.material.defines?.SOFT_FOLIAGE)
        proxy.material.dispose()
      }
      mesh.geometry=far?level.far:near
      job.distant=far;changed=true
    }
    return changed
  }
  scene.userData.detailResources=levels
}
