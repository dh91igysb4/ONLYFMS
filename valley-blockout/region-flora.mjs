import * as T from 'three'
import {randomStream} from './scenery.mjs'
import {conifer,cluster,sprout,limb,flares} from './flora-sculpt.mjs'

const {sin,cos,PI}=Math,tau=2*PI
const tilt=(x,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,0,z))
const bark=0x764024,dark=0x573529
const greens={
  fir:[0x1e3941,0x26574b,0x2f7153,0x4c9060,0x68ae64,0x96c770],
  oak:[0x1f3a2c,0x2f6b45,0x3f8a4f,0x5aa85a,0x8cc86c,0xbdde84],
  timber:[0x263f2b,0x3a6941,0x548e38,0x7fac43,0xa5cb61,0xc3df7a],
  willow:[0x1a352e,0x275443,0x42774b,0x628e4a,0x89b456,0xbfd874],
  snow:[0x203847,0x25525c,0x337069,0x85a9c3,0xbfdded,0xeefaff]
}

// Use the village's painted foliage for the broad forms. Small angular
// sprays cost eight triangles each, even in a stand with hundreds of trees.
function tools(k,seed){
  const bud=new T.OctahedronGeometry(1),up=new T.Vector3(0,1,0)
  const sprig=(c,...args)=>k.piece(bud,c,...args)
  const rod=(c,a,b,r,t,n=6)=>{
    const axis=new T.Vector3(...b).sub(new T.Vector3(...a))
    k.round(c,...a.map((v,i)=>(v+b[i])/2),r,axis.length(),t,n,new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
  }
  return {...k,sprig,rod,rand:randomStream(seed)}
}

function roots(k,style){
  const {facade,sprig,leaf,rand}=k
  flares(k,['snow','fir','palm'].includes(style)?.83:1)
  const snow=style==='snow',wet=style==='willow'||style==='snag'
  for(let i=0;i<6;i++){
    facade(0,0,i*2.4)
    const r=.31+rand()*.21
    if(snow)leaf(i%2?0xb5d5e7:0xe1f4ff,0,.073,r*.72,.209,.119,.297)
    else if(i%2){
      for(let j=0;j<3;j++)sprig(wet?0x697847:j?0x6da23d:0x387441,.08*j,.112,r,.067,.116+.084*rand(),.073,tilt(.4+.6*rand(),.57-j*.57))
    }
  }
  facade(0,0,0)
}

// Each fork rises from the bent trunk and splits before the terminal buds.
// Willow shoots arch down the outer edge and leave a space below the canopy.
function broadleaf(k,style,compact){
  const {facade,rand}=k,p=greens[style],willow=style==='willow'
  if(compact){
    limb(k,bark,[[0,-.052,0,.254],[.067,.65,0,.163],[.013,1.17,.076,.068]])
    for(let i=0;i<3;i++)cluster(k,p,.43*cos(i*2.4),.871+.36*rand(),.43*sin(i*2.4),.639,5,0)
    return
  }
  limb(k,bark,[[0,-.073,0,.276],[.071,.51,-.013,.219],[-.041,1.17,.061,.16],[.028,1.76,0,.112],[.048,2.304,-.068,.056]],8)
  const n=willow?7:6,phase=rand()*tau
  for(let i=0;i<n;i++){
    const r=.691+.345*rand(),y=1.59+.612*rand()
    facade(0,0,i*2.399+phase)
    const h=.69+.084*i
    limb(k,i%3?bark:dark,[[0,h,0,.133],[-.087,h+.223,r*.371,.098],
      [-.081,y-.396,r*.608,.079],[0,y,r,.031]])
    limb(k,bark,[[-.081,y-.396,r*.608,.061],[.109,y-.208,r*.682,.038],[.228,y,r*.708,.012]],5)
    cluster(k,p,0,y,r,willow?.621:.659,willow?5:6,0)
    if(willow)for(let j=0;j<4;j++){
      const u=(j-1.5)*.228,v=r+.34+.15*rand(),drop=.75+.585*rand()
      const trail=t=>[u+.083*sin(t*4+j),y+.114-t*drop,v+.189*sin(t*2.95)]
      for(let m=0;m<4;m++){
        const t=m/4,c=m<2?2:3
        sprout(k,p[c],...trail(t),.387*sin(j),-1.031-t*.994,drop*.409,.147-.064*t,.26*cos(j),true)
        sprout(k,p[c+1],...trail(t+.049),.437*cos(j),-.912-t*.955,drop*.313,.084,-.36,true)
      }
    }
  }
  facade(0,0,0)
  cluster(k,p,.083,2.317,-.034,.889,9,0)
}

function palm(k){
  const {rod,leaf,facade,rand}=k
  const axis=i=>[-.22*sin(i*.44),i*.238-.046,.145*sin(i*.32)]
  for(let i=0;i<11;i++){
    const r=.203-.009*i
    rod(0x874626,axis(i),axis(i+1),r,r-.022,9)
    rod(i%2?0xc3843d:0xa46431,axis(i+.23),axis(i+1),r+.013,r,9)
  }
  const [x,y,z]=axis(11)
  for(let i=0;i<13;i++){
    facade(x,z,i*2.4)
    const upper=i>=8,c=upper?0x8ec84d:i%2?0x398640:0x559d44
    const r=upper?1.08:1.25+rand()*.4,lift=upper?.85:.41+rand()*.196
    const mid=t=>[0,y+lift*t-(upper?.52:1.66)*t*(t-.48),t*r]
    limb(k,0x567431,Array.from({length:6},(_,i)=>[...mid(i*.2),.058-i*.009]),5)
    for(let j=0;j<7;j++){
      const t=.171+j*.124,[,h,v]=mid(t),w=.114+.14*sin(t*PI)
      for(const s of [-1,1]){
        const slope=Math.atan((lift-(upper?.52:1.66)*(2*t-.48))/r)
        sprout(k,c,0,h,v,s*.638,slope-.23,w*1.662,.134,s*-.344,true)
      }
    }
    if(i%3===0){
      leaf(0x653323,0,y-.092,.193,.15,.17,.15)
      leaf(0x9e642b,0,y-.047,.231,.129,.132,.145)
    }
  }
}

function snag({rod,facade,sprig,leaf,rand}){
  rod(0x513731,[0,-.162,0],[0,1.08,0],.236,.146,8)
  rod(0x654031,[0,1,0],[.196,1.95,.066],.148,.086,7)
  rod(0xa17146,[.196,1.895,.066],[.381,2.346,.13],.094,.028)
  for(let i=0;i<5;i++){
    facade(0,0,i*2.4)
    const y=.58+i*.217
    rod(0x67402d,[0,y,0],[0,y+.302,.649],.089,.064)
    rod(0x875937,[0,y+.283,.613],[.17,y+.74,.704],.067,.021)
    rod(0x6b472f,[0,y+.283,.613],[-.27,y+.43,.817],.047,.018)
    rod(0xad7958,[-.27,y+.43,.817],[-.31,y+.65,.84],.022,.009)
    leaf(0x64753f,0,y+.28,.422,.114,.081,.251,tilt(-.439))
    for(let j=0;j<4;j++)sprig(0x627640,.03,y+.13,.37+j*.068,.042,.107+.33*rand(),.052)
    if(i%2)for(let j=0;j<3;j++)leaf(j%2?0xbc8457:0xeaac6e,.075*j,.51+j*.097,.154,.166,.047,.142)
  }
}

// The unwalkable apron is mostly seen through the front rank of trees.
// Preserve a broken silhouette here without modelling the smaller twigs.
function distantTree({rand,leaf,sprig,rod,facade},style){
  const p=greens[style],snow=style==='snow'
  rod(bark,[0,-.12,0],[0,2.42,0],.225,.098)
  if(snow||style==='fir'){
    for(let i=0;i<14;i++){
      const v=i/14,y=1.13+v*2.416+.21*rand(),r=1.154-.743*v
      const q=tilt(.428+.473*v)
      facade(0,0,i*2.4)
      leaf(p[snow?1:v<.4?1:2],0,y,r*.31,.532*r,.437,.818*r,q)
      sprig(p[snow?4:v<.58?2:3],0,y+.247,r*.361,.504*r,.391,.798*r,q)
      if(snow)sprig(p[5],.047,y+.347,r*.282,.416*r,.338,.637*r,q)
    }
    leaf(p[snow?5:3],0,3.497,0,.337,.598,.351,tilt(.1))
  }else{
    for(let i=0;i<10;i++){
      const v=i/10,y=1.441+v*.916+.215*rand(),r=1.061-.65*v
      facade(0,0,i*2.4)
      leaf(p[v<.6?1:2],0,y,r,.674,.637,.638)
      leaf(p[v<.45?2:3],0,y+.242,r,.53,.447,.616)
      sprig(p[v<.45?3:4],.087,y+.426,r,.309,.346,.422)
      if(style==='willow')sprig(p[2],0,y-.477,r+.335,.311,.683,.272)
    }
  }
}

export function growTree(k,style,variant){
  const ctx=tools(k,38403+variant*19411)
  if(variant===3&&greens[style])return distantTree(ctx,style)
  roots(ctx,style)
  if(style==='palm')palm(ctx)
  else if(style==='snag')snag(ctx)
  else if(style==='fir'||style==='snow')conifer({...ctx,landscape:true},variant===2,style==='snow')
  else broadleaf(ctx,style,variant===2)
}
