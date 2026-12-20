// Special silhouettes from the Valley field guide. Dimensions are local
// carving units. Positive Y is dorsal and the left flank faces +Z.
import * as T from 'three'
import {dragonKing} from './catch-king.mjs'
import {enabledCatch} from './catch-active.mjs'
import {SPRITES} from '../src/games/fishing/sprites.ts'

export const mythIds='imugi white-dragon dragon-king fire-dragonfish rainbow-marlin oarfish stingray hammerhead sawshark anglerfish footballfish cave-lantern lanternfish lionfish pufferfish river-puffer porcupinefish sunfish flounder olive-flounder sturgeon flyingfish hairtail eel conger lava-eel swamp-eel moray ribbon-eel white-cave-eel lamprey mottled-eel'.split(' ').filter(enabledCatch)
const {PI,sin,cos,abs,max,min,pow,sqrt}=Math, tau=2*PI,sides=[-1,1]
const V=xyz=>new T.Vector3(...xyz)
const white='#fff9e8',ink='#161323',gold='#ffc24a',pearl='#fff2c2'
// Only catalogue swatches are cached. Preserve the original sRGB palette
// when baking colours into Three's linear vertex attributes.
const swatches=new Map()
function rgb(swatch){
  if(typeof swatch!=='string')return swatch
  if(!swatches.has(swatch))swatches.set(swatch,new T.Color(swatch))
  return swatches.get(swatch)
}
const blend=(a,b,t)=>rgb(a).clone().lerp(rgb(b),T.MathUtils.clamp(t,0,1))
const line=(a,b,t)=>a+(b-a)*t
const lerp=(a,b,t)=>a.map((e,i)=>line(e,b[i],t))

// Sweep elliptical sections along a curve. Poles share a ring to avoid a
// shading seam. Fins can roll outward away from the flank at the tip.
function carving(royal,detail){
  const p=[],c=[],ix=[],finishes=[]
  let surface=0,station=0,spine
  // Only the coiled king needs an arclength channel. Its leftmost vertices
  // include its muzzle, a forepaw and its tail, which move independently.
  function bind(t){spine??=[];station=t}
  function as(f,fn){
    const saved=surface
    surface=f
    fn()
    surface=saved
  }
  function sample(swatch,u){
    if(spine)spine.push(typeof station==='function'?station(u):station)
    const dye=rgb(swatch)
    c.push(dye.r,dye.g,dye.b)
    if(royal)finishes.push(surface)
  }
  // Parametric patches run lengthwise, then across the curvature. Keep
  // the rolled edge inside the parent skin to avoid floating ornaments.
  function patch(cols,rows,point,reverse=false){
    const first=p.length/3
    for(let i=0;i<=cols;i++)for(let j=0;j<=rows;j++){
      const [v,tint]=point(i/cols,j/rows)
      p.push(...v);sample(tint,i/cols)
      if(i&&j){
        const d=first+i*(rows+1)+j,a=d-rows-2,b=a+rows+1
        if(reverse)ix.push(a,a+1,b,b,a+1,d)
        else ix.push(a,b,a+1,a+1,b,d)
      }
    }
  }
  function tube(points,radius,color,steps=12,n=8,up=[0,1,0],trace=false){
    const curve=new T.CatmullRomCurve3(points.map(V))
    let axis=V(up)
    const frame=trace?[]:null
    for(let i=0;i<=steps;i++){
      const t=i/steps,q=curve.getPoint(t),d=curve.getTangent(t)
      if(abs(axis.dot(d))>.994)axis=abs(d.x)<.9?V([1,0,0]):V([0,0,1])
      const b=d.clone().cross(axis).normalize()
      axis=b.clone().cross(d).normalize()
      const [r,w=r]=radius(t),base=p.length/3
      if(frame)frame.push([...q,...axis.clone().multiplyScalar(r),...b.clone().multiplyScalar(w)])
      for(let j=0;j<n;j++){
        const u=tau*j/n,y=cos(u),z=sin(u)
        const major=max(.00002,r)*y,minor=max(.00002,w)*z
        p.push(q.x+axis.x*major+b.x*minor,q.y+axis.y*major+b.y*minor,q.z+axis.z*major+b.z*minor)
        sample(typeof color==='function'?color(t,y,z,u):color,t)
        if(i){
          const a=base+j,f=base+(j+1)%n
          ix.push(a-n,f-n,a,a,f-n,f)
        }
      }
      if(i===0||i===steps)for(let j=1;j<n-1;j++)
        ix.push(base,base+j+(i?0:1),base+j+(i?1:0))
    }
    if(frame)return (t,u,f=1)=>{
      const [x,y,z,a,b,c,d,e,g]=at(frame,t)
      const h=cos(u)*f,s=sin(u)*f
      return [x+a*h+d*s,y+b*h+e*s,z+c*h+g*s]
    }
  }
  function wire(color,r,pts,end=r*.2,n=5,count=10){
    tube(pts,t=>[line(r,end,t)],color,count,n)
  }
  function bead(color,[x,y,z],r,h=r,w=r,n=13){
    tube([[x-r,y,z],[x+r,y,z]],t=>{
      const s=sqrt(4*t*(1-t))
      return [h*s,w*s]
    },color,n>10?9:5,n)
  }
  function eye([x,y,z],r,ring=white,pupil=ink,signs=sides){
    for(const s of signs){
      bead(ink,[x,y,s*z],r,r,r*.52)
      bead(ring,[x,y,s*(z+r*.17)],r*.87,r*.87,r*.49)
      bead(pupil,[x-.1*r,y,s*(z+r*.38)],r*.59,r*.65,r*.42)
      bead(white,[x-.26*r,y+.26*r,s*(z+r*.74)],r*.19,r*.19,r*.115,7)
    }
  }
  // Curved paddle, fan or spine. The widest part can be biased toward
  // either the base of a spike or the trailing edge of a feather.
  function leaf(color,base,mid,tip,r,width=[0,1,0],bias=.7){
    tube([base,mid,tip],t=>[r*pow(sin(t*PI),bias)*(.68+t*.63),.013*pow(sin(t*PI),.56)],color,8,7,width)
  }
  // Bake one rigid assembly (including its smaller details) into the
  // indexed mesh. Reflecting the opposite limb also reverses winding.
  function place(matrix,draw){
    const first=p.length,start=ix.length
    draw()
    const q=new T.Vector3()
    for(let i=first;i<p.length;i+=3)q.fromArray(p,i).applyMatrix4(matrix).toArray(p,i)
    if(matrix.determinant()<0)for(let i=start;i<ix.length;i+=3){
      const a=ix[i];ix[i]=ix[i+1];ix[i+1]=a
    }
  }
  function finish(id){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(c,3))
    if(spine)g.setAttribute('spine',new T.Float32BufferAttribute(spine,1))
    if(royal)g.setAttribute('finish',new T.Float32BufferAttribute(finishes,1))
    g.setIndex(ix)
    g.computeVertexNormals()
    g.center()
    const group=new T.Group()
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.035}))
    mesh.name='fish-'+id
    group.add(mesh)
    return group
  }
  return {tube,wire,bead,eye,leaf,finish,patch,detail,as,bind,place}
}
const at=(profile,t)=>{
  const i=min(profile.length-2,Math.floor(t*(profile.length-1)))
  return lerp(profile[i],profile[i+1],t*(profile.length-1)-i)
}

// A low jaw narrows towards the caudal peduncle. Scale marks, ribbing,
// lateral stripes and mottling sit on the surface instead of a flat decal.
function body(k,end,h,w,color,shape=[.32,.76,.96,1,1,.94,.8,.61,.31,.17],steps=32,n=20){
  const profile=shape.map(r=>[r])
  const surface=(t,angle,s=1)=>{
    const f=at(profile,t)[0]
    return [end*t,cos(angle)*h*f,s*sin(angle)*w*f]
  }
  k.tube([[0,0,0],[end,0,0]],t=>{
    const f=at(profile,t)[0]
    return [h*f,w*f]
  },color,steps,n)
  return surface
}
function fan(k,x,h,len,color,rib,y=0,fork=.15){
  for(const s of sides){
    for(let i=0;i<=4;i++){
      const t=i/4
      const tip=[x+len*(1-fork+fork*t),y+h*s*(.07+.93*t),.004*sin(t*PI)]
      k.leaf(color,[x-.025,y+s*.014,0],[x+.45*len,y+s*h*(.024+t*.35),0],tip,h*.17)
      if(i%2===0)k.wire(rib,.005,[[x,y+s*.011,.009],[x+.5*len,y+s*h*(.02+t*.38),.014],tip],.0018,4,5)
    }
  }
}
function gill(k,surf,t,r,c){
  for(const s of sides){
    const arc=[-.67,-.34,0,.34,.67].map(v=>surf(t+r*(1-v*v),PI/2+v,s))
    k.wire(c,.005,arc,.0025)
  }
}
function cheeks(k,x,y,z,c){
  for(const s of sides)k.leaf(c,[x,y,z*s*.74],[x+.07,y-.039,(z+.052)*s],[x+.19,y-.105,(z+.066)*s],.048)
}
function gradient(back,side,belly,height=-.36){
  return (_,y)=>y<height?blend(side,belly,(height-y)*6):blend(side,back,(y-height)*.72)
}
function spots(k,surf,n,c,r,one=false,seed=0){
  for(let i=seed;i<seed+n;i++){
    const t=.282+.582*((i*.5367)%1)
    const a=PI*(.128+.571*((i*.2249)%1))
    const size=r*(.42+.55*sin(i*5+.615)**2)
    for(const s of one?[1]:sides){
      const start=surf(t-.003,a,s),end=surf(t+.003,a,s)
      const across=V(surf(t,a+.025,s)).sub(V(surf(t,a-.025,s))).normalize()
      const delta=V(end).sub(V(start)).normalize().multiplyScalar(size)
      const pt=V(surf(t,a,s))
      k.tube([pt.clone().sub(delta).toArray(),pt.add(delta).toArray()],u=>{
        const q=sqrt(4*u*(1-u));return [size*.884*q,.003*q]
      },c,5,7,across.toArray())
    }
  }
}
function fangs(k,x,y1,y2,z,n){
  for(const s of sides)for(let j=0;j<n;j++){
    const u=j/(n-1),x0=x+.124*u,dy=.038*(1-.64*u)
    for(const[y,d] of [[y1,-1],[y2,1]]){
      const a=[x0,y-.005*d,s*(z+.033*u)]
      k.wire(pearl,.009,[a,[x0+.009,y+d*dy,s*(z+.031*u)]],.0005,5,1)
    }
  }
}
function abyss(k,id,p){
  const round=id==='footballfish',angler=id==='anglerfish',teeth=angler||round
  const lantern=id==='lanternfish',h=round?.298:angler?.224:lantern?.126:.168,w=h*.82
  const glow=p.c||p.y,tail=round?.737:.815
  const surf=body(k,tail,h,w,gradient(p.B,p.b,p.w||p.b),[.41,.77,.95,1,.98,.87,.64,.36,.24,.18])
  fan(k,tail-.015,h*.67,.18,p.f||p.b,p.B)
  const ex=round?.185:angler?.16:.126
  k.eye([ex,h*.31,w*.855],lantern?.067:.053,lantern?'#c5efff':p.W)
  if(teeth){
    k.tube([[-.064,-.026,0],[-.002,-.029,0],[.13,-.034,0]],t=>[.063-.006*t,w*(.46+.39*t)],'#331d29')
    k.tube([[-.087,.041,0],[.004,.038,0],[.106,.031,0]],t=>[.009+.046*sqrt(t),w*(.283+.549*sqrt(t))],p.b)
    k.tube([[-.098,-.086,0],[.012,-.113,0],[.157,-.121,0]],t=>[.012+.055*t,w*(.318+.555*sqrt(t))],p.b)
    for(const s of sides){
      const edge=(x,y,t)=>[x,y,w*(.51+.403*t)*s]
      const top=t=>edge(-.083+.207*t,.046-.074*t*t,t)
      const bottom=t=>edge(-.095+.219*t,-.077+.049*t*t,t)
      const samples=f=>Array.from({length:8},(_,i)=>f(i/7))
      k.wire(p.d||p.f,.018,samples(top),.009)
      k.wire(p.B,.02,samples(bottom),.011)
      for(let i=0;i<9;i++){
        const t=(i+.5)/10,u=top(t),b=bottom(t)
        k.wire(pearl,.009,[u,lerp(u,b,.42+i%2*.162)],.0005,5,1)
        k.wire(pearl,.009,[b,lerp(b,u,.29+i%2*.15)],.0005,5,1)
      }
    }
  }
  if(!lantern){
    const at=[-.037,h+.061,0]
    k.wire(p.B,.019,[[.228,h*.78,0],[.15,h+.131,0],[.016,h+.147,0],at],.009,7,17)
    k.bead(glow,at,.049,.054,.049)
    k.bead(p.Y||p.C,[-.057,h+.078,.024],.023)
  }
  if(lantern||round)for(let i=0;i<9;i++)for(const s of sides)
    k.bead(glow,surf(.23+.062*i,1.99+.18*sin(i*.6),s),.012,.012,.009,6)
  if(angler)spots(k,surf,18,p.d,.024)
  cheeks(k,.329,-.019,w*.948,p.B)
  k.leaf(p.f||p.b,[.38,h*.71,0],[.51,h*.946,0],[.63,h*1.18,0],.066)
  gill(k,surf,.352,.03,p.k)
}
function inflated(k,id,p){
  const puff=id==='pufferfish',spines=id==='porcupinefish',river=id==='river-puffer'
  const h=river?.195:.323,w=h*.91
  const f=gradient(p.B,p.b,p.w,-.24)
  const surf=body(k,.795,h,w,(t,y)=>river&&y<-.035&&y>-.43?p.y:f(t,y),[.18,.618,.85,.974,1,.977,.887,.687,.36,.112],36,24)
  fan(k,.783,.128,.183,p.f||p.y,p.B)
  k.eye([.137,.063,w*.744],.064,river?p.y:white)
  for(const s of sides)k.bead(p.m||p.y||p.d,[-.008,s*.022-.018,0],.035,.022,.054)
  k.leaf(p.f||p.y,[.52,h*.764,0],[.63,h*.967,0],[.714,h*1.084,0],.053)
  cheeks(k,.32,-.025,w*.985,p.f||p.y)
  spots(k,surf,16,p.d||p.B,.023)
  if(spines||puff)for(let i=0;i<(spines?10:2);i++)for(let j=0;j<(spines?11:1);j++){
    const u=.215+.063*i,a=(j+(i%2)*.5)*tau/11
    if(i<3&&abs(cos(a))<.61)continue
    const pt=surf(u,a),r=.062
    k.wire(p.w,.017,[pt,[pt[0]+r*(u-.354)*2,pt[1]+cos(a)*r,pt[2]+sin(a)*r]],.0006,5,1)
  }
}
function sail(k,id,p){
  const ray=id==='stingray',flat=id==='flounder'||id==='olive-flounder',sole=id==='olive-flounder'
  if(ray){
    const wing=[[.022],[.084],[.156],[.228],[.319],[.406],[.362],[.264],[.159],[.104],[.047],[.026]]
    k.tube([[0,0,0],[.603,0,0]],t=>[at(wing,t)[0],.061*pow(sin(t*PI),.623)],
      (t,y,z)=>z<-.1?'#decba8':blend(p.b,p.B,abs(y)),44,24)
    k.tube([[.067,0,0],[.279,0,0],[.574,0,0]],t=>[.142*pow(sin(PI*t),.682),.089*pow(sin(PI*t),.688)],
      (t,y,z)=>z<-.1?'#decba8':blend(p.B,p.b,t),33,16)
    for(const s of sides){
      for(let j=0;j<6;j++)k.bead(p.d,[.238+.04*(j%3),s*(.133+j*.025),.048],.009,.008,.006,6)
      k.bead(p.B,[.15,.073*s,.071],.055,.041,.022)
      k.eye([.128,.073*s,.088],.027,white,ink,[1])
    }
    k.wire(p.t,.033,[[.534,0,0],[.76,-.03,.021],[.953,.135,-.017],[1.084,.062,-.032]],.002,8,21)
    return
  }
  const h=flat?(sole?.18:.234):.24
  const f=gradient(p.d,p.s||p.b,p.w||p.b)
  const surf=body(k,.78,h,flat?.083:.112,(t,y,z)=>flat?(z<0?'#f6e6ce':blend(p.b,p.B,t)):f(t,y),
    flat?[.061,.537,.824,.951,1,.944,.822,.58,.31,.202]:[.2,.816,.973,1,.98,.923,.827,.678,.436,.126])
  if(flat){
    for(let i=1;i<24;i++)for(const s of sides){
      const pt=surf(.04+i*.037,s<0?PI:0)
      const tip=[pt[0]+.064,pt[1]+.049*s,0]
      k.leaf(i%3?p.f:p.b,[pt[0]-.01,pt[1]-.031*s,0],lerp(pt,tip,.46),tip,.026,[1,0,0])
    }
    fan(k,.762,.09,.169,p.f,p.b)
    spots(k,surf,23,p.d,.024,true)
    spots(k,surf,12,p.s||p.B,.016,true,63)
    k.eye([.13,.027,.068],.035,white,ink,[1])
    k.eye([.097,-.041,.055],.035,white,ink,[1])
    k.leaf(p.f,[.213,-.021,.076],[.281,-.038,.118],[.384,-.048,.103],.028)
    k.wire(p.d,.006,[[.17,-.012,.079],[.34,.032,.085],[.55,0,.069],[.71,0,.026]],.002)
  }else{
    for(const s of sides){
      k.leaf(p.d,[.432,.155*s,0],[.507,.29*s,0],[.572,.538*s,0],.081,[1,0,0])
      for(let i=0;i<5;i++)k.leaf(p.d,[.562,.05*i*s,0],[.676,.044*i*s,0],[.784,.028*i*s,0],.051)
    }
    k.eye([.112,.054,.093],.043)
    k.bead(p.S,[-.009,-.014,0],.024,.028,.032)
    spots(k,surf,14,p.S,.022)
    gill(k,surf,.298,.04,p.d)
    cheeks(k,.269,.025,.108,p.d)
  }
}

// Different native swimming profiles. The blade fishes are a vertically
// undulating ribbon, while the lamprey and moray have rounder sections.
const waves={
  hairtail:[.075,.036,.055,6.2,-.21],
  oarfish:[.084,.038,.121,7.4,.54],
  'mottled-eel':[.064,.058,.138,7.7,1.55],
  eel:[.071,.067,.118,6.5,.68],
  conger:[.085,.063,.105,5.6,1.22],
  'lava-eel':[.085,.072,.092,7.8,1.37],
  'swamp-eel':[.061,.052,.156,9.5,2.18],
  moray:[.102,.087,.123,6.8,1.82],
  'ribbon-eel':[.07,.045,.153,7.024,2.581],
  'white-cave-eel':[.079,.062,.157,7.4,2.67],
  lamprey:[.071,.064,.116,5.34,2],
}
function silverRibbon(k,p,h,w,curve,shape){
  const tint=gradient(p.b,p.S,p.s,-.32)
  const skin=k.tube(curve,t=>{const s=at(shape,t)[0];return [h*s,w*s]},
    (t,y)=>tint(t,y),k.detail?124:76,k.detail?30:20,[0,1,0],true)
  // Pleated vermilion dorsal membrane follows the sinuous body.
  const fin=(u,v,s)=>{
    const t=.101+u*.884
    const q=skin(t,0,.88)
    q[1]+=.079*v*pow(1-u,.44)*(.8+.08*cos(u*PI*83)+.165*cos(u*PI*4))
    q[2]+=.007*v*sin(PI*9*u)+s*(.003-.0019*v)
    return q
  }
  for(const s of sides){
    k.as(3,()=>k.patch(k.detail?168:86,5,(u,v)=>[fin(u,v,s),blend(p.r,p.R,v*.64)],s<0))
    for(let i=0;i<(k.detail?42:22);i++){
      const u=(i+.25)/(k.detail?43:23)
      k.as(2,()=>k.wire(p.R,.0019,[fin(u,0,s),fin(u+.005,.47,s),fin(u+.009,1,s)],.0006,4,3))
    }
    // Dark interrupted chevrons and a fine mother-of-pearl lateral line.
    for(let i=0;i<(k.detail?22:13);i++){
      const t=.218+.668*i/(k.detail?22:13)
      const c=blend(p.b,p.k,.19+.16*cos(i*1.827))
      k.as(6,()=>k.wire(c,.0046,[skin(t,.875*s),skin(t+.008,1.13*s),skin(t+.019,1.32*s)],.002,5,6))
      k.as(4,()=>k.bead(c,skin(t,s*(1.85+.13*cos(i*2.18))),.006,.006,.003,7))
    }
    const ridge=Array.from({length:33},(_,j)=>skin(.155+j*.025,1.55*s,.968))
    k.as(2,()=>k.wire(white,.004,ridge,.0006,6,k.detail?76:39))
    iris(k,skin(.077,1.39*s,.975),s,.029,'#d5eff7',gold)
    k.as(6,()=>k.wire(p.k,.005,[[0,-.011,s*.013],[.029,-.014,s*.025],skin(.071,2.13*s)],.002))
    k.as(1,()=>k.wire('#9f7f62',.005,[skin(.129,.92*s),skin(.158,1.32*s),skin(.156,1.9*s),skin(.127,2.42*s)],.002))
    const root=skin(.167,s*2.09)
    plume(k,p.r,p.R,[root,[.244,-.011,.077*s],[.333,-.063,.093*s]],.023)
    const trail=[root,[.241,-.133,.051*s],[.37,-.196,.074*s],[.489,-.148,.108*s],[.568,-.189,.149*s]]
    k.as(3,()=>k.wire(p.r,.007,trail,.0017,7,k.detail?28:16))
    k.as(4,()=>k.bead(p.R,trail.at(-1),.011,.008,.006,9))
  }
  for(let i=0;i<6;i++){
    const root=skin(.086+i*.022,0,.87)
    const x=root[0],y=.268-i*.026
    const path=[root,[x-.016,y*.72,.018],[x+.058,y,.026],[x+.138,y-.034,.025],[x+.211,y-.01,.017]]
    k.as(3,()=>k.tube(path,t=>[.011-.009*t,.005-.003*t],(t,a)=>blend(p.r,p.R,.35*a+.33*t),k.detail?24:14,7))
    k.as(5,()=>k.bead(p.R,path.at(-1),.011,.006,.004,8))
  }
}
function serpents(k,id,p){
  const [h,w,a,l,q]=waves[id]
  const blade=id==='hairtail'||id==='oarfish',royal=id==='oarfish',ribbon=id==='ribbon-eel'
  const lava=id==='lava-eel',moray=id==='moray',lamprey=id==='lamprey'
  const shape=[.432,.893,1,.954,.895,.897,.888,.793,.681,.54,.409,.224,.018].map(v=>[v])
  const pt=t=>[t*1.187,a*sin(t*l+q)*min(t*3.7,1)*t+.07*cos(PI*t)*min(t*3,1),.054*sin(t*PI*1.6)]
  const curve=Array.from({length:19},(_,i)=>pt(i/18))
  if(royal)return silverRibbon(k,p,h,w,curve,shape)
  const f=gradient(p.B||p.S||p.Y||p.b,p.b||p.s||p.y,p.m||p.w||p.t||p.d||p.b,-.35)
  const frill=p.r||p.f||p.d||p.B||p.b
  const hue=(t,y,z,u)=>{
    if(id==='mottled-eel'&&sin(t*64+u*3.1)*cos(7*u-t*21)>.34)return p.d
    if(lava&&abs(sin(31*t+1.9*y))<.37&&t>.18)return p.G
    if(moray&&cos(82*t+u*3)*sin(10*u+18*t)>.397)return p.d
    if(ribbon&&y>.75)return p.y
    return f(t,y,z)
  }
  k.tube(curve,t=>{const s=at(shape,t)[0];return [h*s,w*s]},hue,68,18)
  const r=blade?.031:moray?.025:id==='white-cave-eel'?.022:.024
  const x=lamprey?.117:.095
  const [,cy,cz]=pt(x/1.187)
  for(const s of sides)k.eye([x,cy+h*.23,w*.873+s*cz],r,lava?p.G:moray?'#f0f060':white,id==='white-cave-eel'?p.r:ink,[s])
  if(lamprey){
    k.tube([[-.067,0,0],[.03,0,0]],t=>[.076-.063*t],p.o,5)
    k.bead(p.O,[-.062,0,0],.029,.054,.054)
    for(let i=0;i<7;i++)for(const s of sides){
      const [x,y,z]=pt(.147+i*.03)
      k.bead(p.d,[x,y,z+s*.063],.008,.016,.008,7)
    }
  }else if(moray){
    k.bead('#452427',[-.01,-.023,0],.112,.048,.055)
    k.tube([[-.105,.026,0],[.085,.031,0],[.152,.014,0]],t=>[.016+t*.025,.043+.039*t],p.b)
    k.tube([[-.094,-.086,0],[.043,-.079,0],[.175,-.031,0]],t=>[.008+.026*sin(PI*t),.043+.032*t],p.B)
    fangs(k,-.104,.009,-.068,.038,8)
  }else{
    for(const s of sides){
      k.wire(p.m||p.k,.006,[[0,-.011,s*.023],[.028,-.017,s*w*.763],[.087,-.017,s*w*.929]],.003)
      if(ribbon)k.leaf(p.y,[.029,.02,.017*s],[0,.074,.027*s],[-.063,.117,.061*s],.021,[1,0,0])
      const [x,y,z]=pt(.165)
      if(!ribbon&&id!=='swamp-eel')k.leaf(p.B||p.f||p.m||p.b||p.d,
        [x,y-.009,z+s*w*.49],[.234,y-.033,z+s*w*1.37],[.333,y-.068,z+s*w*1.92],.025)
    }
  }
  if(id==='swamp-eel')return
  const ridge=[]
  for(let i=0;i<=45;i++){
    const t=.154+i*.84/45,[x,y,z]=pt(t)
    ridge.push([x,y+h*.929*at(shape,t)[0],z])
  }
  const height=blade?.03:moray?.046:.023
  k.tube(ridge,t=>[height*pow(sin(PI*t),.423)*(1+.126*cos(98*t)),.009*pow(sin(t*PI),.52)],
    ribbon?p.y:lava?p.g:id==='white-cave-eel'?p.d:frill,61,8)
  if(id==='conger'||id==='white-cave-eel')for(let i=0;i<22;i++){
    const t=.207+i*.031,[x,y,z]=pt(t)
    for(const s of sides)k.bead(p.m||p.B,[x,y,z+s*w*at(shape,t)[0]],.0055,.006,.005,6)
  }
}
function sharks(k,id,p){
  const hammer=id==='hammerhead',saw=id==='sawshark',armor=id==='sturgeon'
  const color=p.f||p.b
  const f=gradient(color,p.B||p.b,p.w,-.12)
  const surf=body(k,.839,.123,.104,f,[.22,.736,.943,1,.986,.813,.684,.516,.364,.202])
  k.leaf(color,[.249,.103,0],[.402,.192,0],[.486,.325,0],.064,[1,0,0])
  k.leaf(color,[.583,.063,0],[.655,.109,0],[.701,.16,0],.031,[1,0,0])
  k.leaf(color,[.773,-.006,0],[.845,.047,0],[1.034,.231,0],.048,[1,0,0])
  k.leaf(color,[.783,.006,0],[.84,-.056,0],[.931,-.134,0],.033,[1,0,0])
  for(const s of sides){
    k.leaf(color,[.206,-.043,.069*s],[.3,-.131,.206*s],[.473,-.194,.299*s],.062,[1,0,0])
    k.leaf(color,[.55,-.06,.029*s],[.612,-.087,.068*s],[.68,-.126,.096*s],.025)
    for(let j=0;j<4;j++)k.wire(p.k,.004,[surf(.192+.019*j,PI*.473,s),surf(.207+.019*j,PI*.6,s),surf(.2+.019*j,PI*.701,s)],.0014,4,4)
  }
  if(hammer){
    // Face the broad cephalofoil slightly towards the camera to show both
    // lateral eyes while keeping the tail and pectorals in profile.
    k.tube([[.014,.147,-.226],[.037,0,0],[.014,-.147,.226]],
      t=>[.07-.024*sin(PI*t),.042],p.B,18,11,[1,0,0])
    for(const s of sides){
      k.bead(p.b,[.024,.139*s,-.208*s],.086,.062,.062)
      k.eye([-.022,.139*s,.208],.031,white,ink,[-s])
      k.bead(ink,[-.038,.156*s,-.191*s],.022)
    }
  }else{
    k.eye([.093,.019,.074],.022)
    const len=saw?.312:.13
    k.tube([[-len,.015,0],[.052,.001,0]],t=>[.022+t*.011,.019+t*.023],p.b)
    if(saw)for(let i=0;i<10;i++)for(const s of sides){
      const x=-.295+.03*i
      k.wire(p.w,.008,[[x,.014+s*.014,s*.012],[x-.014,.014+s*.052,s*.032]],.0006,5,1)
    }
  }
  for(const s of sides)k.wire(p.k,.0047,[[.013,-.028,s*.019],[.062,-.047,s*.05],[.109,-.041,s*.073]],.0024)
  if(armor){
    for(let j=0;j<5;j++){
      const x=-.047+.023*j
      k.wire(p.m,.005,[[x,.002,0],[x-.006,-.061,.008],[x+.026,-.098,.013]],.002)
    }
    for(let j=0;j<10;j++){
      const t=.244+.073*j
      for(const a of [0,1.311,-1.311]){
        const [x,y,z]=surf(t,a)
        k.wire(p.P,.017,[[x,y,z],[x+.042,y+.012*cos(a),z+.012*sin(a)]],.001,4,2)
      }
    }
  }
}
function wings(k,id,p){
  const bill=id==='rainbow-marlin',lion=id==='lionfish'
  const h=bill?.119:lion?.203:.108,w=lion?.132:.087
  const bands=[p.r,p.o,p.y,p.g,p.c,p.p]
  const f=gradient(p.n||p.r||p.b,p.N||p.R||p.B,p.w||p.s,-.262)
  const surf=body(k,.798,h,w,(t,y,z,u)=>{
    if(lion&&sin(t*46+y*1.6)>.424)return p.w
    if(bill&&t>.119&&y<.32&&y>-.758)return bands[min(5,Math.floor((.32-y)*5.55))]
    return f(t,y,z)
  },undefined,54,32)
  if(bill)for(const s of sides)iris(k,[.119,h*.221,s*w*.781],s,.029,p.c,pearl)
  else k.eye([.119,h*.221,w*.78],lion?.043:.029)
  gill(k,surf,.272,.043,p.k)
  if(bill){
    k.as(2,()=>k.tube([[.06,-.003,0],[-.026,-.005,0],[-.168,.008,0],[-.376,.023,0]],
      t=>[.025*pow(1-t,.8),.029*pow(1-t,.85)],(t,y)=>blend(p.n,p.c,.19+.25*y+.52*t),18,10))
    k.as(1,()=>k.wire(pearl,.0035,[[-.317,.022,0],[-.168,.014,0],[-.029,.012,0],[.046,.021,0]],.001,5,9))
    for(const s of sides){
      k.as(6,()=>k.wire(ink,.005,[[.001,-.012,.025*s],[.064,-.029,.053*s],[.144,-.028,.073*s]],.002))
      k.as(2,()=>k.wire(pearl,.004,[[.092,.049,.064*s],surf(.224,.89,s),surf(.286,.724,s)],.0009))
      // Refractive blue flank bars and the paired keels on the tailstock.
      for(let i=0;i<(k.detail?15:9);i++){
        const t=.337+i*(k.detail?.034:.057)
        const dash=Array.from({length:11},(_,j)=>surf(t+.024*sin(j*.345),.52+j*.177,s))
        k.as(2,()=>k.wire(blend(p.c,white,i%4*.156),.003,dash,.00045,5,k.detail?12:7))
        k.as(5,()=>k.bead(pearl,surf(t,.671,s),.005,.004,.003,7))
      }
      k.as(1,()=>k.wire(p.c,.004,[surf(.74,1.54,s),surf(.88,1.52,s),surf(.976,1.53,s)],.002,5,10))
      for(let i=0;i<3;i++){
        const t=i/2
        plume(k,p.n,bands[i+(s===1?0:3)],[[.736,.008*s,0],[.839,.046*s,.007*t],[1.014-.078*t,.223*s,.013*t]],.021,[1,0,0])
      }
      plume(k,p.N,p.c,[[.253,-.027,.041*s],[.337,-.111,.163*s],[.577,-.158,.281*s]],.037)
    }
    for(let i=0;i<7;i++){
      const x=.286+i*.047,a=bands[max(0,5-i)]
      const front=[x-.058,.063,0],crest=[x+.019,.346-.036*i,.012*sin(i)],mid=[x-.031,.192-i*.013,0]
      plume(k,a,blend(a,white,.52),[front,mid,crest],.042,[1,0,0])
      if(i===6)continue
      k.as(2,()=>k.wire(white,.004,[front,[mid[0]-.044,mid[1],.001],crest],.0006,6,11))
    }
  }else if(lion){
    fan(k,.78,.15,.213,p.s,p.r,0,.081)
    const band=(t)=>sin(6*PI*t)>-.37?p.r:p.w
    for(let i=0;i<11;i++){
      const x=.139+i*.05,y=.34+.094*sin(i*.531)
      k.wire(band,.014,[[x,.079,0],[x+.018,y*.8,0],[x+.061,y,0]],.001)
      k.leaf(p.R,[x-.03,.064,0],[x+.012,.164,0],[x+.046,.85*y,0],.037,[1,0,0])
    }
    for(const s of sides)for(let i=0;i<8;i++){
      const a=-.96+i*.23
      const tip=[.275+.393*sin(a),-.302*cos(a),.382*s]
      const mid=lerp([.306,.104,.195*s],tip,.606)
      k.leaf(i%2?p.R:p.w,[.303,0,.116*s],mid,tip,.036,[cos(a),sin(a),0])
      k.wire(band,.012,[[.303,0,.129*s],mid,[tip[0],tip[1]-.058,.439*s]],.003)
    }
    for(const s of sides)k.wire(p.r,.01,[[.143,.084,.066*s],[.102,.194,.127*s],[.072,.22,.127*s]],.002)
  }else{
    fan(k,.78,.153,.168,p.b,p.f,0,.58)
    k.leaf(p.b,[.434,.092,0],[.559,.124,0],[.656,.178,0],.043)
    for(const s of sides)for(let i=0;i<8;i++){
      const a=i/7
      const start=[.25,.009,.068*s],tip=[.531+.37*a,(.247-.139*a)*s,(.471-.179*a)*s]
      const mid=lerp(start,tip,.52)
      mid[1]+=s*.054
      k.leaf(i%2?p.F:p.f,start,mid,tip,.048,[1,0,0])
      k.wire(p.B,.005,[start,mid,tip],.001)
    }
  }
}

// Raised lamellae sweep the actual surface frame, even where the tail
// doubles back. Stagger each course; sink both ends under adjacent rows.
function scales(k,surf,begin,end,base,tip,columns,rows,kind){
  const step=(end-begin)/(columns+.87),across=2.22/rows
  for(const s of sides)for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const t0=begin+(i+.5*(j%2))*step,u0=.28+j*across
    const shine=.5+.5*sin(i*2.381+j*4.391)
    const edge=blend(base,tip,.34+.38*shine)
    const shadow=blend(base,ink,.28)
    k.as(kind,()=>k.patch(k.detail?6:4,k.detail?6:3,(u,v)=>{
      const b=2*v-1
      const t=t0+step*(u*1.36-.485*b*b*u)
      const angle=u0+b*across*(.49+.105*sin(PI*u))
      const rise=.128*pow(u,.57)*(1-b*b)
      const r=.96+rise+.024*sin(PI*u)-(u===1?.085:0)
      const tint=u===1?shadow:u>.76?edge:blend(shadow,base,.42+.33*u+.25*shine)
      return [surf(t,angle*s,r),tint]
    },s>0))
  }
}
// Split leaf with a raised rachis. The gradient follows the curved tip.
function plume(k,colour,edge,pts,width,axis=[0,1,0],surface=3){
  let blade
  k.as(surface,()=>blade=k.tube(pts,t=>{
    const r=pow(sin(PI*t),.66)
    return [width*r*(.71+.39*t),r*min(width*.33,.013)]
  },(t,y,z)=>blend(colour,edge,min(1,.009+.161*pow(abs(y),6)+.44*pow(t,4)-.03*(z*z))),k.detail?16:10,k.detail?12:7,axis,k.detail))
  if(!k.detail)return
  // Thin metallic edge follows the outside curve of the plume.
  const vein=Array.from({length:16},(_,i)=>blade(i/16,0,.984))
  k.as(2,()=>k.wire(edge,width*.077,vein,width*.029,5,15))
}
function iris(k,[x,y,z],s,r,hue,rim,slit=false){
  const oval=(color,a,b,c,dx=0,dy=0,dz=0,n=14)=>k.bead(color,[x+dx*r,y+dy*r,z+dz*r*s],r*a,r*b,r*c,k.detail?n:10)
  k.as(6,()=>oval(ink,1.13,.96,.58))
  k.as(1,()=>oval(rim,1.03,.85,.49,0,0,.19))
  k.as(4,()=>{
    oval(hue,.88,.764,.48,-.03,0,.31,20)
    oval(ink,slit?.28:.54,.638,.34,-.08,0,.52,18)
  })
  k.as(5,()=>{
    oval(white,.17,.16,.085,-.285,.298,.802,9)
    if(k.detail)oval(pearl,.069,.056,.035,.26,-.26,.746,7)
  })
  if(slit)return
  const line=[[x-r*1.12,y+.27*r,z+.29*r*s],[x-r*.16,y+.86*r,z+.435*r*s],[x+r*.7,y+.808*r,z+.33*r*s],[x+r*1.55,y+r*1.22,z-.06*r*s]]
  k.as(6,()=>k.wire(ink,r*.093,line,.0004,5,9))
}
// A fire-dragonfish retains its original fish skeleton and fan fins.
function fireDragonfish(k,p){
  const tip=p.r,fin='#fe6611',h=.166,w=.129
  const f=gradient(p.G,p.g,p.w,-.29)
  const shape=[.152,.59,.777,.921,1,.979,.852,.713,.445,.204]
  const surf=body(k,.856,h,w,(t,y)=>f(t,y),shape,k.detail?64:37,k.detail?36:24)
  const armor=(t,a,r)=>[.856*t,...surf(t,a).slice(1).map(v=>v*r)]
  scales(k,armor,.311,.983,'#fc9c0f',p.h,k.detail?11:8,k.detail?8:6,1)
  for(const s of sides){
    iris(k,[.137,.041,w*.661*s],s, .039,p.r,p.h,true)
    const arc=[surf(.111,.876,s),surf(.207,.93,s),surf(.283,1.21,s),surf(.285,1.45,s)]
    k.as(1,()=>k.wire(gold,.011,arc,.004))
    k.as(6,()=>k.wire(ink,.006,[[-.003,-.011,0],[-.003,-.015,.019*s],[.058,-.041,w*.364*s],[.117,-.057,w*.641*s]],.001))
    const feeler=[[.022,-.014,.032*s],[-.033,-.045,.081*s],[-.021,-.101,.117*s],[.077,-.112,.139*s],[.198,-.195,.153*s]]
    k.as(1,()=>k.wire(p.h,.012,feeler,.001,7,k.detail?30:16))
    k.as(2,()=>k.bead(tip,surf(.056,1.35,s),.008,.007,.006,7))
    const lines=[p.r,p.h,gold]
    for(let i=0;i<3;i++){
      const a=[.287,.924,1.202,1.542,1.845,2.18]
      const border=a.map(theta=>armor(.233+.064*sin(theta)+.018*i,theta*s,1.002))
      k.as(i===1?2:1,()=>k.wire(lines[i],i===1?.008:.005,border,.002,6,13))
    }
    for(let i=0;i<4;i++){
      const y=-.095-.044*i
      const pts=[[.227,-.027,w*.751*s],[.379,y,.213*s],[.571-.034*i,y+.051,.266*s]]
      plume(k,i%2?fin:p.r,p.h,pts,.041)
    }
    plume(k,fin,tip,[[.501,-.102,.026*s],[.622,-.217,.068*s],[.792,-.255,.081*s]],.039)
    for(let i=0;i<5;i++){
      const u=i/4,y=(.015+u*.24)*s
      const a=[.766,.07*y,0]
      const path=[a,[.918,y*.49,.009],[1.037,y*.74,.017*s],[1.153,y*1.19+.02*s,.024*s],[1.29+.06*cos(i*2.36),y*1.073,.016*s]]
      plume(k,i%2?fin:'#cf2113',p.g,path,.049)
      k.as(5,()=>k.wire(p.G,.006,path.map(([x,y,z])=>[x,y,z+.012]),.0006,5,16))
    }
  }
  gill(k,surf,.221,.051,p.d)
  for(let i=0;i<8;i++){
    const x=.342+i*.054
    const y=h+.145-.145*pow(i/7,2)+.057*sin(i*2.59)
    const root=surf(x/.856,0)
    const path=[[x,root[1]*.881,0],[x-.004,y-.062,0],[x+.105,y-.003,0],[x+.156,y+.053,0]]
    plume(k,i%2?fin:p.r,p.h,path,.045,[1,0,0])
    k.as(5,()=>k.wire(p.G,.006,path.map(([x,y,z])=>[x,y,z+.012]),.0004,5,13))
  }
  for(const s of sides){
    k.as(2,()=>{
      k.wire(p.h,.023,[[.161,.081,s*.039],[.211,.178,s*.087],[.319,.233,s*.113],[.377,.319,s*.132]],.001)
      k.wire(p.h,.012,[[.224,.187,s*.092],[.237,.24,s*.103],[.224,.249,s*.112]],.001)
    })
  }
}

function dragons(k,id,p){
  const ice=id==='white-dragon'
  const mane=ice?'#1963c4':'#32ba9f',tip=ice?p.M:p.h,scale=ice?p.W:p.B,belly=ice?p.w:p.h
  const deep=ice?p.s:p.d,shadow=ice?'#4082c0':'#1f6269'
  const path=ice?[
    [.222,.211,.072],[.414,.233,.024],[.613,.178,-.053],[.724,.044,-.135],
    [.693,-.086,-.136],[.542,-.143,-.034],[.391,-.179,.074],
    [.312,-.281,.103],[.414,-.356,.107],[.664,-.379,.025],
    [.906,-.292,-.079],[1.028,-.09,-.121],[.962,.065,-.091],
  ]:[
    [.222,.236,.072],[.38,.232,.041],[.547,.17,-.047],[.645,.038,-.094],
    [.637,-.085,-.076],[.523,-.192,.016],[.366,-.278,.133],
    [.264,-.376,.16],[.322,-.462,.119],[.535,-.483,.048],
    [.798,-.422,-.062],[.945,-.241,-.128],[1.006,-.045,-.081],
  ]
  const spline=new T.CatmullRomCurve3(path.map(V))
  const size=t=>(ice?.134:.126)*(1-.915*pow(t,1.375))
  const shade=ice?p.W:p.b
  const colour=(t,y)=>blend(shade,y<-.54?belly:scale,y<-.54?.73:.29+.618*y)
  // The belly and flanks follow the same transported frame as the spine.
  const skin=k.tube(path,t=>[size(t)],colour,k.detail?122:80,k.detail?32:20,[0,1,0],true)
  scales(k,skin,.059,.978,ice?'#bfd8f5':'#217c85',ice?'#fffbf3':'#92ffe0',k.detail?36:23,k.detail?6:5,ice?2:0)
  const plates=k.detail?39:24
  for(let i=0;i<plates;i++)k.as(2,()=>k.patch(4,k.detail?9:6,(u,v)=>{
    const t=(i+u*.996+.37*sin(v*PI))/plates*.975
    const r=.976+.066*pow(sin(PI*u),.59)
    return [skin(t,PI+(v-.5)*1.401,r),u===0?deep:blend(belly,tip,.22*sin(v*PI))]
  },true))
  for(let i=0;i<24;i++){
    const u=.041+i*.038
    const d=spline.getTangent(u),r=size(u)
    const side=(a,b)=>V(skin(u,0,b)).addScaledVector(d,a*r).toArray()
    const p0=side(-.32,.71),p1=side(.26,1.4)
    if(ice){
      const crest=i<8?1.37:1
      plume(k,i%4?mane:tip,p.M,[p0,p1,side(1.04,1.52*crest),side(1.541,crest*(1.697+.218*cos(i*2.63)))],.366*r,d.toArray())
    }else{
      plume(k,i%4?mane:tip,'#9afbe6',[p0,p1,side(1.04,1.59+.21*cos(i*2.62))],.379*r,d.toArray())
    }
    if(i%3===0)k.as(1,()=>k.wire(gold,.068*r,[side(0,.896),side(.327,1.37),side(.87,1.77)],.0006,5,6))
  }
  // The terminal spray is swept back over the coil.
  for(let i=0;i<(ice?7:5);i++){
    const root=spline.getPoint(.986).toArray()
    const blade=ice?[root,[.933+i*.026,.116,-.062],[.773+i*.058,.19+.162*sin(i*.57),-.012]]:
      [root,[1.001+(i-2)*.031,.062,-.047],[.899+(i-2)*.057,.179+.082*sin(i*.72),.001],[.926+(i-2)*.082,.24+.104*sin(i*.82),.049]]
    plume(k,i%2?mane:tip,ice?p.W:p.h,blade,.031,[1,0,0])
  }
  const base=spline.getPoint(.966)
  const tuft=spline.getPoint(.995)
  k.as(3,()=>k.tube([base.toArray(),tuft.toArray(),tuft.addScaledVector(spline.getTangent(.995),.037).toArray()],
    t=>[.016*pow(sin(PI*t),.61)],t=>blend(scale,mane,t),11,14))
  const y=ice?.211:.236
  const skull=[[.004,y-.059,.07],[.098,y-.034,.076],[.183,y,.073],[.273,y,.048],[.366,y+.019,.025]]
  const profile=[[.047,.067],[.069,.091],[.096,.107],[.121,.129],[.143,.135],[.149,.141],[.142,.139],[.126,.11],[.09,.096]]
  k.tube(skull,t=>at(profile,t),gradient(scale,ice?p.W:p.B,belly,-.56),23,21)
  k.bead(scale,[.04,y-.036,.071],.057,.063,.084,18)
  const jaw=[[-.014,y-.081,.068],[.024,y-.104,.068],[.099,y-.113,.068],[.167,y-.095,.068],[.248,y-.037,.068]]
  k.tube(jaw,t=>at([[.005,.023],[.033,.071],[.046,.104],[.049,.117],[.036,.089]],t),belly,24,21)
  // The pearl is cradled by a gold crescent, not a painted dot.
  const pearlPath=t=>[.062+.066*cos(t),y-.276+.066*sin(t),.088+.016*sin(t)]
  k.as(4,()=>k.bead(ice?p.m:p.y,[.062,y-.276,.088],.064,.064,.064,k.detail?28:16))
  k.as(1,()=>k.wire(gold,.002,Array.from({length:14},(_,i)=>pearlPath(2.56+i*.273)),.007,6,18))
  for(const s of sides)k.as(5,()=>k.bead(white,[.043,y-.244,.088+s*.141*.37],.012,.012,.009,9))
  for(const s of sides){
    const z=(q)=>.068+q*s
    const at=(x,h,q)=>[x,y+h,z(q)]
    k.as(6,()=>{
      k.bead(shadow,at(.012,-.003,.055),.016,.011,.013,10)
      k.wire(shadow,.005,[at(-.017,-.069,.001),at(-.008,-.076,.048),at(.032,-.084,.079),at(.077,-.089,.104),at(.123,-.088,.115),at(.196,-.062,.122)],.0015,7,22)
    })
    k.as(2,()=>k.wire(tip,.007,[at(-.007,-.005,.046),at(.012,.012,.06),at(.042,.013,.066)],.0025,7,8))
    // Mane follows the cheek and flows into the nape in separate locks.
    for(let i=0;i<6;i++){
      const start=at(.17,.072-i*.032,.079)
      const mid=at(.286,.088-i*.046,.148)
      const end=at(.401-.011*i,.154-i*.08,.164+.009*sin(i*1.5))
      const curl=at(.563-.019*i,.193-i*.074+.032*cos(i*2),.201-.013*i)
      const lock=ice?[start,mid,end,curl]:[start,mid,end]
      plume(k,i%2?tip:mane,ice?p.W:p.h,lock,ice?.041:.034)
      k.as(i%2?2:1,()=>k.wire(i%2?pearl:gold,.006,lock.map(([x,y,z],j)=>[x,y,z+s*.011*sin(PI*j/(lock.length-1))]),.001))
    }
    const horn=ice?[at(.205,.081,.054),at(.221,.203,.083),at(.311,.277,.127),at(.455,.324,.164)]:
      [at(.205,.081,.054),at(.19,.168,.08),at(.168,.221,.09),at(.199,.318,.104)]
    k.as(1,()=>{
      k.wire(gold,.032,horn,.0017,10,18)
      if(ice){
        k.wire(pearl,.015,[at(.234,.224,.087),at(.203,.277,.118),at(.238,.355,.139)],.002,7,10)
        k.wire(pearl,.011,[at(.311,.272,.127),at(.337,.341,.144),at(.367,.36,.149)],.001)
        k.wire(pearl,.009,[at(.218,.30,.126),at(.171,.335,.17),at(.158,.356,.188)],.001)
      }
    })
    // Gilt annuli extend out from the velvet antler socket.
    const antler=new T.CatmullRomCurve3(horn.map(V))
    for(let i=0;i<4;i++){
      const t=.146+i*.065
      k.as(i%2?1:2,()=>k.wire(i%2?gold:pearl,.035-.03*t,[antler.getPoint(t).toArray(),antler.getPoint(t+.021).toArray()],.034-.03*t,10,2))
    }
    // Swept brows and long tapering barbel curl below the chin.
    const brow=[at(.072,.008,.055),at(.105,.041,.099),at(.153,.073,.131),at(.214,.101,.146),at(.279,.177,.128)]
    k.tube(brow,t=>[.031*pow(sin(PI*t),.68)*(1.31-.81*t)],(t,h)=>blend(mane,tip,.24*h+.43*t),18,12)
    k.wire(ice?p.M:p.y,.009,[at(.044,-.059,.078),at(-.052,-.087,.117),at(-.091,-.235,.186),at(-.024,-.326,.212),at(.161,-.307,.214),at(.188,-.213,.16)],.001,6,24)
    k.wire(tip,.012,[at(.136,-.11,.047),at(.168,-.181,.088),at(.232,-.224,.073)],.001)
    const [ex,ey,ez]=at(.15,.025,.126)
    iris(k,[ex,ey,ez],s,.044,p.e,ice?pearl:gold,true)
    k.as(2,()=>k.wire(tip,.01,[at(.083,.005,.093),at(.129,-.019,.128),at(.193,.002,.138),at(.254,.046,.151)],.002))
    k.as(2,()=>k.bead(ice?p.W:p.h,at(.11,.065,.044),.011,.013,.007,8))
  }
}
const regalia=new Set(['imugi','white-dragon','dragon-king','fire-dragonfish','rainbow-marlin','oarfish'])
export function myth(id,detail=false,pose='coiled'){
  if(!mythIds.includes(id))throw new RangeError('unrecognised catch '+id)
  const k=carving(regalia.has(id),detail&&regalia.has(id)),p=SPRITES['fish-'+id].palette
  if(waves[id])serpents(k,id,p)
  else if(['imugi','white-dragon'].includes(id))dragons(k,id,p)
  else if(id==='dragon-king')return dragonKing(k,pose)
  else if(id==='fire-dragonfish')fireDragonfish(k,p)
  else if(['anglerfish','footballfish','cave-lantern','lanternfish'].includes(id))abyss(k,id,p)
  else if(['hammerhead','sawshark','sturgeon'].includes(id))sharks(k,id,p)
  else if(['pufferfish','porcupinefish','river-puffer'].includes(id))inflated(k,id,p)
  else if(['rainbow-marlin','lionfish','flyingfish'].includes(id))wings(k,id,p)
  else sail(k,id,p)
  return k.finish(id)
}
