// All coordinates here belong to the original scene. A gate is a temporary
// overlay, never a permanent prop or a new purchase condition.
import * as T from 'three'
import {OBJ_HP,BOMB_R2} from '../src/games/fishing/mine/data.ts'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {weatheredStone} from './strata.mjs'
import {stump,woodMark} from './timber-model.mjs'
import {liveAnchor} from './region-lots.mjs'
import {surface} from './layout.mjs'
import {regionShape} from './region-shape.mjs'
import {terrainHeight} from './watershed.mjs'

const {PI,sin,cos}=Math,tau=2*PI
const oak=0xca823d,heart=0x764024,bark=0x593226,cut=0xe8af65,iron=0x293842
const same=(a,p)=>p&&a.x===p.tx&&a.z===p.ty

export function applyLand(world,frame){
  const {map,opened}=frame
  world.liveGates=map.gates.filter(g=>!opened.has(g.area))
  for(const g of world.liveGates){
    if(g.look!=='broken-bridge')continue
    // Remove the deck and its balustrades, preserving the actual river below.
    const {tx,ty,w,h}=g.tiles
    world.bridgeLevel=surface(world,tx,ty)
    for(let z=ty;z<ty+h;z++)for(let x=tx;x<tx+w;x++)world.tiles[z][x]='river'
  }
  if(map.id==='forest'||map.id==='lake'){
    // Keep the approach readable even with no player in the cover test.
    // Use both sides of the transition so neighbours do not change size.
    const gaps=map.gates.map(({tiles:g})=>[g.tx+g.w/2,g.ty+g.h/2])
    for(const p of [...map.nodes,...(map.stumps??[])])gaps.push([p.tx+.5,p.ty+.5])
    for(const a of world.items)if(a.kind==='pine'){
      a.stump=map.stumps?.some(s=>same(a,s))
      a.harvestReady=!a.stump&&frame.readyNodes?.some(n=>same(a,n))
      const d=Math.min(...gaps.map(([x,z])=>Math.hypot(a.x+.5-x,a.z+.5-z)))
      if(d>.01&&d<3.8)a.trim=.34+.66*T.MathUtils.smoothstep(d,2.1,3.8)
    }
  }
  if(map.id==='cave')for(const a of world.items)if(a.kind==='gate')a.broken=!frame.mineOpen
  if(map.id==='mine')for(const a of world.items){
    if(a.kind==='gate'&&same(a,map.mineExit)){
      a.quiet=true
      a.hole=map.mineExit.hole
    }
    if(a.kind==='ore'&&a.node)a.damage=1-a.node.hp/OBJ_HP[a.node.kind]
  }
}

// Two snapped wooden abutments, with boards hanging from the last surviving
// nails and a break in the rail. The usable deck is built by region-ground.
function bridge(k){
  for(const s of [-1,1]){
    k.box(bark,0,-.18,s*.94,2.02,.29,.26)
    for(let i=-2;i<=2;i++){
      const x=i*.39,z=s*(.64+.21*sin(i*3+s))
      k.beam(i%2?heart:oak,[x,.013,s*1.034],[x,-.24-.065*i,z],.354,.086)
      k.round(iron,x,.06,s*.999,.026,.024,.023,6)
    }
    for(const x of [-.935,.935]){
      k.round(heart,x,-.28,s*.93,.094,1.66,.08,9)
      for(let j=0;j<3;j++)k.round(cut,x,.35+.041*j,s*.93,.101,.04,.097,9)
      k.beam(oak,[x,.424,s*.97],[x,-.072+s*x*.17,s*.36],.093)
    }
  }
}

// Fallen trunks lie across the beach path. Exposed growth rings at
// both ends and small broken branches keep the silhouette clear on rotation.
function driftwood(k){
  const q=new T.Quaternion().setFromEuler(new T.Euler(PI/2+.012,.04,0,'YXZ'))
  for(let j=0;j<3;j++){
    const x=[-.208,.177,.012][j],y=j===2?.458:.145,z=(j-1)*.149
    const len=2.731-.19*j
    k.round(j?heart:bark,x,y,z,.226,len,.167,12,q)
    for(const s of [-1,1])for(let i=0;i<3;i++){
      const p=new T.Vector3(0,(len/2+.008*i)*s,0).applyQuaternion(q)
      k.round(i===1?oak:cut,x+p.x,y+p.y,z+p.z,.14-.046*i,.017,.135-.046*i,12,q)
    }
    k.beam(bark,[x,y,z],[x+(j===1?.253:-.194),y+.36,z-.17],.121)
  }
}
function vines(k){
  const {sweep}=joinery(k,'game')
  for(let j=0;j<8;j++){
    const points=[]
    for(let i=0;i<13;i++){
      const t=i/12,x=.26*sin(j+7*t),y=(.35+j*.179)*sin(PI*t)+.139*cos(j+12*t)
      points.push([x,y,(t-.5)*2.31])
      if(i>0&&i<12&&i%2===j%2)k.leaf([0xc4bc3d,0x3e7336,0x608734][(i+j)%3],
        x+.08*cos(i),y+.05,(t-.5)*2.31,.178,.121,.196)
    }
    sweep(j%2?0x4a612b:heart,points,.063,3)
  }
}
function rubble(k){
  for(let i=0;i<12;i++){
    const d=i?.29+.13*sin(i):0,r=i?.141+.096*cos(i*.51):.468
    weatheredStone(k,[0x77665d,0x90857a,0x555064][i%3],d*cos(i*2.4),-.044,
      d*sin(i*2.4),r,1.96*r,r*.88,i*2,i)
  }
}
function snow(k){
  for(let i=0;i<16;i++){
    const d=i?.68+.084*sin(i):0,r=i?.395+.068*cos(i*4):.877
    k.leaf(i%3?0xf3fcff:0xc4e2f2,d*cos(i*2.4),-.06,d*sin(i*2.4),r,
      i?.49+.22*sin(i):1.14,r*.928)
  }
}
const gates={driftwood,rubble,vines,'broken-bridge':bridge,snowdrift:snow}

function position(world,x,z,y){
  const [u,v]=regionShape(world.id)?.point(x,z)??[x,z]
  return [u,y??terrainHeight(world,x,z)??surface(world,Math.floor(x),Math.floor(z)),v]
}
function add(scene,name,xyz,build){
  const k=workshop()
  build(k)
  const mesh=k.finish(name)
  mesh.position.set(...xyz)
  mesh.material.defines.SHORE_VIEW=1
  scene.add(mesh)
  return mesh
}

// A single batch of camera-facing glints covers all currently harvestable
// resources. Instance phases prevent large floors flashing in unison.
function glints(scene,time,points){
  if(!points.length)return
  const mat=new T.ShaderMaterial({
    uniforms:{clock:time},transparent:true,depthWrite:false,
    vertexShader:`uniform float clock; varying vec2 p; varying float strength;
    void main(){
      p=position.xy*2.;
      vec4 loc=instanceMatrix*vec4(0.,0.,0.,1.);
      float phase=clock*3.56+dot(loc.xyz,vec3(7.3,1.4,3.19));
      strength=pow(max(0.,cos(phase)),4.);
      vec4 eye=modelViewMatrix*loc;
      eye.xy+=p*instanceMatrix[0].x*(.35+.65*strength);
      eye.y+=sin(phase)*.057;
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`varying vec2 p; varying float strength;
    void main(){
      vec2 q=abs(p);
      float d=q.x*q.y*26.+q.x+q.y;
      gl_FragColor=vec4(1.,.89,.42,strength*(1.-smoothstep(.2,1.,d)));
    }`
  })
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(),mat,points.length)
  mesh.name='채집 가능'
  mesh.frustumCulled=false
  points.forEach(([x,y,z,r],i)=>mesh.setMatrixAt(i,new T.Matrix4().makeScale(r,r,r).setPosition(x,y,z)))
  scene.add(mesh)
}

// The original fuse and blast clocks are authoritative. An animation ending
// does not remove a rock until a fresh server map replaces it.
function explosives(world,scene,frame){
  const charge=add(scene,'점화된 폭탄',[0,0,0],k=>{
    for(let i=0;i<3;i++){
      const x=.112*sin(i*tau/3),z=.112*cos(i*tau/3)
      k.round(0xc43126,x,.243,z,.104,.446,.101,10)
      k.round(cut,x,.469,z,.085,.011,.085,10)
    }
    for(const y of [.136,.361])k.round(bark,0,y,0,.213,.047,.215,13)
    joinery(k,'game').sweep(cut,[[0,.46,0],[-.043,.63,0],[.149,.69,.071]],.029)
    for(let j=0;j<3;j++){
      const a=tau*j/3,x=.112*sin(a),z=.112*cos(a)
      k.round(0xefe0b8,x,.241,z,.108,.109,.108,12)
      k.round(iron,x,.461,z,.067,.046,.068,9)
    }
    for(let i=0;i<4;i++)k.round(i%2?cut:heart,0,.101+i*.026,0,.218,.019,.216,16)
  })
  const flame=add(scene,'도화선 불꽃',[0,0,0],k=>{
    for(let i=0;i<11;i++){
      const a=tau*i/11,d=.116+.069*cos(i*3)
      k.beam(i%2?0xffdc70:0xff9424,[0,0,0],[d*sin(a),d*cos(a),.081*cos(i*2.51)],.022)
    }
    k.leaf(0xffdc70,0,0,0,.071,.089,.077)
  })
  flame.castShadow=false
  const ring=new T.Mesh(new T.RingGeometry(.951,1,56),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,color:0xffcb68}))
  ring.rotation.x=-PI/2
  ring.name='발파 반경'
  scene.add(ring)
  const material=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const burst=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material,64)
  burst.name='폭발'
  burst.frustumCulled=false
  scene.add(burst)
  const m=new T.Matrix4(),color=new T.Color()
  for(let i=0;i<burst.count;i++)burst.setColorAt(i,color.setHex([0xf55623,0xffb952,0xffe8a8][i%3]))
  function animate(t,latest=frame){
    const {bombAt,blast}=latest
    charge.visible=!!bombAt
    burst.visible=!!blast
    ring.visible=!!(bombAt||blast)
    flame.visible=!!bombAt
    if(bombAt){
      charge.position.set(...position(world,bombAt.tx+.5,bombAt.ty+.5))
      charge.rotation.z=sin(t*26)*.068
      flame.position.copy(charge.position)
      flame.position.x+=.143;flame.position.y+=.691;flame.position.z+=.062
      flame.rotation.z=t*14
      flame.scale.setScalar(1+.319*sin(t*53))
      ring.position.copy(charge.position)
      ring.position.y+=.064
      ring.scale.setScalar(Math.sqrt(BOMB_R2))
      ring.material.opacity=.432+.182*sin(t*18)
    }
    if(!blast)return
    const f=Math.min(1,Math.max(0,blast.t))
    burst.position.set(...position(world,blast.tx+.5,blast.ty+.5))
    const radius=Math.sqrt(BOMB_R2)
    ring.position.copy(burst.position);ring.position.y+=.073
    ring.scale.setScalar(radius*Math.sqrt(f))
    ring.material.opacity=.81*(1-f)
    material.opacity=(1-f)**1.3
    for(let i=0;i<burst.count;i++){
      const a=i*2.4,core=i<12
      const r=radius*Math.sqrt(f)*(core?.29:.43+.54*(.5+.5*cos(i*3.3)))
      const d=core?.24+.03*(i%5):.024+.017*(i%3)
      const y=.138+(core?.31:.656+.673*sin(i*1.785))*sin(f*PI)
      m.makeRotationY(-a)
      m.scale(new T.Vector3(d*(core?1:3.6),d*(core?1.099:.63),d))
      m.setPosition(cos(a)*r,y,sin(a)*r)
      burst.setMatrixAt(i,m)
    }
    burst.instanceMatrix.needsUpdate=true
  }
  animate(0,frame)
  return animate
}

export function drawLand(world,scene,time,frame){
  for(const {tiles:{tx,ty,w,h},look} of world.liveGates){
    const xyz=position(world,tx+w/2,ty+h/2,look==='broken-bridge'?world.bridgeLevel:undefined)
    const mesh=add(scene,'잠긴 길 · '+look,xyz,gates[look])
    mesh.userData.gate=look
  }
  if(frame.map.id!=='mine'&&frame.map.id!=='forest')return
  const points=[]
  for(const a of world.items){
    if(a.stump)add(scene,'벌목한 그루터기',position(world,...(world.live?liveAnchor(world,a):[a.x+.5,a.z+.5])),stump)
    if(a.harvestReady){
      const [x,z,height]=a.harvestOrigin??[a.x+.5,a.z+.5,1]
      const [u,y,v]=position(world,x,z)
      add(scene,'오늘의 나무 · 벌목띠',[u,y,v],woodMark)
      for(let i=0;i<7;i++)points.push([u+.435*sin(2.4*i),y+.51+i*height*.259,v+.435*cos(2.4*i),.18])
    }
    if(a.kind==='ore'&&a.node){
      const [x,y,z]=position(world,...(a.oreOrigin??[a.x+.5,a.z+.5]))
      if(a.damage>0){
        add(scene,'파편',[x,y,z],k=>{
          for(let i=0;i<3+6*a.damage;i++){
            const a=i*2.4
            weatheredStone(k,i%2?0x635864:0x9d8d91,.378*sin(a),-.013,.387*cos(a),.063,.104,.07,a,i)
          }
        })
      }
      if(frame.readyNodes?.some(p=>same(a,p)))points.push([x,y+a.h*(1-.43*a.damage)+.12,z,.155])
    }
  }
  glints(scene,time,points)
  if(frame.map.id==='mine')return explosives(world,scene,frame)
}
