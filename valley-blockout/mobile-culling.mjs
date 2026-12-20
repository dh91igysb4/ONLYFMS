import * as T from 'three'

// Each stand is a static, world-space batch. Wind and head clearance are
// applied in the vertex shader. Only the distant tree batches explicitly
// opt in to reordering colours. Never reorder particles or interactive props.
export function prepareStands(scene,distant=false){
  const stands=[]
  for(const mesh of scene.children){
    if(!mesh.isInstancedMesh||mesh.count<3||mesh.material.transparent||!mesh.matrix.equals(identity))continue
    if(!distant&&(!mesh.geometry.attributes.paint||mesh.instanceColor))continue
    const n=mesh.count
    if(!mesh.boundingSphere)mesh.computeBoundingSphere()
    const stand={original:mesh.instanceMatrix.array.slice(0,n*16),
      hidden:new Uint8Array(n),order:Uint32Array.from({length:n},(_,i)=>i)}
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    if(mesh.instanceColor){
      stand.colors=mesh.instanceColor.array.slice()
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    mesh.userData.stand=stand
    stands.push(mesh)
  }
  if(!stands.length)return
  const view=new T.Frustum(),matrix=new T.Matrix4(),instance=new T.Matrix4()
  const sphere=new T.Sphere(),ray=new T.Vector3(),shadowOrigin=new T.Vector3()
  const orientation=new T.Quaternion(),projection=new T.Matrix4()
  let partial=false
  scene.userData.shadowBudget=(camera,refresh,walking)=>{
    // The world shadow cache normally survives rotations. A moving walker
    // refreshes it every step. During those refreshes retain a conservative
    // sweep of every plant along the actual sun direction down to the seabed.
    // Before a turn, a zoom or leaving this envelope, restore the full map
    // once, so a stationary orbit doesn't need to redraw shadows every frame.
    const rotated=!orientation.equals(camera.quaternion)||!projection.equals(camera.projectionMatrix)
    const restore=partial&&(!walking||rotated||camera.position.distanceToSquared(shadowOrigin)>.25)
    const redraw=refresh||restore
    if(redraw){
      const sun=scene.children.find(m=>m.isDirectionalLight&&m.castShadow)
      partial=!!(walking&&!rotated&&sun&&sun.position.y>sun.target.position.y)
      if(partial){
        ray.subVectors(sun.target.position,sun.position)
        ray.divideScalar(-ray.y)
        shadowOrigin.copy(camera.position)
      }
    }
    orientation.copy(camera.quaternion)
    projection.copy(camera.projectionMatrix)
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const clearance=scene.userData.treeClearance?.value||0
    for(const mesh of stands){
      const {original,hidden,order,colors}=mesh.userData.stand
      const shadow=redraw&&mesh.castShadow,full=shadow&&!partial
      const bound=mesh.geometry
      if(!bound.boundingSphere)bound.computeBoundingSphere()
      const out=mesh.instanceMatrix.array
      let count=0,changed=false
      for(let i=0;i<hidden.length;i++){
        if(hidden[i])continue
        if(!full){
          instance.fromArray(original,16*i)
          sphere.copy(bound.boundingSphere).applyMatrix4(instance)
          sphere.radius+=.28+(mesh.name==='pine'?clearance:0)
          if(shadow){
            // The swept sphere also covers half a tile of follow-camera drift.
            sphere.radius+=.7
            const drop=Math.max(0,sphere.center.y+sphere.radius+4)
            if(!intersectsSweep(view,sphere,ray,drop))continue
          }else if(!view.intersectsSphere(sphere))continue
        }
        if(order[count]!==i){
          order[count]=i
          for(let j=0;j<16;j++)out[16*count+j]=original[16*i+j]
          if(colors)mesh.instanceColor.setXYZ(count,colors[3*i],colors[3*i+1],colors[3*i+2])
          changed=true
        }
        count++
      }
      mesh.count=count
      if(changed)mesh.instanceMatrix.needsUpdate=true
      if(changed&&colors)mesh.instanceColor.needsUpdate=true
    }
    return restore
  }
}

const identity=new T.Matrix4()
function intersectsSweep(view,sphere,ray,drop){
  for(const plane of view.planes){
    const offset=plane.distanceToPoint(sphere.center)+sphere.radius
    if(offset<0&&offset+plane.normal.dot(ray)*drop<0)return false
  }
  return true
}
