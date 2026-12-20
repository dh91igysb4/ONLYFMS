// A stand is architecture. Its occupant comes from the same catalogue and
// swim rig as the catch view. Only the standalone walk shows a full gallery.
import * as T from 'three'
import {HALL2_PEDESTALS} from '../src/games/fishing/maps/hall2.ts'
import {SPECIES} from '../src/games/fishing/data.ts'
import {fishDisplayName} from '../src/games/fishing/fishName.ts'
import {joinery} from './architecture.mjs'
import {catchModel} from './catch-model.mjs'
import {regalia} from './catch-lustre.mjs'
import {mobileProfile} from './render-budget.mjs'

const {sin,cos,PI}=Math,tau=2*PI
const brass=0xc48336,gold=0xffcd70,walnut=0x593226,ink=0x182637
const stands=new Map(Object.entries(HALL2_PEDESTALS).map(([id,{tx,ty}])=>{
  const species=SPECIES.find(s=>s.id===id),profile=regalia(species)
  return [tx+','+ty,{id,species,profile,h:profile.mythic?.936:.788}]
}))
function occupied(a,stand){
  return a.exhibit===undefined||a.exhibit===stand.id
}
const lean=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-.42)
const spin=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
export function pedestal(k,a){
  const stand=stands.get(a.x+','+a.z)
  if(!stand)return
  const {profile,h}=stand,on=occupied(a,stand),royal=profile.mythic
  const {box,leaf,round}=k,{turned,eased,sweep}=joinery(k)
  const sea=royal?0x393055:0x16535b
  const tint=on?profile.tint.getHex():0x8e7452
  // Turned walnut foot, fluted enamel waist and a shallow brass basin.
  eased(walnut,0,.119,0,.935,.143,.935,.052,2)
  turned(brass,0,0,0,[[.452,.183],[.45,.214],[.416,.24],[.38,.245]],24,7)
  turned(sea,0,0,0,[[.399,.235],[.373,.295],[.31,.359],[.31,h-.177],[.397,h-.092],[.418,h]],24)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    const rib=[[.379,.277],[.328,.36],[.325,h-.181],[.398,h-.087]]
    sweep(i%3===0?gold:brass,rib.map(([r,y])=>[r*sin(a),y,r*cos(a)]),.016,7,5)
  }
  for(const y of [.284,h-.115])round(brass,0,y,0,.391,.029,.391,24)
  turned(walnut,0,0,0,[[.389,h-.106],[.449,h-.067],[.475,h-.006],[.47,h+.025],[.38,h+.044]],32,3)
  round(ink,0,h+.03,0,.416,.021,.401,36)
  turned(gold,0,h,0,[[.471,-.027],[.486,-.007],[.478,.018],[.454,.03],[.409,.056],[.397,.046]],36,7)
  for(let i=0;i<20;i++){
    const a=i*tau/20
    leaf(i%5?brass:tint,.434*sin(a),h+.048,.434*cos(a),.017,i%5?.009:.02,.017)
  }
  // Set the plaque at reading angle. Undonated stands have no name or glow.
  box(brass,0,h-.253,.37,.70,.209,.056,lean)
  box(ink,0,h-.246,.394,.66,.17,.019,lean)
  for(const s of [-1,1])leaf(gold,s*.305,h-.238,.411,.012,.012,.012)
  if(!on){
    box(brass,0,h-.237,.411,.068,.068,.014,lean.clone().multiply(spin(PI/4)))
    return
  }
  round(tint,0,h+.049,0,.395,.019,.398,36)
}

// The surface is horizontal, so its swirls still read as water in overhead
// views. All accents stay on their parent stand for the occlusion pass.
function pool(stand,time,phase){
  const {tint,flash}=stand.profile
  const mat=new T.ShaderMaterial({
    uniforms:{t:time,offset:{value:phase},tint:{value:tint},pearl:{value:flash}},
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float t,offset;
      uniform vec3 tint,pearl;
      void main(){
        float u=t*.84+offset;
        float r=length(p);
        float wave=sin(22.*r-u*4.+.55*cos(p.y*8.+u)+.55*sin(p.x*9.-u));
        float caustic=pow(max(0.,wave),5.)*(1.-smoothstep(.65,1.,r));
        float rim=1.-smoothstep(.018,.044,abs(r-.90));
        float center=1.-smoothstep(.01,.72,r);
        gl_FragColor=vec4(tint*(.16+.47*caustic+center*.55)+pearl*(rim*1.1+.82*center*center),1.);
        #include <colorspace_fragment>
      }`
  })
  const m=new T.Mesh(new T.CircleGeometry(1,40),mat)
  m.scale.setScalar(.393)
  m.rotation.x=-PI/2
  m.position.set(.5,stand.h+.06,.485)
  m.raycast=()=>{}
  return m
}

// Soft, depth-tested pinlights. One tiny point cloud per exhibit, with
// spiralling trajectories generated on the GPU and no per-frame uploads.
function flecks(stand,time,phase,span){
  const {mythic,tint,flash}=stand.profile
  const n=mythic?29:14,xyz=new Float32Array(n*3)
  for(let i=0;i<n;i++)xyz.set([i*2.4,i/n,.25+.69*((i*.618)%1)],3*i)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.57,0),1.25)
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{t:time,phase:{value:phase},tint:{value:tint},pearl:{value:flash},height:{value:mythic?1.43:.94},span:{value:span}},
    vertexShader:`
      uniform float t,phase,height,span;
      varying float shine;
      void main(){
        float f=fract(position.y+t*(.16+.055*position.z));
        float a=position.x+phase+2.2*f+t*.23;
        vec3 q=vec3((.196+span*.36*f)*cos(a),height*f,.27*sin(a));
        vec4 eye=modelViewMatrix*vec4(q,1.);
        shine=sin(f*3.14159)*(.62+.38*cos(t*3.+position.x));
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((.28+shine)*position.z*29.*projectionMatrix[1][1]/gl_Position.w,1.,28.);
      }`,
    fragmentShader:`
      varying float shine;
      uniform vec3 tint,pearl;
      void main(){
        vec2 q=abs(2.*gl_PointCoord-1.);
        float d=length(q);
        float ray=max(0.,1.-d-7.*q.x*q.y);
        gl_FragColor=vec4(mix(tint,pearl,ray),shine*(ray+.26*max(0.,1.-d)));
        #include <colorspace_fragment>
      }`
  })
  const m=new T.Points(geometry,material)
  m.position.set(.5,stand.h+.06,.485)
  return m
}

// All the lettering in this room fits into a single mipmapped texture.
function plaques(){
  if(typeof document==='undefined')return
  const atlas=document.createElement('canvas')
  const rows=Math.ceil(stands.size/2)
  atlas.width=1024;atlas.height=128*rows
  const ctx=atlas.getContext('2d')
  if(!ctx)return
  ctx.fillStyle='#14212e';ctx.fillRect(0,0,atlas.width,atlas.height)
  ctx.textAlign='center';ctx.textBaseline='middle'
  const map=new T.CanvasTexture(atlas)
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshBasicMaterial({map})
  mat.addEventListener('dispose',()=>map.dispose())
  let i=0
  return (m,{species,h,profile},shiny)=>{
    const x=i%2,y=Math.floor(i/2)
    ctx.fillStyle=profile.mythic?'#ffe5a0':'#fff2d7'
    const name=fishDisplayName(species.name,shiny)
    const cx=512*x+256,top=128*y
    if(shiny){
      // Keep the species legible even on the longest two-line plaques.
      ctx.font='bold 46px system-ui,sans-serif'
      ctx.fillText('✦ '+name.slice(0,-species.name.length).trim(),cx,top+29,480)
    }
    ctx.font=shiny?'bold 64px system-ui,sans-serif':'bold 72px system-ui,sans-serif'
    ctx.fillText(species.name,cx,top+(shiny?87:65),480)
    const g=new T.PlaneGeometry(.555,.139)
    const uv=g.attributes.uv
    for(let j=0;j<4;j++)uv.setXY(j,(x+uv.getX(j))/2,1-(y+1-uv.getY(j))/rows)
    const label=new T.Mesh(g,mat)
    label.name='명판 · '+name
    label.quaternion.copy(lean)
    label.position.set(.5,h-.24,.892)
    m.add(label)
    i++
  }
}

// Span, swim tempo, excursion, and the resting pitch of each specimen.
const pose={
  imugi:[1.17,.43,.78,.02], 'white-dragon':[1.23,.37,.71,-.04], 'dragon-king':[1.19,.96,.91,0],
  'moon-eoreumchi':[1.21,.63,.75,.03], 'storm-kingfish':[1.33,.78,.83,-.052],
  'glacier-king':[1.26,.36,0,.012],
  grouper:[1.13,.54,.56,.025], 'golden-mandarin':[1.12,.68,.67,-.04],
  'century-snakehead':[1.27,.48,.85,.06], 'silver-king-trout':[1.20,.57,.88,-.03],
  'fire-dragonfish':[1.23,.65,.68,-.06], 'rainbow-marlin':[1.36,.62,.8,-.09],
  'king-croaker':[1.18,.51,.51,.025], 'thousand-turtle':[1.01,.32,0,-.04],
  'snowwhite-taimen':[1.24,.49,.74,-.045],oarfish:[1.34,.38,.92,.04]
}

export function mountCollection(scene,models,time){
  const entries=[]
  let plaque
  for(const base of models){
    const a=base.userData.item
    if(a?.name!=='전시대')continue
    const stand=stands.get(a.x+','+a.z)
    if(!stand||!occupied(a,stand))continue
    const {id,profile,h}=stand
    const fish=catchModel(id,false,a.shiny),[span,tempo,energy,pitch]=pose[id]
    const display=fish.shiny?{...stand,profile:fish.profile}:stand
    const phase=a.x*1.73+a.z*.57
    const group=fish.model
    group.scale.setScalar(span)
    const lift=profile.mythic?.81:.29+fish.size.y*span*.5
    const center=new T.Vector3(.5,h+lift,.49)
    const part=group.children[0]
    base.add(group,pool(display,time,phase),flecks(display,time,phase,span))
    plaque??=plaques()
    plaque?.(base,display,fish.shiny)
    const stroke=fish.motion==='rigid'?.21:profile.mythic?.106:.155
    const animate=t=>{
      const u=t*tempo+phase,w=sin(u*1.72)
      fish.animate(u,energy)
      group.position.copy(center)
      group.position.y+=.035*w
      group.rotation.set(.045*cos(u),stroke*sin(u*1.33)+(id==='dragon-king'?-.21:0),
        pitch+.045*cos(1.73*u),'YXZ')
    }
    animate(0)
    entries.push({id,shiny:fish.shiny,animate,part,span,center:center.clone().add(base.position),low:part.geometry})
  }
  if(!entries.length)return
  // Promote only a close, visible subject. Both meshes use identical
  // attributes and share the live material, clock, bounds and layer.
  const cache=new Map(),limit=mobileProfile?1:3
  scene.userData.detailResources=cache
  const view=new T.Vector3(),clip=new T.Vector3()
  scene.userData.galleryDetail=(camera,height)=>{
    const focal=height*camera.projectionMatrix.elements[5]*.5
    const threshold=mobileProfile?182:133
    for(const e of entries){
      view.copy(e.center).applyMatrix4(camera.matrixWorldInverse)
      clip.copy(view).applyMatrix4(camera.projectionMatrix)
      const pixels=e.span*focal/(camera.isPerspectiveCamera?-view.z:1)
      e.score=(clip.z>=-1&&clip.z<=1&&Math.abs(clip.x)<1.13&&Math.abs(clip.y)<1.19)?
        pixels/(1+.51*(clip.x**2+clip.y**2)):0
      if(cache.has(e.low))e.score*=1.17
    }
    entries.sort((a,b)=>b.score-a.score)
    let promoted=false
    for(const [i,e] of entries.entries()){
      if(i>=limit||e.score<threshold){
        e.part.geometry=e.low
        continue
      }
      if(!cache.has(e.low)&&!promoted){
        if(cache.size===limit){
          const victim=entries.findLast(r=>cache.has(r.low))
          victim.part.geometry=victim.low
          cache.get(victim.low).far.dispose()
          cache.delete(victim.low)
        }
        const fine=catchModel(e.id,true,e.shiny).model.children[0]
        fine.material.dispose()
        cache.set(e.low,{far:fine.geometry})
        promoted=true
      }
      e.part.geometry=cache.get(e.low)?.far??e.low
    }
  }
  return t=>{for(const entry of entries)entry.animate(t)}
}
