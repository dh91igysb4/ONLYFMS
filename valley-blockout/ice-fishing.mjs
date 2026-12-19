import * as T from 'three'
import {DRILL_STEP_MS,drillStage} from '../src/games/fishing/iceDrill.ts'
import {MAX_HOLES} from '../src/games/fishing/map.ts'
import {randomStream} from './scenery.mjs'

export const ICE_WATER_Y=.047
const {cos,sin,PI}=Math
const polar=(a,r,y)=>[r*cos(a),y,r*sin(a)]
const iceBlue=new T.Color(0x5493ad),frost=new T.Color(0xf1fbff)
function facets(){
  const points=[],colors=[]
  function triangle(a,b,c,color){
    points.push(...a,...b,...c)
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b)
  }
  return {
    triangle,
    strip(a,b,c,d,color){triangle(a,b,c,color);triangle(b,d,c,color)},
    finish(){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(points,3))
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      g.computeVertexNormals()
      return g
    }
  }
}

// Each seam has a dark tapered fissure and a raised sunward edge. All
// branches start on an existing joint and remain when the next blow lands.
function fractures(material){
  const layers=[facets(),facets(),facets()],rand=randomStream(5647)
  const ink=new T.Color(0x174769)
  function trace(layer,path,width){
    let last
    for(let i=0;i<path.length;i++){
      const [x,,z]=path[i],p=path[Math.max(i-1,0)],q=path[Math.min(i+1,path.length-1)]
      const a=Math.atan2(q[2]-p[2],q[0]-p[0])+PI/2
      const r=width*(1-.94*i/(path.length-1))
      const at=(f,h)=>[x+cos(a)*r*f,h+layer*.003,z+sin(a)*r*f]
      const edge=[at(-1,.028),at(.55,.028),at(1.56,.033)]
      if(last){
        layers[layer].strip(last[0],last[1],edge[0],edge[1],ink)
        layers[layer].strip(last[1],last[2],edge[1],edge[2],frost)
      }
      last=edge
    }
  }
  const loop=[]
  for(let j=0;j<9;j++){
    const a=j*2*PI/9+rand()*.29,r=.44+.12*rand()
    const path=[[0,0,0]]
    for(let i=1;i<=7;i++)path.push(polar(a+(rand()-.5)*.82/Math.sqrt(i),i===5?.313+.055*rand():r*i/7,0))
    loop.push(path[5])
    const stage=j%3
    if(stage===0){
      trace(0,path.slice(0,5),.023)
      trace(1,path.slice(3),.016)
    }else trace(stage,path,.021)
    for(let i=2;i<=4;i+=2){
      const [x,,z]=path[i],b=a+(i===2?1:-1)*(.67+.43*rand())
      const branch=[path[i],[x+.077*cos(b),0,z+.077*sin(b)],[x+.17*cos(b+.26),0,z+.17*sin(b+.26)]]
      trace(Math.max(stage,i===2?1:2),branch,.014)
    }
  }
  for(let i=0;i<loop.length;i++){
    const p=loop[i],q=loop[(i+1)%loop.length]
    trace(2,[p,[(p[0]+q[0])*.44,0,(p[2]+q[2])*.44],q],.018)
  }
  return layers.map((part,i)=>{
    const m=new T.Mesh(part.finish(),material)
    m.name='얼음 균열 '+(i+1)
    return m
  })
}

function opening(clock){
  const rand=randomStream(7305),rim=facets(),lake=facets(),sides=[]
  // The inner lip meets the same water level as the bobber. Separate
  // facets catch the light at different angles around the broken edge.
  for(let i=0;i<36;i++){
    const a=2*PI*i/36,r=.30+.036*rand(),h=.079+.042*rand()
    sides.push([polar(a,r,ICE_WATER_Y),polar(a,r+.016,h-.014),polar(a,r+.048,h),
      polar(a,r+.07+.038*rand(),.055),polar(a,r+.112+.037*rand(),.012)])
  }
  for(const [i,p] of sides.entries()){
    const q=sides[(i+1)%sides.length]
    lake.triangle([0,ICE_WATER_Y,0],p[0],q[0],iceBlue)
    for(let j=0;j<4;j++){
      const paint=iceBlue.clone().lerp(frost,[.04,.62,.74,.27][j]+rand()*.26)
      rim.strip(p[j],q[j],p[j+1],q[j+1],paint)
    }
  }
  for(let i=0;i<23;i++){
    const a=i*2.4,r=.406+rand()*.086,w=.01+rand()*.037
    const p=polar(a,r-w,.008),q=polar(a+.14,r,.008),s=polar(a-.036,r+w,.008),t=polar(a+.034,r,.023+w)
    rim.triangle(p,q,t,frost);rim.triangle(t,q,s,frost);rim.triangle(s,p,t,iceBlue)
  }
  const mesh=new T.Mesh(rim.finish(),new T.MeshStandardMaterial({vertexColors:true,roughness:.37,side:T.DoubleSide}))
  const water=new T.Mesh(lake.finish(),new T.ShaderMaterial({
    uniforms:{clock},side:T.DoubleSide,
    vertexShader:`varying vec2 point;
      void main(){point=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 point;uniform float clock;
      void main(){
        float r=length(point),a=sin(32.*point.y+clock*1.8+sin(17.*point.x-clock));
        float wave=fract(length(point-vec2(.049,-.028))*3.8-clock*.54+.022*a);
        float ring=(1.-smoothstep(.018,.057+fwidth(r),abs(wave-.53)))*smoothstep(.14,.65,a);
        float edge=smoothstep(.115,.344,r+.013*a);
        vec3 c=mix(vec3(.006,.033,.071),vec3(.019,.168,.226),edge);
        c+=vec3(.28,.56,.63)*(ring*.32+smoothstep(.283,.335,r+.009*a)*.57);
        c+=vec3(.057,.12,.16)*smoothstep(.08,.28,point.x+.031*a);
        gl_FragColor=vec4(c,1.);
      }`
  }))
  mesh.name='얼음낚시 구멍'
  water.name='얼음 아래 수면'
  mesh.add(water)
  return mesh
}

// The summit is sheared in both axes. Sample the actual triangles under
// the rotated detail, once per placement. Only the water stays horizontal.
function fitToIce(object,x,z,locate,shape){
  object.position.copy(locate(x+.5,z+.5))
  const angle=object.rotation.y=x*1.131+z*3.62
  const c=cos(angle),s=sin(angle),p=object.position
  const offset=(u,v)=>locate(...shape.inverse(p.x+c*u+s*v,p.z+c*v-s*u)).y-p.y
  const rim=object.isMesh
  for(const mesh of rim?[object]:object.children){
    if(mesh.isInstancedMesh)continue
    const g=mesh.geometry,pos=g.attributes.position
    const base=g.userData.restY??=Float32Array.from({length:pos.count},(_,i)=>pos.getY(i))
    for(let i=0;i<pos.count;i++){
      const height=base[i],dy=offset(pos.getX(i),pos.getZ(i))
      // Keep the inner wall attached to the water and above its lip.
      let change=dy
      if(rim&&height===Math.fround(ICE_WATER_Y))change=0
      else if(rim&&height>.06)change=Math.max(0,dy)
      pos.setY(i,height+change)
    }
    pos.needsUpdate=true
    g.computeVertexNormals()
    g.computeBoundingSphere()
  }
  return offset
}

export function iceFishing(scene,locate,clock,shape,bores){
  const drilling=new T.Group()
  const layers=fractures(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  const chips=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshStandardMaterial({color:0xd8f6ff,roughness:.3}),15)
  const shard=new T.Object3D()
  chips.frustumCulled=false
  drilling.name='얼음 깨기'
  drilling.add(...layers,chips)
  scene.add(drilling)
  const sample=opening(clock)
  const holes=Array.from({length:MAX_HOLES},(_,i)=>{
    const hole=i?sample.clone():sample
    if(i)hole.geometry=sample.geometry.clone()
    hole.visible=false
    scene.add(hole)
    return hole
  })
  let previous,chipHeight
  const placed=new Map()
  function sync(next){
    for(const [key,index] of placed){
      if(next?.has(key))continue
      placed.delete(key)
      holes[index].visible=false
      bores[index].set(-100,-100)
    }
    for(const key of next??[]){
      if(placed.has(key))continue
      const i=holes.findIndex(m=>!m.visible),hole=holes[i]
      if(!hole)break
      const [x,z]=key.split(',').map(Number)
      fitToIce(hole,x,z,locate,shape)
      bores[i].set(hole.position.x,hole.position.z)
      hole.visible=true
      placed.set(key,i)
    }
    previous=next
  }
  return ({dyn,drill})=>{
    if(previous!==dyn?.holes)sync(dyn?.holes)
    drilling.visible=!!drill
    if(!drill)return
    const {tx,ty,ms}=drill,stage=drillStage(ms)
    if(drilling.userData.tx!==tx||drilling.userData.ty!==ty){
      drilling.userData.tx=tx;drilling.userData.ty=ty
      chipHeight=fitToIce(drilling,tx,ty,locate,shape)
    }
    layers.forEach((m,i)=>m.visible=i<=stage)
    chips.count=5*(stage+1)
    for(let i=0;i<chips.count;i++){
      const t=Math.min(1,(ms/DRILL_STEP_MS-stage)*(1.2+(i%4)*.28))
      const a=i*2.4+stage,r=.036+(.11+.12*stage)*(1-(1-t)**2)*(1-.15*(i%3))
      shard.position.set(...polar(a,r,.046+4*t*(1-t)*(.095+.04*(i%4))))
      shard.position.y+=chipHeight(shard.position.x,shard.position.z)
      shard.rotation.set(a,t*5,i+t*3)
      shard.scale.set(.022,.014,.036).multiplyScalar((1+i%3*.32)*(1-.5*t))
      shard.updateMatrix()
      chips.setMatrixAt(i,shard.matrix)
    }
    chips.instanceMatrix.needsUpdate=true
  }
}
