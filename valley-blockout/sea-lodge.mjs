import * as T from 'three'
import {regionShape} from './region-shape.mjs'
import {limb} from './flora-sculpt.mjs'
import {randomStream} from './scenery.mjs'

const {PI,sin,cos}=Math
const tau=2*PI,sides=[-1,1]
const cedar=0xad6032,oak=0xca823d,pine=0xba6632,gold=0xe8af65,bark=0x593226
const cord=0xd5a86b,iron=0x35435b,brass=0xc48336,teal=0x275568,cream=0xffe4be
const rotate=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z))
const flat=rotate(PI/2,0,0)
function loop(k,c,x,y,z,r,w,q=flat){
  k.piece(new T.TorusGeometry(r,w,5,13),c,x,y,z,1,1,1,q)
}
function patch(k,c,n,m,sample,finish=8){
  const p=[],faces=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    p.push(...sample(i/n,j/m))
    if(i&&j){
      const a=j*(n+1)+i
      faces.push(a-n-2,a-n-1,a,a-n-2,a,a-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p.concat(p),3))
  g.setIndex(faces.concat(faces.slice().reverse().map(i=>i+p.length/3)))
  g.computeVertexNormals()
  k.piece(g,c,0,0,0,1,1,1,undefined,finish)
}
function lamp(k,x,y,z){
  loop(k,iron,x,y+.322,z,.086,.018,rotate(0,0,0))
  k.round(iron,x,y,z,.171,.474,.154,8)
  k.round(0xffdc70,x,y,z,.183,.35,.166,8)
  for(let i=0;i<5;i++){
    const a=tau*i/5
    k.round(iron,x+.172*cos(a),y,z+.172*sin(a),.019,.42,.017,5)
  }
  k.round(teal,x,y+.207,z,.238,.152,.071,8)
  k.round(brass,x,y-.185,z,.186,.043,.186,8)
}
function basket(k,x,y,z,r,filled=true){
  const wall=t=>r*(.786+.159*t+.16*sin(PI*t)),h=r*1.457
  for(let i=0;i<11;i++){
    const a=i*tau/11,pt=t=>[x+wall(t)*sin(a),y+h*t,z+wall(t)*cos(a)]
    k.beam(pine,pt(0),pt(.51),.028)
    k.beam(i%3?cedar:gold,pt(.51),pt(1),.03)
  }
  for(let i=0;i<6;i++){
    const t=.127+.17*i
    loop(k,i===5?teal:i%2?gold:oak,x,y+h*t,z,wall(t),.031)
  }
  k.round(bark,x,y+h*.43,z,r*.792,h*.86,r*.939,11)
  if(!filled)return
  for(let i=0;i<11;i++){
    const a=i*2.396,s=.824*r*Math.sqrt(i/11)
    k.leaf(i%3?0xe5b38e:0xf1ddcd,x+s*cos(a),y+h+.097-.137*i/11,z+s*sin(a),r*.364,r*.24,r*.253,rotate(.4,a,.156))
  }
}

// Overlapping rings of folded palm thatch with a curled outer edge. The
// trusses below the canopy are visible in first person from either wharf.
function shelter(k){
  const rand=randomStream(44183)
  for(const s of sides){
    k.box(bark,0,.089,s*.784,3.89,.184,.214)
    k.box(bark,1.67*s,.121,0,.14,.178,1.967)
    k.box(oak,0,2.057,s*.811,3.883,.147,.166)
    k.box(cedar,s*1.66,2.074,0,.163,.168,2.44)
    for(const t of sides){
      const x=1.664*s,z=.806*t
      k.round(bark,x,1.012,z,.128,2.51,.095,9)
      for(const y of [.252,1.671])for(let j=0;j<3;j++)loop(k,cord,x,y+j*.053,z,y<1?.141:.111,.023)
      k.beam(cedar,[x,1.466,z],[x-s*.656,2.061,z],.12)
      k.beam(pine,[x,1.488,z],[x,2.032,z-t*.524],.116)
      k.beam(bark,[x,2.046,z],[0,3.082,0],.128)
    }
  }
  for(let i=0;i<15;i++){
    const x=(i-7)*.243
    k.box([oak,0xd38a44,0xc57c3c][i%3],x,.191,0,.231,.125,2.057+.073*rand())
    for(const s of sides)k.round(iron,x,.258,s*.775,.026,.009,.025,6)
  }
  const roof=(a,t)=>[2.411*cos(a)*t,3.306-1.312*t+.182*sin(PI*t)+.069*t*sin(5*a),1.72*t*sin(a)]
  for(let i=0;i<15;i++){
    const a=tau*i/15
    const p=t=>{const [x,y,z]=roof(a,t);return [x,y-.098,z,.064]}
    limb(k,cedar,[p(.014),p(.512),p(.98)],6)
  }
  const palm=[0xaf6a33,0xd49242,0xe59b46,0xc98037,0xdea354]
  for(let layer=0;layer<4;layer++){
    const n=38-layer*7
    for(let j=0;j<n;j++){
      const phase=j+.38*layer
      const fall=.041*rand(),extended=.041*rand()
      patch(k,palm[Math.floor(rand()*palm.length)],4,3,(u,v)=>{
        const a=tau*(phase+u*1.114)/n
        const t=(1-layer*.253)*(1-extended)-.313*(1-v)
        const [x,y,z]=roof(a,Math.max(.012,t))
        const fold=sin(PI*u)
        return [x,y+layer*.057+.061*fold-(.076+fall)*v**4+.036*v*cos(4*PI*u),z]
      },5)
    }
  }
  k.round(bark,0,3.403,0,.226,.363,.113,9)
  for(let j=0;j<3;j++)loop(k,cord,0,3.482+.047*j,0,.164-.019*j,.034)
  const hammock=(s,t)=>[(s-.5)*2.887,1.124-.478*sin(PI*s)+.109*sin(PI*s)*(2*t-1)**2,
    -.526+sin(PI*s)*(.36+.77*(t-.5))]
  for(let i=0;i<7;i++)patch(k,[teal,cream,0x9d3927,0xce603d,0x9d3927,cream,teal][i],
    11,2,(s,t)=>hammock(s,(i+t)/7))
  for(const s of sides){
    k.beam(cord,[s*1.66,1.271,-.806],hammock((s+1)/2,.5),.056)
    const z=.825
    for(let i=0;i<3;i++)k.box(gold,s*1.671,.54+.194*i,-.017,.075,.119,1.503)
    if(s===1){
      k.beam(iron,[s*1.652,1.961,z],[s*1.652,1.961,z+.341],.079)
      lamp(k,s*1.652,1.619,z+.325)
    }
  }
  basket(k,-1.183,.262,.411,.314,false)
  for(let i=0;i<3;i++)k.leaf(i%2?0xe99e38:0xd95637,-1.25+.069*i,.744,.411+(i-1)*.122,.147,.161,.141)
  k.round(bark,.973,.417,.59,.069,.326,.064,8)
  k.round(cedar,.973,.602,.59,.312,.067,.327,11)
  k.round(cream,.965,.748,.61,.094,.213,.108,9)
  k.round(0x7b351c,.965,.858,.61,.09,.012,.09,9)
  loop(k,cream,1.064,.748,.61,.071,.019,rotate(0,0,0))
}

function catchFish(k,x,y,z,r,angle,colour){
  // Fish hang by paired fins on a separate tie. A pale belly and a dark
  // upper flank keep the silhouette readable from the path.
  const pt=(u,v,d=0)=>[x+r*(u*cos(angle)+v*sin(angle)),y-r*v,z+d]
  k.beam(cord,[x,y,z],pt(0,.218),.019)
  for(const s of sides)k.leaf(colour,...pt(s*.042,.169),r*.049,r*.114,r*.041,rotate(0,0,angle-s*.517))
  k.leaf(colour,...pt(0,.419),r*.124,r*.233,r*.086,rotate(0,0,angle))
  k.leaf(0xf0e7ca,...pt(.049,.433,.028),r*.081,r*.21,r*.064,rotate(0,0,angle))
  k.leaf(iron,...pt(-.016,.536,.069*r),.028,.026,.021)
}
function dryingRack(k){
  const rand=randomStream(7815)
  for(let i=-1;i<=1;i++){
    const x=i*1.697
    for(const s of sides){
      const z=.612*s,h=2.403-s*.161
      k.round(bark,x,h*.5-.046,z,.101,h+.087,.081,9)
      k.beam(pine,[x,h-.563,z],[x,h,z-.511*s],.093)
      for(let j=0;j<3;j++)loop(k,cord,x,h-.271+.049*j,z,.089,.026)
    }
    k.beam(cedar,[x,2.176,.897],[x,2.656,-.949],.116)
  }
  for(const s of sides){
    k.box(cedar,0,2.347-.161*s,s*.612,3.891,.122,.108)
    k.beam(pine,[s*1.696,.148,-.634],[0,1.847,-.634],.106)
    k.beam(0x8f4c28,[s*1.696,1.848,-.721],[0,.136,-.721],.109)
  }
  // Hang the canvas on three rafters with two catenary sags. A scalloped
  // hem shades the fish without running posts through the fabric.
  const canopy=(u,t)=>{
    const x=4.239*(u-.5),z=(t-.51)*2.129
    const dip=.112*sin(PI*x/1.696)**2
    return [x,2.591-.254*z-dip+.03*cos(18*PI*u),z]
  }
  for(const u of [-1.697,0,1.697]){
    for(const s of sides){
      const [x,y,z]=canopy(u/4.239+.5,.51+.393*s)
      k.round(bark,x,y-.124,z,.042,.236,.04,7)
      loop(k,cord,x,y-.188,z,.063,.018)
    }
  }
  const fabric=[0x275a6f,0x31728b,0xffe2ac,0x347b8f,0x2e6c81,0x326278,0xffe2ac,0x347589,0x2e5d70]
  for(let i=0;i<9;i++){
    const color=fabric[i]
    patch(k,color,5,4,(s,t)=>canopy((i+s)/9,t))
    patch(k,color,6,1,(s,t)=>{
      const [x,y,z]=canopy((i+s)/9,1)
      return [x,y-t*(.098+.082*sin(PI*s)),z+.071*t]
    })
  }
  for(const row of [1,2]){
    const y=.082+row*.897
    k.box(0x643b27,0,y,.641,3.781,.113,.132)
    for(let i=0;i<10;i++){
      const x=(i-4.5)*.31,r=.813+.294*rand()
      if(i===2&&row===1)continue
      const c=[0x538292,0x8f9181,0x9ba8a5,0xda9550][Math.floor(rand()*4)]
      catchFish(k,x,y,.741,r,.183*rand()-.072,c)
    }
  }
  k.beam(iron,[-1.702,1.976,.67],[-1.702,1.976,1.036],.087)
  lamp(k,-1.702,1.605,1.031)
  for(const x of [-1.262,.331,1.124])basket(k,x,0,-.196,.313+(x>1?.064:0))
  for(let j=0;j<4;j++)loop(k,cord,-.558,.083+.058*j,.019,.284-.014*j,.037)
}
function saltBaskets(k){
  basket(k,-.517,-.021,.019,.388)
  basket(k,.211,-.024,-.086,.339)
  const lo=[.708,.027,-.098],hi=[.871,1.427,.092]
  k.beam(cedar,lo,hi,.063)
  k.beam(pine,[.424,.146,-.085],[.976,.146,-.085],.063)
  for(let j=0;j<5;j++)k.beam(iron,[.442+.124*j,.137,-.078],[.438+.124*j,.014,.18],.034)
  for(let j=0;j<4;j++)loop(k,cord,.592,.061+.068*j,.217,.183,.036)
  loop(k,teal,...hi,.084,.028,rotate(0,0,0))
}

export function coastalLandmark(k,world,item){
  const {type}=item
  if(type==='shade')shelter(k)
  else if(type==='fishrack')dryingRack(k)
  else if(type==='boat')dinghy(k,regionShape(world.id),item)
  else saltBaskets(k)
}

// Follow the tangent at the centre of the four original blocked squares.
// The rigid gunwales no longer lie across the walking lane when the beach bends.
function dinghy(k,shape,a){
  const z=a.z+.5
  const map=shape?.point??((x,z)=>[x,z])
  const [u,v]=map(a.x+.5,z),[x,y]=map(a.x+a.w-.5,z)
  k.facade(0,0,Math.atan2(v-y,x-u))
  const shell=(s,t,h)=>[t*(1.722+.118*h),.037+.544*h+.202*t**4,
    s*(.214+.245*h)*(1-.731*t**4)]
  for(const s of sides){
    const planks=[0x693c2c,0xac6537,0xc8814f,0x237d83,teal]
    for(const [i,c] of planks.entries()){
      patch(k,c,16,2,(q,h)=>{
        const [x,y,z]=shell(s,2*q-1,(i+h)/5)
        return [x,y,z+s*.016*h]
      },3)
    }
    const rim=Array.from({length:17},(_,j)=>[...shell(s,j/8-1,1),.041])
    limb(k,gold,rim,5)
    for(let j=-3;j<=3;j++){
      const t=j/4
      k.beam(cedar,shell(s,t,0),shell(s,t,.93),.06)
    }
    k.beam(bark,[1.722*s,.231,0],[1.864*s,.827,0],.143,.278)
  }
  patch(k,0x74432b,16,1,(q,t)=>shell(2*t-1,2*q-1,0),3)
  for(const t of [-.516,0,.534]){
    k.box(oak,t*1.81,.421+.185*t**4,0,.229,.124,.751)
    for(const s of sides)k.round(iron,t*1.81,.486+.185*t**4,.286*s,.027,.014,.028,7)
  }
  for(let i=-1;i<=1;i++)k.box(0xbc7441,.063,.163,.108*i,2.928,.069,.1)
  limb(k,gold,[[-1.422,.596,.241,.038],[-.058,.564,.076,.034],[.947,.527,-.079,.037]],7)
  k.leaf(cedar,1.163,.541,-.138,.331,.046,.116,rotate(0,.116,.04))
  loop(k,cord,-.559,.248,.047,.227,.039)
  loop(k,cord,-.579,.304,.041,.206,.038)
  k.leaf(0xc74331, .453,.371,.123,.171,.176,.166)
  k.round(cream,.453,.37,.123,.178,.058,.178,9)
}
