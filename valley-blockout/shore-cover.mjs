import * as T from 'three'

// Layer 0 contains the walker and the ordinary village. Only objects crossing
// the sightline go to layer 1, where their nearest surfaces are drawn once.
const kinds=new Set(['hall','house','cottage','beacon','stall','shed','tree','blossom','oak','boat','monument','lantern',
  'machine','fixture','gate','pine','palm','snag','mast','skiff','rock','ore','furniture','landmark'])
const batches=new Set(['pine','woodland','바위','돌','단단한 돌','철광석','금광석','수정','보석','갈대'])
const samples=[[0,1.4],[0,.93],[0,1.66],[-.23,1.24],[.23,1.24],[0,.51],[-.19,.79],[.19,.79]]
// Ground obstacles should hide boots and legs. Only lift a boulder when
// it actually hides the head, as can happen at low camera angles.
const stoneBatches=new Set(['바위','돌','단단한 돌','철광석','금광석','수정','보석'])
const headSamples=samples.filter(([,h])=>h>=1.24)
const hidden=new T.Matrix4().makeTranslation(0,-200,0)

export function shoreCover(scene,models,player){
  const candidates=[],active=new Set(),ray=new T.Raycaster(),hits=[]
  function track(mesh,batch,index){
    // The village ferry is positioned through its rocking parent.
    if(mesh.parent&&mesh.parent!==scene)mesh.parent.updateWorldMatrix(true,false)
    const box=new T.Box3().setFromObject(mesh)
    const {min,max}=box
    const stone=batch?stoneBatches.has(batch.name):['rock','ore'].includes(mesh.userData.item.kind)
    candidates.push({mesh,box,batch,index,probes:stone?headSamples:samples,cx:(min.x+max.x)/2,cz:(min.z+max.z)/2,
      rx:(max.x-min.x)/2,rz:(max.z-min.z)/2})
  }
  for(const mesh of models)if(kinds.has(mesh.userData.item.kind))track(mesh)
  // Only lift the particular tree or rock in the way out of its batch.
  scene.traverse(batch=>{
    if(!batch.isInstancedMesh||!batches.has(batch.name))return
    for(let i=0;i<batch.count;i++){
      const mesh=new T.Mesh(batch.geometry,batch.material)
      mesh.matrixAutoUpdate=false
      batch.getMatrixAt(i,mesh.matrix)
      mesh.matrixWorldNeedsUpdate=true
      mesh.castShadow=mesh.receiveShadow=true
      track(mesh,batch,i)
    }
  })
  function move(entry,covered){
    const {mesh,batch,index}=entry
    if(batch){
      // Mobile uploads a compact visible prefix. Keep the original tree's
      // index stable even if other rows have left the camera frustum.
      if(batch.userData.stand)batch.userData.stand.hidden[index]=Number(covered)
      else{
        batch.setMatrixAt(index,covered?hidden:mesh.matrix)
        batch.instanceMatrix.needsUpdate=true
      }
      if(covered)scene.add(mesh)
      else scene.remove(mesh)
    }
    mesh.traverse(part=>part.layers.set(covered?1:0))
    if(covered)active.add(entry)
    else active.delete(entry)
  }
  const feet=new T.Vector3(),dir=new T.Vector3(),right=new T.Vector3(),sample=new T.Vector3()
  const previous=new T.Vector3(Infinity,0,0),lastEye=previous.clone()
  let lastPitch,lastYaw
  function blocks({mesh,box,cx,cz,rx,rz,batch,probes},eye){
    if(batch&&!batch.visible)return false
    // Test the volume of the actual standing model. At steep pitch the
    // crown of the head and the boots can share almost the same screen row.
    const x=cx-feet.x,z=cz-feet.z,c=right.x,s=-right.z
    const u=Math.abs(s),v=Math.abs(c),depth=x*s+z*c,half=rx*u+rz*v
    if(depth+half<-.4||Math.abs(x*c-z*s)>rx*v+rz*u+.55||box.max.y<feet.y+.4)return false
    if((box.max.y-feet.y)*Math.hypot(dir.x,dir.z)<(depth-half-.3)*dir.y)return false
    for(const [dx,h] of probes){
      sample.copy(feet).addScaledVector(right,dx)
      sample.y+=h
      if(eye){
        ray.ray.origin.copy(eye)
        ray.ray.direction.subVectors(sample,eye)
        ray.far=ray.ray.direction.length()-.15
        ray.ray.direction.normalize()
      }else{
        ray.far=89.85
        ray.ray.origin.copy(sample).addScaledVector(dir,90)
        ray.ray.direction.copy(dir).negate()
      }
      if(!ray.ray.intersectsBox(box))continue
      hits.length=0
      mesh.traverse(part=>{if(part.isMesh)part.raycast(ray,hits)})
      if(hits.length)return true
    }
    return false
  }
  return (pitch,yaw=0,eye=null,subject=player)=>{
    if(!subject.visible){
      for(const entry of active)move(entry,false)
      lastPitch=undefined
      return false
    }
    subject.getWorldPosition(feet)
    if(lastPitch===pitch&&lastYaw===yaw&&previous.equals(feet)&&
        (!eye||lastEye.distanceToSquared(eye)<1e-6))return active.size>0
    previous.copy(feet);lastPitch=pitch;lastYaw=yaw
    if(eye){
      lastEye.copy(eye)
      dir.subVectors(eye,feet);dir.y-=1
      dir.normalize()
      right.set(dir.z,0,-dir.x).normalize()
    }else{
      right.set(Math.cos(yaw),0,-Math.sin(yaw))
      dir.set(-right.z*Math.cos(pitch),Math.sin(pitch),right.x*Math.cos(pitch))
    }
    for(const entry of candidates){
      const covered=blocks(entry,eye)
      if(covered!==active.has(entry))move(entry,covered)
    }
    return active.size>0
  }
}
