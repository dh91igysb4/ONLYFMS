// Fruit is shared by the beds, the kitchen and the harvest animation.
// A plot's position, tilt and leaf arrangement never depend on neighbouring slots.
import * as T from 'three'
import {joinery} from './architecture.mjs'

const {sin,cos,PI}=Math,tau=2*PI
const sphere=new T.SphereGeometry(1,10,7)
export const oval=(k,c,x,y,z,a,b,d,q)=>k.piece(sphere,c,x,y,z,a,b,d,q)
const lean=t=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),t)
const greens=[0x41803c,0x679d37,0x85b735,0x36774a,0x96c043]
// Seed coat, radius, seedling height, reach, half width and leaf count.
const starts={
  radish:[0xdca66c,.039,.142,.173,.086,3],
  wheat:[0xf7c554,.048,.266,.091,.023,6],
  potato:[0xc8893d,.084,.116,.188,.091,5],
  pumpkin:[0xffe5ab,.063,.114,.206,.123,2],
  carrot:[0xdd9e4e,.034,.214,.136,.039,5],
  onion:[0x604331,.049,.288,.097,.026,4],
  tomato:[0xfdd88d,.042,.176,.171,.071,4],
  berry:[0xd8a45c,.029,.099,.174,.085,3]
}

function flower(k,x,y,z,r,color){
  for(let i=0;i<5;i++){
    const t=tau*i/5
    k.leaf(color,x+r*sin(t),y+r*cos(t)*.84,z-r*cos(t)*.48,r*.84,r*.84,r*.64)
  }
  oval(k,0xffb829,x,y+.006,z+r*.52,r*.69,r*.67,r*.68)
}

// Local origin is the centre of the edible part. Sizes are relative to a tomato.
export function produce(k,id,x,y,z,r){
  const {turned,patch,sweep}=joinery(k)
  const ball=(c,u,v,w,a,b,d,q)=>oval(k,c,x+u*r,y+v*r,z+w*r,a*r,b*r,d*r,q)
  const lathe=(c,points,n=10)=>turned(c,x,y,z,points.map(([a,b])=>[r*a,r*b]),n)
  if(id==='pumpkin'){
    patch(0xf58419,32,10,(u,v)=>{
      const t=u*tau,h=(v-.5)*PI
      const a=cos(h)*(.97-.081*cos(8*t))
      return [x+r*a*sin(t),y+r*sin(h)*(.66+.23*cos(h)),z+r*a*cos(t)]
    },false,0,(i,j)=>.77-.21*cos(i*PI/2)+.018*j)
    sweep(0x6e8230,[[x,y+.54*r,z],[x,y+.89*r,z],[x+.24*r,y+1.12*r,z-.08*r]],r*.149)
    return
  }
  if(id==='potato'){
    ball(0xda9944,0,0,0,1.12,.81,.92,lean(-.3))
    for(const [u,v,w] of [[.26,.4,.69],[-.43,.13,.82],[.74,-.2,.68]])ball(0x93512b,u,v,w,.104,.079,.086)
    return
  }
  if(id==='milk'){
    lathe(0xfff5d4,[[0,-1],[.69,-1],[.71,-.84],[.71,.47],[.43,.91],[.43,1.26],[0,1.3]])
    lathe(0x418aaf,[[.72,-.44],[.73,.24],[.71,.28]])
    lathe(0xc95539,[[.46,1.19],[.51,1.22],[.51,1.48],[0,1.48]])
    return
  }
  if(id==='egg'){ball(0xffecd0,0,0,0,.78,1.04,.78);return}
  if(id==='pork'||id==='smoked'){
    ball(0xffdbad,0,0,0,1.12,.74,.72)
    ball(id==='pork'?0xe77b65:0x9f4121,0,.098,.08,1.06,.758,.696)
    ball(0xffedc2,-.39,.16,.742,.216,.214,.1)
    return
  }
  if(id==='wheat'){
    for(let i=-1;i<=1;i++){
      const u=x+i*r*.46
      k.beam(0xefac36,[x+i*r*.16,y-r,z],[u,y+r,z],.16*r)
      for(let j=0;j<5;j++)ball(0xffc041,i*.46+(j%2?.121:-.121),.14+j*.267,0,.201,.339,.24,lean(j%2?-.467:.467))
    }
    return
  }
  if(id==='radish'||id==='carrot'){
    const carrot=id==='carrot'
    lathe(carrot?0xff7317:0xfff2cc,[[.01,-1.69],[.42,-.93],[.8,-.12],[.88,.45],[.77,.77],[.48,.91],[0,.96]])
    if(!carrot)lathe(0xafc54a,[[.884,.441],[.79,.766],[.54,.948],[0,.97]])
    else for(let i=0;i<2;i++)ball(0xc14a15,i*.33-.14,i*.41+.08,.837,.224,.043,.042)
  }else if(id==='onion'){
    lathe(0xffca70,[[0,-.8],[.66,-.68],[.94,-.28],[.96,.24],[.82,.56],[.29,.99],[.18,1.35],[0,1.41]],12)
    for(const u of [-.56,0,.56])sweep(0xd28538,[[x+r*u,y-.56*r,z+r*(.74-u*u*.4)],[x+r*u,y+.21*r,z+r*Math.sqrt(.93-u*u)],[x+.24*r*u,y+.906*r,z+.36*r]],.04*r)
    return
  }else if(id==='berry'){
    lathe(0xe22b34,[[0,-1.14],[.36,-.97],[.85,-.21],[.92,.35],[.79,.61],[.52,.76],[0,.78]])
    for(let i=0;i<7;i++){
      const a=i*2.42,b=i%2?.31:-.45,w=i%2?.91:.72
      k.leaf(0xffd361,x+r*w*sin(a),y+r*b,z+r*w*cos(a),.092*r,.15*r,.089*r)
    }
  }else ball(0xe8421f,0,0,0,1,.89,.97)
  for(let i=0;i<5;i++){
    const a=i*tau/5
    k.leaf(0x437b34,x+.273*r*sin(a),y+.837*r,z+.273*r*cos(a),r*.32,r*.17,r*.31)
  }
}

export function sowRow(k,a,row){
  const {patch,sweep,eased}=joinery(k)
  // Split wooden edging into two planks, leaving the walking line clear.
  for(const side of [-1,1]){
    for(const x of [1.5,4.5])eased(side<0?0x92562e:0xb9773c,x,.089,.5+side*.436,2.973,.163,.066,.016,3)
    for(const x of [.069,3,5.931]){
      k.box(0x834928,x,.144,.5+side*.473,.094,.291,.081)
      k.round(0xe6ab65,x,.291,.5+side*.473,.062,.021,.056,6)
    }
  }
  for(let i=0;i<6;i++){
    const p=a.crops?a.crops[i]:{crop:['','tomato','wheat','pumpkin','radish','carrot','berry'][row],stage:3}
    if(!p)continue
    const {crop,stage}=p
    let seed=row*1664301+(i+1)*77397
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const x=i+.45+.1*rand(),z=.46+.07*rand(),phase=rand()*tau
    const ripe=stage===3,scale=(.93+.13*rand())*(ripe?1:.72)
    oval(k,0x714022,x,.218,z,.318,.102,.268)
    const [coat,size,up,reach,width,count]=starts[crop]
    if(stage===0){
      for(const j of [-1,0,1]){
        const u=x+j*.116
        k.leaf(0x955635,u,.297,z,.092,.057,.087)
        if(crop==='potato'&&j===0)produce(k,crop,u,.339,z+.036,size)
        else oval(k,coat,u,.347,z+.023,size,size*(crop==='pumpkin'?.32:.62),size*.749,lean(.349*j))
      }
      continue
    }
    // Blades unfold from a central vein. The rim curls down on heavier leaves.
    const leaf=(u,h,w,t,up,reach,width,c,lobes=0)=>{
      const dx=cos(t),dz=sin(t)
      const blade=(f,g)=>{
        const across=(2*f-1)*width*(.024+sin(PI*g)**.72)*(1+.159*cos(g*tau*lobes))
        return [u+dx*g*reach-dz*across,h+up*g+(.37*reach+.37*up)*sin(g*PI)+.39*Math.abs(across),w+dz*g*reach+dx*across]
      }
      const shade=(i,j)=>(i===2?1.18:.86)*(.69+j*(lobes?.071:.103))
      patch(c,4,lobes?8:5,blade,false,0,shade)
      // Back of the folded leaf is visible at eye height.
      patch(c,4,lobes?8:5,blade,true,0,(i,j)=>shade(i,j)*.81)
    }
    if(stage===1){
      const base=crop==='wheat'||crop==='onion'?.309:.392
      k.round(0x55772e,x,.344,z,.024,.137,.021,6)
      for(let j=0;j<count;j++){
        const t=phase+tau*j/count
        const u=crop==='wheat'?x+.109*sin(t):x
        leaf(u,base,z,t,up*(.823+.441*rand()),reach*(.818+.311*rand()),width,greens[(j+1)%5],crop==='carrot'?3:0)
      }
      continue
    }
    if(crop==='wheat'){
      for(let j=0;j<8;j++){
        const u=x+(rand()-.5)*.619,w=z+(rand()-.5)*.412,h=.287+scale*(.768+.37*rand())
        const leanX=(rand()-.5)*.243
        k.beam(ripe?0xdaa031:0xaec23a,[u,.249,w],[u+leanX,h,w],.027)
        for(let m=0;m<2;m++)leaf(u,.341+.169*m,w,j*2.4+m*PI,.26,.182,.043,ripe?0xcf9d31:0x6bab37)
        for(let m=0;m<7;m++)oval(k,ripe?(m%2?0xffcb44:0xffad25):0xa1cb4a,u+leanX+(m%2?-.026:.026),h-.189+m*.051,w,.046,.085,.047,lean(m%2?.486:-.486))
        if(ripe)k.beam(0xffdd68,[u+leanX,h+.11,w],[u+leanX*1.33,h+.265,w],.012)
      }
    }else if(crop==='tomato'){
      const h=1.27*scale
      k.beam(0x93532c,[x+.059,.228,z-.076],[x-.024,1.655,z-.076],.058)
      sweep(0x4b7728,[[x,.234,z],[x-.045,.34+h*.33,z],[x+.04,.269+h*.67,z],[x,.235+h,z]],.032)
      for(let j=0;j<9;j++){
        const t=j*2.4+phase,y=.419+j*h*.107
        leaf(x,y,z,t,.096,.317*scale,.104,greens[j%4],3)
        if(j%3===1)k.round(0xf6c170,x,y,z-.039,.129,.035,.128,9)
      }
      for(let j=0;j<5;j++){
        const u=x+(j%2?1:-1)*(.127+.052*rand()),y=.536+j*h*.141,w=z+.114+rand()*.107
        k.beam(0x55872d,[x,y+.191,z],[u,y+.053,w],.021)
        if(ripe)produce(k,crop,u,y,w,.12+.027*rand())
        else if(j%2)oval(k,0xa7ce46,u,y,w,.097,.085,.092)
        else flower(k,u,y,w,.047,0xffc12e)
      }
      k.beam(0x659231,[x,.215+h,z],[x+.073,.283+h,z+.057],.02)
      flower(k,x+.073,.283+h,z+.057,.056,0xffdd5b)
    }else if(['radish','carrot','onion'].includes(crop)){
      const onion=crop==='onion',carrot=crop==='carrot'
      const r=onion?.228:carrot?.149:.202,h=ripe?.365+r*.78:.285
      if(ripe)produce(k,crop,x,.357,z,r)
      for(let j=0;j<8;j++){
        const t=j*2.4+phase
        leaf(x,h,z,t,(.163+rand()*.27+(onion?.146:0))*scale,(.197+.205*rand())*scale,onion?.035:carrot?.095:.128,greens[(j+(onion?3:1))%5],onion?0:carrot?4:2)
      }
    }else{
      const pumpkin=crop==='pumpkin',berry=crop==='berry'
      const base=pumpkin?.307:berry?.355:.468
      k.round(0x5a8635,x,base,z-.099,.046,base-.136,.039,6)
      for(let j=0;j<9;j++){
        const t=phase+j*2.4
        leaf(x,base,z-.084,t,(.109+rand()*.298)*scale,(.235+.194*rand())*scale,pumpkin?.177:.112,greens[j%4],3)
      }
      if(pumpkin){
        sweep(0x599331,[[x,.32,z],[x-.29,.323,z-.07],[x-.385,.451,z],[x-.383,.536,z+.11],[x-.325,.435,z+.11]],.024)
        if(ripe)produce(k,crop,x+.048,.486,z+.135,.334)
        flower(k,x-.264,.477,z+.176,.073,0xffb21e)
      }else{
        if(ripe&&!berry)oval(k,0x824526,x,.187,z+.139,.393,.124,.21)
        for(let j=0;j<3;j++){
          const u=x+(j-1)*.219,w=z+.139+.06*(j%2)
          const h=berry?.377+.064*(j%2):.32+.04*(j%2)
          if(ripe){
            if(berry)k.beam(0x508837,[x,.509,z-.066],[u,h+.082,w],.027)
            produce(k,crop,u,h,w,berry?.116:.129)
          }
          if(!ripe||berry||j===1){
            const height=(ripe?.703:.587)+rand()*.127
            k.beam(0x659231,[x,base-.069,z-.099],[u,height,z+.088],.021)
            flower(k,u,height,z+.088,.053,berry?0xfff9dc:0xc399ed)
          }
        }
      }
    }
  }
}
