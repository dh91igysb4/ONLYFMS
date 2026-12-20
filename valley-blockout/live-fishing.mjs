import * as T from 'three'
import {catchAura} from './catch-aura.mjs'
import {catchModel} from './catch-model.mjs'
import {ICE_WATER_Y} from './ice-fishing.mjs'
import {TILE} from '../src/games/fishing/map.ts'
import {ease,releaseMs,flightMs} from './fishing-motion.mjs'

const {sin,cos,PI,max,min}=Math
const V=(x,y,z)=>new T.Vector3(x,y,z)
const up=V(0,1,0)
// Sample in map space before the regional shear. Only the rendering point
// can move, within its original water tile. Never edit a cast or a hole.
export function castPosition(s,ground,sample,angle){
  const bob=s.bobber??s.landing
  if(!bob)return null
  const x=bob.x/TILE,z=bob.y/TILE,tx=Math.floor(x),tz=Math.floor(z)
  const ice=s.map.id==='summit'&&s.dyn?.holes?.has(tx+','+tz)
  const sway=s.phase==='fighting'?((s.bar?.fishPos??.5)-.5)*.52+.071*sin(.017*s.phaseMs||0):0
  if(ice){
    const p=ground(tx+.5,tz+.5)
    p.y+=ICE_WATER_Y
    p.x+=cos(angle)*sway*.42;p.z-=sin(angle)*sway*.42
    return p
  }
  const u=T.MathUtils.clamp(x+sway*cos(angle),tx+.125,tx+.875)
  const v=T.MathUtils.clamp(z-sway*sin(angle),tz+.125,tz+.875)
  if(!sample)return ground(u,v)
  let a=u,b=v
  if(sample(u,v,true)<.72){
    let best=Infinity
    for(const i of [.5,.25,.75,.125,.875])for(const j of [.5,.25,.75,.125,.875]){
      const wet=sample(tx+i,tz+j,true)??0
      const cost=(tx+i-u)**2+(tz+j-v)**2+max(0,.78-wet)*5
      if(cost<best){best=cost;a=tx+i;b=tz+j}
    }
  }
  const p=ground(a,b)
  p.y=sample(a,b)??p.y
  return p
}
function mesh(parent,g,color,lit=false){
  const m=lit?new T.MeshStandardMaterial({color,roughness:.35}):new T.MeshBasicMaterial({color})
  const o=new T.Mesh(g,m)
  parent.add(o)
  return o
}
function release(root){
  root.removeFromParent()
  root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
}

// Two crossed ribbons keep the line visible from above and from the shore.
// One reusable vertex buffer follows the last guide even during recoil.
function filament(root){
  const n=26,g=new T.BufferGeometry()
  const attr=new T.BufferAttribute(new Float32Array((n+1)*12),3)
  const indices=[]
  for(let j=0;j<n;j++)for(const k of [4*j,4*j+2])indices.push(k,k+4,k+1,k+4,k+5,k+1)
  g.setAttribute('position',attr.setUsage(T.DynamicDrawUsage));g.setIndex(indices)
  const line=mesh(root,g,0xfff5d3)
  line.material.side=T.DoubleSide
  line.frustumCulled=false
  line.name='낚싯줄'
  const dir=V(),across=V(),axis=V(),p=V()
  return (from,to,sag,radius)=>{
    dir.subVectors(to,from).normalize()
    across.crossVectors(dir,up)
    if(across.lengthSq()<.001)across.set(1,0,0)
    across.normalize().multiplyScalar(radius)
    axis.crossVectors(across,dir)
    for(let j=0;j<=n;j++){
      const u=j/n
      p.lerpVectors(from,to,u)
      p.y-=4*sag*u*(1-u)
      for(let i=0;i<4;i++){
        const a=i<2?across:axis,s=i%2?1:-1
        attr.setXYZ(4*j+i,p.x+s*a.x,p.y+s*a.y,p.z+s*a.z)
      }
    }
    attr.needsUpdate=true
  }
}

function floatMesh(){
  const bob=new T.Group()
  bob.name='바다찌'
  const segments=[
    [0x162d35,[[-.155,.013],[-.095,.023],[-.04,.053],[0,.069],[.017,.072]]],
    [0xffefbc,[[.017,.072],[.057,.069],[.073,.061]]],
    [0xf1431e,[[.073,.061],[.11,.046],[.13,.018],[.19,.016],[.195,0]]],
  ]
  for(const [color,profile] of segments)
    mesh(bob,new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),18),color,true)
  return bob
}
function wake(root){
  const rings=[0,1,2].map(()=>{
    const r=mesh(root,new T.RingGeometry(.959,1,48),0xd8fff9)
    r.rotation.x=-PI/2
    Object.assign(r.material,{transparent:true,depthWrite:false,side:T.DoubleSide})
    return r
  })
  const spray=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshBasicMaterial({color:0xd5fbff}),14)
  const pose=new T.Object3D()
  spray.frustumCulled=false
  root.add(spray)
  return (p,seconds,force,repeat,ice)=>{
    for(const [i,ring] of rings.entries()){
      const v=(seconds*(repeat?1.64:.82)+3-i*.32)%1
      ring.visible=seconds>=0&&(repeat||seconds>=i*.29&&seconds<1.18+i*.29)
      ring.scale.setScalar((.12+.62*v)*(.73+force*.51)*(ice?.28:1))
      ring.material.opacity=(1-v)*.87
      ring.position.copy(p);ring.position.y+=.026
    }
    let count=0
    for(let i=0;i<14;i++){
      let t=(seconds-i*.006)*1.94
      if(repeat)t=(t+i*.53)%1
      if(t<0||t>1||force<=0)continue
      const a=i*2.4,d=t*(.28+.26*sin(i*17))*force*(ice?.4:1),r=(.018+.015*sin(i*3.8)**2)*(1-.53*t)
      pose.position.copy(p).add(V(d*cos(a),.02+force*(1.08+.61*sin(i*28))*t*(1-t),d*sin(a)))
      pose.rotation.set(-.63*sin(a),0,.63*cos(a))
      pose.scale.set(r,2.24*r,r);pose.updateMatrix()
      spray.setMatrixAt(count++,pose.matrix)
    }
    spray.count=count
    spray.instanceMatrix.needsUpdate=true
  }
}

function cues(root){
  const mark=new T.Group(),drop=new T.Group()
  root.add(mark,drop)
  for(const back of [true,false]){
    const color=back?0x4d271d:0xffcf39,d=back?.025:0
    const shaft=mesh(mark,new T.CylinderGeometry(.085+d,.043+d,.31+d,12),color)
    const dot=mesh(mark,new T.SphereGeometry(.065+d,12,8),color)
    shaft.position.set(0,.107,back?-.075:0)
    dot.position.set(0,-.157,back?-.075:0)
  }
  mesh(drop,new T.LatheGeometry([[-.105,0],[-.09,.048],[-.05,.072],[0,.057],[.136,0]]
    .map(([y,r])=>new T.Vector2(r,y)),14),0x5adaff)
  mesh(drop,new T.SphereGeometry(.023,8,6),0xffffff).position.set(-.018,-.028,.055)
  return (phase,camera,origin,seconds,scale,first)=>{
    mark.visible=phase==='bite'
    drop.visible=phase==='lost'
    if(!mark.visible&&!drop.visible)return
    const bite=mark.visible,o=bite?mark:drop
    o.quaternion.copy(camera.quaternion)
    o.position.copy(origin)
    const pulse=sin(seconds*13)
    if(first){
      o.position.copy(camera.position)
      o.translateZ(-1.32);o.translateY(.29);o.translateX(bite?0:.36)
    }else{
      o.position.y+=bite?2.22:1.58
      o.translateX(bite?0:.385)
      o.translateZ(.18)
    }
    o.scale.setScalar((first?.55:scale)*(bite?1+.13*pulse:1.33))
    o.rotateZ(bite?-.08+.069*pulse:-.39)
    o.translateY(bite?.053*pulse:-.23*((seconds*1.85)%1))
  }
}

// The animal is a world-space mesh for both an earned catch and a peer's
// brag. Never inspect the pending result to predict a species.
export function catchDisplay(scene,local=false){
  let fish,stars,aura
  function clear(){
    fish?.dispose()
    aura?.dispose();aura=null
    if(stars)release(stars)
    stars=fish=null
  }
  function update(id,camera,origin,seconds,first,{landing,lift=1,age,shiny=false}={}){
    if(!id&&!fish)return
    if(id!==fish?.id||shiny!==fish?.shiny){
      clear()
      if(!id)return
      fish=catchModel(id,local,shiny)
      if(!fish)return
      scene.add(fish.model)
      aura=catchAura(fish)
      if(aura)scene.add(aura.group)
      else{
        stars=new T.Group()
        for(let i=0;i<6;i++){
          const star=mesh(stars,new T.OctahedronGeometry(1),i%2?0xffdd76:0xfff9cf)
          star.name='물비늘'
        }
        scene.add(stars)
      }
    }
    if(!fish)return
    const {model,info,size}=fish
    const rare=info.rarity==='mythic'||info.rarity==='legend'
    const ratio=first?.69:Math.min(1.55,Math.max(1,origin.distanceTo(camera.position)/14))
    const king=info.id==='dragon-king'
    // Frame the whole coil and talons in front of nearby pier equipment.
    const depth=king?1.36:2.1
    const available=2*depth*Math.tan(camera.fov*PI/360)
    const width=king&&first?available*Math.min(.52,.67*camera.aspect):(rare?1.58:1.23)*ratio
    model.quaternion.copy(camera.quaternion)
    model.position.copy(origin)
    if(first){
      model.position.copy(camera.position)
      model.translateZ(-depth);model.translateY(king?.112*available:.05)
    }else{
      model.position.y+=1.965+.45*width*size.y+.047*sin(seconds*4)
      model.translateY(.12)
      if(king){
        // Keep the lowermost toes above the hat at high camera pitches.
        const up=new T.Vector3(0,1,0).applyQuaternion(camera.quaternion)
        const pitch=Math.max(0,up.z*up.z+up.x*up.x)
        model.translateY(Math.max(0,.82*(1-up.y))+.24*pitch)
        const top=model.position.clone().addScaledVector(up,width*.55).project(camera).y
        if(top>.95&&camera.isPerspectiveCamera)model.translateY((.95-top)*model.position.distanceTo(camera.position)*Math.tan(camera.fov*PI/360))
      }
    }
    const t=lift
    if(landing&&t<1){
      model.position.lerp(landing,1-t)
      model.position.y+=1.19*sin(PI*t)
      model.rotateZ((1-t)*-1.09)
    }
    model.rotateY(-.23+.29*sin(seconds*2.5))
    model.rotateX(.12+.098*cos(seconds*3))
    model.rotateZ(.061*sin(seconds*5))
    model.scale.setScalar(width*(.55+.45*t))
    fish.animate(seconds,1.25)
    if(aura){
      aura.group.visible=t>.67
      aura.update(seconds,model,camera,age)
      return
    }
    stars.position.copy(model.position)
    stars.quaternion.copy(camera.quaternion)
    stars.visible=t>.73
    for(const [i,star] of stars.children.entries()){
      const a=i*2.38+seconds*.34,r=width*(.025+.033*sin(i+seconds*4.3)**4)
      star.position.set(width*.59*cos(a),width*(.135+size.y*.41)*sin(a),.04)
      star.scale.set(r*.52,r,.014);star.rotation.z=sin(a)*.49
    }
  }
  return {update,clear,
    get trophy(){return fish?.model},
    halfHeight(camera){
      if(!fish)return 0
      const v=fish.model.position.clone().applyMatrix4(camera.matrixWorldInverse)
      const height=fish.model.scale.y*(fish.size.y*.55+.1)
      return height*camera.projectionMatrix.elements[5]/(camera.isPerspectiveCamera?-v.z:1)
    },
  }
}

export function fishingFX(scene){
  const root=new T.Group(),line1=new T.Group(),line2=new T.Group(),water=new T.Group()
  const bob=floatMesh(),rodLine=filament(line1),endLine=filament(line2)
  const waves=wake(water),signal=cues(root)
  root.name='낚시 · 찌와 줄'
  root.add(line1,line2,water,bob)
  scene.add(root)
  let launch
  function update(s,rig,camera,feet,target,first){
    const m=rig.motion,point=rig.tool?.userData.lineTip
    if(s.phase!=='waiting'||!m?.flight)launch=null
    root.visible=!!m&&!m.trophy&&!!point
    if(!root.visible)return
    const seconds=m.ms*.001,{phase}=s
    const lost=phase==='lost',fighting=phase==='fighting',bite=phase==='bite'
    const scale=first?1:max(1,feet.distanceTo(camera.position)/14)
    signal(phase,camera,feet,seconds,scale,first)
    const tip=rig.tool.localToWorld(V(...point))
    const p=target?.clone()??tip.clone()
    const flight=target?m.flight:0
    const ice=s.map.id==='summit'&&s.bobber&&s.dyn?.holes?.has(Math.floor(s.bobber.x/TILE)+','+Math.floor(s.bobber.y/TILE))
    const landing=(m.ms-releaseMs-flightMs(s.gauge??0))*.001
    water.visible=!!target&&flight>=1
    if(water.visible){
      const impact=phase==='waiting'&&landing>=0&&landing<.65
      waves(p,impact?landing:seconds,(fighting||lost?1:bite?.74:impact?.64:0),!impact&&!lost,ice)
    }
    const radius=first?.0026:.0093*scale
    bob.visible=!lost&&!fighting
    line2.visible=lost&&seconds<.34
    line1.visible=!lost||seconds<.86
    if(lost){
      const kick=ease(seconds/.33)
      const a=tip.clone().lerp(p,.56*(1-kick))
      a.y+=.36*sin(kick*PI)-.32*kick
      if(line1.visible)rodLine(tip,a,.126+.28*sin(kick*PI),radius)
      const b=p.clone().lerp(tip,.37*(1-kick))
      b.y-=kick*.18
      if(line2.visible)endLine(b,p,.33*kick,radius)
      return
    }
    if(flight<1){
      if(flight>0)launch??=rig.releasePoint(s)
      const start=(launch??tip).clone();start.y-=.33
      p.lerp(start,1-flight)
      p.y+=4*flight*(1-flight)*(ice?.58:.81+.48*(s.gauge??0))
    }
    const height=bite?-.086+.04*sin(seconds*24):fighting?0:.022+.022*sin(6*seconds)
    bob.position.copy(p);bob.position.y+=height
    bob.scale.setScalar(min(1.6,scale))
    bob.rotation.set(.083*sin(seconds*4),0,(1-flight)*.36+.064*sin(seconds*5))
    const knot=bob.visible?bob.localToWorld(V(0,.19,0)):p
    rodLine(tip,knot,flight*(fighting?.019:bite?.046:.155),radius)
  }
  return {update,hide(){root.visible=false},dispose(){release(root)}}
}
