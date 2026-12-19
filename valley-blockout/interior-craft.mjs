// Fittings are made in the same local coordinate system as the furniture.
// Keep each piece with its parent to preserve individual camera cutaways.
import * as T from 'three'
import {joinery} from './architecture.mjs'

const oak=0xca823d,wood=0xad6032,honey=0xe8af65,ink=0x593226,cream=0xffe4be,
  white=0xfff4d7,iron=0x35435b,bronze=0xc48336,brass=0xffbc38,light=0xffdc70,
  red=0xc54934,jade=0x367264,blue=0x406191
const tau=2*Math.PI,sides=[-1,1]
const yaw=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a)
const spin=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
const front=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),tau/4)

// A small gaff-rigged boat on a carved cradle. Planks bend up at the bow
// and stern and both sails billow away from their rigging.
export function shipModel(k,x,y,z,scale){
  const {patch}=joinery(k)
  const p=(u,h,v)=>[x+scale*u,y+scale*h,z+scale*v]
  k.box(ink,...p(0,.039,0),scale*.813,scale*.078,scale*.28)
  for(const s of sides){
    k.box(bronze,...p(s*.26,.1,0),.054*scale,.128*scale,.125*scale)
    for(const [i,c] of [red,0x285666,honey].entries())patch(c,8,1,(u,v)=>{
      const t=(i+v)/3,end=(u-.5)*2
      return p(end*(.397+.247*t),.132+.204*t+.071*end*end,s*(1-end*end)*(.041+.114*t))
    },s<0,3)
  }
  k.beam(wood,p(.03,.29,0),p(.03,1.21,0),.039*scale)
  k.beam(wood,p(.02,.433,0),p(-.57,.467,0),.033*scale)
  for(const s of sides){
    k.beam(honey,p(.03,1.117,0),p(s*.589,.384,0),.013*scale)
    for(const face of sides)patch(s>0?0xffd485:white,5,5,(u,v)=>
      p(.028+s*(.05+.46*u)*(1-.959*v),.465+.061*u*(1-v)+.607*v,
        .12*Math.sin(u*Math.PI)*(1-v)+face*.006),s!==face,8)
  }
  k.box(red,...p(-.066,1.16,0),.194*scale,.084*scale,.026*scale)
}

// Rolled charts cross the folds of the unrolled one. Bearings and contour
// marks sit in the chart plane so the paper remains readable from overhead.
function charts(k,x,y,z){
  k.box(white,x,y+.016,z,.789,.03,.598,yaw(.086),8)
  for(const s of sides){
    k.round(cream,x+s*.358,y+.078,z-s*.028,.061,.636,.059,9,front)
    k.round(ink,x+s*.358,y+.078,z-s*.028+.317,.042,.012,.042,9,front)
  }
  k.round(blue,x+.164,y+.036,z+.078,.083,.012,.083,12)
  k.box(brass,x+.164,y+.043,z+.078,.042,.018,.173,yaw(.584))
  for(let i=0;i<3;i++)k.box(jade,x-.125+.039*i,y+.035,z-.109+i*.089,.227,.013,.028,yaw(.21))
  k.beam(red,[x-.171,y+.046,z+.21],[x+.227,y+.046,z-.172],.027)
}

function strawHat(k,x,y,z){
  const {turned}=joinery(k)
  turned(honey,x,y,z,[[0,0],[.36,.004],[.39,.04],[.238,.067],[.219,.193],[.165,.228],[0,.211]],18,3)
  k.round(blue,x,y+.127,z,.239,.086,.225,18)
  k.box(red,x+.069,y+.132,z+.216,.112,.089,.039,spin(.43),8)
}

function folded(k,x,y,z,count){
  const {eased}=joinery(k)
  for(let i=0;i<count;i++){
    const shift=.044*Math.cos(i*4+x)
    const h=y+.064+.124*i,c=[jade,0x9a4137,0xf4a639,blue][(Math.floor(x)+i)%4]
    eased(c,x+shift,h,z,.586,.14,.49,.066,8)
    k.box(cream,x+shift+.18,h,z,.044,.147,.499,undefined,8)
  }
}

function clothBolts(k,x,y,z){
  const {round}=k
  // Rolled cloth with the end of the spindle exposed, beside the rack.
  for(const [dx,h,c] of [[-.171,.142,0xb5cbaa],[.126,.142,0x415873],[-.022,.379,0xcb8548]]){
    const u=x+dx
    round(c,u,y+h,z,.145,.633,.151,14,front)
    round(ink,u,y+h,z,.054,.661,.056,10,front)
    for(const s of sides)round(cream,u,y+h,z+s*.172,.151,.031,.157,14,front)
  }
}

function noodleBowl(k,x,y,z){
  const {turned}=joinery(k)
  turned(white,x,y,z,[[.098,0],[.107,.049],[.181,.073],[.242,.194],
    [.247,.237],[.22,.233],[.192,.143],[0,.054]],14)
  k.round(blue,x,y+.19,z,.231,.03,.243,14)
  k.round(0xa85427,x,y+.205,z,.213,.019,.214,14)
  k.leaf(cream,x+.067,y+.212,z-.079,.088,.026,.074)
  k.leaf(brass,x+.071,y+.219,z-.084,.044,.026,.041)
  for(const s of sides)k.beam(ink,[x-.183+s*.028,y+.247,z-.23],[x+.206+s*.019,y+.247,z+.206],.023)
}

// Position fixtures only on cells already occupied by the solid counters.
// Vary clutter by what the room does, keeping the serving edges clear.
export function countertop(k,x,z){
  const {box,round}=k,u=x+.5,v=z+.5,y=.895
  if(x===9){
    if(z===11||z===15)noodleBowl(k,u,y,v)
    if(z===13||z===16){
      for(const s of sides){
        round(s<0?jade:red,u+s*.133,y+.137,v,.104,.28,.106,10)
        round(iron,u+s*.133,y+.301,v,.113,.063,.117,10)
      }
    }
  }else if(x===30){
    if(z===12||z===16)clothBolts(k,u,y,v)
    if(z===14)folded(k,u,y,v,3)
  }else if(x>=25&&x<28){
    if(x===25&&z===13)clothBolts(k,u,y,v)
    else if(x===26&&z===14)folded(k,u,y,v,2)
    else if((x+z)%4===0)strawHat(k,u,y,v)
    else if((x+z)%3===1)folded(k,u,y,v,1+(x+z)%4)
    else if(z===12){
      for(const s of sides){
        round(s<0?blue:red,u+s*.134,y+.163,v,.107,.298,.107,12)
        for(const h of [.023,.308])round(honey,u+s*.134,y+h,v,.129,.032,.129,12)
      }
    }
  }else if(x===29&&z===16)folded(k,u,y,v,3)
  else if(x===17&&z===12||x===22&&z===16)charts(k,u,y,v)
  else if(x===23&&z===12)shipModel(k,u,y,v,.709)
  else if(x===21&&z===12||x===17&&z===15)readingLamp(k,u-.157,y,v)
  else if(x===20&&z===13||x===24&&z===13||x===16&&z===13)charts(k,u,y,v)
  else if((x+z)%7===4){
    box(iron,u,y+.032,v,.55,.067,.369)
    for(let j=0;j<3;j++){
      box(j===1?red:jade,u,y+.116+j*.122,v,.479,.121,.332,yaw(j*.091))
      box(white,u,y+.116+j*.122,v+.009,.45,.068,.339,yaw(j*.091))
    }
  }
}

function foldedCushion(k){
  const {patch,sweep}=joinery(k)
  const cloth=(u,v)=>{
    const t=u*2-1
    return [.365*t,1.189-.109*Math.abs(t)**4-.643*v,
      .364+.019*Math.cos(14*u)+.053*Math.sin(v*Math.PI)-.234*v*v]
  }
  patch(0xb56838,12,6,cloth,true,8)
  for(const t of [0,.19,.266])sweep(t?cream:honey,Array.from({length:13},(_,i)=>cloth(i/12,t)),.012,8)
}

function tailoringAwning(k){
  const {patch}=joinery(k)
  // The front edge of the fabric stops short of the changing aisle. Every
  // panel stays with the corresponding rack for camera occlusion.
  for(let i=0;i<4;i++){
    const c=i%2?0xffe6bd:0xa83c33,x=-.5+i*.25
    patch(c,4,6,(u,t)=>[x+.25*u,1.89-.218*t*t+.031*Math.sin(Math.PI*u),-.786+1.244*t],true,8)
    patch(c,6,1,(u,t)=>[x+.25*u,1.679-t*(.073+.087*Math.sin(Math.PI*u)),.458],true,8)
  }
  k.box(ink,0,1.893,-.794,1,.112,.094)
  for(const s of sides){
    k.beam(oak,[s*.442,1.525,0],[s*.442,1.844,-.72],.071)
    k.beam(ink,[s*.442,1.505,0],[s*.442,1.681,.414],.05)
  }
}

// Cast lamp shades and lighter pans under the light pool read at eye level.
function readingLamp(k,x,y,z){
  const {turned,sweep}=joinery(k)
  turned(iron,x,y,z,[[.109,0],[.124,.029],[.077,.059],[.043,.086],[0,.086]],12,7)
  sweep(bronze,[[x,y+.053,z],[x,y+.276,z],[x+.043,y+.439,z],[x+.177,y+.47,z]],.023,7)
  turned(jade,x+.177,y+.471,z,[[.161,-.161],[.164,-.126],[.098,-.023],[.049,.017],[0,.03]],14,7)
  k.round(brass,x+.177,y+.325,z,.167,.024,.167,14)
  k.leaf(light,x+.177,y+.312,z,.094,.053,.094)
}

function cabinPlant(k){
  const {patch,turned}=joinery(k)
  turned(0x994732,0,0,0,[[.207,0],[.238,.077],[.345,.446],[.358,.47],
    [.38,.493],[.38,.579],[.36,.613],[.331,.614],[.321,.56]],14)
  k.round(honey,0,.446,0,.353,.068,.368,14)
  k.round(ink,0,.588,0,.344,.048,.341,14)
  for(let i=0;i<7;i++){
    const a=i*2.4,h=.34+.37*(1+Math.sin(i*3.85))*.5,r=.38-.13*Math.cos(i)
    for(const s of sides)patch(i%2?0x517145:0x77a452,2,6,(u,t)=>{
      const dl=r*t,b=.142*(u*2-1)*Math.sin(t*Math.PI)
      return [Math.sin(a)*dl+Math.cos(a)*b,.581+h*Math.sin(t*1.875)-.39*Math.abs(b)+.004*s,
        Math.cos(a)*dl-Math.sin(a)*b]
    },s<0)
  }
}

export function finishFurniture(k,a){
  const {name,x,z}=a
  if(name==='침대'){
    for(const s of sides)for(const t of sides){
      joinery(k).turned(oak,.425*s,.752,.879*t,[[.078,0],[.09,.046],[.071,.081],[.094,.12],[.075,.179]],9,3)
    }
    // Folded throw at the foot of the patchwork quilt.
    joinery(k).patch(red,12,7,(u,v)=>{
      const q=u*2-1
      return [q*.493,.736-.183*Math.abs(q)**6+.015*Math.sin(u*19+v),.53+.278*v+.016*Math.cos(8*u)]
    },true,8)
    for(let i=0;i<12;i++)k.beam(cream,[(i-5.5)*.064,.729,.794],[(i-5.5)*.064,.702,.885],.018)
  }else if(name==='의자')foldedCushion(k)
  else if(name==='화분')cabinPlant(k)
  else if(name==='탁자')readingLamp(k,-.831,.812,-.228)
  else if(name==='옷 가게')tailoringAwning(k)
  else if(name==='안내 데스크'){
    k.box(ink,0,.401,0,.874,.687,.813)
    for(const s of sides){
      k.box(wood,0,.419,s*.43,.919,.583,.116)
      k.box(jade,0,.419,s*.492,.729,.432,.024)
    }
    joinery(k).fishRelief(0,.419,.513,.467)
    k.box(honey,0,.133,0,.981,.092,.943)
    k.box(bronze,0,.687,0,.97,.056,.947)
  }else if(name==='승강기'){
    k.box(wood,0,2.188,0,1,.12,.956)
    k.box(honey,0,2.27,0,.997,.05,.916)
    if(z===4){
      for(const s of sides)k.beam(iron,[0,2.026,.522],[s*.082,2.102,.522],.025)
    }else{
      const s=z-4
      k.box(ink,s*.315,1.083,.507,.177,.446,.038)
      for(const j of sides)k.round(j>0?brass:cream,s*.315,1.071+j*.089,.531,.051,.028,.048,9,front)
    }
  }else if(name==='명예의 전당'){
    k.box(ink,0,2.059,-.208,.998,.11,.369)
    k.box(oak,0,2.133,-.232,.995,.088,.396)
    k.box(bronze,0,2.042,-.025,.562,.032,.074)
    k.box(light,0,2.016,-.036,.449,.031,.054)
    for(const s of sides){
      if(a.drawLiveFame&&(x===16&&s>0||x===17&&s<0))continue
      k.box(honey,s*.461,1.475,-.158,.052,1.161,.154)
    }
    if(!a.drawLiveFame&&x%4===0)k.box(bronze,0,.975,.336,.536,.109,.103)
  }
}
