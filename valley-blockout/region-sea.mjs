import * as T from 'three'
import {joinery} from './architecture.mjs'
import {shipwright,weatherShip} from './shipwright.mjs'
import {seaBed,islandCoast,sandLife,fishingStage} from './sea-landforms.mjs'
import {workshop} from './hall.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {randomStream} from './scenery.mjs'
import {surface} from './layout.mjs'
import {weatheredStone} from './strata.mjs'
import {limb,sprout} from './flora-sculpt.mjs'

const {cos,sin,PI}=Math
const dark=0x4a2d2c,oak=0xad6032,pine=0xca823d,edge=0xe8af65,iron=0x35435b,brass=0xc48336
const rope=0xd5a86b,red=0xc03c2b,white=0xfff1d5,teal=0x296577
const sides=[-1,1]
const spin=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z))
const flat=spin(PI/2,0,0)
function ring(k,c,x,y,z,r,d,q=flat){
  k.piece(new T.TorusGeometry(r,d,5,16),c,x,y,z,1,1,1,q)
}
function line(k,a,b,dip=.19,c=rope,size=.039){
  const p=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sin(PI*t)*dip,a[2]+(b[2]-a[2])*t]
  for(let j=0;j<6;j++)k.beam(c,p(j/6),p((j+1)/6),size)
}
// Each panel has two sets of normals. The back of a torn sail stays
// opaque when the camera passes under the yard and around to the bow.
function canvasPanel(k,color,point,rows,columns,skip=()=>false){
  const vertices=[],index=[]
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    vertices.push(...point(i/columns,j/rows))
    if(!i||!j||skip(j-1))continue
    const b=j*(columns+1)+i,a=b-columns-1
    index.push(a-1,b-1,a,a,b-1,b)
  }
  const n=vertices.length/3
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices.concat(vertices),3))
  g.setIndex(index.concat(index.slice().reverse().map(i=>i+n)))
  g.computeVertexNormals()
  k.piece(g,color,0,0,0,1,1,1,undefined,8)
}

// The net hangs from a sagging headrope. Its foot curves out into the
// current, with alternate knots meeting in the centre of each diamond.
function net(k,a,b,rows=4,cols=10){
  const sample=(u,t)=>{
    const sway=sin(PI*u)
    return [a[0]+(b[0]-a[0])*u-.119*t*sway,(a[1]+(b[1]-a[1])*u-.137*sway)*(1-t)+.047*t,
      a[2]+(b[2]-a[2])*u+.157*t*sway]
  }
  line(k,a,b,.137,rope,.047)
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const top=(j%2===0?j:j+1)/rows,lower=(j%2===0?j+1:j)/rows
    const mid=sample((i+.5)/cols,lower)
    for(const end of [i,i+1])k.beam(0x4c6560,sample(end/cols,top),mid,.023)
    if(!j&&i%2===0)k.leaf(i%4?0xffb744:red,...sample((i+.31)/cols,0),.089,.103,.094)
  }
}

function creel(k,x,y,z,r){
  const wall=t=>r*(.916+.168*sin(t*PI)-.267*t)
  k.round(dark,x,y+.056,z,r*.964,.109,r,13)
  for(let i=0;i<13;i++){
    const a=2*PI*i/13
    const p=t=>[x+wall(t)*sin(a),y+t*r*1.58,z+wall(t)*cos(a)]
    k.beam(pine,p(0),p(.47),.036)
    k.beam(i%2?oak:edge,p(.47),p(1),.036)
  }
  for(const t of [.16,.386,.66,.945])ring(k,t>.8?teal:rope,x,y+t*r*1.58,z,wall(t),.031)
  k.round(dark,x,y+r*1.419,z,r*.661,.037,r*.643,12)
  k.round(iron,x,y+r*1.478,z,r*.383,.043,r*.37,12)
}
function barrel(k,x,y,z,r=.3){
  // Bow each stave out towards the bilge. Iron hoops use the same profile.
  const {patch}=joinery(k),radius=t=>r*(.803+.195*sin(t*PI))
  const staves=[0x9c572f,oak,0xb56e37,0x934829,0xac6338]
  for(let i=0;i<12;i++){
    patch(staves[(i+Math.floor(x))%5],3,6,(u,t)=>{
      const a=(i+u)*PI/6,rad=radius(t)*(u===0||u===1?.963:1)
      return [x+rad*sin(a),y+r*t*2.64,z+rad*cos(a)]
    },false,3,(j,b)=>(j===0||j===3?.6:1)*(.77+.039*b))
  }
  for(const h of [.104,.358,.66,.891]){
    patch(iron,12,3,(a,t)=>{
      const b=h+(t-.5)*.068,rad=radius(b)*(t===0||t===1?.977:1.062)
      return [x+rad*sin(a*2*PI),y+r*b*2.64,z+rad*cos(a*2*PI)]
    },false,7)
  }
  k.round(pine,x,y+r*2.604,z,.79*r,r*.086,.785*r,12)
  k.round(dark,x+r*.28,y+r*2.659,z,.12*r,r*.043,.12*r,6)
}
function crate(k,x,y,z,r=.73){
  k.box(0x924829,x,y+r*.5,z,r,r,r,undefined,3)
  for(const s of sides){
    for(const d of sides){
      k.box(edge,x+s*r*.44,y+r*.5,z+r*.51*d,r*.1,r,r*.068)
      k.box(pine,x,y+r*(.5+.44*s),z+r*.51*d,r,r*.11,r*.1)
      k.box(pine,x+r*.51*d,y+r*(.5+.44*s),z,r*.085,r*.105,r)
      k.box(oak,x+r*.51*d,y+r*.5,z+r*.44*s,r*.083,r*.78,r*.105)
    }
    k.beam(edge,[x-.38*r,y+.89*r,z+s*.54*r],[x+.38*r,y+.11*r,z+s*.54*r],r*.086)
    k.beam(pine,[x+s*.519*r,y+.89*r,z-.38*r],[x+s*.519*r,y+.11*r,z+.38*r],r*.071)
    k.box(edge,x,y+r*1.01,z+r*.44*s,r*1.04,r*.09,r*.11)
    k.beam(pine,[x-.43*r*s,y+r*1.02,z-.4*r],[x+.43*r*s,y+r*1.02,z+.4*r],r*.085)
  }
}
function gull(k,x,y,z,egret=false){
  const h=egret?.39:.13
  for(const s of sides){
    k.beam(egret?iron:brass,[x+s*.084,y,z],[x+s*.065,y+h,z],.033)
    k.leaf(egret?0xe2edf0:0x8a9ab0,x+s*.117,y+h+.115,z-.106,.079,.108,.25)
  }
  k.piece(new T.IcosahedronGeometry(1,1),white,x,y+h+.106,z,.177,.158,.291)
  k.beam(white,[x,y+h+.11,z],[x+.05,y+2*h+.147,z+.145],.114)
  k.piece(new T.IcosahedronGeometry(1,1),white,x+.05,y+2*h+.147,z+.145,.129,.129,.134)
  k.leaf(brass,x+.127,y+2*h+.131,z+.294,.072,.04,egret?.215:.136,spin(0,.44,0))
  for(const s of sides)k.leaf(iron,x+.086*s+.05,y+2*h+.182,z+.224,.024,.023,.024)
}

// Canvas cut into narrow stitched gores. The hems are torn unevenly, and
// both the curvature and the separate rigging follow the raked yardarm.
function sail(k,x,y,z,width,height,rake,rand,top){
  const fabric=[0xfbe6b2,0xe8c087,0xf3d49d,0xffedc1]
  const pt=(u,t)=>{
    const belly=sin(t*PI)*(.216*(1-.79*u*u)+.019*sin(u*PI*13)+.011*sin(u*PI*37+2*t))
    return [x+u*width+height*.19*t,y+u*rake-height*t-.14*(1-4*u*u),
      z+.27*u+height*(.065*t+belly)]
  }
  const ends=Array.from({length:29},(_,i)=>.86+rand()*.16-(i%9===4?.43:0)-(i%11===2?.18:0))
  for(let i=0;i<28;i++){
    const edge=i===0||i===27
    const sample=(s,t)=>pt((i+s)/28-.5,t*(ends[i]+s*(ends[i+1]-ends[i])))
    const tear=j=>((i===4||i===16||i===17)&&j===6)||(i===12&&j>5)
    canvasPanel(k,edge?0xbc5142:fabric[Math.floor(i/4)%4],sample,12,3,tear)
    // Stitched reinforcement alongside the leading edge of every gore.
    if(i%4===0)canvasPanel(k,0xb18b64,(s,t)=>{
      const p=sample(s*.057,t)
      p[2]+=.013
      return p
    },12,1,tear)
  }
  k.beam(dark,pt(-.55,0),pt(.55,0),.156)
  for(let i=-5;i<=5;i++){
    const u=i*.089
    k.beam(rope,[x+u*width,y+u*rake+.049,z+.27*u],pt(u,.042),.039)
  }
  for(const s of sides){
    line(k,pt(s*.52,0),top,.09,dark)
    for(const n of [.43,.49])k.beam(rope,pt(s*n,0),pt(s*n,.067),.075)
  }
}
function mast(k,x,z,tall,rand){
  const h=tall?8.68:7.17,lean=tall?1.56:-1.45
  const top=[x+lean,h,z]
  k.round(dark,x,.92,z,.398,.45,.335,11)
  k.round(brass,x,1.09,z,.347,.062,.339,11)
  const pole=t=>[x+lean*t,.89+(h-.89)*t,z]
  limb(k,oak,[[...pole(0),.172],[...pole(.43),.143],[...top,.102]],10)
  for(const s of sides){
    k.beam(pine,[x+.47*s,.751,z],[x+.074*s,1.574,z],.121,.163)
    k.beam(0x593226,[x,.752,z+.414*s],[x+.104,1.417,z],.077,.149)
  }
  for(let j=0;j<5;j++)ring(k,rope,...pole((.733+.051*j)/(h-.89)),.159,.028)
  ring(k,iron,x,.834,z,.407,.059)
  ring(k,brass,x,.955,z,.378,.035)
  for(const y of [1.3,1.49,h-1.68,h-.29])k.round(dark,x+lean*(y-.89)/(h-.89),y,z,.189,.124,.191,9)
  for(const s of sides){
    // The standing rigging stays behind the bellying cloth. Fore shrouds
    // narrow toward the stem and the main pair clears the broken bulwark.
    const step=(t,i)=>{
      const spread=tall?3.631:i?3.181:2.741
      const px=23.5+s*spread
      return [top[0]+(px-top[0])*t,h+(1.354-h)*t-.184*sin(t*PI),z+(i?-.081:-1.166)*t]
    }
    for(const i of [0,1]){
      const end=step(1,i)
      line(k,top,end,.184,dark,.046)
      k.round(brass,...end,.077,.152,.058,7)
    }
    for(let j=4;j<14;j++)k.beam(rope,step(j/14,0),step(j/14,1),.036)
  }
  const reach=tall?10.7:7.7
  const yard=x+lean*.86
  sail(k,yard,h-1.07,z+.22,reach,tall?3.99:2.72,tall?-1.47:1.35,rand,top)
  if(tall)k.emblem=new T.Vector2(yard+2.489,h-2.859)
  k.round(dark,top[0],h-.12,z,.393,.33,.534,10)
  for(let j=0;j<9;j++){
    const a=2*PI*j/9
    k.beam(pine,[top[0]+.384*sin(a),h-.263,z+.384*cos(a)],
      [top[0]+.507*sin(a),h+.036,z+.507*cos(a)],.07)
  }
  k.round(edge,top[0],h+.054,z,.545,.097,.545,10)
  k.round(iron,top[0],h+.58,z,.046,1.16,.04,7)
  for(const [start,end,c] of [[0,.234,red],[.234,.334,white],[.334,1,red]]){
    canvasPanel(k,c,(s,t)=>{
      const u=start+(end-start)*s
      return [top[0]-u*1.81,h+.901-.106*sin(u*PI*2)+(t-.5)*(.619-.585*u),z+.158*sin(u*PI*2.76)]
    },2,8)
  }
  k.leaf(brass,top[0],h+1.208,z,.137,.154,.137)
  if(!tall)gull(k,top[0]+.343,h+.11,z+.18)
}

function wreck(world,make,rand,bed){
  const deck=shipwright(world,make,bed,{line,ring,gull})
  const kit=make('난파선 · 화물과 닻','fixture')
  for(const [x,z] of [[22.5,7.52],[21.63,9.43],[26.4,15.4],[20.51,23.62],[26.52,27.32],[21.67,29.77]]){
    crate(kit,x,.717,z)
    barrel(kit,x,.726,z-.715,.262)
    if(x>25)barrel(kit,x,1.49,z,.224)
    else gull(kit,x,1.49,z)
  }
  for(let i=0;i<11;i++){
    const z=24+.18*i,x=i<5?24:25
    kit.beam(i%3===0?dark:pine,[x-.28,.75,z],[x+rand()*.6,.28+rand()*.33,z],.161,.097)
  }
  for(let i=0;i<6;i++)kit.beam(i%2?oak:edge,[26,.22,17.24+i*.29],[26.4+rand(),.29+rand()*.58,17.24+i*.29],.164)
  for(const [x,z] of [[21.47,17.28],[25.2,11.66],[22,27.4]]){
    for(let j=0;j<4;j++)ring(kit,rope,x,.766+j*.032,z,.323-j*.037,.034)
  }
  ring(kit,iron,19.74,1.72,15.2,.223,.061,spin(0,0,0))
  kit.box(iron,19.74,1.02,15.2,.136,1.18,.134)
  kit.box(iron,19.74,1.26,15.2,.94,.129,.14)
  for(const s of sides){
    kit.beam(iron,[19.74,.41,15.2],[19.74+s*.56,.72,15.2],.136)
    kit.leaf(iron,19.74+s*.56,.78,15.2,.154,.195,.093)
  }
  for(const z of [11.1,16.75,20.54,23.83,26.18,28.7]){
    const len=z===11.1?5.5:5
    deck.box(0x794229,23.5,.735,z,len,.034,.157)
    for(let j=0;j<6;j++)deck.round(iron,21.25+j*.89,.761,z,.04,.024,.04,6)
  }
  for(const [x,z] of [[22.5,12.69],[23.3,22.34],[23.47,28.1]]){
    deck.box(dark,x,.736,z,1.62,.051,1.08)
    for(const s of sides){
      deck.box(oak,x+s*.842,.792,z,.109,.132,1.236)
      deck.box(oak,x,.792,z+s*.566,1.66,.132,.091)
      for(const t of sides)deck.round(brass,x+s*.841,.866,z+t*.533,.043,.031,.045,7)
      deck.box(iron,x+s*.57,.841,z-.556,.176,.039,.165)
    }
    ring(deck,brass,x,.852,z+.549,.085,.023)
    for(let j=-4;j<=4;j++)deck.box(pine,x+j*.175,.764,z,.077,.032,1.06)
    for(const d of [-.48,0,.48])deck.box(0x904625,x,.78,z+d,1.67,.041,.075)
  }
  // The torn edge exposes the floor joists in the two missing deck bays.
  for(const s of sides){
    deck.box(dark,25+s*.982,.497,25,.113,.364,1.968)
    for(let i=0;i<5;i++){
      const a=24.112+i*.387
      const len=.168+.196*sin(i*2.39+s)**2
      deck.beam(i%2?oak:pine,[25+s*.973,.692,a],[25+s*(.98-len),.521+.103*cos(i),a+.089],.126,.063)
    }
  }
  for(const z of [12.92,22.48,26.51]){
    const x=z>25?20.345:26.72
    for(const dz of [-.53,.53]){
      deck.round(iron,x,.943,z+dz,.114,.43,.103,8)
      deck.round(brass,x,1.172,z+dz,.142,.069,.137,8)
    }
    for(let i=0;i<3;i++)line(deck,[x,1.109-i*.063,z-.53],[x,1.086-i*.073,z+.53],.176)
  }
  for(const [x,z,tall] of [[23.5,10.5,false],[24.5,20.5,true]])mast(make('난파선 · 찢어진 돛','mast'),x,z,tall,rand)
  return kit
}

// Broken strands of foam and submerged blue-green shelves soften the bases
// of individual rocks. Every arc is placed beyond the playable coastline.
const reefs={
  wreck:[[4,7,9,-.62,1.2],[9,11,8,-.22,.74],[1,25,13,-.63,1.24],[35,6,11,.48,1.13],[39,23,9,-.74,1.36],[12,29,5,.49,.85],[34,31,5,.21,.57]],
  island:[[3,11,10,-.94,.78],[10,3,8,-.24,.77],[30,2,12,.18,.95],[3,22,11,.89,.96],[12,29,9,.44,.76],[36,32.55,12,-.52,.99]],
  crescent:[[2,20,12,.91,1.06],[4,12,12,-.99,.77],[29,5,10,.54,.93],[36,15,10,-.58,1.06],[39,25,5,-.51,.86],[9,29,8,.53,.88],[31.15,33.25,7,-.57,.71]],
  twin:[[4,4,10,.24,.92],[35,2,10,.39,.9],[4,13,8,.51,1.08],[36,17,9,-.46,1.16],[4,26,11,.61,.81],[34,31,11,-.53,.94]],
  tideflat:[[6,34,11,-.21,.77],[25,34,9,-.51,.79],[37,29,10,-.47,1.14]],
  farm:[[1,21,6,1.06,.68],[3,28,9,.24,.72],[25,29,13,-.23,.77],[36,4,4,.49,.74],[.2,10,6,-1.32,.64]]
}
function wash(k,x,z,r,rand){
  if(k.bed)return k.bed.wash(x,z,r*.843,r*.77)
  k.leaf(0x247890,x,-.014,z,r*1.2,.042,r*.92)
  k.leaf(0x419ea7,x,.002,z,r,.044,r*.79)
  for(let j=0;j<12;j++){
    const a=j*.531+rand()*.23,u=x+r*(.92+rand()*.17)*cos(a),v=z+r*.81*sin(a)
    k.leaf(j%3?0x71c9cb:0xd2f4e9,u,.043+rand()*.016,v,r*(.091+rand()*.135),.017,.041,spin(0,-a-PI*.5,0))
  }
}
function ridge(k,x,z,len,yaw,size,rand){
  const stone=[0x60707f,0x8796a0,0x697b88,0x95a5a7,0x748492]
  for(let f=0;f<len;){
    const t=f/len,bend=sin(t*PI)*1.24+.34*(rand()-.5)
    const u=x+cos(yaw)*f-sin(yaw)*bend,v=z+sin(yaw)*f+cos(yaw)*bend
    const s=size*(.32+.5*sin(t*PI)+rand()*.31)
    wash(k,u,v,s*1.34,rand)
    for(let j=0;j<6;j++){
      const a=j*2.38,r=s*(j===0?.89:.19+rand()*.32)
      const px=u+(j?s*.79*cos(a):0),pz=v+(j?s*.61*sin(a):0)
      const h=r*(.52+rand()*.64)
      const tint=stone[Math.floor(rand()*stone.length)],angle=yaw+rand()*.317-.151
      weatheredStone(k,tint,px,-.091,pz,r,h+.097,r*.893,angle,rand()*16)
      if(j===0&&rand()<.17)gull(k,px,h*1.03,pz)
    }
    f+=s*(1.42+rand()*1.89)
  }
}
function palm(k,x,z,h,drift){
  const at=t=>[x+drift*t*t,.35+h*t,z-.23*t]
  for(let j=0;j<10;j++){
    const p=at(j/10)
    k.beam(j%2?0x75402f:0x985734,p,at((j+1)/10),.233-j*.008)
    k.round(0xc68b50,...p,.182-j*.007,.038,.182-j*.007,8)
  }
  const [u,y,v]=at(1)
  for(let i=0;i<13;i++){
    const a=i*2.4,r=i<7?h*.613:h*.474
    const c=[0x498541,0x78b941,0x4da14b,0x8fc243][i%4]
    const pt=t=>[u+r*t*cos(a),y+r*(.239*sin(t*PI)+(i<7?-.46:.06)*t),v+r*t*sin(a)]
    for(let j=0;j<5;j++){
      const t=(j+.5)/5,mid=pt(t)
      k.beam(c,pt(j/5),pt((j+1)/5),.076)
      k.leaf(c,...mid,.24*r,.084,r*(.106+.067*sin(PI*t)),spin(0,-a,(i<7?-.42:.05)+.63*cos(t*PI)))
    }
  }
  for(const s of sides)k.leaf(0x9b5527,u+s*.148,y-.19,v+.11,.142,.186,.157)
}
function islet(k,x,z,r,rand){
  wash(k,x,z,r*1.48,rand)
  for(let j=0;j<8;j++){
    const u=x+cos(j*2.38)*r*.56,v=z+sin(j*2.38)*r*.35
    k.leaf(0xc38f51,u,.113,v,.68*r,.24,.54*r)
    k.leaf(0xffdd96,u,.212,v,.653*r,.227,.49*r)
    if(j%2)k.leaf(0x667a81,u+.68*cos(j*2.38),.12,v+.55*sin(j*2.38),.42,.46,.37)
  }
  k.leaf(0x84b445,x,.361,z,r*.761,.178,r*.535)
  palm(k,x-.26,z,2.86,-.86)
  palm(k,x+.29,z+.23,1.99,.69)
  for(let j=0;j<18;j++){
    const a=j*2.4
    k.leaf(j%2?0x87ba42:0x44874a,x+cos(a)*.79,.47,z+sin(a)*.47,.22,.14+rand()*.199,.22)
  }
}
function floats(k,x,z,rand){
  wash(k,x,z,.84,rand)
  k.round(iron,x,.128,z,.344,.232,.34,9)
  k.round(red,x,.393,z,.361,.342,.212,9)
  k.round(white,x,.56,z,.219,.132,.176,9)
  k.round(iron,x,.883,z,.038,.64,.046,6)
  k.round(brass,x,1.22,z,.128,.119,.11,7)
  k.box(red,x-.207,1.06,z,.418,.174,.053)
}
const debris=[[17.3,9],[31.1,18.3],[14.7,24.2],[32.3,26.4],[19.4,30.4],[28.6,11.7]]
const buoys=[[14.53,15.1],[30.08,7.8]]
function flotsam(k,rand,fixed){
  for(const [x,z] of debris){
    wash(k,x,z,1.09,rand)
    for(let j=0;j<4;j++){
      k.box(j%2?0xa3633c:0x6e4535,x+.273*j,.04+rand()*.072,z+rand()*.78,.194,.156,1.1+rand()*.81,spin(.097*rand(),rand()-.5,0))
    }
    if(z>20)barrel(k,x-.24,-.27,z,.329)
    else crate(k,x-.25,-.232,z,.76)
  }
  // A snapped spar trails the ship to starboard.
  fixed.beam(dark,[27.05,.51,19.13],[33.86,.12,15.37],.309)
  for(let i=0;i<9;i++){
    const x=27.29+i*.73,z=19.16-i*.411
    fixed.beam(i%2?oak:pine,[x,.093,z-.44],[x+.82,.096,z+1.14+rand()],.154,.142)
  }
  line(fixed,[26.76,1.24,19.23],[33.3,.18,15.65],.22)
  for(const [x,z] of buoys)floats(k,x,z,rand)
}
function swell(mesh,time){
  // Quantize one phase per detached group. Debris rises as one mass but
  // the snapped spar tied to the ship keeps both ends of the rope anchored.
  const attr=mesh.geometry.attributes.position,phase=new Uint8Array(attr.count)
  for(const [j,[x,z]] of [...debris,...buoys].entries()){
    for(let i=0;i<phase.length;i++){
      if(Math.abs(attr.getX(i)-x)<1.36&&Math.abs(attr.getZ(i)-z)<1.95)phase[i]=1+j
    }
  }
  mesh.geometry.setAttribute('swellId',new T.Uint8BufferAttribute(phase,1))
  const paint=mesh.material.onBeforeCompile,key=mesh.material.customProgramCacheKey()
  mesh.material.customProgramCacheKey=()=>key+'-flotsam'
  mesh.material.onBeforeCompile=(shader,r)=>{
    paint(shader,r)
    shader.uniforms.wakeTime=time
    shader.vertexShader='uniform float wakeTime; attribute float swellId;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(swellId>.5){
        float swell=1.7*wakeTime+2.4*swellId;
        transformed.y+=.048*sin(swell)+.017*cos(.77*swell);
        if(swellId>6.5)transformed.x+=.084*position.y*cos(swell);
      }`)
  }
}
// Auxiliary platform lies outboard of the narrow jetty and opposite the
// skiff, leaving the original boarding square and approach unobstructed.
function dock(k,x,z,rand){
  const y=.59
  for(let j=0;j<9;j++){
    const v=z-.87+j*.217
    k.box([0xba6632,pine,0xd38a44,oak][j%4],x-.63,y-.071,v,1.224+.031*cos(4*j),.138,.208)
    for(const s of sides)k.round(iron,x-.63+s*.483,y+.007,v,.027,.018,.029,7)
  }
  for(const s of sides){
    k.box(dark,x-.619,y-.148,z+s*.782,1.32,.176,.183)
    k.beam(0x764024,[x-1.149,.019,z+s*.796],[x-.211,.445,z+s*.796],.137)
  }
  // A narrow leaning spar with two sea flags is visible above the palms.
  const px=x-1.149,pz=z-.837
  k.round(oak,px,1.883,pz,.068,2.41,.043,9)
  for(let j=0;j<4;j++)k.round(rope,px,1.016+.045*j,pz,.079,.037,.079,8)
  k.leaf(brass,px,3.112,pz,.086,.092,.086)
  for(const [h,c] of [[2.951,red],[2.356,teal]]){
    for(const [a,b,col] of [[0,.193,c],[.193,.302,white],[.302,1,c]]){
      canvasPanel(k,col,(s,t)=>{
        const u=a+(b-a)*s
        return [px-u*1.024,h-.067*sin(PI*u)-.092*u-t*.414*(1-.938*u),pz+.143*sin(u*5.83)]
      },2,6)
    }
  }
  net(k,[x-1.206,.786,z-.84],[x-1.206,.786,z+.84],4,8)
  line(k,[px,2.16,pz],[x-.081,.945,z-.861],.116,0xb58b58,.023)
  for(const u of [x-1.15,x-.064]){
    for(const v of [z-.84,z+.84]){
      k.round(dark,u,.357,v,.108,1.29,.101,8)
      for(let j=0;j<3;j++)k.round(rope,u,.779+j*.067,v,.123,.056,.119,8)
      k.round(edge,u,1.014,v,.113,.035,.113,8)
    }
    if(u>x-.8)line(k,[u,.86,z-.84],[u,.86,z+.84],.187)
  }
  barrel(k,x-.74,y,z-.38,.297)
  crate(k,x-.687,y,z+.37,.547)
  gull(k,x-.687,1.161,z+.37)
  const u=x-1.15,v=z+.84
  k.round(iron,u,1.48,v,.042,1.02,.049,7)
  k.round(iron,u,2.051,v,.17,.381,.16,5)
  k.round(0xffdc70,u,2.056,v,.182,.248,.181,6)
  k.round(teal,u,2.307,v,.261,.207,.047,6)
  ring(k,red,x-.56,.65,z+1,.213,.067,spin(0,0,0))
  for(const s of sides)k.box(white,x-.56+s*.199,.65,z+1,.129,.091,.128)
  for(let i=0;i<9;i++){
    const t=i/8
    k.leaf(i%3?0x74c6c4:0xc9efe3,x-1.39-rand()*.27,.029,z-.9+1.77*t,.069,.016,.098)
  }
}

function rush(k,x,y,z,rand){
  for(let j=0;j<12;j++){
    const u=x+rand()*.6-.3,v=z+rand()*.6-.3,h=.19+rand()*.49
    const tip=[u+rand()*.29-.102,y+h,v+rand()*.18-.08]
    sprout(k,j%2?0x92a644:0x4e834a,u,y-.074,v,j*2.4,1.01+.249*sin(j),h+.134,.072,.137,true)
    if(j%4===0)k.beam(0x697b32,[u,y-.082,v],tip,.026)
    if(j%4===0)k.leaf(0xbb703c,...tip,.063,.166,.054)
  }
}
function star(k,x,y,z,r){
  for(let j=0;j<5;j++){
    const a=j*PI*.4+.37
    limb(k,0xe0573c,[[x,y,z,r*.231],[x+r*.481*cos(a),y+.012,z+r*.481*sin(a),r*.159],[x+r*cos(a),y-.018,z+r*sin(a),r*.056]],5)
    k.leaf(0xff9c6b,x+.54*r*cos(a),y+.025,z+.54*r*sin(a),.038,.024,.038)
  }
}
function crab(k,x,y,z){
  const angle=3.12*sin(4*x+1.37*z)
  k.facade(x,z,angle)
  k.leaf(sin(2*x+z)>0?0xd85535:0xc04a33,0,y+.071,0,.158,.081,.128)
  for(const s of sides){
    const phase=13+Math.floor(4+3.9*sin(1.7*z+x+s))
    for(let j=0;j<4;j++)k.beam(0xb7462c,[s*.078,y+.078,(j-2)*.034],[s*.226,y-.032,(j-2)*.079],.031)
    k.leaf(0xf46d37,s*.145,y+.117,.132,.066,.061,.091,spin(0,s*.39,0),phase)
    for(const side of sides)k.leaf(0xff975a,s*.16+side*.026,y+.132,.203,.027,.036,.055,spin(0,side*.26,0),phase)
    k.leaf(iron,s*.049,y+.144,.066,.019,.029,.021)
  }
  k.facade(0,0,0)
}
function claws(material,time){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-tide-life'
  material.onBeforeCompile=(shader,r)=>{
    before(shader,r)
    shader.uniforms.tideClock=time
    shader.vertexShader='uniform float tideClock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(paint>=13.){
        float open=smoothstep(.51,.93,sin(paint*2.4+.97*tideClock));
        transformed.y+=.033*open*(1.+.34*sin(tideClock*6.4+paint));
      }`)
  }
}
function tidal(world,k,rand){
  // The mud is open to walking at low tide. Keep shell patches and glints
  // ankle-high there. Fishing gear and taller birds stay inside the channels.
  for(const [x,z] of [[5.92,23.3],[14.94,15.92],[18.7,22.23],[30.48,16.33],[34.21,23.46],[28.43,21.46]]){
    wash(k,x,z,.61,rand)
    rush(k,x,0,z,rand)
    gull(k,x+.382,.018,z+.27,true)
  }
  for(const [x,z] of [[22.37,26.12],[33.42,22.28],[15.47,16.37],[4.74,19.29]]){
    k.round(dark,x,.729,z,.078,1.64,.076,7)
    for(let i=0;i<5;i++)k.round(i%2?white:red,x,1.508-i*.13,z,.091,.124,.091,7)
    gull(k,x,1.563,z)
  }
  for(const [x,z] of [[11,30.76],[38.3,27.81]]){
    const last=[x+3.26,.86,z-.47]
    for(const p of [[x,.86,z],last]){
      k.round(dark,p[0],.423,p[2],.118,1.176,.083,7)
      k.round(rope,p[0],.85,p[2],.115,.09,.115,8)
    }
    line(k,[x,.86,z],last,.223)
    for(let j=0;j<14;j++){
      const t=j/14,u=x+3.26*t,v=z-.47*t,h=.83-sin(t*PI)*.223
      for(const s of sides)k.beam(0x766845,[u,h,v],[u+s*.211,.018,v+.12],.026)
      if(j%3===0)k.leaf(j%2?red:brass,u,h,v,.114,.131,.114)
    }
  }
  // Short seine nets lie wholly within the permanent channels at both tides.
  for(const [x,z,u,v] of [[20.43,20.54,22.457,19.721],[31.443,17.8,33.781,17.359]]){
    const a=[x,.956,z],b=[u,1.161,v]
    for(const [i,[px,h,pz]] of [a,b].entries()){
      k.round(0x764024,px,(h-.091)*.5,pz,.097,h+.491,.067,9)
      for(let j=0;j<3;j++)k.round(rope,px,h+.054*j,pz,.093,.042,.093,9)
      k.round(i?teal:red,px,h+.211,pz,.077,.146,.071,8)
    }
    net(k,a,b,4,12)
    creel(k,x+.297,-.087,z+.311,.384)
  }
  if(world.lowTide)sandLife(k,world,k.bed,rand,crab)
}
function beach(world,k,rand){
  const {tiles,id}=world
  for(let z=1;z<tiles.length-1;z++)for(let x=1;x<tiles[z].length-1;x++){
    const t=tiles[z][x]
    if(t!=='beach'&&t!=='mud')continue
    if(t==='mud'&&!world.lowTide)continue
    if(rand()>(id==='tideflat'?.079:.096))continue
    const u=x+.31+rand()*.41,v=z+.31+rand()*.41,y=(k.bed?k.bed.at(u,v):surface(world,x,z))+.048
    if(y<.245)continue
    if(rand()<.42)star(k,u,y,v,.169+rand()*.13)
    else if(rand()<.45)crab(k,u,y-.031,v)
    else for(let i=0;i<5;i++){
      const a=i*.49
      k.beam(i%2?white:0xf3ad7f,[u,y,v],[u+.199*cos(a),y+.03,v+.199*sin(a)],.057)
    }
  }
  // A caulked wicker creel and spare cork line sit along the wrack,
  // separated from the dock's approach and the house entrance.
  const stash={crescent:[26.126,18.876],twin:[27.492,29.507]}[id]
  if(stash){
    const [x,z]=stash,y=surface(world,Math.floor(x),Math.floor(z))
    creel(k,x,y-.078,z,.366)
    for(let j=0;j<3;j++)ring(k,rope,x-.673,y+.044*j,z+.123,.236-.036*j,.038)
    for(const side of sides)k.leaf(side<0?0xe7a63b:red,x+.468,y+.171,z+side*.143,.153,.181,.144)
    k.leaf(white,x+.466,y+.192,z+.143,.157,.038,.148)
  }
  if(id==='tideflat')tidal(world,k,rand)
}

const docks={
  island:[[24,5.39],[30,30.96]],wreck:[[23,3.97]],
  crescent:[[24,32.82]],twin:[[24,32.82]],farm:[[20,27.86]]
}
const islets={
  island:[[5.03,5.1,1.42],[8.9,29,1.63]],
  twin:[[8.89,17.29,1.72],[39.83,13.76,1.44]],
  crescent:[[32.28,11.46,2.23],[6.5,25.9,1.31]]
}

export function sea(world,scene,time){
  const {id}=world
  if(!reefs[id])return []
  const models=[],rand=randomStream(8731+id.charCodeAt(0))
  const bed=['island','tideflat','wreck'].includes(id)?seaBed(world,scene):null
  const parts=[]
  function make(name,kind='shore'){
    const k=workshop()
    k.bed=bed
    parts.push({name,kind,k})
    return k
  }
  const rocks=make('연안 · 암초와 물결')
  for(const arc of reefs[id])ridge(rocks,...arc,rand)
  for(const p of islets[id]||[])islet(make('야자수 모래섬','palm'),...p,rand)
  for(const p of docks[id]||[])dock(make('선착장 · 등불과 짐','fixture'),...p,rand)
  if(id==='wreck'){
    const fixed=wreck(world,make,rand,bed)
    flotsam(make('표류 화물과 부표','fixture'),rand,fixed)
  }else beach(world,make('물가 · 조개와 갯바위'),rand)
  if(id==='island')islandCoast(world,make,bed)
  if(id==='tideflat')fishingStage(make,bed,{line,net,creel,gull,ring,canvasPanel})
  for(const {name,kind,k} of parts){
    const mesh=k.finish(name)
    if(kind==='palm'||kind==='plant')landscapePaint(mesh,true)
    else if(kind==='shore')landscapePaint(mesh)
    else mesh.material.defines.SHORE_VIEW=1
    if(name==='난파선 · 부서진 외판'||name==='난파선 · 갑판')weatherShip(mesh.material,name==='난파선 · 갑판')
    if(name==='표류 화물과 부표')swell(mesh,time)
    if(name==='물가 · 조개와 갯바위')claws(mesh.material,time)
    if(name==='난파선 · 찢어진 돛'){
      const paint=mesh.material.onBeforeCompile
      mesh.material.customProgramCacheKey=()=>k.emblem?'compass-canvas':'weathered-canvas'
      mesh.material.onBeforeCompile=shader=>{
        paint(shader)
        shader.uniforms.sailTime=time
        if(k.emblem){
          // Pigment in the woven fabric follows the wind and stops exactly
          // at each torn edge. Anti-alias the compass needles at a distance.
          shader.uniforms.emblem={value:k.emblem}
          shader.fragmentShader='uniform vec2 emblem;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            if(finishID>7.5){
              vec2 q=localP.xy-emblem;
              q.y+=.126*q.x;
              q.x+=.151*q.y;
              float aa=.018+.64*length(fwidth(q));
              vec2 p=abs(q);
              vec2 d=abs(mat2(.707,.707,-.707,.707)*q);
              float needle=min(max(p.x,p.y)+5.45*min(p.x,p.y),
                1.344*max(d.x,d.y)+7.29*min(d.x,d.y));
              float disk=1.-smoothstep(.79-aa,.79+aa,needle);
              float halo=1.-smoothstep(.041-aa,.041+aa,abs(length(q)-.489));
              float old=.653+.127*pigment(q*21.3);
              vec3 dye=mix(vec3(.043,.151,.184),vec3(.511,.136,.038),step(length(q),.143));
              diffuseColor.rgb=mix(diffuseColor.rgb,dye,old*max(halo,disk));
            }`)
        }
        shader.vertexShader='uniform float sailTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          if(paint==8.){
            float wind=sin(position.x*1.17+sailTime*1.81)+.32*sin(position.x*3.71+sailTime*2.3);
            transformed.z+=.067*wind;
          }`)
      }
    }
    const {min,max}=mesh.geometry.boundingBox
    mesh.userData.terrain=!k.rigid
    mesh.userData.item={kind,name,x:min.x,z:min.z,w:max.x-min.x,d:max.z-min.z,h:max.y-min.y}
    scene.add(mesh)
    models.push(mesh)
  }
  return models
}
