// Render-only adapters for the original WorldScene. All additions belong to
// this scene's local items. Never mutate shared maps or a player's profile.
import * as T from 'three'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {makeBuilding} from './buildings.mjs'
import {award,mountFame} from './fame-display.mjs'
import {castPatron} from './portrait-model.mjs'
import {THEME_LOOK} from '../src/games/fishing/gallery.ts'

const wood=0xad6032,oak=0xca823d,ink=0x593226,brass=0xc48336,iron=0x35435b
const stone=0xb3a99e,cream=0xfff4d7,red=0xc8443a,tau=2*Math.PI
const yaw=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a)
function finish(k,name){
  const m=k.finish(name)
  m.material.defines.SHORE_VIEW=1
  return m
}

// The unfinished versions occupy the same footprint as the completed tower.
function lighthouse({stage,name}){
  if(stage>=4){
    const mesh=makeBuilding(name)
    if(stage===4){
      const {position,paint,color}=mesh.geometry.attributes
      const blue=new T.Color(0x365766)
      for(let i=0;i<paint.count;i++)if(paint.getX(i)===4&&position.getY(i)>4.7){
        paint.setX(i,1)
        color.setXYZ(i,blue.r,blue.g,blue.b)
      }
    }
    return mesh
  }
  const k=workshop(),{round,box,beam}=k,{eased,sweep}=joinery(k)
  if(stage<2){
    for(let i=0;i<4;i++){
      const a=i*tau/4
      const point=t=>[1.5+1.28*Math.sin(a)+(2*t-1)*1.28*Math.cos(a),
        .52-.18*Math.sin(t*Math.PI),1.5+1.28*Math.cos(a)-(2*t-1)*1.28*Math.sin(a)]
      const [x,,z]=point(0)
      round(wood,x,.32,z,.085,.64,.073,8)
      round(brass,x,.54,z,.094,.084,.094,9)
      sweep(0xb58b53,[point(0),point(.25),point(.5),point(.75),point(1)],.028,6)
    }
    if(!stage){
      round(0xb58351,1.5,.014,1.5,1.07,.028,1.06,16)
      box(wood,1.5,.45,1.75,.093,.9,.12)
      eased(oak,1.5,.95,1.75,.98,.708,.11,.05)
      box(ink,1.5,.95,1.81,.851,.558,.014)
      for(let i=0;i<4;i++)box(i%2?cream:red,1.5,.788+i*.089,1.84,.246-i*.028,.089,.034)
      box(red,1.5,1.156,1.84,.32,.057,.034)
    }
  }
  if(stage>0){
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)
      eased((i+j)%3?stone:0x938a81,.6+i*.6,.049,.6+j*.6,.595,.1,.595,.028)
    if(stage===1){
      for(let j=0;j<3;j++)for(let i=0;i<3-j;i++)
        eased(stone,.82+i*.36+j*.18,.224+j*.247,1.21,.352,.244,.56,.048)
      for(let i=0;i<5;i++)box(i%2?oak:wood,1.67,.162+i*.115,1.943,1.716,.114,.318,yaw(i*.046))
    }
  }
  if(stage>=2){
    for(let j=0;j<3;j++)for(let i=0;i<22;i++){
      const a=(i+j*.5)*tau/22,r=1.17-j*.043
      box([stone,0xc3a589,0xdebf96][(i+j)%3],1.5+r*Math.sin(a),.21+j*.211,1.5+r*Math.cos(a),r*.28,.206,.287,yaw(a))
    }
    round(stone,1.5,.654,1.5,1.251,.194,1.19,32)
  }
  if(stage===3){
    for(let j=0;j<5;j++)round(j%2?red:cream,1.5,1.054+j*.613,1.5,1.126-.071*j,.614,1.055-.071*j,32)
    eased(ink,1.5,1.257,2.552,.675,1.062,.15,.058)
    for(const y of [.869,1.564])box(iron,1.5,y,2.636,.637,.07,.034)
    for(let i=0;i<8;i++){
      const p=(n,y)=>[1.5+1.32*Math.sin(n*tau/8),y,1.5+1.32*Math.cos(n*tau/8)]
      round(wood,...p(i,2.406),.057,4.753,.056,8)
      for(const h of [2.223,3.79,4.565])beam(oak,p(i,h),p(i+1,h),.079,h===3.79?.54:.085)
      beam(wood,p(i,2.223),p(i+1,3.79),.061)
    }
  }
  return finish(k,name)
}

function monument(a){
  const k=workshop(),{eased}=joinery(k)
  eased(0x898179,.5,.101,.5,.994,.208,.971,.035)
  eased(stone,.5,.341,.5,.794,.288,.766,.032)
  eased(0xd9c6a1,.5,.51,.5,.925,.107,.918,.022)
  eased(brass,.5,.338,.898,.779,.238,.048,.016)
  if(a.top?.avatar){
    k.round(0x765032,.5,.583,.5,.401,.04,.388,32)
    k.round(brass,.5,.602,.5,.389,.012,.384,32)
    for(const x of [.155,.845])k.leaf(0xf1c86b,x,.337,.927,.018,.018,.012)
  }
  const base=finish(k,a.name)
  if(a.top?.avatar)base.add(castPatron(a.top.avatar))
  return base
}
function nameplate(mesh,handle){
  if(!handle||typeof document==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=384;canvas.height=96
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  ctx.fillStyle='#63422a'
  ctx.fillRect(0,0,384,96)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='bold 58px system-ui,sans-serif'
  ctx.fillStyle='#ffde93'
  ctx.fillText(handle,192,45,322)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshBasicMaterial({map})
  mat.addEventListener('dispose',()=>map.dispose())
  const plaque=new T.Mesh(new T.PlaneGeometry(.736,.183),mat)
  plaque.position.set(.5,.338,.914)
  plaque.name='기여 1위 명판'
  mesh.add(plaque)
}

export function applyTown(world,frame){
  if(frame.map.id==='hall')world.drawWallFame=(k,x)=>{
    const record=frame.fame?.find(f=>f.tx===x&&f.ty===0)
    if(!record)return
    k.facade(x+.5,.977,0)
    award(k,{record,wall:true})
    k.facade(0,0,0)
  }
  for(const a of world.items){
    if(a.kind==='beacon'){
      a.stage=Math.min(5,Math.max(0,Math.floor(frame.vault?.stage??0)))
      a.h=[1.31,.81,.76,4.79,6.9,6.9][a.stage]
      a.liveBuild=lighthouse
    }else if(a.kind==='monument'){
      a.top=frame.vault?.top??null
      a.liveBuild=monument
      a.h=a.top?.avatar?2.01:.565
    }else if(a.name==='전시대'){
      const exhibit=frame.gallery?.exhibits.find(p=>p.tx===a.x&&p.ty===a.z)
      a.exhibit=exhibit?.species??null
      a.shiny=!!exhibit?.shiny
    }else if(a.name==='명예의 전당'){
      a.record=frame.fame?.find(f=>f.tx===a.x)??null
      a.drawLiveFame=award
    }else if(a.kind==='pad')a.active=!!frame.teleporterOn
  }
  return world
}

// Deactivated pads retain the same circular outlines, boarding front and
// collider. Do not hide a pad: the player must still be able to find it.
function portal(mesh){
  if(!mesh.userData.item.active){
    const k=workshop()
    k.round(0x98795c,1,.07,1,.984,.14,.951,32)
    k.round(iron,1,.142,1,.864,.061,.864,40)
    for(const r of [.269,.567,.767])
      k.piece(new T.TorusGeometry(r,.027,6,36),0x768582,1,.171,1,1,1,1,
        new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2))
    for(let i=0;i<12;i++){
      const a=i*tau/12
      k.leaf(brass,1+.917*Math.sin(a),.159,1+.917*Math.cos(a),.066,.039,.101,yaw(a))
    }
    const off=finish(k,'꺼진 순간이동기')
    mesh.geometry.dispose()
    mesh.material.dispose()
    mesh.geometry=off.geometry
    mesh.material=off.material
    mesh.name=off.name
    return
  }
  const pulse=new T.Mesh(new T.RingGeometry(.705,.737,48),
    new T.MeshBasicMaterial({color:0xc3fff5,transparent:true,depthWrite:false,side:T.DoubleSide}))
  pulse.rotation.x=-Math.PI/2
  pulse.position.set(1,.207,1)
  pulse.name='순간이동기 불빛'
  mesh.add(pulse)
  return t=>{
    const phase=(t*.67)%1
    pulse.position.y=.208+phase*.52
    pulse.material.opacity=Math.sin(phase*Math.PI)*.77
    pulse.scale.setScalar(1.04-phase*.25)
  }
}

function galleryLights(scene,theme){
  const look=THEME_LOOK[theme.id],{fx}=look
  const g=fx==='bubble'?new T.TorusGeometry(.049,.009,4,9):
    fx==='glint'||fx==='sparkle'?new T.OctahedronGeometry(.049):new T.IcosahedronGeometry(.037)
  const m=new T.MeshBasicMaterial({color:look.fxColor,transparent:true,opacity:.82,depthWrite:false})
  const sparks=new T.InstancedMesh(g,m,104)
  sparks.frustumCulled=false
  sparks.name='전시관 환경 · '+fx
  scene.add(sparks)
  const matrix=new T.Matrix4()
  const update=t=>{
    for(let i=0;i<sparks.count;i++){
      const a=i*13.783
      const phase=(i*.618+t*(fx==='firefly'?.079:.19))%1
      const y=fx==='snow'?1-phase:fx==='firefly'?.52+.17*Math.cos(t+a):phase
      const x=1.9+(i*9.423)%31+.357*Math.cos(a+t)
      const z=2+(i*7.217)%14+.22*Math.sin(t*.9+a)
      const size=Math.sin(Math.PI*phase)*(fx==='ember'?1.35:1)
      matrix.makeScale(size,size*(fx==='sparkle'||fx==='glint'?2.5:1),size)
      sparks.setMatrixAt(i,matrix.setPosition(x,.79+y*2.05,z))
    }
    sparks.instanceMatrix.needsUpdate=true
  }
  update(0)
  return update
}

export function drawTown(world,scene,time,frame){
  if(frame.map.id==='hall')mountFame(scene,frame.fame)
  if(frame.map.id==='hall2'&&frame.gallery?.theme?.light)
    return galleryLights(scene,frame.gallery.theme)
  // Resolve *after* terrain projection, so the light always stays on the pad.
  let tick
  for(const mesh of scene.children){
    const a=mesh.userData.item
    if(a?.kind==='pad')tick=portal(mesh)
    if(a?.kind==='monument')nameplate(mesh,a.top?.handle)
    if(a?.kind==='beacon'&&a.stage===5){
      const glow=new T.PointLight(0xffb847,4.3,5.5,1.42)
      glow.name='등실 불빛'
      glow.position.set(1.5,5.14,2.43)
      mesh.add(glow)
    }
  }
  return tick
}
