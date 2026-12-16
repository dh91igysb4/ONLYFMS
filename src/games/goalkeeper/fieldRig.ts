import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import url from './athlete.glb?url'
import type {Body} from './anatomy'
import type {Vec} from './constants'


const rotation=(obj:T.Object3D)=>obj.getWorldQuaternion(new T.Quaternion())
const position=(obj:T.Object3D)=>obj.getWorldPosition(new T.Vector3())

export async function loadFieldRig(){
  const {scene}=await new GLTFLoader().loadAsync(url)
  if(!scene.getObjectByName('pelvis'))return
  return fieldRig(scene,true)
}

// Keep the solver in the match coordinate system before the stadium mirrors X.
export function fieldRig(scene:T.Group,mirror=false){
  const root=new T.Group()
  root.add(scene)

  const bones=new Map<string,T.Bone>()
  const bind=new Map<string,{p:T.Vector3,q:T.Quaternion}>()
  const meshes:T.SkinnedMesh[]=[]
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
    if(o instanceof T.Bone){
      bones.set(o.name,o)
      bind.set(o.name,{p:position(o),q:rotation(o)})
    }else if(o instanceof T.SkinnedMesh){
      meshes.push(o)
      o.frustumCulled=false;o.castShadow=o.receiveShadow=true
    }
  })
  if(mirror)root.scale.x=-1
  const joint=(name:string)=>bones.get(name)!
  const rest=(name:string)=>bind.get(name)!
  // Match build.py's glove axes. Bone Y by itself points through the
  // knuckles, not through the tip of the middle finger.
  const hands=['_r','_l'].map((suffix,i)=>{
    const wrist=rest('hand'+suffix).p,distal=rest('middle_03'+suffix)
    const fingers=new T.Vector3(0,.032,0).applyQuaternion(distal.q).add(distal.p).sub(wrist).normalize()
    const palm=rest('thumb_02'+suffix).p.clone().sub(wrist).cross(fingers).normalize().multiplyScalar(i?-1:1)
    const width=fingers.clone().cross(palm)
    const inv=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(width,fingers,palm)).invert()
    return {wrist,fingers,palm,inv}
  })
  // All glove panels share a cylindrical bend at the knuckles. Generate the
  // two independent morphs once in mesh space, including the normal change.
  const panels:T.SkinnedMesh[]=[]
  for(const mesh of meshes){
    if(!mesh.parent?.name.startsWith('Gloves_LOD'))continue
    const geo=mesh.geometry,attr=geo.attributes
    const back=mesh.matrixWorld.clone().invert()
    const positions=hands.map(()=>new T.BufferAttribute(new Float32Array(attr.position.count*3),3))
    const normals=hands.map(()=>new T.BufferAttribute(new Float32Array(attr.position.count*3),3))
    let changed=false
    for(let j=0;j<attr.position.count;j++){
      const name=mesh.skeleton.bones[attr.skinIndex.getX(j)].name
      if(name!=='hand_l'&&name!=='hand_r')continue
      const index=name==='hand_l'?1:0
      const {wrist,fingers,palm}=hands[index]
      const p=new T.Vector3().fromBufferAttribute(attr.position,j).applyMatrix4(mesh.matrixWorld).sub(wrist)
      const y=p.dot(fingers)-.104,z=p.dot(palm)
      if(y<=0)continue
      const radius=.102,theta=y/radius,c=Math.cos(theta),s=Math.sin(theta)
      const from=fingers.clone().transformDirection(back),to=palm.clone().transformDirection(back)
      const n=new T.Vector3().fromBufferAttribute(attr.normal,j)
      const dn=n.clone().applyAxisAngle(from.clone().cross(to),theta).sub(n)
      const dp=from.multiplyScalar((radius-z)*s-y).addScaledVector(to,(radius-z)*(1-c))
      positions[index].setXYZ(j,dp.x,dp.y,dp.z)
      normals[index].setXYZ(j,dn.x,dn.y,dn.z)
      changed=true
    }
    if(!changed)continue
    geo.morphTargetsRelative=true
    geo.morphAttributes.position=positions
    geo.morphAttributes.normal=normals
    mesh.updateMorphTargets()
    panels.push(mesh)
  }
  const transforms=new Map<string,{p:T.Vector3,q:T.Quaternion}>()
  // A rigid delta from the bind pose for each bone, in solver coordinates.
  function set(name:string,p:T.Vector3,delta:T.Quaternion){
    const bone=joint(name),parent=transforms.get(bone.parent!.name)!
    const q=delta.clone().multiply(rest(name).q)
    transforms.set(name,{p,q})
    const inv=parent.q.clone().invert()
    bone.position.copy(p).sub(parent.p).applyQuaternion(inv)
    bone.quaternion.copy(inv).multiply(q)
  }
  function draw(body:Body,target?:Vec){
    const convert=(p:Vec)=>new T.Vector3(mirror?-p.x:p.x,p.y,p.z)
    const up=convert(body.chest).sub(convert(body.hip)).normalize()
    const right=convert(body.across).normalize().multiplyScalar(mirror?-1:1)
    const forward=right.clone().cross(up).normalize()
    const frame=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,forward))
    const hip=convert(body.hip)
    const bank=T.MathUtils.smoothstep(Math.abs(right.y),.68,.98)
    const landing=bank*(1-T.MathUtils.smoothstep(hip.y,.255,.40))
    // Let the outside of the thigh settle into the surface, keeping the
    // neck and upper shoulder clear while the elbow flexes.
    function local(name:string){
      const offset=rest(name).p.clone().sub(rest('pelvis').p)
      const sink=.035*landing*(1-T.MathUtils.smoothstep(offset.y,0,.38))
      const point=offset.applyQuaternion(frame).add(hip)
      point.y-=sink
      return point
    }
    const parent=joint('pelvis').parent!
    transforms.set(parent.name,{p:rest(parent.name).p,q:rest(parent.name).q})
    for(const name of ['pelvis','spine_01','spine_02','spine_03','neck_01'])set(name,local(name),frame)
    const gaze=target?convert(target).sub(local('head')).normalize():forward
    const turn=new T.Quaternion().setFromUnitVectors(forward,gaze)
    const look=new T.Quaternion().slerp(turn,Math.min(.74,.76/Math.max(.001,turn.angleTo(new T.Quaternion()))))
    set('head',local('head'),look.multiply(frame))
    function aim(name:string,end:string,a:T.Vector3,b:T.Vector3){
      const from=rest(end).p.clone().sub(rest(name).p).normalize().applyQuaternion(frame)
      const delta=new T.Quaternion().setFromUnitVectors(from,b.clone().sub(a).normalize()).multiply(frame)
      set(name,a,delta)
      return delta
    }
    for(const [i,suffix] of ['_r','_l'].entries()){
      const index=mirror?1-i:i
      const a=body.arms[index],l=body.legs[index]
      const elbow=convert(a.mid),end=convert(a.end),knee=convert(l.mid),ankle=convert(l.end)
      const shoulder=local('upperarm'+suffix)
      const raise=T.MathUtils.smoothstep(end.clone().sub(shoulder).dot(up),.04,.57)
      shoulder.addScaledVector(up,.046*raise).addScaledVector(right,(i===0?1:-1)*.026*raise)
      aim('clavicle'+suffix,'upperarm'+suffix,local('clavicle'+suffix),shoulder)
      const glove=body.gloves?.[index]
      const fingers=glove?convert(glove.fingers):end.clone().sub(elbow).normalize()
      const wrist=end.clone().addScaledVector(fingers,-.069)
      aim('upperarm'+suffix,'lowerarm'+suffix,shoulder,elbow)
      const lower=aim('lowerarm'+suffix,'hand'+suffix,elbow,wrist)
      if(glove){
        const palm=convert(glove.palm)
        const basis=new T.Matrix4().makeBasis(fingers.clone().cross(palm),fingers,palm)
        const hand=new T.Quaternion().setFromRotationMatrix(basis).multiply(hands[i].inv)
        set('hand'+suffix,wrist,hand)
      }else set('hand'+suffix,wrist,lower)
      for(const panel of panels)panel.morphTargetInfluences![i]=glove?.grip??0
      aim('thigh'+suffix,'calf'+suffix,local('thigh'+suffix),knee)
      const shin=aim('calf'+suffix,'foot'+suffix,knee,ankle)
      const lift=T.MathUtils.smoothstep(ankle.y,.115,.38)
      const roll=bank*(1-T.MathUtils.smoothstep(hip.y,.33,.67))
      const foot=new T.Quaternion().slerp(frame,roll).slerp(shin,lift)
      foot.multiply(new T.Quaternion().setFromEuler(new T.Euler(.32*lift,(i?1:-1)*.11,0)))
      set('foot'+suffix,ankle,foot)
    }
  }
  function dispose(){
    const skeletons=new Set<T.Skeleton>(),materials=new Set<T.Material>()
    for(const m of meshes){
      m.geometry.dispose();skeletons.add(m.skeleton)
      for(const mat of Array.isArray(m.material)?m.material:[m.material])materials.add(mat)
    }
    for(const m of materials)m.dispose()
    for(const s of skeletons)s.dispose()
  }
  return {mesh:root,draw,dispose}
}
