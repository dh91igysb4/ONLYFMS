import {finishRoom} from './interior-light.mjs'
import {mineFixture} from './mine-fixtures.mjs'
import * as T from 'three'
import {joinery} from './architecture.mjs'
import {workshop} from './hall.mjs'
import {room} from './region-interiors.mjs'
import {pedestal} from './gallery-collection.mjs'
import {finishFurniture} from './interior-craft.mjs'
import {floorAt} from './layout.mjs'
import {dressFarm} from './farm-stock.mjs'
import {sowRow} from './farm-plants.mjs'
import {liveHouse,liveFurniture,plannedSite,liveCoast} from './live-homes.mjs'

const oak=0xca823d,wood=0xad6032,honey=0xe8af65,ink=0x593226,cream=0xffe4be,
  white=0xfff4d7,iron=0x35435b,brass=0xffbc38,glass=0x427c8b,light=0xffdc70,
  red=0xc54934,jade=0x367264,blue=0x406191,slate=0x71899b
const sides=[-1,1],tau=2*Math.PI
const spin=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
const forward=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),tau/4)

function windowFrame(k,x,y,z,w){
  joinery(k).sash(x,y,z-.007,w,.853,2,2,glass)
}

const tilt=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),a)
const darken=(color,k)=>new T.Color(color).multiplyScalar(k).getHex()
const clay=0xd3512d,sea=0x347775,moss=0x809144

// Actual tile courses, ridge caps, rafter ends and gables. A second bend
// defines the steep lower pitch of the barn's gambrel.
function roof({box,beam,round,piece},x,z,width,depth,h,rise,c,{gambrel=false,across=false}={}){
  const half=(across?depth:width)/2,len=across?width:depth
  const shade=darken(c,.66),glaze=darken(c,1.19)
  const path=gambrel?[[0,rise],[half*.66,rise*.665],[half,0]]:[[0,rise],[half,0]]
  const p=(u,y,v)=>across?[x+v,h+y,z+u]:[x+u,h+y,z+v]
  const q=a=>across?tilt(a):spin(-a)
  const shape=new T.Shape()
  shape.moveTo(-half+.08,-.12)
  for(const [u,y] of path.slice().reverse())shape.lineTo(-u,y)
  for(const [u,y] of path.slice(1))shape.lineTo(u,y)
  shape.lineTo(half-.08,-.12)
  shape.closePath()
  const g=new T.ExtrudeGeometry(shape,{depth:len-.32,bevelEnabled:false})
  const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),tau/4)
  piece(g,cream,...p(0,0,-len/2+.16),1,1,1,across?turn:undefined)
  for(const s of sides){
    for(let j=1;j<path.length;j++){
      const [a,b]=path[j-1],[u,y]=path[j],pitch=Math.atan2(b-y,u-a)
      const slope=Math.hypot(b-y,u-a),n=Math.ceil(slope/.236)
      for(let i=0;i<n;i++){
        const t=(i+.5)/n,d=slope/n+.025
        box(i%2?c:darken(c,.935),...p(s*(a+t*(u-a)),b+t*(y-b)+.048,0),
          across?len:d,.138,across?d:len,q(s*(pitch-.084)))
      }
      const count=Math.ceil(len/.237)
      for(let i=0;i<=count;i++){
        const v=(i/count-.5)*(len-.083)
        beam(i%4?c:glaze,p(a*s,b+.153,v),p(u*s,y+.153,v),.063)
      }
      for(const end of sides){
        const v=end*(len/2-.014)
        beam(shade,p(a*s,b,v),p(u*s,y,v),.17)
        beam(glaze,p(a*s,b+.127,v),p(u*s,y+.127,v),.078)
        beam(wood,p(0,-.06,end*(len/2-.124)),p(s*u*.69,y*.67+b*.33,end*(len/2-.124)),.069)
      }
    }
    beam(ink,p(half*s,-.034,-len/2),p(half*s,-.034,len/2),.097)
    beam(oak,p(0,rise,-s*(len/2-.133)),p(0,-.09,-s*(len/2-.133)),.12)
    beam(wood,p(-half,-.078,s*(len/2-.114)),p(half,-.078,s*(len/2-.114)),.129)
  }
  const caps=Math.ceil(len/.3),axis=across?spin(tau/4):forward
  for(let i=0;i<caps;i++)round(i%3?c:glaze,...p(0,rise+.176,len*((i+.5)/caps-.5)),.109,len/caps-.005,.112,9,axis)
}

function shell({box},x,z,w,d,h,color,trim){
  const n=Math.ceil(w/.227)
  box(color,x,h/2,z,w-.09,h,d-.06)
  for(let i=0;i<n;i++){
    const u=x+w*((i+.5)/n-.5)
    box(i%3?color:darken(color,.88),u,h/2,z,w/n-.011,h,d)
  }
  for(const s of sides)box(trim,x+s*(w/2-.033),h/2,z,.131,h,d+.1)
  for(const y of [.232,h-.119])box(trim,x,y,z,w+.086,.117,d+.102)
  for(let i=0;i<Math.ceil(w/.41);i++){
    const step=w/Math.ceil(w/.41)
    box(i%2?0xb59271:0xbda88c,x-w/2+step*(i+.5),.102,z,step-.009,.21,d+.117)
  }
}

function lamp({box},x,y,z){
  box(iron,x,y,z,.18,.368,.178)
  box(light,x,y,z,.207,.229,.193)
  for(const s of sides)box(ink,x,y+s*.173,z,.246,.07,.231)
}
function flowers({box,leaf},x,y,z,w){
  box(wood,x,y+.099,z,w,.19,.26)
  box(honey,x,y+.177,z,w+.04,.05,.304)
  const n=Math.round(w*8)
  for(let i=0;i<n;i++){
    const u=x+((i+.5)/n-.5)*w,h=y+.226+.063*Math.sin(i)
    leaf(i%2?0x548031:0x80a643,u,h,z,.154,.142,.139)
    for(const s of sides){
      const v=z+.071+s*.056
      leaf([0xff626b,white,brass,0xff97b2][(i+s+1)%4],u+s*.042,h+.099,v,.072,.066,.074)
      leaf(brass,u+s*.042,h+.126,v+.046,.029,.031,.035)
    }
  }
}
function crate({box,beam},x,z,y=0){
  box(oak,x,y+.266,z,.609,.531,.567)
  for(const s of sides){
    box(honey,x,y+.27+s*.211,z,.64,.097,.601)
    box(wood,x+s*.251,y+.276,z+.293,.079,.493,.055)
    beam(wood,[x-.211,y+.089,z+s*.31],[x+.211,y+.44,z+s*.31],.066)
  }
}
function barrel({round},x,z,y=0){
  round(wood,x,y+.323,z,.231,.646,.265,10)
  for(const v of [.103,.513,.622])round(iron,x,y+v,z,.275,.054,.275,10)
  round(honey,x,y+.648,z,.258,.026,.26,10)
}
function canopy({box,beam},x,y,z,w,d,c){
  const n=Math.ceil(w/.191)|1
  for(let i=0;i<n;i++){
    const u=x+w*((i+.5)/n-.5),tint=i%2?white:c
    box(tint,u,y,z,w/n,.064,d,tilt(.37))
    box(tint,u,y-d*.185-.081,z+d*.453,w/n,.172,.06)
  }
  for(const s of sides){
    const u=x+s*w*.458
    beam(wood,[u,y-.43,z-d*.432],[u,y-.106,z+d*.391],.069)
  }
}

function cottage(k,tower=false){
  const {box,round,beam,leaf}=k
  if(!tower){
    shell(k,1.04,1.29,1.58,1.98,1.943,cream,wood)
    roof(k,1.09,1.282,2.006,2.43,1.937,.608,moss,{across:true})
  }
  shell(k,3.141,1.113,3.113,1.694,2.36,0xffdcb1,ink)
  roof(k,3.148,1.152,3.549,2.144,2.36,1.025,clay)
  // A chimney with alternating clinker courses and a flared coping.
  for(let j=0;j<7;j++){
    box(j%2?0xb1583a:0x984327,4.076,2.94+j*.143,.609,.414,.133,.446)
    box(0x873c28,4.076+(j%2?.111:-.111),2.94+j*.143,.831,.029,.133,.017)
  }
  box(ink,4.076,3.929,.609,.554,.137,.527)
  box(iron,4.076,4.008,.609,.303,.041,.329)
  windowFrame(k,.916,1.185,2.321,.873)
  windowFrame(k,3.911,1.213,1.993,.856)
  for(const s of sides){
    box(jade,3.911+s*.548,1.224,2.054,.163,.929,.139)
    for(let i=0;i<3;i++)box(0x56925f,3.911+s*.548,1.006+i*.217,2.133,.152,.057,.041)
  }
  flowers(k,.918,.273,2.61,1.193)
  flowers(k,3.932,.428,2.276,1.178)
  box(ink,2.481,.882,1.988,1.117,1.786,.099)
  for(let i=0;i<5;i++)box(i%2?jade:0x3c8473,2.059+i*.208,.853,2.036,.198,1.664,.082)
  for(const y of [.169,.851,1.536])box(0x245047,2.476,y,2.087,1.024,.077,.077)
  round(brass,2.473,1.223,2.124,.291,.062,.299,12,forward)
  round(glass,2.473,1.223,2.164,.207,.051,.205,12,forward)
  leaf(brass,2.819,.718,2.131,.079,.078,.079)
  canopy(k,2.474,2.029,2.241,1.627,.656,0xd15234)
  for(const s of sides){
    const x=2.47+s*.72
    lamp(k,x,1.349,2.157)
    box(wood,x,.919,2.06,.089,1.851,.117)
  }
  round(ink,3.15,2.623,2.167,.261,.104,.263,8,forward)
  round(glass,3.15,2.623,2.24,.192,.076,.195,8,forward)
  for(const s of sides)beam(honey,[3.15+s*.166,2.623,2.295],[3.15,2.623+s*.163,2.295],.037)
  barrel(k,3.511,2.697)
  flowers(k,4.356,0,2.71,.738)
  for(let i=0;i<4;i++)box(i%2?honey:oak,2.475,.037,2.137+i*.189,1.389,.084,.181)
}


function fence({box},x,z,len,side=false){
  const n=Math.ceil(len/1.22)
  for(let i=0;i<=n;i++){
    const u=x+(side?0:i*len/n),v=z+(side?i*len/n:0)
    box(wood,u,.421,v,.157,.85,.159)
    box(honey,u,.869,v,.177,.073,.176)
  }
  for(const y of [.311,.629])box(oak,x+(side?0:len/2),y,z+(side?len/2:0),side?.093:len,.115,side?len:.093)
}

function yard(k,mud=false){
  const {box,leaf}=k
  box(mud?0x996245:0xb47b40,3,.028,2,5.811,.084,3.747)
  fence(k,.158,3.837,1.631)
  fence(k,3.209,3.837,2.631)
  // A low gate keeps the centre of the yard visible from the approach.
  for(const y of [.187,.487])box(honey,2.499,y,3.834,1.269,.086,.068)
  k.beam(wood,[1.915,.174,3.795],[3.075,.485,3.795],.072)
  for(const x of [1.921,3.074])box(oak,x,.339,3.834,.071,.483,.086)
  for(const y of [.187,.487]){
    box(iron,1.902,y,3.904,.286,.062,.044)
    k.round(brass,1.823,y,3.926,.046,.146,.046,8)
  }
  box(iron,3.093,.5,3.899,.292,.061,.053)
  for(const x of [.158,5.84])fence(k,x,.17,3.667,true)
  for(let i=0;i<56;i++){
    const x=.334+((i*73)%57)/57*5.341,z=1.89+((i*107)%67)/67*1.71
    box(i%3?0xe5b957:wood,x,.089,z,.142,.036,.051,new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),i))
    if(mud&&i%3===0)leaf(0x80482f,x,.083,z,.235,.035,.194)
  }
  flowers(k,.863,.311,3.81,.923)
}

function silo({round,box,beam},x,z){
  round(0xe3c899,x,1.546,z,.714,3.061,.711,16)
  for(let i=0;i<5;i++)round(i===4?ink:wood,x,.223+i*.699,z,.74,.093,.742,16)
  round(sea,x,3.35,z,.877,.738,.123,16)
  for(let i=0;i<12;i++){
    const a=tau*i/12
    beam(0x629f8f,[x,3.784,z],[x+.857*Math.sin(a),3.012,z+.857*Math.cos(a)],.038)
  }
  for(const s of sides)box(iron,x+s*.197,1.549,z+.727,.057,2.927,.053)
  for(let i=0;i<9;i++)box(slate,x,.282+i*.313,z+.743,.426,.049,.083)
  round(brass,x,3.76,z,.115,.157,.122,8)
}

function barn(k){
  const {box,beam,round}=k
  yard(k)
  shell(k,2.166,1.189,3.585,1.743,2.053,0xb43e2e,cream)
  roof(k,2.159,1.214,4.004,2.231,2.043,1.496,0x365573,{gambrel:true})
  for(const s of sides){
    const x=2.214+.466*s
    box(ink,x,.98,2.096,.934,1.86,.124)
    box(red,x,.975,2.171,.889,1.767,.072)
    for(const t of sides){
      box(white,x+.417*t,.998,2.238,.089,1.884,.074)
      box(white,x,.993+.876*t,2.237,.919,.094,.079)
      beam(cream,[x-.38,.976-.817*t,2.225],[x+.38,.976+.817*t,2.225],.077)
    }
    box(ink,2.214+s*.126,.968,2.305,.091,.174,.062)
    lamp(k,2.214+s*1.153,1.589,2.256)
  }
  box(ink,2.169,2.583,2.199,1.054,.686,.122)
  for(let i=0;i<8;i++)box(i%2?brass:0xe39e35,1.762+i*.116,2.541,2.297,.109,.425,.117)
  box(white,2.167,2.296,2.364,1.101,.101,.124)
  box(cream,2.166,3.898,1.015,.659,1.029,.67)
  box(iron,2.166,4.105,1.367,.425,.376,.066)
  for(let i=0;i<3;i++)box(honey,2.166,3.978+i*.101,1.418,.439,.058,.047)
  round(red,2.166,4.571,1.015,.643,.477,.08,4,new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),tau/8))
  round(brass,2.166,4.874,1.015,.059,.411,.057,8)
  box(brass,2.166,5.032,1.015,.636,.059,.073)
  for(const s of sides)beam(brass,[2.519,5.032,1.015],[2.342,5.032+s*.121,1.015],.057)
  silo(k,4.926,1.05)
}

function coop(k){
  const {box,beam}=k
  yard(k)
  shell(k,2.179,1.27,3.418,1.743,1.876,0xe6af68,wood)
  roof(k,2.172,1.263,3.947,2.306,1.872,.847,clay,{across:true})
  box(ink,2.616,.786,2.182,.904,1.313,.167)
  box(0x352338,2.616,.781,2.281,.703,1.137,.051)
  windowFrame(k,1.248,1.069,2.153,.741)
  flowers(k,1.256,.318,2.405,.988)
  for(let i=0;i<6;i++)box(i%2?honey:wood,2.604,.449-i*.06,2.358+i*.239,.852,.102,.249,tilt(.217))
  for(let i=0;i<6;i++){
    box(oak,2.604,.516-i*.06,2.358+i*.239,.766,.045,.06,tilt(.217))
    for(const s of sides)k.round(iron,2.604+s*.323,.545-i*.06,2.358+i*.239,.018,.019,.018,6)
  }
  lamp(k,3.383,1.372,2.281)
  // Nest under a small lean-to, with a fence backing the open run.
  fence(k,3.965,.174,1.872)
  box(wood,4.846,.371,.795,1.397,.536,.739)
  box(honey,4.846,.706,.795,1.526,.138,.811)
  for(let j=0;j<3;j++){
    const x=4.383+j*.461
    for(let i=0;i<15;i++)beam(i%3?0xd28b31:0xf1b84a,[x+.181*Math.sin(i*2.4),.838,.781+.169*Math.cos(i*2.4)],
      [x+.211*Math.sin(i*2.4+.91),.871,.781+.207*Math.cos(i*2.4+.91)],.045)
  }
  for(const x of [4.18,5.488])box(oak,x,.835,.648,.099,1.477,.104)
  box(moss,4.84,1.61,.763,1.62,.136,1.066,tilt(.317))
  for(const s of sides)beam(wood,[3.33,1.977,.358],[3.33,2.336+s*.073,1.119],.08)
}
function pigpen(k){
  const {box,beam}=k
  yard(k,true)
  box(wood,2.959,.913,.411,5.044,1.81,.25)
  for(let i=0;i<24;i++)box(i%2?oak:honey,.589+i*.207,.977,.559,.201,1.637,.093)
  for(const x of [.531,2.99,5.416]){
    box(oak,x,.933,1.796,.164,1.852,.153)
    for(const s of sides)beam(wood,[x,1.201,1.796],[x+s*.438,1.824,1.796],.098)
  }
  roof(k,2.979,1.142,5.573,1.987,1.838,.545,moss,{across:true})
  for(const x of [.954,1.947,4.83]){
    box(brass,x,.391,1.006,.868,.552,.651)
    for(const s of sides)box(wood,x+s*.216,.398,1.006,.074,.579,.691)
  }
  box(ink,4.263,.309,3.575,1.491,.433,.38)
  box(0x8cb8c9,4.263,.536,3.575,1.343,.042,.313)
  for(const x of [1.831,4.18])lamp(k,x,1.681,1.988)
}

function storage(k){
  const {box,beam}=k
  shell(k,1.498,1.193,2.553,1.814,1.996,0xa66436,ink)
  roof(k,1.503,1.153,2.985,2.197,1.975,.651,blue,{across:true})
  box(ink,1.495,.926,2.157,1.219,1.852,.118)
  for(let i=0;i<6;i++)box(i%2?oak:wood,1.048+i*.178,.923,2.241,.167,1.746,.068)
  for(const s of sides){
    beam(honey,[1.027,.921+.809*s,2.283],[1.969,.921-.809*s,2.283],.083)
    lamp(k,1.5+s*.882,1.435,2.198)
  }
  crate(k,.405,2.566)
  crate(k,.513,2.509,.538)
  barrel(k,2.542,2.53)
  box(iron,1.49,.985,2.361,.17,.182,.078)
  box(brass,1.49,.917,2.406,.117,.104,.066)
}

function house(k,a){
  if(a.stage)return liveHouse(k,a,{shell,roof,windowFrame,flowers,lamp,cottage})
  if(a.door)cottage(k)
  else if(a.name==='외양간')barn(k)
  else if(a.name==='닭장')coop(k)
  else if(a.name==='돼지우리')pigpen(k)
  else storage(k)
}

// Each row has a continuous soil crown over a sunken skirt. Keep the
// entire silhouette and every tool inside the original 6 x 1 solid lot.
function field(k,a){
  const {box,beam,leaf,round}=k
  const {patch,turned,sweep}=joinery(k)
  const row=Number(a.name.split(' ')[1])
  let seed=row*29973
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const damp=row===6||row===1
  patch(damp?0x915331:0xab6539,64,10,(t,v)=>{
    const x=.015+5.97*t
    const edge=Math.min(1,t*17,(1-t)*17)
    const bank=(.95-.09*Math.cos(x*4+row)-.075*rand())*.88
    const crown=Math.sin(Math.PI*v)**.43*Math.sqrt(edge)
    return [x,-.035+crown*(.238+rand()*.072+.018*Math.cos(6*x)),.501+(v-.5)*bank]
  },true,0,(i,j)=>.59+.45*Math.sin(j*Math.PI/10)+.107*Math.cos(i*.68+row)+.07*rand())
  for(let j=0;j<52;j++){
    const x=.123+5.71*rand(),z=.24+.52*rand()
    leaf(j%3?0x7d4529:0xc28350,x,.196+.052*rand(),z,.042+rand()*.071,.044,.061,spin(rand()))
  }
  sowRow(k,a,row)
  if(a.crops)return
  if(row===4){
    // Fork left at the far end. Tines meet the iron ferrule below a D grip.
    for(const x of [5.577,5.696,5.815,5.934])beam(iron,[x,.174,.191],[x,.573,.198],.041)
    box(slate,5.754,.579,.199,.408,.086,.066)
    beam(oak,[5.759,.573,.192],[5.391,1.61,.193],.073)
    beam(iron,[5.759,.573,.192],[5.687,.772,.193],.089)
    sweep(wood,[[5.391,1.61,.193],[5.203,1.704,.193],[5.181,1.831,.193],
      [5.427,1.921,.193],[5.472,1.81,.193],[5.391,1.61,.193]],.036,3)
  }else if(row===5){
    // A zinc can, its back loop and a detachable brass rose.
    turned(0x4b8985,5.713,.224,.701,[[.179,0],[.204,.027],[.19,.371],[.161,.398],[.128,.398],[.112,.32]],14,7)
    round(iron,5.713,.532,.701,.149,.03,.147,12)
    for(const y of [.28,.552])round(0xc48336,5.713,y,.701,.209,.035,.209,14)
    sweep(iron,[[5.55,.606,.701],[5.572,.789,.701],[5.718,.874,.701],[5.854,.789,.701],[5.87,.607,.701]],.026,7)
    sweep(0x4b8985,[[5.544,.319,.701],[5.31,.416,.701],[5.101,.749,.701]],.048,7)
    round(0xc48336,5.093,.753,.701,.058,.091,.116,10,spin(.539))
  }
}

function table(k,w,d,h){
  const {box}=k
  for(const u of sides)for(const v of sides)box(wood,u*(w/2-.12),h/2,v*(d/2-.12),.135,h,.135)
  box(ink,0,h-.12,0,w-.04,.12,d-.04)
  joinery(k).eased(oak,0,h-.04,0,w,.12,d,.042,3)
}

function machine(k,{name}){
  const {box,round,leaf,beam}=k
  if(name==='작업대'){
    table(k,.98,.86,.78)
    box(slate,0,.83,0,.65,.04,.47)
    box(honey,.22,.89,0,.062,.074,.55)
    box(iron,.23,.91,-.23,.34,.147,.146)
    box(wood,0,1.11,-.382,.941,.652,.097)
    for(let i=0;i<4;i++){
      const x=-.303+i*.196
      box(honey,x,1.18,-.303,.046,.355,.043)
      box(i%2?iron:slate,x,1.077,-.266,.121,.119,.063)
    }
    box(blue,-.227,.862,.042,.294,.036,.282)
    box(cream,-.227,.887,.042,.263,.026,.249)
    return
  }
  const mill=name==='사료 분쇄기',dairy=name==='유제품 가공기',oven=name==='오븐',smoke=name==='훈제기'
  box(ink,0,.105,0,2.86,.21,1.86)
  box(wood,0,.44,0,2.72,.57,1.65)
  box(honey,0,.757,0,2.8,.12,1.76)
  for(const s of sides){
    box(oak,s*.65,.46,.84,1.17,.42,.08)
    box(brass,s*.3,.49,.9,.12,.1,.064)
  }
  if(mill){
    round(cream,-.39,1.858,-.33,.658,2.247,.458,10)
    for(const h of [1.209,2.288,2.866])round(wood,-.39,h,-.33,.628-(h-1)*.062,.097,.621-(h-1)*.062,10)
    round(clay,-.39,3.151,-.33,.706,.583,.083,10)
    round(wood,-.23,1.17,0,.51,.72,.51,12)
    round(iron,-.23,1.58,0,.27,.48,.66,8)
    round(0x49352b,-.23,1.82,0,.59,.04,.59,8)
  }else if(dairy){
    box(cream,0,1.416,-.667,2.492,1.649,.162)
    roof(k,0,-.189,2.967,1.574,2.174,.486,sea,{across:true})
    canopy(k,0,2.105,.612,2.814,.652,blue)
    for(const s of sides){
      box(wood,s*1.279,1.377,.428,.097,1.707,.116)
      round(brass,s*.64,1.868,0,.087,.157,.084,8)
      round(white,.64*s,1.22,0,.5,.81,.5,12)
      round(slate,.64*s,1.72,0,.51,.22,.28,12)
      for(const y of [.91,1.51])round(blue,.64*s,y,0,.524,.09,.524,12)
      round(iron,.64*s,1.08,.55,.072,.27,.072,8,forward)
    }
  }else if(smoke||oven){
    box(smoke?iron:red,0,1.22,0,2.12,1.22,1.44)
    box(ink,0,1.24,.72,1.58,.85,.091)
    for(const s of sides){
      box(wood,s*.89,1.24,.75,.119,1.13,.14)
      if(smoke)box(slate,s*.39,1.25,.79,.73,.83,.05)
    }
    box(iron,0,1.88,0,2.27,.14,1.56)
    round(iron,.54,2.2,-.3,.228,.67,.228,8)
    round(slate,.54,2.54,-.3,.287,.12,.287,8)
    round(ink,.54,2.61,-.3,.164,.03,.164,8)
    if(smoke){
      roof(k,0,0,2.644,1.824,1.846,.51,0x48546e,{across:true})
      round(iron,.54,2.763,-.3,.149,.57,.149,9)
      round(0x846044,.54,3.096,-.3,.249,.165,.123,9)
      for(const s of sides){
        box(brass,.111*s,1.221,.846,.067,.271,.051)
        for(let i=0;i<4;i++)box(iron,s*.487,.969+i*.16,.85,.401,.063,.059)
      }
    }else{
      round(red,0,2.137,-.043,.826,.623,.327,10)
      for(let j=0;j<=8;j++){
        const r=(j-4)*.337
        box(j%2?0xcf7850:0xbb5632,.788*Math.sin(r),1.123+.683*Math.cos(r),.826,.24,.226,.168,spin(-r))
      }
      for(const s of sides)for(let j=0;j<4;j++)round(oak,s*1.195,.979+j*.187,.319,.112,.623,.111,9,forward)
    }
  }else{
    box(cream,0,1.452,-.721,2.596,1.655,.189)
    roof(k,0,-.133,2.936,1.638,2.259,.426,clay,{across:true})
    for(const s of sides){
      box(wood,1.259*s,1.514,.534,.133,1.659,.124)
      lamp(k,1.093*s,1.891,.566)
    }
    box(oak,0,1.512,-.512,2.317,.094,.377)
    for(let i=0;i<5;i++){
      const x=-.801+i*.382
      round(i%2?jade:wood,x,1.706,-.501,.134,.286,.139,9)
      round(honey,x,1.87,-.501,.142,.062,.146,9)
    }
    round(iron,-.57,1.04,0,.38,.49,.55,12)
    for(const s of sides)box(iron,-.57+s*.53,1.18,0,.26,.11,.1)
    box(cream,.63,.855,0,1,.08,.65)
  }
}

function furniture(k,a){
  if((a.furnishing||a.deco)&&liveFurniture(k,a))return
  const {name}=a
  const {box,leaf,round}=k
  if(name==='침대'){
    const {eased,patch}=joinery(k)
    eased(wood,0,.224,0,.97,.45,1.93,.068,3)
    eased(honey,0,.45,-.88,.98,.88,.16,.079,3)
    eased(white,0,.484,0,.93,.174,1.72,.077,8)
    eased(cream,0,.63,-.497,.806,.192,.495,.094,8)
    eased(blue,0,.547,.324,.966,.214,1.21,.098,8)
    for(const z of [-.194,.73])eased(0x8dcad8,0,.591,z,.968,.16,.085,.036,8)
    // Filled patches meet in a slight scallop at each seam.
    for(let j=0;j<3;j++)for(let i=0;i<4;i++){
      patch((i+j)%2?0x739fb8:0x3a577b,5,5,(u,v)=>[
        (i+u-2)*.224,.652+.064*Math.sin(u*tau/2)*Math.sin(v*tau/2),-.097+(j+v)*.238
      ],true,8)
    }
    for(const s of sides)for(const t of sides){
      round(wood,s*.425,.483,t*.879,.073,.903,.071,8)
      leaf(brass,s*.425,.972,t*.879,.081,.078,.083)
    }
    for(const t of sides)box(honey,0,.237,t*.944,.796,.099,.061)
  }else if(name==='화분'){
    // The full turned pot and folded leaves are built by finishFurniture.
    return
  }else if(name==='탁자'){
    table(k,1.96,.9,.79)
    box(blue,.34,.84,0,.55,.08,.42)
    box(cream,.33,.888,0,.517,.031,.35)
    const {turned,sweep}=joinery(k)
    round(0x597e98,-.52,.834,.076,.174,.027,.183,16)
    turned(white,-.52,.84,.076,[[.062,0],[.094,.019],[.122,.139],[.134,.218],
      [.116,.219],[.112,.177]],16)
    round(ink,-.52,1.019,.076,.112,.017,.112,16)
    sweep(white,[[-.623,.885,.076],[-.706,.925,.076],[-.697,.992,.076],[-.62,1.013,.076]],.025)
    for(let i=0;i<4;i++)box(wood,.306,.913,-.115+i*.066,.291,.026,.019)
    k.beam(brass,[.458,.943,.094],[.667,.93,-.235],.039)
    box(red,.539,.898,.189,.067,.024,.148)
    round(wood,-.159,.914,-.235,.087,.21,.085,8)
    for(const s of sides)k.beam(s===1?red:jade,[-.157,.958,-.235],[-.158+s*.075,1.213,-.257],.032)
  }else{
    table(k,.65,.64,.49)
    const {eased}=joinery(k)
    eased(jade,0,.56,0,.612,.111,.573,.054,8)
    for(let i=-1;i<=1;i++)box(wood,i*.138,.841,.28,.071,.678,.069)
    eased(honey,0,1.153,.28,.711,.109,.15,.048,3)
    for(const s of sides)box(oak,s*.277,.777,.299,.086,.741,.092)
  }
}

function lift({box}){
  box(iron,0,1.08,0,.99,2.16,.94)
  for(const s of sides){
    box(slate,s*.21,.97,.47,.4,1.91,.041)
    box(honey,s*.421,1,.49,.057,2,.044)
  }
  box(light,0,2.03,.481,.24,.096,.064)
}

function gate(k,{name}){
  const {box,beam}=k
  if(name==='승강기')return lift(k)
  const ladder=name==='사다리'
  box(0x271f35,0,.92,-.15,.98,1.84,.67)
  for(const s of sides){
    box(wood,s*.416,.92,.21,.146,1.86,.32)
    beam(oak,[s*.42,1.28,.39],[s*.135,1.75,.39],.117)
    if(ladder)box(honey,s*.246,.89,.41,.076,1.78,.113)
  }
  box(oak,0,1.88,.19,1.25,.21,.59)
  if(ladder)for(let i=0;i<6;i++)box(oak,0,.171+i*.275,.44,.45,.085,.089)
  else for(const s of sides)box(slate,s*.26,.04,.1,.07,.09,.71)
  box(iron,0,1.85,.48,.41,.325,.15)
  box(light,0,1.86,.5,.316,.204,.16)
}

// Sweep the cross-section from tail to nose. Fin profiles and body
// proportions vary by exhibit; the silhouette remains readable in clay.
function trophy(k,color,y,z,kind=0){
  const {patch}=joinery(k)
  const wide=.109+.019*(kind%4),arch=.038*Math.sin(kind*3)
  patch(color,12,9,(u,v)=>{
    const a=tau*u,r=.037+wide*Math.sin(v*tau/2)**.619
    return [.367-v*.609,y+Math.cos(a)*r+arch*Math.sin(v*tau/2),z+Math.sin(a)*r*.69]
  },true,0,(i,j)=>.769+.242*(Math.cos(i*tau/12)+1)+(j%3?0:.102))
  // A flared tail curves back around the stand, with a noticeable fork.
  for(const s of sides){
    for(const face of sides)patch(color,4,3,(u,v)=>[
      -.221-u*(.119+.084*v),y+s*(.031+.193*u)*v,z+.024*u*u+face*.016*(1-u)
    ],s===face)
    k.leaf(color,-.108,y+s*wide*.744,z,.132,.098,.051,spin(-.37*s))
    k.leaf(cream,.021,y-.042,z+s*wide*.613,.106,.051,.024,spin(.577))
    const eyeZ=z+s*(wide*.514+.021)
    k.leaf(ink,.251,y+.032+arch*.56,eyeZ,.034,.034,.027)
    k.leaf(white,.261,y+.043+arch*.56,eyeZ+s*.019,.013,.013,.011)
  }
  k.leaf(color,.339,y,z,.041,.044,.032)
}
function insignia(k,x){
  const {round,beam,box}=k
  const {sweep,turned}=joinery(k)
  const cy=1.56
  for(const s of sides)box(x%2?red:jade,s*.079,1.316,-.019,.115,.279,.031,spin(.376*s))
  turned(0xca8538,0,cy,-.048,[[.255,0],[.268,.038],[.244,.093],[.209,.089],[.19,.055]],16,7,true)
  round(x%3?0xffc855:0xffdf88,0,cy,.009,.212,.049,.206,18,forward)
  const dark=0x88422a
  if(x%3===0){
    beam(dark,[0,cy+.106,.047],[0,cy-.116,.047],.043)
    box(dark,0,cy+.051,.047,.175,.039,.041)
    sweep(dark,[[-.136,cy-.03,.047],[-.093,cy-.097,.047],[0,cy-.132,.047],
      [.093,cy-.097,.047],[.136,cy-.03,.047]],.023)
  }else if(x%3===1){
    for(let i=0;i<5;i++){
      const a=tau*i/5
      beam(dark,[0,cy,.051],[.16*Math.sin(a),cy+.16*Math.cos(a),.051],.054)
    }
    round(white,0,cy,.083,.069,.025,.064,8,forward)
  }else{
    box(dark,0,cy-.083,.048,.264,.054,.04)
    for(let i=0;i<5;i++)box(dark,-.081+i*.033,cy+.018+i*.017,.05,.031,.063+.034*i,.047)
  }
}

function fixture(k,a){
  if(a.drawLiveFame)return a.drawLiveFame(k,a)
  const {box,leaf,round}=k,{name,x,z}=a
  if(name==='승강기')return lift(k)
  if(name==='전시대')return pedestal(k,a)
  if(name==='명예의 전당'){
    box(wood,0,.405,0,.998,.81,.885)
    box(honey,0,.84,0,1,.103,.96)
    box(ink,0,1.46,-.22,.958,1.1,.13)
    box(brass,0,1.46,-.153,.881,1,.056)
    box([blue,jade,red,iron][x%4],0,1.46,-.11,.763,.88,.05)
    if(x<18)trophy(k,brass,1.51,0)
    else insignia(k,x)
    for(const sign of sides){
      box(oak,sign*.418,.403,.462,.071,.691,.078)
      box(brass,sign*.282,.494,.464,.069,.062,.087)
    }
    box(brass,0,1.139,-.068,.382,.064,.069)
  }else if(name==='노트북'||name==='안내 데스크'){
    table(k,.99,.965,.77)
    box(iron,0,.828,0,.61,.063,.377)
    box(iron,0,1.028,-.178,.61,.401,.072)
    box(0x60caca,0,1.028,-.132,.537,.32,.036)
    for(let j=0;j<3;j++)box(slate,0,.868,-.071+j*.074,.49,.032,.041)
    box(honey,0,1.051,-.217,.146,.121,.038,spin(.785))
    if(name==='안내 데스크'){
      round(ink,.329,.847,.222,.148,.083,.145,14)
      joinery(k).turned(0xe0993d,.329,.875,.222,[[.143,0],[.114,.065],[.089,.091],
        [.027,.122],[.023,.151],[.057,.162],[0,.176]],14,7)
    }
  }else if(name==='쓰레기통'){
    round(slate,0,.417,0,.356,.835,.414,10)
    round(iron,0,.852,0,.445,.1,.445,10)
    round([jade,blue,red][z-1],0,.91,0,.336,.057,.336,10)
  }else if(name==='옷 가게'){
    for(const s of sides)box(wood,s*.438,.77,0,.068,1.55,.092)
    box(oak,0,1.54,0,.98,.098,.12)
    box(iron,0,1.38,0,.054,.26,.05)
    const c=[jade,red,blue][z-12]
    const {patch,eased}=joinery(k)
    // Each jacket has a turned collar, gathered hem and actual sleeves.
    const profile=[[.48,.326],[.551,.318],[.716,.278],[.993,.261],
      [1.195,.307],[1.259,.273],[1.329,.112]]
    patch(c,18,profile.length-1,(u,v,i,j)=>{
      const [y,w]=profile[j],angle=u*tau
      return [w*Math.sin(angle),y,.179*Math.cos(angle)+.022*(1-v)*Math.cos(angle*6)]
    },false,8)
    for(const s of sides){
      for(let j=0;j<3;j++)leaf(c,s*(.283+.04*j),1.123-.127*j,0,.121,.176,.147,spin(.223*s))
      k.beam(cream,[s*.117,1.308,.136],[.011*s,1.182,.178],.064,.051)
      eased(iron,s*.362,.768,0,.163,.074,.216,.026,8)
    }
    for(const y of [.623,.819,1.018])round(brass,0,y,.203,.025,.023,.025,8,forward)
  }else{
    const shop=name==='자판기'
    box(shop?red:0xd6ded1,0,.945,0,.948,1.89,.91)
    box(iron,0,.146,.452,.836,.129,.04)
    box(shop?0x892e26:slate,0,1.91,0,.916,.058,.863)
    if(shop){
      for(let i=0;i<4;i++)box(i%2?white:red,(i-1.5)*.216,1.957,.032,.211,.057,.726)
    }else{
      for(let i=0;i<3;i++)box(white,0,1.953,0,.668,.034,.066,new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),i*tau/6))
    }
    if(shop){
      box(glass,0,1.181,.46,.792,1,.042)
      for(let j=0;j<3;j++)for(let i=0;i<4;i++)box([cream,brass,jade,red][(i+j)%4],(i-1.5)*.181,.901+j*.28,.502,.116,.188,.062)
      box(light,0,1.756,.459,.742,.081,.062)
      box(iron,0,.452,.463,.464,.179,.061)
    }else{
      box(slate,0,1.22,.46,.936,.052,.03)
      box(iron,-.328,.88,.475,.064,.45,.07)
      box(brass,.167,1.47,.469,.207,.237,.046,spin(.25))
    }
  }
}

const builders={house,bed:field,machine,furniture,fixture,gate,site:plannedSite}
export function lotModel(a){
  const k=workshop()
  if(a.kind!=='house'&&a.kind!=='bed'&&a.kind!=='site'){
    const [dx,dz]=a.kind==='fixture'?a.front:[0,1]
    k.facade(a.w/2,a.d/2,a.rotated?-Math.PI/2:Math.atan2(dx,dz))
  }
  builders[a.kind](k,a)
  if(a.kind==='fixture'||a.kind==='furniture')finishFurniture(k,a)
  const model=k.finish(a.name)
  if(a.deco==='crystalLamp')model.material.emissive.setHex(0x072533)
  model.material.defines.SHORE_VIEW=1
  return model
}
export function life(world,scene,time){
  const models=[]
  const templates=new Map()
  if(world.live?.map.id==='isle')liveCoast(world,scene,models)
  if(world.id==='farm')scene.userData.farmMotion=[]
  if(world.id.startsWith('home')||world.id==='hall'||world.id==='hall2'){
    const {mesh,orientRoom}=room(world,{windowFrame,flowers,lamp})
    scene.add(mesh)
    scene.userData.orientRoom=orientRoom
  }
  for(const a of world.items){
    const draw=builders[a.kind]
    if(!draw)continue
    if(a.kind==='gate'){
      const m=mineFixture(a,world)
      if(m){
        m.position.set(a.x,floorAt(world,a),a.z)
        m.userData.item=a
        m.userData.farMine=()=>mineFixture(a,world,'far')
        scene.add(m);models.push(m)
        continue
      }
    }
    // Owners may place up to 150 decorations. Keep individual sightline
    // occlusion, but share geometry and materials for matching placements.
    const key=a.deco||a.furnishing?a.name+':'+a.rotated+':'+(a.links??0):null
    if(key&&templates.has(key)){
      const copy=templates.get(key).clone()
      copy.position.set(a.x,floorAt(world,a),a.z)
      copy.userData.item=a
      scene.add(copy)
      models.push(copy)
      continue
    }
    const model=lotModel(a)
    model.position.set(a.x,floorAt(world,a),a.z)
    model.userData.item=a
    if(key)templates.set(key,model)
    if(scene.userData.farmMotion) dressFarm(model,a,scene.userData.farmMotion)
    scene.add(model)
    models.push(model)
  }
  if(scene.userData.orientRoom)finishRoom(world,scene,time)
  return models
}
