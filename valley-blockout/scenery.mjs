import {dockGear,wheelhouse,fishBurgee} from './harbor-craft.mjs'
import {shoal} from './shoal.mjs'
import {rocks} from './strata.mjs'
import * as T from 'three'
import {landscapePaint} from './coast-paint.mjs'
import {workshop} from './hall.mjs'
import {shadeTree,conifer,flares,bloom,leaflet} from './flora-sculpt.mjs'

const {sin,cos,PI}=Math,tau=PI*2,V=(...a)=>new T.Vector3(...a)
const bark=0x764024,oak=0xca823d,dark=0x593226,wood=0xad6032,gold=0xffbc36,
  rope=0xebb467,iron=0x293842,red=0xe73827,white=0xfff5d8,brass=0xc48336
const up=V(0,1,0),yaw=a=>new T.Quaternion().setFromAxisAngle(up,a)
const sx=new T.Quaternion().setFromAxisAngle(V(0,0,1),PI/2)
const sz=new T.Quaternion().setFromAxisAngle(V(1,0,0),PI/2)
const sides=[-1,1],stone=[0x928486,0xaa9993,0xb3a396,0x7d747c,0xcab8a4]
export function randomStream(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
function kit(seed,landscape=false){
  const k=workshop(),{piece,round,leaf}=k,rand=randomStream(seed)
  const pick=a=>a[Math.floor(rand()*a.length)]
  function rod(c,a,b,r,t=r,n=7){
    const v=V(...b).sub(V(...a))
    round(c,...a.map((x,i)=>(x+b[i])/2),r,v.length(),t,n,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
  }
  const ring=(c,x,y,z,r,t,q,n=24)=>piece(new T.TorusGeometry(r,t,6,n),c,x,y,z,1,1,1,q)
  const pearl=new T.IcosahedronGeometry(1,1)
  const ball=(c,...args)=>piece(pearl,c,...args)
  return {...k,rand,pick,rod,ring,ball,landscape}
}
function tree(k,style){
  const {round,pick,leaf}=k
  const large=style===0,pink=style===3
  const x=large?1.5:pink?1:.5,z=x
  k.facade(x,z,0)
  if(style===4){
    flares(k,.863)
    conifer(k,false,false,x,z)
  }else shadeTree(k,style,large?1.72:pink?.689:1,large?.206:pink?.31:0)
  k.facade(0,0,0)
  if(large||pink){
    const count=large?25:20
    for(let i=0;i<count;i++){
      const a=tau*i/count,r=large?1.423:.908
      k.box(pick(stone),x+r*sin(a),pink?.232:.17,z+r*cos(a),r*tau/count*.964,pink?.463:.339,.265,yaw(a))
    }
    round(0x5c8033,x,pink?.211:.138,z,large?1.306:.808,pink?.422:.276)
    if(large)for(let j=0;j<27;j++){
      const a=j*2.4,r=.971+.117*sin(j*7),u=x+r*cos(a),v=z+r*sin(a)
      const w=.152+.044*cos(j*1.27)
      leaf(0x608d3f,u,.279,v,w,w*.84,w)
      if(k.landscape==='far')continue
      for(let i=0;i<3;i++)leaflet(k,i?0x82ac51:0x50823e,u,.354,v,
        a+i*2.27,.441+.327*sin(j*2+i),.227+.066*sin(i*4+j),.098,i*.36)
      if(j%5===1)bloom(k,0xfff4cd,u,.462,v,.14,a,.69)
    }
    if(pink)for(let i=0;i<11;i++)flower(k,1+.621*sin(i*2.4),.4,1+.621*cos(i*2.4),.309,i)
  }
}
function flower(k,x,y,z,r,i){
  const {rand,rod}=k
  const c=[0xf15b5b,0xfff5df,0xbb88db,0xffc744,0xec86ad][i%5]
  const phase=rand()*tau,far=k.landscape==='far'
  for(let j=0;j<9;j++){
    const a=phase+j*2.4,rise=.31+rand()*.801
    const length=r*(.789+rand()*.392)
    if(far){
      if(j%3===0)k.leaf(0x639449,x+.33*r*sin(a),y+.34*r,z+.33*r*cos(a),.511*r,.554*r,.52*r)
    }else leaflet(k,[0x41784a,0x689847,0x8db953][j%3],x,y-.029,z,a,rise,length,.277*r,.35*cos(a))
  }
  for(let j=0;j<(k.landscape?2:4);j++){
    const a=j*2.4+phase,h=r*(.851+.49*rand()),d=j?.476*r:.163*r
    const u=x+d*sin(a),v=z+d*cos(a)
    const tilt=.44+.54*rand()
    if(far)k.leaf(c,u,y+h-.133*r,v,.345*r,.267*r,.357*r)
    else{
      rod(0x568043,[x,y-.036,z],[u,y+h,v],.061*r,.04*r,5)
      bloom(k,c,u,y+h,v,r*(j?.376:.433),a,tilt)
    }
  }
}
function flowers(k){
  for(let i=0;i<(k.landscape?3:4);i++){
    const a=i*2.4
    flower(k,.5+.298*sin(a),.01,.5+.287*cos(a),.261+.116*k.rand(),i)
  }
}
function bench(k){
  const {box,beam,round}=k
  for(const x of [.275,1.725]){
    box(iron,x,.432,.49,.106,.104,.709)
    for(const s of sides)beam(iron,[x,.018,.49+s*.336],[x,.45,.49+s*.215],.084)
    beam(iron,[x,.39,.26],[x,1,.163],.076)
  }
  for(let i=0;i<3;i++)box(i%2?wood:oak,1,.525,.279+.222*i,1.96,.099,.208)
  for(let j=0;j<2;j++){
    box(j?oak:wood,1,.705+j*.213,.262-.039*j,1.96,.185,.078)
    for(const x of [.275,1.725])round(brass,x,.705+j*.213,.31-.039*j,.022,.019,.022,7,sz)
  }
}
function fence(k){
  const {box,round}=k
  for(const x of [.107,1.893]){
    box(wood,x,.444,.5,.181,.888,.175)
    box(rope,x,.903,.5,.191,.048,.189)
    for(const y of [.309,.66])round(iron,x,y,.646,.026,.04,.025,8,sz)
  }
  for(const y of [.309,.66])box(oak,1,y,.56,1.923,.139,.126)
}
function lamp(k){
  const {round,rod,ball}=k
  const band=(c,y,r,h,t=r)=>round(c,.5,y,.5,r,h,t,8)
  band(iron,.141,.219,.282,.171)
  band(brass,.309,.179,.072,.172)
  band(iron,1.105,.11,1.54,.057)
  band(brass,1.812,.116,.082)
  band(iron,1.962,.094,.18,.205)
  band(0xffdc70,2.267,.167,.441,.238)
  for(let i=0;i<6;i++){
    const a=i*PI/3
    rod(iron,[.5+.164*cos(a),2.011,.5+.164*sin(a)],[.5+.239*cos(a),2.472,.5+.239*sin(a)],.023)
  }
  band(iron,2.571,.332,.199,.082)
  ball(brass,.5,2.72,.5,.073,.101,.073)
}
function portal(k){
  const {round,ring,leaf,rand}=k
  round(0x9e7959,1,.07,1,.984,.14,.951,32)
  round(0x166487,1,.142,1,.864,.061,.864,40)
  for(const r of [.269,.567,.767])ring(0x5bfff9,1,.176,1,r,.035,sz,36)
  for(let j=0;j<12;j++){
    const a=j*tau/12
    leaf(brass,1+.917*sin(a),.159,1+.917*cos(a),.066,.039,.101,yaw(a))
    const x=1+sin(a)*.632,z=1+cos(a)*.632
    const h=.18+.55*rand()
    round(0x41f9fe,x,.171+h/2,z,.021,h,.004,5)
    leaf(0x94ffff,x,h+.242,z,.038,.075,.037)
  }
}
function monument(k){
  const {box,round,rod,ball,leaf}=k
  const bronze=0xb08340,patina=0x715134
  box(stone[1],.5,.116,.5,.991,.232,.991)
  box(stone[0],.5,.342,.5,.81,.24,.81)
  box(stone[4],.5,.493,.5,.926,.114,.926)
  box(bronze,.5,.338,.916,.439,.143,.042)
  for(const s of sides){
    const x=.48+s*.135
    ball(patina,x,.589,.536,.104,.094,.17)
    rod(bronze,[x,.616,.5],[.493,.983,.496],.079,.113)
  }
  round(bronze,.48,1.136,.49,.23,.435,.174,10)
  ball(bronze,.49,1.487,.505,.192,.205,.173)
  leaf(bronze,.587,1.463,.649,.051,.052,.069)
  round(patina,.485,1.635,.492,.33,.048,.324,16)
  round(bronze,.485,1.719,.492,.213,.16,.147,14)
  for(const s of sides){
    const elbow=[.491+s*.21,1.085,.681]
    rod(bronze,[.491+s*.129,1.286,.5],elbow,.094,.078)
    rod(bronze,elbow,[.701,1.232+s*.061,.739],.076,.064)
  }
  rod(patina,[.59,1.025,.739],[1.16,2.121,.739],.031,.015)
  rod(bronze,[1.16,2.121,.739],[1.326,2.173,.739],.016,.009)
  rod(patina,[1.326,2.173,.739],[1.325,1.537,.739],.007)
  leaf(bronze,1.325,1.458,.739,.06,.133,.049)
}
function bridge(k){
  const {box,round,beam,pick}=k
  const arch=t=>.017+.172*sin(PI*t)
  for(let i=0;i<10;i++){
    const f=(i+.5)/10,y=arch(f)
    box(pick(stone),1.5,y-.089,2*f,2.991,.183,.212)
    for(const x of [.169,2.831]){
      box(0xdab88f,x,y+.069,2*f,.276,.174,.21)
      if(i%3===0){
        round(0xb59373,x,y+.309,2*f,.118,.612,.116,8)
        round(0xffd797,x,y+.632,2*f,.153,.082,.151,8)
        k.ball(0xffcf61,x,y+.743,2*f,.091,.101,.091)
      }
      if(i<9)beam(0xe1bf93,[x,arch(f)+.456,2*f],[x,arch(f+.1)+.456,2*f+.2],.108)
    }
  }
}
function stair(k){
  for(let j=0;j<5;j++)for(let i=0;i<2;i++){
    k.box(k.pick([0xc79d78,0xd5b087,0xe5c399]),.25+.5*i,.072*(5-j),.101+.20*j,.495,.144*(5-j),.212)
  }
}
function lifeRing(k,x,y,z,r){
  k.ring(red,x,y,z,r,r*.235)
  for(const s of sides){
    k.round(white,x+s*r,y,z,r*.262,r*.492,r*.262,10)
    k.round(white,x,y+s*r,z,r*.262,r*.492,r*.262,10,sx)
  }
}
function barrel(k,x,z,b,r){
  k.round(wood,x,b+r*1.216,z,r,r*2.432,r*.941,12)
  for(const f of [.21,1.964,2.409])k.round(iron,x,b+r*f,z,r*(1.036-f*.023),.038,r*(1.036-f*.023),12)
  k.round(oak,x,b+r*2.44,z,r*.867,.019,r*.867,12)
}
function pier(k,d){
  const {box,round,rod,pick,rand,ring,leaf}=k
  const short=d===4
  for(const x of [.27,1.73])box(dark,x,.194,d/2,.214,.253,d)
  for(let i=0;i<d*4;i++){
    const z=(i+.5)/4
    box(pick([0xc57c3c,0xe29348,0xba6632,0xd38a44,0xe99f57]),1,.364,z,1.959-rand()*.065,.112,.239)
    for(const x of [.285,1.715])round(iron,x,.424,z,.02,.018,.02,6)
    box(wood,.49+rand(),.421,z+.067,.16+rand()*.51,.005,.011)
  }
  for(const x of [.168,1.832]){
    const n=short?3:5
    for(let j=0;j<n;j++){
      const z=.203+j*(d-.406)/(n-1)
      // Leave an open starboard gate to the ferry.
      if(short&&x>1&&j===1)continue
      round(bark,x,.352,z,.155,1.164,.139,11)
      round(rope,x,.937,z,.143,.028,.143,11)
      round(wood,x,.953,z,.094,.01,.094,11)
      for(const y of [.487,.763,.813,.863])round(y>.49?rope:iron,x,y,z,.162,.046,.162,12)
      if(j<n-1&&(!short||x<1)){
        const delta=(d-.406)/(n-1)
        const point=t=>[x,.774-.143*sin(PI*t),z+delta*t]
        for(let i=0;i<6;i++)rod(rope,point(i/6),point((i+1)/6),.026)
      }
    }
  }
  dockGear(k,d)
  if(short){
    lifeRing(k,.292,.708,3.921,.25)
    barrel(k,.384,2.72,.427,.219)
    for(const z of [1.243,2.731])round(iron,1.813,.516,z,.075,.204,.123,10)
  }else{
    for(const x of [.379,1.676]){
      round(iron,x,.634,6.496,.041,.444,.039,8)
      round(gold,x,.864,6.496,.082,.096,.078,8)
    }
    // A perched gull, with separate flight feathers, bill and webbed feet.
    const x=1.832,z=.203+(d-.406)/2
    for(const s of sides)rod(gold,[x+s*.061,.949,z],[x+s*.039,1.085,z],.016)
    k.ball(white,x,1.151,z,.141,.121,.261)
    for(const s of sides)leaf(0x78889d,x+s*.113,1.164,z-.088,.061,.088,.237)
    k.ball(white,x,1.296,z+.158,.114,.115,.111)
    leaf(gold,x,1.28,z+.284,.064,.039,.105)
    for(const s of sides)leaf(iron,x+.089*s,1.317,z+.223,.019,.019,.019)
  }
}
function ferry(k,polar=false){
  const {box,rod,round,ball,piece}=k
  const blue=polar?0xf4932d:0x166097,navy=0x153458
  if(polar){
    // Reinforced stem and high-visibility winter wheelhouse, same berth.
    for(const s of [-1,1]){
      rod(navy,[3.262,.34,1+s*.64],[3.79,.478,1+s*.058],.092)
      rod(white,[3.34,.91,1+s*.687],[3.923,1.082,1+s*.055],.061)
      box(blue,2.228,1.013,1+s*.637,1.268,.177,.073)
      round(navy,1.402,1.65,1+s*.466,.099,.586,.089,10)
      round(blue,1.402,1.922,1+s*.466,.108,.128,.106,10)
    }
    rod(navy,[3.79,.411,1],[3.954,1.04,1],.081)
    box(blue,2.23,1.738,1,1.48,.084,1.46)
  }
  // Transverse hull stations, tapering to the bow and narrowing below the waterline.
  const stations=[[.123,.59,.058],[.471,.838,.02],[1.63,.926,0],[2.77,.902,.017],[3.34,.707,.076],[3.729,.376,.16],[3.959,.033,.29]]
  const pt=(i,s,t)=>{
    const [x,w,rise]=stations[i]
    return [x+(1-t)*(.11-.49*i/6),-.17+.929*t+rise*t*t,1+s*w*(.59+.41*t)]
  }
  const panels=new Map()
  function panel(c,a,b,d,e){
    if(!panels.has(c))panels.set(c,[])
    panels.get(c).push(...a,...b,...d,...a,...d,...e)
  }
  const hull=[[0,.279,navy],[.279,.539,red],[.539,.714,white],[.714,.921,blue],[.921,1,navy]]
  for(let i=0;i<6;i++){
    for(const s of sides){
      for(const [a,b,c] of hull){
        const corners=[pt(i,s,a),pt(i+1,s,a),pt(i+1,s,b),pt(i,s,b)]
        panel(c,...(s>0?corners:corners.reverse()))
      }
      rod(white,pt(i,s,1),pt(i+1,s,1),.044)
    }
    panel(oak,pt(i,1,1),pt(i+1,1,1),pt(i+1,-1,1),pt(i,-1,1))
    panel(navy,pt(i,-1,0),pt(i+1,-1,0),pt(i+1,1,0),pt(i,1,0))
  }
  for(const i of [0,6])for(const [a,b,c] of hull){
    const ends=[pt(i,-1,a),pt(i,1,a),pt(i,1,b),pt(i,-1,b)]
    panel(c,...(i?ends.reverse():ends))
  }
  for(const [color,positions] of panels){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.computeVertexNormals()
    piece(g,color,0,0,0)
  }
  box(white,2.23,1.117,1,1.278,.878,1.259)
  box(navy,2.23,1.582,1,1.429,.108,1.406)
  box(white,2.23,1.664,1,1.457,.086,1.437)
  for(const s of sides){
    for(const x of [1.851,2.23,2.612]){
      box(navy,x,1.302,1+s*.631,.334,.373,.044)
      box(0x336c78,x,1.302,1+s*.662,.272,.308,.027)
    }
    for(const z of [.728,1.272]){
      box(navy,2.23+s*.642,1.303,z,.046,.407,.473)
      box(0x427c8b,2.23+s*.671,1.303,z,.023,.336,.406)
    }
    for(const i of [1,2,3,4,5]){
      const a=pt(i,s,1),b=pt(i+1,s,1),offset=([x,y,z])=>[x,y+.293,z]
      rod(iron,a,offset(a),.022)
      rod(iron,offset(a),offset(b),.018)
    }
    for(const i of [1,3]){
      const [x,y,z]=pt(i,s,1)
      rod(rope,[x,y+.192,z],[x,y-.283,z+s*.087],.024)
      ball(0xffac28,x,y-.285,z+s*.085,.126,.211,.114)
    }
  }
  rod(iron,[1.44,.77,1],[1.44,2.619,1],.054,.035)
  rod(oak,[.947,2.19,1],[1.988,2.19,1],.041)
  rod(rope,[.941,2.187,1],[1.438,2.584,1],.014)
  rod(rope,[1.438,2.584,1],[1.981,2.187,1],.014)
  wheelhouse(k)
  ball(gold,1.44,2.656,1,.077,.083,.077)
  round(iron,2.366,1.937,.796,.079,.55,.071)
  round(red,2.366,2.046,.796,.087,.101,.087)
  round(white,2.366,2.186,.796,.132,.075,.132)
  box(navy,2.11,1.754,1.269,.257,.099,.218)
  round(0xffdc70,2.11,1.869,1.269,.083,.162,.072)
  barrel(k,.682,.849,.78,.224)
  lifeRing(k,1.079,.807,1.964,.231)
  for(const x of [1.05,3.16])round(iron,x,.918,1,.078,.305,.126,10)
}
function beach(k){
  const {leaf,ball,rod}=k
  for(let i=0;i<5;i++){
    const a=i*tau/5
    rod(0xf35d38,[.395,.082,.482],[.395+.395*cos(a),.023,.482+.395*sin(a)],.136,.023,6)
    for(const t of [.109,.206,.28])leaf(0xffb570,.395+t*cos(a),.162-t*.364,.482+t*sin(a),.023,.024,.023)
  }
  ball(0xf97b4a,.395,.099,.482,.161,.074,.153)
  for(let j=0;j<2;j++)for(let i=-3;i<=3;i++){
    const a=i*.336,x=.824-.132*j,z=.603-.409*j
    rod(i%2?0xffb7ac:white,[x,.019,z],[x+.186*sin(a),.043,z+.174*cos(a)],.025,.051)
  }
}
export const scenery=[
  ['ferry','섬 배',4,2,ferry],['jetty','낚시 부두',2,7,k=>pier(k,7)],['landing','선착장',2,4,k=>pier(k,4)],
  ['oak','쉼터 느티나무',3,3,k=>tree(k,0)],['broadleaf','활엽수',1,1,k=>tree(k,1)],['pine','침엽수',1,1,k=>tree(k,4)],
  ['blossom','꽃나무 화단',2,2,k=>tree(k,3)],['flowers','야생화',1,1,flowers],['rocks','갯바위',1,1,rocks],
  ['bridge','돌다리',3,2,bridge],['stairs','돌계단',1,1,stair],['fence','울타리',2,1,fence],
  ['lantern','가로등',1,1,lamp],['bench','벤치',2,1,bench],['statue','낚시꾼 동상',1,1,monument],
  ['portal','순간이동기',2,2,portal],['shells','불가사리와 조개',1,1,beach],['shoal','물고기 떼',3,2,shoal]
]
export function makeProp(id,seed=15019,landscape=false,banner=0,polar=false){
  const [,name,,,create]=scenery.find(e=>e[0]===id)
  const k=kit(seed,landscape)
  if(id==='ferry')ferry(k,polar)
  else create(k)
  if(id==='lantern'&&banner)fishBurgee(k,banner===1?1:-1)
  const mesh=k.finish(name)
  if(['pine','oak','broadleaf','blossom','flowers'].includes(id))return landscapePaint(mesh,true)
  if(['rocks','bridge','stairs','shells'].includes(id))return landscapePaint(mesh)
  return mesh
}
export function propId(a){
  if(a.kind==='pier')return a.d===7?'jetty':'landing'
  if(a.kind==='tree')return a.variant==='pine'?'pine':'broadleaf'
  return ({bench:'bench',oak:'oak',monument:'statue',pad:'portal',boat:'ferry',rock:'rocks',
    blossom:'blossom',lantern:'lantern',fence:'fence'})[a.kind]
}

export function propVariant(a,id){
  if(a.kind==='lantern'&&a.z===17)return a.x===23?1:a.x===27?2:0
  return ['tree','rock'].includes(a.kind)?id%4:0
}
export function propLibrary(){
  const cache=new Map()
  return (id,variant=0)=>{
    const key=id+variant
    if(!cache.has(key)){
      const mesh=makeProp(id,15019+variant*2347,['flowers','broadleaf','pine','oak','blossom'].includes(id),variant)
      mesh.userData.shared=true
      cache.set(key,mesh)
    }
    return cache.get(key)
  }
}
export function placeProp(instance,a,id,y){
  const {x,z,kind,h}=a
  instance.position.set(x,y,z);instance.scale.setScalar(1);instance.rotation.y=0
  if(kind==='tree'||kind==='rock'){
    const s=kind==='tree'?(a.variant==='pine'?.906:(h+.47)/3.16)*(z>=14?.811:1):.889+h*.536
    instance.scale.setScalar(s)
    instance.rotation.y=id*2.4
    instance.position.add(V(.5,0,.5)).sub(V(.5,0,.5).applyQuaternion(instance.quaternion).multiplyScalar(s))
  }
  instance.visible=true;instance.userData.id=id
}
