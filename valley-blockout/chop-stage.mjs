// A second camera for the original log. It only consumes the same snapshots
// as drawChop, so dropped frames cannot change the seed, score or next side.
import * as T from 'three'
import {branchAt} from '../src/games/fishing/chopGame.ts'
import {CHOP_FLY_MS} from '../src/games/fishing/chopArt.ts'
import {sceneAvatar} from './audit/scene-avatar.mjs'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {randomStream} from './scenery.mjs'
import {makeForestTree,bracken,toadstool} from './forest-grove.mjs'
import {logSection,chopTrunk,cutY,stepY} from './timber-model.mjs'

const {sin,cos,PI}=Math
const FACE=[-1,1]
function flat(mesh){
  mesh.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.855,side:T.DoubleSide})
  mesh.receiveShadow=true
  return mesh
}

function forest(scene){
  const rng=randomStream(75431)
  const k={...workshop(),rand:rng}
  const {patch}=joinery(k)
  patch(0x87ab48,54,56,(u,v)=>{
    const x=21*(u-.5),z=-16+v*26
    const weight=T.MathUtils.smoothstep(Math.hypot(x,z),1.9,7)
    return [x,-.032+weight*(.218*cos(1.46*x+.47*z)+.167*sin(z*1.75+x*.612)+.065*rng()),z]
  },true,0,(i,j)=>.964+.05*cos(i*.7+j)+.092*rng())
  patch(0xe4b873,12,35,(u,v)=>{
    const z=-12+v*15
    return [(u-.5)*(4.982+.38*sin(z*2.728))+.209*sin(z),.003+.016*sin(u*PI),z]
  },true,0,(_,j)=>.905+.073*sin(j*1.8))
  for(let j=0;j<126;j++){
    const x=(rng()-.5)*6.1,z=2.11-rng()*6.32
    if(Math.hypot(x,z)<.783)continue
    const w=.03+.106*rng()
    k.leaf(j%3?0xc7995e:0xf2cc86,x,.012,z,w,.021,w*.659)
  }
  for(const side of FACE)for(let i=0;i<13;i++){
    const x=side*(2.12+.805*rng()),z=2.459-i*.53
    bracken(k,x,.013,z,.283+rng()*.336,i)
    if(i%3===0)toadstool(k,x*.917,.027,z,.117+rng()*.074,i%2)
    for(let j=0;j<7;j++){
      const a=j*2.4
      k.leaf(j%3?0x729b35:0xa5b734,x+.308*sin(a),.068,z+.269*cos(a),.096,.163,.088)
    }
  }
  for(let i=0;i<98;i++){
    const a=(i-49)*.067,side=i%2?1:-1
    k.leaf(i%3?0x91b24e:0xb7c658,a,.024,3.011+.153*sin(a*5)+.24*side+.31*rng(),.06+.104*rng(),.058,.19)
  }
  scene.add(flat(k.finish('숲속 벌목터')))
  for(let i=0;i<4;i++){
    const tree=flat(makeForestTree(i,'game'))
    const batch=new T.InstancedMesh(tree.geometry,tree.material,9)
    const matrix=new T.Matrix4()
    for(let j=0;j<9;j++){
      const x=(j%2?1:-1)*(2.61+rng()*3.66),z=-1.86-i*2.36-rng()*3
      const scale=1.1+rng()*1.17
      matrix.makeRotationY(6*rng()).scale(new T.Vector3(1.257,scale,1.257)).setPosition(x,-.261,z)
      batch.setMatrixAt(j,matrix)
    }
    scene.add(batch)
  }
  const hills=workshop()
  const crown=new T.IcosahedronGeometry(1,2)
  for(let i=0;i<46;i++){
    const x=5*sin(i*2.4)
    hills.piece(crown,i%2?0x457a63:0x568c6b,x,1.712+.148*i,-10-i%3,1.843,1.591,1.55)
    if(i<8)hills.round(0x645031,x,2.33,-6-(i%2)*1.38,.226,6.94,.132,9)
  }
  scene.add(flat(hills.finish('숲 능선')))
}

// Log + branch, never a mirrored character. Each detached log keeps the
// branch it had before the strike. A pool covers even 70 ms inputs.
export function logPose(seed,k){
  return branchAt(seed,k)===0?PI:0
}

// Each run of four has all four silhouettes. Its entry and exit belong
// to different pairs, so neighbouring limbs never share a model.
export function branchStyle(seed,k){
  const bits=Math.imul(seed^Math.floor(k/4),0x27d4eb2d)>>>27
  const first=bits&1,last=2+((bits>>1)&1)
  const slot=k%4
  if(slot===0)return first
  if(slot===3)return last
  return (bits&4?slot===2:slot===1)?first^1:last^1
}

export function createChopStage(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene()
  scene.background=new T.Color(0xf5dab0)
  scene.fog=new T.Fog(0xd5e6be,15.19,25.85)
  const camera=new T.OrthographicCamera(-3.36,3.36,4.32,-4.32,.1,46)
  camera.position.set(0,5.72,14.5)
  camera.lookAt(0,3.058,0)
  const sun=new T.DirectionalLight(0xffe1b8,2.35)
  sun.position.set(-4,9,5)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{top:6,bottom:-4,left:-5,right:5,near:.2,far:24})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.015
  sun.shadow.bias=-.00021
  sun.shadow.radius=2
  const rim=new T.DirectionalLight(0xffd886,1.05)
  rim.position.set(2,3,-5)
  scene.add(sun,rim,new T.HemisphereLight(0xfff5e4,0xc1a681,1.65))
  forest(scene)
  const rig=sceneAvatar('game')
  scene.add(rig.pivot)
  const [foot,trunk]=chopTrunk().map(flat)
  scene.add(foot,trunk)
  const sections=Array.from({length:4},(_,i)=>flat(logSection(i,false)))
  const detached=Array.from({length:4},(_,i)=>flat(logSection(i)))
  const logs=Array.from({length:16},()=>{
    const piece=sections[0].clone()
    scene.add(piece)
    return piece
  })
  const flash=sections[0].material.clone()
  flash.emissive.setHex(0xd42611)
  const burst=new T.InstancedMesh(new T.DodecahedronGeometry(.051,0),new T.MeshStandardMaterial({color:0xffc570}),60)
  burst.frustumCulled=false
  scene.add(burst)
  const marks=new T.Shape()
  for(let i=0;i<10;i++){
    const a=2*PI*i/10,d=i%2?.058:.137
    marks[i?'lineTo':'moveTo'](d*sin(a),d*cos(a))
  }
  marks.closePath()
  const stars=new T.InstancedMesh(new T.ExtrudeGeometry(marks,{depth:.032,bevelEnabled:false}),new T.MeshBasicMaterial({color:0xffd53a}),3)
  stars.frustumCulled=false
  scene.add(stars)
  const m=new T.Matrix4(),v=new T.Vector3(),target=new T.Vector3()
  let lastWidth=0,lastHeight=0,lastTime=-1
  function draw(d){
    if(renderer.getContext().isContextLost())throw Error('Chop WebGL context lost')
    const w=canvas.clientWidth||336,h=canvas.clientHeight||432
    if(w!==lastWidth||h!==lastHeight){
      const scale=Math.min(window.devicePixelRatio||1,1.8,900/h)
      renderer.setSize(Math.round(w*scale),Math.round(h*scale),false)
      lastWidth=w;lastHeight=h
    }else if(d.since>CHOP_FLY_MS&&!d.stunned&&lastTime>d.now-70)return
    lastTime=d.now
    const side=FACE[d.side]
    const player={pos:{x:0,y:0},moving:false,facing:d.side===0?'right':'left'}
    const swing=d.since<150?Math.max(0,d.since<60?d.since*2.963:178+(d.since-60)*1.34):null
    rig.setFrame({phase:'idle',player,held:'axe',swingMs:swing,outfit:d.outfit,faceCode:d.faceCode})
    rig.pivot.position.set(1.396*side,0,.372)
    rig.pose(side*.141)
    rig.aimTool(target.set(.535*side,.795,.15))
    rig.pivot.rotation.z=d.stunned?-.178*side:0
    let count=0,n=0
    const get=(k,models,red=false)=>{
      const piece=logs[count++],source=models[branchStyle(d.seed,k)]
      piece.visible=true
      piece.geometry=source.geometry
      piece.material=red?flash:source.material
      piece.rotation.set(0,logPose(d.seed,k),0)
      piece.scale.setScalar(1)
      return piece
    }
    trunk.position.y=d.drop*stepY
    for(let i=0;i<10;i++){
      const piece=get(d.cuts+i,sections,i===0&&d.stunned)
      piece.position.set(0,cutY+(i+d.drop)*stepY,0)
    }
    for(const f of d.flies){
      const t=(d.now-f.born)/CHOP_FLY_MS
      if(t<0||t>=1||count>=logs.length)continue
      const piece=get(f.k,detached),dir=f.side===0?1:-1
      piece.position.set(dir*4.591*t,cutY+2.866*t-3.885*t*t,.639*t)
      piece.rotation.z=-2.779*dir*t
      piece.rotation.x=t*1.49
      piece.scale.setScalar(1-.621*t*t)
      for(let i=0;i<10;i++){
        const a=i*2.4+f.k
        m.makeRotationZ(a+t*9).scale(v.set(1.719,.676,.822).multiplyScalar(1-t*t))
        m.setPosition(dir*t*(1.998+sin(a)*1.733),.631+t*(2+2.32*cos(a))-2.735*t*t,.36+.53*t*sin(i))
        burst.setMatrixAt(n++,m)
      }
    }
    burst.count=n
    if(n)burst.instanceMatrix.needsUpdate=true
    for(;count<logs.length;count++)logs[count].visible=false
    stars.visible=d.stunned
    if(d.stunned)for(let i=0;i<3;i++){
      const a=d.now/158+2*PI*i/3
      m.makeRotationZ(-a).setPosition(1.593*side+.416*sin(a),1.855+.129*cos(a),.416+.266*cos(a))
      stars.setMatrixAt(i,m)
      stars.instanceMatrix.needsUpdate=true
    }
    renderer.render(scene,camera)
  }
  function dispose(){
    rig.dispose();scene.remove(rig.pivot)
    const resources=new Set([flash,...sections.concat(detached).flatMap(m=>[m.material,m.geometry])])
    scene.traverse(m=>{
      if(m.geometry)resources.add(m.geometry)
      if(m.material)resources.add(m.material)
      if(m.isInstancedMesh)resources.add(m)
    })
    for(const item of resources)item.dispose()
    sun.shadow.dispose()
    renderer.dispose()
  }
  return {draw,dispose}
}
