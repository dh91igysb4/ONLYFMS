// Mesh pivots stay in the lot's local space when the island is projected.
import * as T from 'three'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {oval,produce} from './farm-plants.mjs'
import {fitStation} from './farm-stations.mjs'

const {sin,cos,PI}=Math,tau=2*PI,sides=[-1,1]
const cream=0xffefcc,dark=0x372931,rose=0xe68477,honey=0xe9942e,gold=0xffbc36
const roll=r=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),r)
const tilt=r=>new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),r)
const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)

function part(parent,name,x,y,z,draw){
  const k=workshop()
  draw(k,joinery(k))
  const m=k.finish(name)
  m.material.defines.SHORE_VIEW=1
  m.position.set(x,y,z)
  parent.add(m)
  return m
}

function body(k,pet){
  const cow=pet.kind==='cow',bird=pet.kind==='chicken',pig=!bird&&!cow
  const {patch,sweep}=joinery(k)
  const hide=pig?0xf9a48a:cream
  // Shoulder, ribcage, loin and rump sections. Markings follow the same skin.
  const sections=bird?[
    [-.393,.071,.014,.014],[-.321,.021,.193,.141],[-.168,0,.262,.221],[.033,0,.28,.249],[.198,.023,.234,.239],[.307,.06,.14,.173],[.351,.087,.005,.005]
  ]:[
    [-.63,.071,.006,.006],[-.59,.06,.219,.21],[-.492,.036,.333,.331],[-.294,.017,.394,.386],
    [-.032,-.013,.42,.409],[.177,-.008,.399,.4],[.362,.019,.362,.361],[.501,.042,.271,.29],[.573,.066,.073,.094]
  ]
  const repeat=cow?36:16,steps=cow?4:1
  patch(hide,repeat,(sections.length-1)*steps,(u,v,i,j)=>{
    const row=Math.min(sections.length-2,Math.floor(j/steps)),mix=j/steps-row
    const [z,y,r,h]=sections[row].map((a,n)=>a+(sections[row+1][n]-a)*mix)
    return [r*sin(u*tau),y+h*cos(u*tau),z]
  },true,0,(i,j)=>{
    const t=i*tau/repeat,b=j/steps,side=pet.id%2===0?1:-1
    if(cow){
      const ripple=.16*sin(3*t+2*b+pet.id)+.084*cos(5*t-3*b)
      const rump=(b-1.32)**2/3.7+.74*(1-cos(t-.46*side))
      const shoulder=(b-5.84)**2/2.93+.84*(1-cos(t+.61*side))
      const flank=(b-3.85)**2/1.32+3.2*(1-cos(t-1.52*side))
      const edge=Math.min(rump,shoulder,flank)-ripple
      return .039+.894*smooth(edge,.83,1.155)
    }
    return .904+.101*cos(t)
  })
  if(bird){
    for(const s of sides)for(let j=0;j<3;j++){
      oval(k,j===0?0xc58441:0xf2c37b,s*(.198+j*.018),.072-j*.05,-.111+.063*j,.078,.111,.216,tilt(.365))
      oval(k,j===1?0x374752:0x486367,s*.063,.125+.05*j,-.351+.045*j,.067,.084,.21,tilt(.369+j*.23))
    }
  }else if(cow){
    oval(k,rose,0,-.323,-.257,.235,.151,.198)
    for(const s of sides)for(const z of [-.329,-.171])oval(k,0xcd6d63,s*.104,-.446,z,.039,.078,.039)
    oval(k,0xb83d2c,0,.066,.45,.312,.317,.147,tilt(-.234))
    sweep(gold,[[0,-.123,.569],[0,-.192,.568],[0,-.246,.596]],.028,7)
    k.round(0xe99b30,0,-.294,.597,.097,.123,.054,9)
    oval(k,0x7e4727,0,-.357,.599,.041,.041,.041)
  }
}

function face(k,pet){
  const cow=pet.kind==='cow',bird=pet.kind==='chicken'
  if(bird){
    oval(k,cream,0,.109,.051,.189,.202,.178)
    for(let j=0;j<3;j++)oval(k,0xce3021,0,.287+(j===1?.053:0),-.045+.094*j,.051,.091,.066)
    oval(k,0xd03721,0,.041,.202,.045,.063,.039)
    k.round(honey,0,.118,.263,.078,.154,.006,6,tilt(PI/2))
    for(const s of sides)oval(k,dark,.134*s,.169,.161,.028,.035,.028)
    return
  }
  const skin=cow?cream:0xffad97
  oval(k,skin,0,.023,.103,.326,.313,.287)
  oval(k,skin,0,-.072,.244,.244,.214,.219)
  for(const s of sides){
    if(cow){
      const {sweep}=joinery(k)
      sweep(0xe4b768,[[s*.163,.234,.032],[s*.219,.299,.017],[s*.243,.404,.031]],.046)
      k.round(cream,s*.245,.431,.032,.049,.106,.004,8,roll(-s*.16))
      oval(k,dark,s*.323,.151,.04,.184,.084,.092,roll(s*.376))
      oval(k,rose,s*.361,.161,.095,.115,.046,.046,roll(s*.376))
      if(s===(pet.id%2?1:-1))oval(k,dark,s*.186,.087,.255,.133,.163,.115,roll(-.431))
    }else{
      const {patch}=joinery(k)
      for(const inner of [false,true])patch(inner?0xe76f69:skin,8,4,(u,v)=>{
        const t=u*tau,r=(1.033-v*v)*(.117-.028*v)*(inner?.71:1)
        return [s*(.168+.088*v)+r*sin(t),.178+v*(inner?.205:.254),.075+.081*v*v+(inner?.039:0)+.71*r*cos(t)]
      })
    }
    const u=s*.174
    oval(k,dark,u,.061,.349,.043,.062,.041)
    oval(k,cream,u-.01,.083,.383,.011,.014,.01)
  }
  oval(k,cow?0xf3a58e:0xee817e,0,-.089,.405,cow?.243:.186,.146,.112)
  for(const s of sides)oval(k,0x7e3e39,s*(cow?.109:.071),-.075,.508,.03,.044,.014,roll(-s*.4))
  joinery(k).sweep(0x813e33,[[-.103,-.173,.469],[0,-.191,.486],[.103,-.173,.469]],.012)
}

function petModel(model,pet,index,count,moving){
  const bird=pet.kind==='chicken',cow=pet.kind==='cow'
  const group=new T.Group()
  group.name=pet.kind
  group.userData.petId=pet.id
  model.add(group)
  group.scale.setScalar(bird?1:cow?.979:.864)
  const height=bird?.389:cow?.683:.585,hip=bird?.256:cow?.51:.386
  const torso=part(group,'몸통',0,height,0,k=>body(k,pet))
  const head=part(torso,'머리',0,bird?.118:.108,bird?.217:.448,k=>face(k,pet))
  const legs=[]
  for(const s of sides)for(const end of bird?[0]:sides){
    const leg=part(group,'발',s*(bird?.098:.208),hip,end*.337,(k,{sweep})=>{
      if(bird){
        k.round(honey,0,-.12,0,.026,.231,.034,7)
        for(const j of [-1,0,1])k.beam(honey,[0,-.224,0],[j*.047,-.238,.101-.021*Math.abs(j)],.027)
      }else{
        const tint=cow?cream:0xf7a388
        oval(k,tint,0,-.092,0,.132,.207,.154)
        sweep(tint,[[0,-.113,0],[0,-hip*.635,-.033],[0,.067-hip,.011]],cow?.079:.093)
        for(const j of sides)oval(k,cow?dark:0xad5850,j*.042,.066-hip,.028,.057,.065,.103)
      }
    })
    legs.push({leg,sign:s*(end||1)})
  }
  const tail=bird?null:part(torso,'꼬리',0,.18,-.57,(k,{sweep})=>{
    if(cow){
      sweep(cream,[[0,0,0],[0,-.14,-.11],[0,-.427,-.134]],.033)
      oval(k,dark,0,-.448,-.134,.06,.11,.068)
    }else sweep(0xeb786a,Array.from({length:14},(_,j)=>[.092*sin(j*.734),.074-.078*cos(j*.734),-.017*j]),.027)
  })
  if(pet.care==='ready')part(group,'수령 가능',0,height+(bird?.62:.82),0,(k,{turned})=>{
    turned(gold,0,0,0,[[0,-.108],[.205,-.026],[.217,.022],[0,.026]],12,7)
    produce(k,bird?'egg':cow?'milk':'pork',0,.184,0,.147)
  })
  // Reserve the centre ramp, trough and water pail. Even a fully stocked pen
  // leaves each animal enough room to turn with its head extended.
  const lane=bird?[[1.514,.139],[3.758,count===3?.118:.313],[5.134,.122]][index]:
    cow?[index?4.331:1.704,count===2?.343:.634]:[index?4.23:1.679,.482]
  const [centre,radius]=lane??[3,0]
  const phase=pet.id*2.398+index*.681
  const update=t=>{
    const u=(t*(bird?.119:.083)+phase/tau)%1
    const out=smooth(u,.064,.327),back=smooth(u,.563,.826)
    const walking=sin(PI*out)-sin(PI*back)
    const x=centre+radius*(2*(out-back)-1)
    const chew=pet.care==='fed'?(smooth(u,.33,.391)-smooth(u,.492,.558))*(.63+.37*sin(t*(bird?13:6)+phase)):0
    const rest=smooth(u,.827,.884)-smooth(u,.929,.997)
    const step=(out+back)*tau*(bird?2:1.5)
    const turn=bird?1.31:cow?1.27:1.163
    const restYaw=(index%2?-1:1)*(cow?.926:.617)+.151*sin(t*1.07+phase)
    const yaw=walking*turn+(1-Math.abs(walking))*restYaw
    // Keep the longer muzzles inside the rail even while lowering the head.
    const z=bird?3.036+.062*sin(phase+tau*u):cow?2.971-.106*cos(yaw)**4:2.495+.123*walking**2
    group.position.set(x,.074,z)
    group.rotation.y=yaw
    torso.position.y=height-.069*rest+.016*Math.abs(walking*sin(2*step))+.009*sin(t*2+phase)
    torso.rotation.x=.133*chew+.09*rest+.021*walking*cos(step)
    head.rotation.x=.086+.082*sin(phase+3*t)+(bird?1.118:.861)*chew+.331*rest
    head.rotation.y=.216*sin(phase+t*1.51)*(1-chew)
    head.position.y=(bird?.118:.108)-(bird?.212:.159)*chew-.089*rest
    if(tail)tail.rotation.z=.309*sin(4.16*t+phase)+.111*sin(7*t)
    for(const {leg,sign} of legs){
      leg.rotation.x=sign*walking*.36*cos(step)
      leg.position.y=hip*cos(leg.rotation.x)+Math.max(0,sign*walking*sin(step))*.061
    }
  }
  update(0)
  moving.push(update)
}

const pens={'닭장':['chicken',3],'외양간':['cow',2],'돼지우리':['pig',2]}
export function dressFarm(model,a,moving){
  if(a.kind==='machine')fitStation(model,a,moving,part)
  const pen=pens[a.name]
  if(a.kind!=='house'||!pen)return
  const pets=a.animals??Array.from({length:pen[1]},(_,i)=>({kind:pen[0],id:i+1}))
  pets.forEach((pet,i)=>petModel(model,pet,i,pets.length,moving))
}
