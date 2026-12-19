import * as T from 'three'
import {sculpt} from './catch-finfish.mjs'
import {SEASON_FISH_ART,SEASON_FISH_IDS} from '../src/games/fishing/fishArtSeason.ts'

export const seasonIds=SEASON_FISH_IDS
const {cos,sin,sqrt,abs,pow,PI,max,min}=Math,tau=PI*2
const {lerp,clamp,smoothstep}=T.MathUtils
const mix=(a,b,t)=>a.clone().lerp(b,clamp(t,0,1))

// Eleven transverse stations. Half depth, half beam and centreline are
// measured in thousandths of total length. The bill is separate from the head.
const sections={
  discus:[-.48,.303,
    [12,140,218,272,291,282,252,198,112,54,46],
    [7,43,65,82,89,84,71,56,43,27,20],
    [-9,-5,1,5,6,2,0,-7,-12,-14,-14]],
  coho:[-.494,.347,
    [8,52,82,104,111,106,95,76,51,34,27],
    [8,40,59,72,75,72,62,45,29,19,13],
    [-13,-9,-2,5,10,11,10,4,1,-3,-3]],
  bowfin:[-.481,.297,
    [13,75,94,105,106,97,89,78,65,51,42],
    [7,63,80,84,81,76,66,54,44,34,24],
    [-18,3,9,7,3,0,-4,-7,-9,-6,-3]],
  croaker:[-.483,.328,
    [10,70,122,146,151,143,122,95,67,44,35],
    [8,48,74,87,92,86,74,57,42,25,16],
    [-28,-2,13,22,20,17,14,8,2,-2,-2]],
  sailfish:[-.294,.338,
    [5,32,51,67,72,70,59,44,29,17,9],
    [5,25,40,48,50,47,40,29,17,10,7],
    [-6,-1,7,10,13,13,9,4,0,-1,0]],
  'striped-flounder':[-.467,.313,
    [15,99,152,192,211,212,191,152,94,48,35],
    [6,31,43,53,54,52,46,37,27,21,13],
    [-34,-13,1,12,12,7,4,0,-5,-7,-7]],
}
function sample(a,t){
  const p=clamp(t,0,1)*(a.length-1),i=Math.min(a.length-2,Math.floor(p)),u=p-i
  const b=a[i],c=a[i+1],m=(c-(a[i-1]??b))*.5,n=((a[i+2]??c)-b)*.5
  return .001*(lerp(b,c,u*u*(3-2*u))+u*(1-u)*(m*(1-u)-n*u))
}

export function seasonalFish(id,detail=false){
  if(!seasonIds.includes(id))throw RangeError(id)
  const [nose,tail,depths,beams,offsets]=sections[id]
  const disk=id==='discus',salmon=id==='coho',bow=id==='bowfin',drum=id==='croaker'
  const sail=id==='sailfish',flat=id==='striped-flounder'
  const {grid,bead,vein,finish}=sculpt()
  const color=s=>new T.Color(SEASON_FISH_ART['fish-'+id].palette[s])
  const ink=color('k'),back=color(bow?'t':sail?'r':flat?'d':'B'),side=color('b')
  const cream=flat?new T.Color(0xffe7c4):color('w'),fin=color(bow?'t':'f')
  const accent=disk?color('l'):salmon?color('r'):sail||flat?color('s'):bow?new T.Color(0xd2ac53):new T.Color(0xe3ce97)
  const eyeDark=new T.Color(0x111626),glint=new T.Color(0xfff7dd)
  const X=t=>lerp(nose,tail,t),H=t=>sample(depths,t),W=t=>sample(beams,t),Y=t=>sample(offsets,t)
  const Z=(t,y)=>W(t)*sqrt(max(0,1-y*y))
  const skin=(t,y,s,offset=0)=>[X(t),Y(t)+H(t)*y,s*(Z(t,y)+offset)]
  const belly=flat?new T.Color(0xead7af):cream
  function pigment(t,y,s){
    if(flat&&s<0)return mix(belly,side,.14+.14*y)
    let base=mix(mix(belly,side,smoothstep(y,-.86,-.21)),back,smoothstep(y,.06,.97))
    if(disk){
      base=mix(base,new T.Color(0xffab4c),.65*(1-y*y))
      const u=cos(36*t+sin(y*6+3*t)*.59+.34*sin(13*y))
      if(t>.13)base=mix(base,fin,smoothstep(u,.1,.95)*.68)
      if(t>.2)base=mix(base,accent,smoothstep(u,.88,1)*.25)
    }
    if(salmon)base=mix(base,accent,.91*smoothstep(.22-abs(y+.135+.095*sin(t*6)),0,.15))
    if(bow||flat){
      const v=sin(24*t+1.6*sin(7*y))+cos(17*y-7*t)+.55*sin(53*t+13*y)
      base=mix(base,ink,(bow?.25:.17)*smoothstep(v,-.7,1.7))
      if(flat&&t>.17)base=mix(base,back,.94*smoothstep(cos(t*30+sin(y*5)*.26),.23,.72))
    }
    if(sail)base=mix(base,new T.Color(0x40c5dd),.63*smoothstep(cos(84*t-2*y),.32,.95)*(1-y*y))
    const scales=cos(123*t+cos(26*y))*.5+.5
    return mix(base,glint,.048*scales*smoothstep(t,.2,.3)*(1-y*y))
  }
  grid(detail?116:58,detail?42:26,(t,v)=>{
    const y=sin(tau*v),s=cos(tau*v)
    return [X(t),Y(t)+H(t)*y,W(t)*s,pigment(t,y,s)]
  },false,true)
  for(const end of [0,1])grid(4,20,(u,v)=>{
    const r=cos(PI*u/2)
    return [X(end)+(end?.017:-.009)*sin(PI*u/2),Y(end)+H(end)*r*sin(tau*v),W(end)*r*cos(tau*v),end?fin:side]
  },!end,true)

  // Inset coloured bands follow the curved skin continuously. Keep the
  // turquoise markings crisp even on the low tessellation in the harbour.
  if(disk)for(const s of [-1,1])for(let i=0;i<4;i++){
    grid(detail?52:22,4,(u,v)=>{
      const y=1.96*u-.98
      const t=(tau*(i+2)-sin(y*6+1.44)*.58-.34*sin(13*y))/36+.023*(v-.5)
      const p=skin(t,y,s,.0023)
      return [...p,mix(accent,new T.Color(0x7cefff),.52*sin(v*PI)*(.55+.45*cos(y*14)))]
    },s>0)
  }

  // Each fin is a closed web with raised leading edge, struts, scallops
  // and a thinner trailing edge. The root is tucked under the skin.
  function web(rays,point,base,edge,flip=false,width=.006,mark=false){
    const n=rays*(detail?4:2),m=detail?16:10
    grid(n,m,(u,v)=>{
      const t=.5-.5*cos(tau*v),ridge=.5+.5*cos(tau*rays*u)
      const [x,y,z]=point(u,t)
      let c=mix(base,edge,.12+.29*t+.17*ridge+.38*smoothstep(t,.83,1))
      if(mark){
        c=mix(accent,new T.Color(0x131f61),.78*t+.16*ridge)
        c=mix(c,new T.Color(0x65e4ff),.76*smoothstep(t,.94,1))
      }
      return [x,y,z+sin(tau*v)*width*(.46+.54*ridge)*sin(PI*u),c]
    },flip,true)
    for(let i=1;i<rays;i+=detail?1:2){
      const u=i/rays
      vein(mix(base,edge,mark?.82:.54),[.03,.38,.7,.98].map(t=>point(u,t)),width*.85,detail?7:4)
    }
  }
  const tailH=disk?.157:sail?.166:salmon?.126:flat?.105:bow?.098:.113
  web(sail?18:14,(u,v)=>{
    const f=1-2*u,q=abs(f),h=H(1)*.92
    const tip=sail?.373+.126*pow(q,1.45):salmon?.435+.067*pow(q,1.67):drum?.481-.032*q+.01*f:.501-(disk?.041:.074)*q*q
    return [lerp(tail-.025,tip,v)-q*sin(PI*v)*(sail?.028:.009),
      Y(1)+f*lerp(h,tailH,v),.008*v*sin(f*4)]
  },fin,disk?accent:back,false,.008)
  function dorsal(a,b,heights,sweep,rays,lower=false,col=fin,rim=side,marked=false){
    const sign=lower?-1:1
    const point=(u,v)=>{
      const t=lerp(a,b,u),rise=sample(heights,u)
      const dy=rise*(1-.029*cos(u*tau*rays))
      return [X(t)+v*sweep*(.63+.37*u)+.009*sin(PI*v)*u,
        Y(t)+sign*(H(t)*.89+v*(dy+H(t)*.11)),v*.007*sin(PI*2*u)]
    }
    web(rays,point,col,rim,lower,.007,marked)
    if(marked){
      for(let i=2;i<rays;i++)for(let j=1;j<=3;j++){
        const [x,y,z]=point((i-.5)/rays,j*.186+.115+.044*sin(i*6.8))
        for(const s of [-1,1])bead(new T.Color(j===3?0x68ccff:0x142552),[x,y,z+s*.005],.0045,.0055,.0025,5)
      }
    }
  }
  if(disk){
    dorsal(.08,.88,[0,39,70,85,89,74,25],.095,18,false,fin,accent)
    dorsal(.22,.89,[0,60,80,87,82,17],.096,16,true,fin,accent)
  }else if(salmon){
    dorsal(.381,.58,[12,92,67,41,12],.054,9)
    dorsal(.772,.833,[0,27,24,9],.021,4)
    dorsal(.656,.789,[7,60,42,12],.056,7,true)
  }else if(bow){
    dorsal(.24,.933,[1,64,78,72,79,67,62,41,5],.059,25,false,fin,accent)
    dorsal(.667,.813,[0,47,42,6],.067,9,true)
  }else if(drum){
    dorsal(.212,.445,[5,86,79,43,4],.032,10)
    dorsal(.451,.845,[3,56,61,47,32,8],.047,18)
    dorsal(.604,.751,[8,67,56,14],.061,8,true)
  }else if(sail){
    dorsal(.162,.824,[0,213,248,236,200,179,131,84,15],.057,22,false,accent,new T.Color(0x60cdf4),true)
    for(const lower of [true,false])dorsal(.84,.92,[0,31,9],.032,4,lower)
    dorsal(.6,.71,[0,45,13],.035,5,true)
    // Tapered upper rostrum, with a shorter lower jaw.
    for(const lower of [false,true])grid(13,10,(u,v)=>{
      const r=(lower?.007:.01)*(1-.97*u)
      return [nose+.04-(lower?.105:.245)*u,Y(.04)+(lower?-.009:.004)+r*sin(v*tau)+.009*u*u,r*cos(v*tau),lower?cream:back]
    },true,true)
  }else{
    for(const lower of [false,true])dorsal(lower?.12:.042,.938,[0,27,55,59,64,56,40,8],.053,27,lower,fin,accent)
  }
  function eye(t,y,s,r){
    const [x,h,z]=skin(t,y,s,.001)
    const iris=salmon?new T.Color(0xe1c890):disk?new T.Color(0xfb6632):new T.Color(0xebbb57)
    for(const [col,f,d,dx] of [[ink,1.22,0,0],[iris,1,.21,0],[eyeDark,.69,.44,-.105],[glint,.183,.74,-.26]])
      bead(col,[x+r*dx,h+(col===glint?.3*r:0),z+s*r*d],r*f,r*f,r*f*.53,detail?14:9)
  }
  for(const s of flat?[1]:[-1,1]){
    if(flat){eye(.129,-.17,s,.022);eye(.172,.3,s,.023)}
    else eye(disk?.122:sail?.155:.118,disk?.12:sail?.237:.38,s,disk?.034:sail?.0125:salmon?.016:.019)
    const gill=drum?.26:disk?.196:.226
    for(const [offset,col] of [[0,ink],[.009,side]]){
      vein(col,Array.from({length:11},(_,i)=>{
        const f=i/10
        return skin(gill-.047+.071*sin(PI*f)+offset,.62-1.31*f,s,.002)
      }),sail?.002:.0045,10)
    }
    vein(ink,[0,.023,.054,.093,.131].map((t,i)=>skin(t,-.16-.13*sin(i*.87),s,.001)),sail?.0016:.0034,7)
    if(salmon||bow||drum||flat){
      vein(mix(side,cream,.47),Array.from({length:17},(_,i)=>{
        const t=.285+i*.042
        return skin(t,.08+(drum?.27:.05)*sin(i*.32),s,.001)
      }),.002,16)
    }
    // Spots follow the flank, including the reverse side of the operculum.
    const count=sail?0:disk?16:bow?24:salmon?38:drum?27:31
    for(let i=0;i<count;i++){
      const t=.23+.68*((i*.618)%1),v=sin(3.34*i)
      const y=salmon?.64+.235*v:drum?.31+.19*v:disk?.68*v:.65*v
      const r=(drum?.0046:bow?.007:salmon?.0041:.0054)*(1+.31*sin(i*13.7))
      const spot=disk?accent:flat?color('s'):bow?mix(side,ink,.67):drum?color('d'):ink
      bead(spot,skin(t,y,s,.0007),r*(drum?1.67:1),r,.0025,detail?6:4)
    }
    if(bow){
      const [x,y,z]=skin(.902,.31,s)
      bead(accent,[x,y,z+s*.003],.028,.026,.012)
      bead(ink,[x,y,z+s*.009],.022,.021,.009)
    }
    // Scapular joint, swept pectoral and paired pelvic fins.
    web(7,(u,v)=>{
      const t=.277+.036*u,dy=.11-.32*u
      const [x,y,z]=skin(t,dy,s,-.003)
      const reach=sail?.141:disk?.155:.125
      return [x+v*(reach-.067*u*u),y-v*((sail?.062:.039)+.033*u)+.018*sin(PI*v),z+s*v*(flat?.031:.064)]
    },mix(fin,side,.35),disk?accent:sail?accent:mix(cream,fin,.29),false,.006)
    if(!flat){
      const t=disk?.285:sail?.298:drum?.32:.517
      const [x,y,z]=skin(t,-.76,s)
      if(disk||sail){
        const length=sail?.192:.099,drop=sail?.082:.219
        vein(disk?accent:back,[[x,y,z],[x+.016,y-drop*.39,z+s*.013],[x+length*.54,y-drop*.82,z+s*.023],[x+length,y-drop,z+s*.018]],.008,12)
      }else web(5,(u,v)=>[x+u*.04+.072*v,y-v*(.071-.036*u),z+s*v*.039],fin,cream,true,.005)
    }
  }
  // A thin raised rim on the gill cover catches glancing light.
  if(!flat&&!disk)for(const s of [-1,1]){
    grid(12,5,(u,v)=>{
      const t=.179+.069*sin(PI*u)-.044*v,y=.56-1.18*u
      return [...skin(t,y,s,.003*sin(PI*v)*sin(PI*u)+.0004),mix(pigment(t,y,s),cream,.13+.31*(1-v))]
    },s>0)
  }
  const model=finish(id)
  const mat=model.children[0].material
  mat.roughness=salmon?.29:flat?.55:bow?.48:.38
  mat.metalness=salmon?.21:sail?.135:.067
  return model
}
