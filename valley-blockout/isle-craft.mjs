import * as T from 'three'
import {joinery} from './architecture.mjs'
import {weatheredStone} from './strata.mjs'

const {sin,cos,PI}=Math,tau=2*PI
const plank=0xaf632f,honey=0xe6a04c,teal=0x237b76,brass=0xcb8638,iron=0x324455,cream=0xffeabe
const along=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),PI/2)
const front=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)

export function tentDetails(k){
  const {beam,round,box}=k,{patch,sweep}=joinery(k)
  for(const s of [-1,1]){
    patch(0xcd7331,9,9,(u,v)=>[2.5+s*(.066+.554*u)*(.35+.65*v),
      1.596-1.48*v,2.343+.034*sin(9*u+v)],s>0,8)
    beam(0xffe0a5,[2.5+s*.239,1.623,2.395],[2.5+s*.673,.1,2.395],.048)
    for(let i=0;i<6;i++)box(0xa04e24,2.5+s*(.272+.066*i),1.476-.233*i,2.43,.058,.093,.041)
    beam(0x75412c,[2.5+s*2.107,0,2.839],[2.5+s*2.199,.278,2.854],.081)
    sweep(cream,[[2.5+s*.598,1.62,2.391],[2.5+s*1.42,.811,2.63],[2.5+s*2.169,.176,2.849]],.021)
    for(const z of [.23,2.173])sweep(0xb36a36,Array.from({length:12},(_,i)=>{
      const u=i/11
      return [2.5+s*2.033*u,2.247-2.07*u-.179*sin(u*PI),z]
    }),.026)
  }
  round(teal,2.5,1.622,2.375,.106,1.174,.109,12,along)
  for(const x of [2.18,2.82])round(0x80422a,x,1.625,2.377,.113,.079,.112,10,along)
  for(let i=0;i<7;i++)box(i%2?plank:honey,1.866+i*.211,.065,2.625,.205,.12,.669)
  round(teal,1.175,.34,2.488,.216,.769,.208,10,along)
  for(const x of [.971,1.407])round(0x683a29,x,.341,2.486,.224,.079,.224,10,along)
  round(plank,2.5,2.496,.216,.042,.655,.032,8)
  for(const back of [true,false])patch(0xc74b32,9,4,(u,v)=>[2.5+.794*u,2.492+v*.331-.067*u,.221+.104*sin(u*6)],back,8)
}

export function porchDetails(k,hut){
  const {box,beam,round,leaf}=k
  for(let j=0;j<8;j++)beam(j%2?cream:hut?0xbd5f31:teal,[1.867+j*.181,1.931,2.149],[1.867+j*.181,1.713,2.721],.181,.061)
  for(const s of [-1,1]){
    const x=2.5+s*.613
    beam(plank,[x,1.398,2.209],[x,1.678,2.661],.065)
    round(0x62372b,x,1.692,2.712,.047,.184,.047,7)
    if(!hut)continue
    box(0x81432a,2.5+s*.973,.409,2.352,.666,.279,.263)
    box(honey,2.5+s*.973,.522,2.351,.711,.071,.311)
    for(let i=0;i<6;i++){
      const u=2.5+s*(.719+i*.099)
      leaf(0x588a3b,u,.602,2.318,.129,.154,.124)
      leaf(i%2?cream:0xee6c34,u,.687+.037*sin(i*7),2.428,.084,.091,.071)
    }
  }
}

export function reef(k,id){
  const {round}=k
  round(0x786653,0,.02,0,1.636,.594,1.348,15)
  for(let i=0;i<17;i++){
    const a=i*tau/17
    weatheredStone(k,[0x877567,0xb5997d,0x746660][i%3],1.33*cos(a),-.168,1.315*sin(a),
      .331+.129*sin(3*i)**2,.496+.235*cos(5*i)**2,.348+.089*cos(i),a,i)
  }
  if(id==='spring')hotPool(k)
  if(id==='observatory')observatory(k)
}

function hotPool(k){
  const {round,box,leaf}=k,{turned,sweep,patch}=joinery(k)
  turned(0xb18b6a,0,.263,0,[[1.269,0],[1.31,.174],[1.149,.325],[.99,.332]],24,6)
  round(0x60dbd1,0,.561,0,1.11,.057,1.11,28)
  for(let i=0;i<17;i++){
    const a=i*tau/17
    weatheredStone(k,i%2?0x97876d:0xbeaa89,1.102*sin(a),.384,1.106*cos(a),.316,.346+.121*sin(i*7),.218,a,i)
  }
  for(let i=0;i<12;i++){
    const x=(i%6-2.5)*.425,z=-.949-.245*Math.floor(i/6)
    weatheredStone(k,i%3?0x807469:0x9b8a78,x,.411,z,.399,.582+.489*sin(i*1.91)**2,.361,i,i)
    if(i%3)leaf(0x799941,x,1.021,z,.315,.229,.21)
  }
  for(let j=0;j<5;j++){
    const x=-.782+.153*j,h=1.956+.168*sin(4*j)
    round(0x63883d,x,h-.399,-.985,.044,1.481,.041,8)
    for(let l=0;l<3;l++){
      round(0x91ae55,x,h-.68+.339*l,-.984,.055,.036,.051,9)
      for(const s of [-1,1])patch(l%2?0x7eac47:0x4b8b46,2,6,(u,t)=>
        [x+s*.321*t,h+.299*l-.239+.173*sin(3*t)-.194*t,-.948+.286*(u-.5)*sin(t*PI)+.153*t],s>0)
    }
  }
  for(const s of [-1,1]){
    const x=s*1.127
    box(plank,x,.87,.47,.119,1.03,.115)
    round(brass,x,1.209,.47,.144,.053,.147,8)
    round(0xffdc70,x,1.417,.47,.133,.334,.116,8)
    round(teal,x,1.685,.47,.232,.206,.059,8)
  }
  sweep(0xbb9f55,[[.342,1.302,-1.128],[.345,1.43,-.763],[.345,1.364,-.466]],.084,3,9)
  sweep(0x89e4ec,[[.346,1.353,-.463],[.345,1.29,-.323],[.345,1.105,-.26],[.345,.592,-.212]],.035,2,7)
  for(const r of [.153,.258,.436])sweep(0xaceee5,Array.from({length:21},(_,i)=>[.345+r*cos(i*PI/10),.601,-.212+r*sin(i*PI/10)]),.012,2)
  for(let i=-3;i<=3;i++)box(i%2?honey:plank,i*.18,.656,1.238,.169,.111,.613)
}

function observatory(k){
  const {round,leaf,box}=k,{turned,sweep}=joinery(k)
  turned(iron,0,.241,0,[[1.21,0],[1.231,.241],[1.118,.376],[1.118,.924],[1.283,.971],[1.278,1.031]],24,7)
  // A ribbed, closed pressure dome seated inside a brass ring.
  turned(0x397894,0,1.205,0,Array.from({length:12},(_,i)=>[1.144*cos(i*PI/22),1.148*sin(i*PI/22)]),32,2)
  for(let i=0;i<12;i++){
    const a=i*PI/6
    const pos=(r,y)=>[r*sin(a),y,r*cos(a)]
    sweep(brass,Array.from({length:10},(_,j)=>pos(1.156*cos(j*PI/18),1.217+1.163*sin(j*PI/18))),.037,7,7)
    const rot=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a).multiply(front)
    round(brass,...pos(1.132,.901),.159,.082,.155,12,rot)
    round(0xffdc70,...pos(1.178,.901),.103,.024,.104,12,rot)
    leaf(cream,...pos(1.283,1.272),.038,.044,.042)
  }
  for(const y of [.557,1.211])round(brass,0,y,0,1.267,.066,1.254,28)
  for(let i=-2;i<=2;i++)box(i%2?plank:honey,i*.204,.507,1.328,.194,.089,.774)
  round(iron,0,2.355,0,.256,.163,.221,12)
  sweep(brass,[[0,2.394,0],[0,2.685,0],[.06,2.851,.053],[.091,2.871,.259]],.068,7,9)
  round(iron,.09,2.873,.266,.104,.182,.126,10,front)
  round(0x96f1f9,.09,2.873,.358,.094,.034,.092,12,front)
}
