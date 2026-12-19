import {skyline} from './ranges-horizon.mjs'
import * as T from 'three'
import {waterfall} from './forest-falls.mjs'
import {workshop} from './hall.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {weatheredStone} from './strata.mjs'
import {randomStream} from './scenery.mjs'
import {channelHeight,stream,drainage,shelf,footbridges,deckAt,ease} from './watershed.mjs'

const {cos,sin,PI,abs,min,max,exp}=Math
const ash=[0x706461,0x796960,0x8c7764,0x97826f,0x786965],slate=[0x61667c,0x697891,0x798697,0x626578]
const pick=(a,r)=>a[Math.floor(r()*a.length)]
const stone=(k,snow,r,...p)=>weatheredStone(k,pick(snow?slate:ash,r),...p,r()*.4-.2,r()*16)

// A single stratified outcrop with a battered toe, a slanting bedding joint,
// ledges worn smooth by runoff and a separate mantle following the top rim.
export function outcrop(k,r,snow,x,z,rx,rz,lo,hi,cap=true,peak=false){
  const n=peak?19:13,phase=r()*6.28,tilt=.38*(r()-.5)
  const rim=Array.from({length:n},(_,i)=>{
    const a=(i+.27*r())*2*PI/n
    const rad=(.856+.153*r())/(sin(a)**4+cos(a)**4)**.17
    return [rx*rad*cos(a),rz*rad*sin(a),.089*sin(phase+a*2)+tilt*cos(a)+.052*r()]
  })
  const deep=hi-lo,lean=(r()-.5)*(peak?.74:.25)
  function band(profile,color,material,base){
    const pos=[],index=[],light=[]
    for(const [j,[h,w,tone]] of profile.entries())for(let i=0;i<n;i++){
      const [a,b,dip]=rim[i],rake=peak?.89:.7,u=h*lean*rx
      const v=h*(peak?-rz*.29:-rz*.072)
      pos.push(a*w+u,lo+deep*(h+dip*rake*min(1,h*2)*w)+base,b*w+v)
      light.push(tone*(1+.32*dip))
      if(j){
        const p=j*n+i,q=j*n+(i+1)%n
        index.push(p-n,p,q,q,q-n,p-n)
      }
    }
    const c=pos.length/3
    const [h]=profile.at(-1)
    pos.push(h*lean*rx,lo+deep*h+base+.034,peak?-h*rz*.29:-h*rz*.072)
    light.push(1.13)
    for(let i=0;i<n;i++)index.push(c,c-n+(i+1)%n,c-n+i)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(index);g.computeVertexNormals()
    k.piece(g,color,x,0,z,1,1,1,undefined,material,i=>light[i])
  }
  const joint=.26+r()*.23
  band(peak?[[0,1,.42],[.36,.89,.78],[.48,.63,.87],[.63,.61,.87],[.87,.39,1],[1,.19,1.1]]:
    [[0,1,.51],[.17,1.05,.74],[joint,.991,.9],[joint+.043,.853,.57],[joint+.082,.96,.88],
    [.78,.866,1],[.94,.77,1.03],[1,.59,1.12]],pick(snow?slate:ash,r),6,0)
  if(!cap)return
  band(peak?[[.71,.56,.77],[.79,.52,.83],[.95,.32,1],[1.02,.19,1.08]]:
    [[.856,.826,.51],[.916,.84,.82],[.981,.786,.98],[1.024,.58,1.03]],
    snow?0xe4edfb:pick([0x70933a,0x7f9e48,0x769746,0x628244],r),0,snow?.083:.046)
  if(peak)return
  if(!snow)for(let m=0;m<3;m++){
    const a=.8+r()*1.5,drop=.22+.46*r()
    const xi=x+rx*(lean+.72*cos(a)),zi=z+rz*(.74*sin(a)-.07)
    const top=hi+deep*(.089*sin(phase+a*2)+tilt*cos(a))*.44
    for(let j=0;j<5;j++){
      const f=j/4
      k.leaf(j===4?0x527430:j%2?0x819940:0x668738,xi+.054*sin(j+m),top-.084-f*drop,zi+.09*f,
        .17-.082*f,.191-.08*f,.174-.077*f)
    }
  }
  for(let j=0;j<5;j++){
    const a=r()*PI*2,rad=.33+r()*.37,u=rx*(cos(a)*rad+lean),v=rz*(sin(a)*rad-.08)
    const y=hi+.048+deep*(.089*sin(phase+a*2)+tilt*cos(a))*.35
    k.leaf(snow?0xdbeaf8:j%2?0x94af58:0x658637,x+u,y,z+v,min(.32,rx*.23),.088+r()*.092,.196)
  }
}
function mount(scene,k,name,models,cover=false){
  const m=landscapePaint(k.finish(name))
  m.userData.terrain=true
  scene.add(m)
  if(cover){
    m.userData.item={kind:'rock',name}
    models.push(m)
  }
  return m
}
function crags(world,scene,models,r){
  const {id,tiles}=world,snow=id==='summit',lake=id==='lake'
  // Staggered crests in the middle distance. Leave a saddle over the
  // mountain trail and a V at the head of the cataract.
  const far=workshop()
  skyline(far,id)
  for(let u=-15;u<65;){
    const w=4.6+4*r(),x=u+w*.5
    u+=w
    const throat=lake&&abs(x-29)<5||id==='river'&&abs(x-23)<6
    const h=throat?5.7:7+7*r()+(snow?5:0)
    if(!throat&&abs(x-2-(lake?46:25))>w*.88+2.1)outcrop(far,r,snow,x-2,-5.7,w*.79,4.8,0,h*.64,true)
  }
  if(snow||lake)for(const side of [-1,1])for(let i=0;i<6;i++){
    const x=side===1?56+r()*4:-8-r()*4,z=3+i*7.5
    outcrop(far,r,snow,x,z,7+r()*2,6+r()*3,0,(snow?6:3)+r()*7,true,true)
  }
  if(lake){
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const u=29+side*(2.08+.29*r()),v=1.32-i*.866
      outcrop(far,r,false,u,v,.947,.864,3.16,4.73+r()*.93,true)
    }
    for(let j=0;j<23;j++){
      const x=5+j*1.65
      if(abs(x-29)<3.2)continue
      outcrop(far,r,false,x,-.54-r()*.68,1.42,1.74,2.12,4.57+2.18*r(),true)
    }
  }
  if(id==='river'){
    for(const [x,z,w,d,h] of [[19.46,.42,1.2,1.93,4.25],[19.54,2.29,.69,1.28,3.45],
      [23.14,.38,.73,1.43,3.64],[22.81,3.46,.89,.42,2.64],[26.98,.58,1.02,1.17,3.71],
      [28.98,2.01,1.05,1.28,3.57]]){
      // The live mill occupies the western shelf of the falls.
      if(!world.live||x>20)outcrop(far,r,false,x,z,w,d,1.04,h)
    }
  }
  mount(scene,far,'먼 산의 안부와 능선',models)
  const ridge=(i,j)=>['ridge','frost'].includes(tiles[j]?.[i])
  // Group uninterrupted runs of bedrock into buttresses of unlike lengths.
  // Explicit breaks reserve the full width of the trail and the watercourse.
  for(const [j,depth] of (snow?[[0,4],[39,2],[45,2]]:lake?[[0,3],[3,4],[36,2],[42,2]]:[[0,2],[3,1]])){
    const flank=j>=35,k=workshop()
    const occupied=i=>{
      const u=i+.5
      for(let v=j;v<j+depth;v++)if(stream(id,u,v+.5)?.dist<.28)return false
      return ridge(i,j)
    }
    for(let begin=0;begin<48;){
      if(!occupied(begin)){begin++;continue}
      let end=begin+1
      while(end<48&&occupied(end))end++
      for(let start=begin;start<end;){
        let len=min(end-start,1.42+2.67*r())
        if(end-start-len<1.03)len=end-start
        const x=start+len*.5
        let size=1
        while(size<depth&&ridge(Math.floor(x),j+size))size++
        const v=j+size*.51,rx=len*.541,rz=size*.54
        const ridgeLine=.49+.31*sin(.427*x+.61*j)+.22*cos(x*.691-j*.31)
        const foot=shelf(id,v+rz)+(flank?.42:-.16)
        const crown=flank?shelf(id,v-rz)+.92+1.16*ridgeLine+.25*r():
          shelf(id,v)+(id==='river'?1.32:2.18)+ridgeLine*(snow?3.7:2.22)+.32*r()-(j===3?.81:0)
        outcrop(k,r,snow,x,v,rx,rz,foot,crown,r()>.13)
        for(let m=0;m<len*1.16;m++){
          const a=x+(r()-.5)*len*.82,b=v+rz*.76+r()*.21
          if(stream(id,a,b)?.dist<.19)continue
          const rad=.19+.411*r()
          stone(k,snow,r,a,foot-.12,b,rad,(.59+1.19*r())*rad+.3,rad*.89)
        }
        start+=len
      }
      begin=end
    }
    mount(scene,k,flank?'고갯길 암반과 너덜':'절리와 바위턱',models,true)
  }
}

// A shallow segmental arch in the old pack trail. Each stone has a tapered
// inner face and a flat bed under the coping. No pier in the current.
function stoneSpan(k,id,x,z,w,d){
  const r=randomStream(6312),top=t=>deckAt(id,x+t,z)
  const cut=[0x998270,0xaa957e,0x927f70,0xb29e88,0xa48b72]
  const n=15
  for(let i=0;i<n;i++){
    const a=w*(i/n-.5),b=w*((i+1)/n-.5),t=(a+b)/2
    const core=u=>u*.799
    const soffit=u=>shelf(id,z)+.542-1.02*(u*2/w)**2
    const shape=new T.Shape()
    shape.moveTo(core(a),soffit(a))
    shape.lineTo(a,top(a)-.107)
    shape.lineTo(b,top(b)-.107)
    shape.lineTo(core(b),soffit(b))
    shape.closePath()
    const depth=d-.134+.044*r()
    const g=new T.ExtrudeGeometry(shape,{depth,bevelSize:.008,bevelThickness:.019,bevelSegments:2})
    k.piece(g,i===7?0xcdaf88:pick(cut,r),x,0,z-depth/2)
    g.dispose()
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.atan2(top(b)-top(a),b-a))
    k.box(pick([0xd6bf9a,0xb89a7e,0xc6ab8c],r),x+t,top(t)-.061,z,b-a-.008,.122,d+.064,q)
    for(const sign of [-1,1]){
      const edge=z+sign*.46,h=.205+.026*r()
      if(k.flushSides){
        k.box(pick(cut,r),x+t,top(t)-.034,edge,b-a-.007,.112,.139,q)
        continue
      }
      k.box(pick(cut,r),x+t,top(t)+h*.5,edge,b-a-.007,h,.139,q)
      k.box(0xd7c19e,x+t,top(t)+h+.028,edge,b-a-.005,.059,.175,q)
      if(i%7===0){
        k.box(0x8a7766,x+t,top(t)+.208,edge,.219,.458,.202)
        k.box(0xd4b892,x+t,top(t)+.457,edge,.274,.084,.256)
      }
      if(i<4||i>10)k.leaf(0x809243,x+t,top(t)-.128,edge+sign*.024,.128,.054+r()*.102,.058)
    }
  }
}
function crosswalk(k,id,r,x,z,w,d,style){
  if(style==='stone')return stoneSpan(k,id,x,z,w,d)
  const snow=id==='summit'
  const y=t=>shelf(id,z)+(snow?.8:.74)+.108*(1-4*t*t/(w*w))
  const n=Math.ceil(w/.24)
  for(let i=0;i<n;i++){
    const u=w*((i+.5)/n-.5),v=d+.067*r()
    const angle=Math.atan(-.864*u/w**2)
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle)
    k.box(pick([0xac7048,0xc48754,0xd59961,0xbc8057],r),x+u,y(u)-.064,z,w/n-.013,.126,v,q)
    for(const side of [-1,1]){
      k.round(0x493934,x+u,y(u),z+side*(d*.5-.16),.024,.018,.024,6)
      if(snow&&r()>.46)k.leaf(0xe4f1f6,x+u,y(u)+.015,z+side*d*.451,w*.18/n+.095,.038,.128)
    }
  }
  for(const sign of [-1,1]){
    const v=z+sign*(d*.5-.08)
    for(let i=0;i<2;i++){
      const a=w*(i-1)*.5,b=w*i*.5
      k.beam(0x604034,[x+a,y(a)-.2,v],[x+b,y(b)-.2,v],.123,.17)
    }
    if(k.flushSides)continue
    for(const sign of [-1,1]){
      const u=sign*(w*.5-.38)
      k.beam(0x84502f,[x,y(0)+.436,v],[x+u,y(u)+.442,v],.078)
      k.beam(0xd59851,[x,y(0)+.481,v],[x+u,y(u)+.487,v],.038,.066)
      for(let j=0;j<4;j++){
        const a=u*j/4,b=u*(j+1)/4
        const h=t=>y(t)+.247-.177*sin(PI*t/u)
        k.beam(0xc99b6a,[x+a,h(a),v],[x+b,h(b),v],.036)
      }
    }
    k.round(0x634230,x,y(0)+.16,v,.079,.747,.072,9)
    for(const s of [-1,1]){
      const u=s*(w*.5-.38)
      k.round(0x75503c,x+u,y(u)-.104,v,.088,1.29,.076,9)
      for(let j=0;j<3;j++)k.round(0xbd965e,x+u,y(u)+.051+j*.037,v,.09,.033,.09,9)
      k.round(snow?0xe7edf3:0xdda065,x+u,y(u)+.546,v,.088,.035,.067,9)
    }
  }
}
function riparian(k,id,r){
  const snow=id==='summit'
  for(const seg of drainage[id].segments){
    if(r()>.39)continue
    const side=r()>.5?1:-1
    const x=seg.x+side*seg.dz*(seg.r+.076),z=seg.z-side*seg.dx*(seg.r+.076)
    if(z<.6||deckAt(id,x,z)!=null||id==='river'&&z<3.83)continue
    const y=channelHeight(id,z)
    for(let j=0;j<3;j++){
      const rad=.073+.163*r()
      const u=x+(r()-.5)*.47,v=z+(r()-.5)*.47
      stone(k,snow,r,u,y-.053,v,rad,.14+rad*.84,rad*1.27)
    }
  }
  for(const [name,...values] of footbridges)if(id===name)crosswalk(k,id,r,...values)
}
export function mountainScenery(world,scene,time){
  const {id}=world,models=[]
  if(!['river','lake','summit'].includes(id))return models
  const r=randomStream(15331+id.length)
  crags(world,scene,models,r)
  const k=workshop()
  // These are raised sections of open source paths. Preserve the arch
  // and boards but leave both sides clear for diagonal crossings.
  k.flushSides=!!world.live
  riparian(k,id,r)
  if(id==='lake'){
    // Reuse the divided curtain and spray, fitted to this narrower drop.
    // Both ends submerge into the terrain channel rather than a flat decal.
    const spray=waterfall(time,false),g=spray.geometry
    g.translate(-23.5,0,-4.62);g.scale(.693,.594,1.04);g.translate(29,2.039,2.43)
    spray.name='산 호수 · 두 갈래 물보라'
    spray.userData.terrain=true
    scene.add(spray)
    for(const [x,z,w,d,h] of [[26.87,1.37,1.3,2.4,6.3],[31.5,1.6,1.74,2.25,5.79],
      [27.02,3.25,.947,1.21,4.48],[30.91,3.37,.88,1.52,4.59],
      [27.21,4.13,.72,.78,3.51],[30.1,4.25,.45,.64,2.75]]){
      outcrop(k,r,false,x,z,w,d,1.85,h,true)
    }
    for(let j=0;j<27;j++){
      const side=j%2?1:-1,rad=.11+r()*.32
      stone(k,false,r,29+side*(1.04+r()*2.1),1.94,4.56+r()*1.52,rad,rad*1.67,rad*1.13)
    }
  }
  mount(scene,k,'산개울의 징검바위와 나무다리',models)
  return models
}
