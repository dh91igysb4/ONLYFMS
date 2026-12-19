import {mkdirSync} from 'node:fs'
import * as T from 'three'
import {portable,save,pack,triangles} from './model-export.mjs'
import {buildings,makeBuilding} from './buildings.mjs'
import {village,floorAt,surface} from './layout.mjs'
import {makeHall} from './hall.mjs'
import {makeAngler} from './shore-walker.mjs'
import {headlandReefs} from './strata.mjs'
import {villageVerge} from './flora-verge.mjs'
import {scenery,makeProp,propVariant,propLibrary,placeProp,propId} from './scenery.mjs'
import {makeCoast,makeBanks,dressing} from './coast.mjs'

const world=village(),prop=propLibrary(),lots=world.items
const standard=new T.MeshStandardMaterial({vertexColors:true,roughness:.93})
mkdirSync('models',{recursive:true})
async function single(id,source,w,d,folder='models'){
  const model=source.clone()
  model.geometry=source.geometry.clone()
  model.material=standard
  model.userData={lotWidth:w,lotDepth:d,unit:'tile',front:'+Z'}
  model.geometry.translate(-w/2,0,-d/2)
  portable(model.geometry)
  return save(model,folder+'/'+id+'.glb')
}
const houses=[],outdoor=[],originals=[]
const folder='proof/master'
mkdirSync(folder,{recursive:true})
const master=(id,model,w,d)=>single(id,model,w,d,folder)
for(const quality of ['game','master']){
  const {pivot,dispose}=makeAngler(false,quality)
  pivot.traverse(m=>{if(m.isMesh){portable(m.geometry);m.material=standard}})
  const path=await save(pivot,(quality==='master'?folder:'models')+'/angler.glb')
  if(quality==='master')originals.push(path)
  dispose()
}
houses.push(await single('hall',makeHall(),14,5))
originals.push(await master('hall',makeHall('master'),14,5))
for(const [id,name] of buildings){
  const {w,d}=lots.find(a=>a.name===name)
  houses.push(await single(id,makeBuilding(name),w,d))
  originals.push(await master(id,makeBuilding(name,"master"),w,d))
}
pack('village-buildings.zip',houses)
for(const [id,,w,d] of scenery){
  outdoor.push(await single(id,prop(id),w,d))
  if(['oak','pine','broadleaf','blossom','flowers','jetty','ferry','rocks'].includes(id))
    originals.push(await master(id,makeProp(id),w,d))
}
pack('proof/village-master.zip',originals)

// Plain shared glTF meshes, including every plant. No instancing extension
// needed to open the village in a different editor.
const town=new T.Group()
town.name='펨타듀 밸리'
const ground=new T.Group()
ground.name='해안과 언덕'
ground.add(makeCoast(world),makeBanks(world))
const plants=dressing(world,prop)
villageVerge(plants,world,{value:0})
for(const [x,z,r] of headlandReefs){
  if(surface(world,Math.floor(Math.min(47,x)),Math.floor(z))>0)continue
  const rock=prop('rocks',Math.floor(x)%4).clone()
  rock.rotation.y=x*2.19
  rock.scale.set(r,r*.939,r)
  rock.position.set(x,-.092,z).sub(new T.Vector3(.5,0,.5).multiplyScalar(r).applyQuaternion(rock.quaternion))
  ground.add(rock)
}
for(const m of [...plants.children]){
  if(!m.isInstancedMesh){ground.add(m);continue}
  for(let i=0;i<m.count;i++){
    const item=new T.Mesh(m.geometry,m.material)
    item.name=m.name
    m.getMatrixAt(i,item.matrix)
    item.matrix.decompose(item.position,item.quaternion,item.scale)
    ground.add(item)
  }
}
town.add(ground)
lots.forEach((a,id)=>{
  const key=propId(a)
  let model
  if(key){
    model=prop(key,propVariant(a,id)).clone()
    placeProp(model,a,id,a.kind==='pier'?0:floorAt(world,a))
  }else{
    model=a.kind==='hall'?makeHall():makeBuilding(a.name)
    model.position.set(a.x,floorAt(world,a),a.z)
  }
  model.name=a.name
  town.add(model)
})
town.traverse(mesh=>{
  if(!mesh.isMesh)return
  portable(mesh.geometry)
  mesh.material=standard
})
outdoor.push(await save(ground,'models/coast.glb'))
pack('village-scenery.zip',outdoor)
await save(town,'village-AC.glb')
console.log('Complete village',triangles(town),'triangles')
