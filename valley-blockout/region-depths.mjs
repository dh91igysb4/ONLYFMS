import {railShelves} from './mine-path.mjs'
import * as T from 'three'
import {workshop} from './hall.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {bandOf} from '../src/games/fishing/mine/data.ts'
import {regionShape} from './region-shape.mjs'
import {pitDebris,motes,serviceRack} from './mine-life.mjs'
import {geology,railInset} from './mine-geology.mjs'
import {support,siding} from './mine-haul.mjs'

export const cartColors=[
  [0x262637,0x37415a,0x505e79,0x226eb1,0x52e8ff,0xd2ffff],
  [0x2a203c,0x40315b,0x695382,0x8245cc,0xdf82ff,0xffdeff],
  [0x30212e,0x523440,0x7e4544,0xce3326,0xff9929,0xffef8e]
]

// One additive batch for both lamps and mineral light. The source is still
// depth-tested against the wall, so a seam never shines through another ledge.
function halos(scene,time,lights){
  if(!lights.length)return
  const mat=new T.ShaderMaterial({
    uniforms:{clock:time},transparent:true,depthWrite:false,
    // Add light to RGB while preserving the angler's visibility mask.
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    vertexShader:`uniform float clock;varying vec2 v;varying vec3 tint;
      void main(){
        v=uv*2.-1.;tint=instanceColor;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        p.xy+=position.xy*length(instanceMatrix[0].xyz)*(.962+.042*sin(clock*3.1+p.x));
        p.z+=.19;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying vec2 v;varying vec3 tint;
      void main(){
        float d=max(0.,1.-length(v));
        gl_FragColor=vec4(tint,.34*d*d+.32*pow(d,6.));
      }`
  })
  const batch=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,lights.length)
  lights.forEach(([x,y,z,c,r],i)=>{
    batch.setMatrixAt(i,new T.Matrix4().makeScale(r,r,r).setPosition(x,y,z))
    batch.setColorAt(i,new T.Color(c))
  })
  batch.name='광맥과 등불'
  batch.frustumCulled=false
  scene.add(batch)
}

export function depths(world,scene,time){
  const {id}=world,cave=id==='cave'
  if(!cave&&!id.startsWith('mine'))return []
  const floor=cave?0:Number(id.slice(4)),shape=regionShape(id)
  const lights=[],sources=[],shelves=railShelves(world)
  pitDebris(world,scene)
  motes(world,scene,time)
  const braces=cave?[[29,10.5,4.83,3.03],[25,21.5,4.82,3.03],[25,32.5,3.08,3.21]]:[]
  if(!cave){
    const gate=world.items.find(a=>a.kind==='gate'&&a.name==='사다리')
    if(gate)braces.push(gate.x===2?[2.25,1.72,2.88,3.36]:[18,1.75,3.61,3.97])
    if(floor===40)braces.push([8.5,15.53,3.91,3.17],[29.5,14.5,3.91,3.23])
  }
  const models=geology(world,scene,time,lights,shelves,braces)
  for(const [x,y,z,c,r] of lights){
    const [u,v]=shape.point(x,z)
    sources.push([u,y,v,c,r])
  }
  // Neither the wheeled stock nor the lantern cages can bend with the
  // strata. Warp the assembly origin once and keep all local offsets.
  function assembly(x,z,w,name,draw){
    function model(quality,lamps){
      const k=workshop()
      draw(k,lamps,quality)
      return landscapePaint(k.finish(name))
    }
    const lamps=[],m=model('game',lamps)
    m.position.set(x,0,z)
    m.userData.item={kind:'rock',name,x:x-w/2,z:z-.6,w,d:1.2}
    m.userData.mineLights=lamps
    m.userData.farMine=()=>model('far',[])
    models.push(m)
    scene.add(m)
    return m
  }
  for(const {x,z} of shelves){
    const band=cave?(z<10?3:z<21?2:1):bandOf(floor)
    const train=assembly(x+.5,z+.5,4.72,'광차와 인입선',(k,l,q)=>{
      siding(k,0,1.99,0,cartColors[band-1],l,q)
      serviceRack(k,band,q)
    })
    train.position.z-=railInset(id)
  }
  for(const [x,z,w,h] of braces){
    assembly(x,z,w,'갱도 지지대',(k,l,q)=>support(k,0,0,h,w,l,floor===40,q))
  }
  for(const m of scene.children){
    if(!m.userData.mineLights?.length)continue
    const a=m.userData.item,[u,v]=shape.point(a.x+a.w*.5,a.z+a.d*.5)
    for(const [x,y,z,c,r] of m.userData.mineLights)
      sources.push([x+m.position.x+u-a.x-a.w*.5,y+m.position.y,z+m.position.z+v-a.z-a.d*.5,c,r])
  }
  scene.userData.sources=sources
  return models
}
export function mineHalos(scene,time){
  halos(scene,time,scene.userData.sources)
}
