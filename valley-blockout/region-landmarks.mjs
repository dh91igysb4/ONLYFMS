import {millWheel,cabinCraft,watchKit,campGear,springCraft} from './range-craft.mjs'
import * as T from 'three'
import {workshop} from './hall.mjs'
import {propLibrary,randomStream} from './scenery.mjs'
import {floorAt} from './layout.mjs'
import {forestCampTypes,makeForestCamp} from './forest-camp.mjs'
import {coastalLandmark} from './sea-lodge.mjs'
import {liveAnchor} from './region-lots.mjs'
import {shadeTree} from './flora-sculpt.mjs'
import {landscapePaint} from './coast-paint.mjs'

const {PI,sin,cos}=Math,turn=PI*2
const ink=0x593226,wood=0xad6032,gold=0xca823d,cream=0xffe4be,honey=0xe8af65,
  red=0xc3452f,bronze=0x714334,iron=0x334050,snow=0xe7f5ff,lit=0xffdc70
const spin=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
const tilt=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),a)
const yaw=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a)
const upright=tilt(PI/2)
const sides=[-1,1]
function light(k,x,y,z){
  k.box(ink,x,y,z,.26,.43,.26)
  k.box(lit,x,y,z,.28,.28,.28)
  for(const s of sides)k.box(iron,x+.1*s,y,z+.144,.035,.31,.028)
  k.round(iron,x,y+.24,z,.247,.13,.071,4,yaw(PI/4))
}
function stack(k,x,y,z,n){
  for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){
    const u=x+.35*(j-(n-1-i)/2),v=y+.18+i*.305,w=z+.081*sin(j*7+i*5)
    k.round(j%2?bronze:ink,u,v,w,.178,.89,.173,9,upright)
    k.round(honey,u,v,w+.452,.143,.019,.143,9,upright)
    k.round(gold,u,v,w+.465,.069,.014,.079,8,upright)
  }
}
function roof(k,x,y,z,r,d,h,colors){
  const run=Math.hypot(r,h)
  for(const s of sides){
    const q=spin(-s*Math.atan2(h,r))
    k.box(ink,x+s*r/2,y+h/2-.094,z,run,.16,d,q)
    const rows=Math.ceil(run*3.5),cols=Math.ceil(d/.39)
    for(let a=0;a<rows;a++)for(let b=0;b<cols;b++){
      const t=(a+.5)/rows
      k.box(colors[(a*7+b*17+a*b)%colors.length],x+s*(t*r+.055),y+(1-t)*h+.04,z+d*((b+.5)/cols-.5),
        run/rows+.034,.096,d/cols+.008,q)
    }
    for(const f of sides)k.box(wood,x+s*r/2,y+h/2-.032,z+f*d*.5,run+.11,.137,.128,q)
    k.box(ink,x+s*r,y-.028,z,.12,.13,d+.18)
  }
  k.box(colors[0],x,y+h+.097,z,.23,.17,d+.2)
}
function cabin(k,alpine){
  const {box,beam,round}=k
  const x=alpine?0:-.67,z=-.09,w=alpine?4.44:3.27,h=alpine?2.21:2.37
  box(0x65565b,x,.17,z,w+.09,.52,2.72)
  for(let i=0;i<11;i++){
    const a=x+(i-5)*w/11
    box(i%2?0xa99382:0x887977,a,.21,1.32,w/11-.021,.35,.23)
  }
  box(alpine?wood:cream,x,h/2+.16,z,w,h-.29,2.63)
  for(let j=0;j<(alpine?10:3);j++){
    const y=.39+j*.193
    box(j%2?wood:gold,x,y,1.245,w,.186,.113)
    for(const s of sides)box(wood,x+s*w/2,y,z,.08,.182,2.78)
  }
  for(const s of sides){
    box(ink,x+s*(w/2-.05),h*.5,1.27,.151,h,.17)
    box(wood,x+s*(w/2-.05),h*.5,1.375,.112,h,.097)
    box(ink,x,h-.13,z+1.345*s,w+.3,.18,.18)
  }
  const rise=alpine?1.93:1.56
  for(let i=0;i<11;i++)box(i%2?wood:gold,x,h+.157*i,1.136,Math.max(.09,w*(1-i*.145/rise)),.171,.22)
  box(ink,x,h+rise/2,1.325,.16,rise,.18)
  for(const s of sides)beam(ink,[x+s*.98,h,1.32],[x,h+rise*.61,1.32],.125)
  roof(k,x,h,z,w/2+.42,3.37,rise,alpine?[snow,0xd3e6f9,0xf2f9ff,0xc1d8f2]:[0xab3929,0xc45330,0xcc5c37,0xbc482b])
  const cx=x-w*.31
  box(0x804434,cx,h+rise*.61,-.6,.57,1.41,.57)
  for(let i=0;i<4;i++)box(0xaf6242,cx,h+rise*.61+.19*i,-.6,.59,.116,.58)
  box(ink,cx,h+rise*.61+.71,-.6,.72,.16,.72)
  box(alpine?snow:0x65352c,cx,h+rise*.61+.81,-.6,.71,.084,.72)
  box(iron,cx,h+rise*.61+.87,-.6,.39,.063,.39)
  const door=x+(alpine?0:-.48)
  box(ink,door,1,1.366,1.04,1.96,.17)
  for(let j=-2;j<=2;j++)box(j%2?wood:gold,door+j*.166,1,1.465,.161,1.76,.069)
  for(const y of [.45,1.49])box(ink,door,y,1.55,.91,.105,.08)
  box(0xffb640,door+.29,.99,1.58,.09,.105,.09)
  for(const u of alpine?[x-1.4,x+1.4]:[x+.78]){
    box(ink,u,1.35,1.36,1.008,1.036,.163)
    box(alpine?lit:0x427c8b,u,1.35,1.46,.832,.826,.055)
    box(wood,u,1.35,1.515,.067,.913,.078)
    box(wood,u,1.35,1.515,.943,.08,.078)
    box(alpine?snow:gold,u,.816,1.49,1.057,.119,.25)
    for(const s of sides)box(alpine?red:0x337462,u+s*.6,1.35,1.405,.21,.856,.087)
  }
  light(k,door-.69,1.64,1.56)
  for(let i=0;i<2;i++)box(0x8b7163,door,.166-i*.094,1.57+.221*i,1.36,.158,.33)
  cabinCraft(k,alpine?'lodge':'mill')
  if(alpine){
    for(let i=0;i<13;i++)k.leaf(snow,-2.41+i*.4,2.27+rise*(1-Math.abs(i-6)/6),1.587,.284,.147,.22)
    return
  }
  // Paddle wheel over the lower bank. The axle and both outer rims are
  // separate from the plaster mill so the whole wheel can turn.
  box(ink,1.69,.104,.84,1.54,.22,1.66)
  for(const s of sides)box(wood,1.69+s*.57,.32,1.24,.18,1.26,.21)
  round(iron,1.69,.42,1.64,.136,1.04,.136,9,upright)
}
function camp(k,type){
  const {box,beam,round}=k,tent=type==='camp',dark=type==='watch'
  const w=dark?2.74:3.54
  if(tent||type==='timber'){
    const h=tent?2.15:1.65
    for(const s of sides){
      const q=spin(-s*Math.atan2(h,w*.46))
      box(tent?0xd87431:0x37746b,s*w*.23,h*.5,0,Math.hypot(h,w*.46),.084,2.55,q)
      for(const j of [-1.2,-.86,.92,1.2])box(j===-.86?red:cream,s*w*.23,h*.5,j,Math.hypot(h,w*.46),.104,.098,q)
      for(const f of sides){
        beam(ink,[s*w*.45,0,f*1.25],[-s*.177,h+.24,f*1.25],.094)
        beam(honey,[0,h,f*1.16],[s*(w*.52),.1,f*1.14],.04)
      }
    }
    for(let i=0;i<14;i++)box(0x513533,0,h*(i+.5)/14,1.06,w*.87*(14-i)/14,h/14+.023,.086)
    if(tent){
      for(let i=0;i<4;i++)box(i%2?0xd95337:cream,.96,.05,1.2+i*.155,.83,.06,.151)
      light(k,-1.18,.35,1.31)
      campGear(k)
    }else stack(k,.04,0,1,4)
    return
  }
  const y=dark?2.19:1.92
  for(let i=0;i<12;i++)box(i%2?wood:gold,(i-5.5)*w/12,.14,0,w/12-.013,.16,2.29)
  for(const s of sides)for(const f of sides){
    const x=s*(w*.5-.18),z=f*.97
    round(ink,x,y/2-.13,z,.119,y+.6,.105,8)
    beam(wood,[x,y-.48,z],[x-s*.48,y,z],.104)
  }
  for(let i=0;i<3;i++)box(i%2?wood:gold,0,.43+i*.195,-.99,w,.15,.13)
  if(dark){
    roof(k,0,y,0,w*.5+.36,2.83,1.08,[0x356b66,0x429180,0x49877c])
    light(k,1.07,1.44,1.12)
    watchKit(k)
  }
}
function small(k,type){
  const {box,round,beam,leaf}=k
  if(type==='well'){
    for(let j=0;j<4;j++)for(let i=0;i<12;i++){
      const a=turn*(i+j*.5)/12
      box([0x786574,0xa18b82,0xb9a597][(i*7+j)%3],sin(a)*.71,.084+j*.155,cos(a)*.71,.36,.147,.225,yaw(a))
    }
    round(0x346477,0,.17,0,.643,.04,.643,12)
    for(const s of sides)box(ink,s*.74,1,0,.13,2,.16)
    box(gold,0,1.47,0,1.889,.118,.147)
    box(0xab7f49,.19,1,0,.047,1,.047)
    round(wood,.19,.87,0,.168,.28,.222,9)
    roof(k,0,1.91,0,.99,1.53,.66,[0x416b86,0x57889b,0x3f6681])
  }else if(type==='spring'){
    for(let i=-7;i<=7;i++){
      const y=1.12+cos(i*.7)*.14
      round(i%2?gold:0xca9349,i*.215,y/2,-.54,.107,y,.09,7)
      round(snow,i*.215,y,-.54,.114,.081,.086,7)
    }
    for(const s of sides)box(ink,0,.67+s*.26,-.414,3.18,.086,.083)
    round(wood,0,.53,.228,.182,1.05,.148,9)
    round(0xc7ae54,0,1.055,.24,.142,1.87,.143,8,tilt(1.71))
    springCraft(k)
    for(let i=0;i<10;i++)leaf(snow,i*.29-1.36,1.201+.11*cos(i*.56),-.54,.226,.122,.189)
  }else if(type==='lantern'){
    round(0x56607b,0,.38,0,.371,.977,.214,7)
    box(iron,0,.958,0,.61,.56,.61)
    for(const s of sides)box(lit,.104*s,.99,.32,.15,.351,.065)
    round(snow,0,1.411,0,.655,.398,.13,4,yaw(PI/4))
    leaf(snow,0,1.641,0,.165,.167,.165)
  }else if(type==='logs')stack(k,0,0,0,5)
  else if(type==='stump'){
    round(ink,0,.293,0,.467,.602,.37,9)
    round(honey,0,.601,0,.331,.034,.33,9)
    round(gold,0,.632,0,.205,.027,.201,9)
    box(iron,.063,.738,0,.46,.28,.124,spin(-.48))
    beam(wood,[.096,.741,0],[.641,1.51,.058],.103)
  }else{
    box(ink,0,.84,0,.145,1.76,.157)
    if(type==='flag'){
      box(red,.26,1.532,0,.571,.432,.06)
      box(snow,.25,1.543,.04,.551,.089,.055)
    }else{
      for(const s of sides){
        box(gold,.118*s,1.26+s*.207,0,1.05,.349,.127)
        for(const f of sides)beam(cream,[.21*s,1.26+s*.207+f*.11,.085],[.41*s,1.26+s*.207,.085],.069)
      }
    }
  }
}

// A level bearing surface over a sloping ledge, or piles and planks over
// permanent water. Keep the support rigid with its model during projection.
function foundation(mesh,w,d,water){
  const k=workshop()
  if(water){
    const n=Math.ceil(w/.29)
    for(let i=0;i<n;i++)k.box(i%3?wood:gold,(i+.5)*w/n-w/2,-.06,0,w/n-.013,.12,d)
    for(const s of sides){
      k.box(ink,0,-.158,s*(d/2-.21),w-.08,.14,.137)
      for(const t of sides)k.round(bronze,t*(w/2-.22),-.58,s*(d/2-.21),.113,.97,.096,7)
    }
    mesh.position.y+=.39
  }else{
    k.box(0x786462,0,-.68,0,w,1.36,d)
    const n=Math.ceil(w/.55)
    for(let i=0;i<n;i++)k.box(i%2?0xa89383:0x998274,(i+.5)*w/n-w/2,-.167,d/2,w/n-.012,.34,.126)
  }
  const base=k.finish(water?'수상 데크':'석축')
  base.scale.set(1,1,1).divide(mesh.scale)
  base.material.defines.SHORE_VIEW=1
  mesh.add(base)
}

function fitLiveSite(mesh,a){
  // The source collision sites are narrower than the walk-through lots.
  const {type,w,d}=a
  if(type==='mill'){
    mesh.scale.multiply(new T.Vector3(.50,.72,.464))
    mesh.position.x-=.18
    mesh.position.z-=.09
    mesh.position.y-=.064
  }else if(type==='spring'){
    mesh.rotation.y=-PI/2
    mesh.scale.set(.94,.86,.68)
    mesh.position.x+=.30
  }else if(type==='camp'||type==='lodge'){
    if(type==='camp'){
      mesh.scale.multiply(new T.Vector3(.96,.91,.75))
      mesh.position.z-=.09
    }else mesh.scale.multiply(new T.Vector3(.80,.84,.54))
    foundation(mesh,w*.81,1.41,false)
  }else if(type==='boat')mesh.position.y-=.18
  else if(d>1){
    if(type==='timber')mesh.scale.multiplyScalar(.88)
    if(type==='net')mesh.scale.multiplyScalar(.85)
    if(type==='shade')mesh.position.y+=.18
    foundation(mesh,type==='net'?w+.22:w-.2,d-.42,true)
  }else if(type==='stump'||type==='lantern')mesh.scale.multiplyScalar(.58)
  else if(type==='logs')mesh.scale.set(.66,.64,.48)
  else if(type==='bench')mesh.scale.multiplyScalar(.70)
  else mesh.scale.multiplyScalar(.82)
}

export function landmarks(world,scene){
  const models=[],prop=propLibrary(),moving=[],rand=randomStream(1214)
  for(const a of world.items){
    if(a.kind!=='landmark')continue
    const {type,x,z,w,d}=a
    const y=floorAt(world,a),[u,v]=a.liveSite&&d===1?liveAnchor(world,a):[x+w/2,z+d/2]
    let mesh,pivot
    const grove=a.liveSite&&['oak','blossom','broadleaf'].includes(type)
    if(grove){
      // Plant directly in the source tree footprint. The tour version
      // includes a two- or three-tile stone planter around these trunks.
      const k=workshop()
      k.rand=randomStream(311+x*17+z*937)
      k.landscape=true
      shadeTree(k,type==='oak'?0:type==='blossom'?3:1,type==='oak'?.82:.72)
      mesh=landscapePaint(k.finish(a.name),true)
      mesh.position.set(u,y,v)
    }else if(world.id==='forest'&&forestCampTypes.includes(type)){
      mesh=makeForestCamp(type)
      if(type==='bench')mesh.rotation.y=Math.PI-.19
      mesh.position.set(u,y,v)
    }else if(['bench','oak','broadleaf','blossom','lamp','fence'].includes(type)){
      const key=type==='lamp'?'lantern':type
      mesh=prop(key,Math.floor(rand()*2)).clone()
      mesh.scale.setScalar(type==='blossom'?(['river','lake'].includes(world.id)?.69:1.24):type==='oak'?(world.id==='lake'?.74:.93):1)
      mesh.position.set(u,y,v)
      // Banners do not move the foot of the post.
      pivot=a.liveSite?new T.Vector3(w/2,0,d/2):mesh.geometry.boundingBox.getCenter(new T.Vector3())
    }else{
      const kit=workshop()
      if(type==='lodge'||type==='mill')cabin(kit,type==='lodge')
      else if(['shade','fishrack','net','boat'].includes(type))coastalLandmark(kit,world,a)
      else if(['camp','timber','watch'].includes(type))camp(kit,type)
      else small(kit,type)
      if(a.liveSite&&type==='spring'){
        // Collect the flowing spout on the same rock shelf, clear of
        // the original spring and its fishing bank.
        kit.round(0x676272,0,.095,1.30,.45,.41,.54,11)
        kit.round(0x60bbc2,0,.31,1.30,.46,.036,.46,11)
        for(let i=0;i<11;i++){
          const a=turn*i/11
          kit.leaf(i%2?0x8e8b93:0xa0a0aa,.486*sin(a),.304,1.30+.486*cos(a),.165,.099,.14)
        }
        kit.leaf(0xd0f5f6,0,.338,1.31,.14,.053,.115)
      }
      mesh=kit.finish(a.name);mesh.position.set(u,y,v)
      if(type==='lodge')mesh.scale.set(.88,1,.84)
      if(type==='camp')mesh.scale.set(.91,1,.715)
      if(type==='mill'){
        mesh.scale.set(.924,1,.952)
        mesh.position.x+=.12
        const rotor=millWheel()
        rotor.position.set(1.69,.42,1.78)
        rotor.scale.setScalar(1.12)
        mesh.add(rotor)
        moving.push(t=>rotor.rotation.z=-.44*t)
      }
    }
    if(a.liveSite&&!grove)fitLiveSite(mesh,a)
    if(pivot){
      mesh.position.x-=pivot.x*mesh.scale.x
      mesh.position.z-=pivot.z*mesh.scale.z
    }
    mesh.material.defines.SHORE_VIEW=1
    mesh.userData.item=a;models.push(mesh);scene.add(mesh)
  }
  return {models,animate:t=>moving.forEach(f=>f(t))}
}
