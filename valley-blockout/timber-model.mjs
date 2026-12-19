import * as T from 'three'
import {joinery} from './architecture.mjs'
import {workshop} from './hall.mjs'

const {sin,cos,PI}=Math,tau=2*PI
const bark=0x633622,heart=0xaa5d2e,cut=0xf1bb72
const forward=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)
export function endGrain(k,y,r){
  k.round(0xf0be74,0,y,0,r,.014,r,22)
  const {sweep}=joinery(k)
  for(let j=0;j<4;j++){
    const path=[]
    for(let i=0;i<=22;i++){
      const a=i*tau/22,d=r*(.152+.226*j+.023*cos(4*a+j))
      path.push([r*.067+d*sin(a),y+.009,d*cos(a)])
    }
    sweep(j===3?heart:0xc77f45,path,r*.026,3,4)
  }
  for(const a of [.43,2.9,5.1])k.beam(bark,[r*.63*cos(a),y+.01,r*.63*sin(a)],[r*cos(a+.082),y+.01,r*sin(a+.082)],r*.042)
}

export function stump(k,r=.289,h=.392){
  const {patch}=joinery(k)
  for(let i=0;i<16;i++){
    const a=tau*i/16
    patch([bark,0x854529,heart,0x80492c][i%4],3,4,(u,v)=>{
      const t=a+u*tau/16+.032*sin(v*5+i)
      const d=r*(1+.47*(1-v)**3+.027*sin(i*4)+.047*sin(u*PI))
      return [sin(t)*d,-.081+(h+.081)*v,d*cos(t)]
    },false,3,(_,j)=>.68+.081*j)
  }
  endGrain(k,h,r*.953)
  for(let i=0;i<6;i++){
    const a=i*2.399
    patch(i%2?bark:0x794226,6,5,(u,v)=>{
      const t=PI*u,f=r*(.76+v*1.147)
      const d=(1-v)*r*.573*cos(t)
      return [sin(a)*f+cos(a)*d,(1-v)**2*h*(.251+.58*sin(t))-.024,cos(a)*f-sin(a)*d]
    },false,3)
  }
  for(let j=0;j<13;j++){
    const t=j*2.4,d=r*(1.26+.78*(j%4)/3)
    k.leaf(j%3?0xe7a058:cut,d*sin(t),.024,d*cos(t),r*.131,.028,r*.194)
  }
}

// Tied to a live trunk. The mark is readable from behind as well.
export function woodMark(k){
  const {turned,sweep}=joinery(k)
  turned(0x22776e,.032,.618,.021,[[.297,0],[.303,.051],[.287,.178],[.277,.202]],18,8)
  for(const h of [.632,.803])turned(0xf0bc53,.032,h,.021,[[.305,0],[.303,.031]],18,7)
  for(const s of [-1,1]){
    const z=s*.312
    sweep(0xc28039,[[.025,.739,z],[.124,.597,z*1.09],[.184,.381,z*1.11]],.032)
    k.round(0xc28535,.014,.707,z,.15,.079,.144,8,forward)
    k.round(0xffde7b,.014,.707,z+s*.047,.11,.039,.11,8,forward)
    k.beam(bark,[-.047,.619,z+s*.078],[.052,.768,z+s*.078],.034)
    k.box(0x835022,.065,.745,z+s*.078,.103,.061,.029)
  }
}

// A continuous ring mesh from the buttress roots to the top of the view.
// The lower and upper surfaces share positions, pigment and smooth normals
// at the axe cut. Only the upper part moves during the 70 ms landing.
export const cutY=.56,stepY=.753
function barkSkin(rows,loose=false){
  const sides=76,points=[],index=[],shade=[]
  // Local growth around old branch scars, independent of cut spacing.
  const scars=[[-.61,1.62,.212,.263],[.396,3.81,.259,.32],[-.228,6.19,.192,.254]]
  for(const y of rows){
    const flare=Math.max(0,1-y/.93)**3
    const base=.581-.014*y
    const sway=.058*sin(1.51*y)-.029*sin(2.17*y)
    for(let i=0;i<sides;i++){
      const a=tau*i/sides
      const wave=.115*sin(1.74*y+a*4)+.061*sin(y*3.115+.78*sin(7*a))
      let t=a+wave+.041*sin(y*4.086+a*3)
      let relief=0,pigment=1
      if(!loose)for(const [angle,h,w,length] of scars){
        if(Math.abs(y-h)>length*1.8)continue
        const dx=Math.atan2(sin(a-angle),cos(a-angle))/w
        const dy=(y-h)/length
        const d=Math.hypot(dx+.22*dy,dy)
        if(d>1.8)continue
        const ring=Math.exp(-18*(d-.811)**2),pit=Math.exp(-5*d*d)
        t+=.105*dx*Math.exp(-d*d)
        relief=.029*ring-.033*pit
        pigment=1+.35*ring-.65*pit
      }
      const buttress=.12+.39*(.5+.5*cos(7*a+.52*sin(3*a)))**3
      const f=13*a+.844*sin(5*a+1.26*y)+.42*cos(7*a-2*y)
      const furrow=(.5+.5*cos(f))**5
      const ridge=.5+.5*sin(8*a-1.59*y)
      const r=base+flare*buttress+.022*sin(3*a+y)+.018*ridge-.033*furrow+relief
      points.push(sway+r*sin(t),loose?y-cutY:y,r*cos(t))
      const grain=.86+.096*sin(7*a+.818*y)+.097*ridge-.336*furrow+.046*sin(19*a+4.61*y)
      shade.push(grain*pigment*(.69+.31*T.MathUtils.smoothstep(y,.02,.91)))
    }
    const start=shade.length-sides
    if(start)for(let i=0;i<sides;i++){
      const a=start+i,b=start+(i+1)%sides
      index.push(a-sides,b-sides,a,b-sides,b,a)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return {g,shade,sides}
}

function addBark(k,{g,shade,sides},first=0,last=shade.length/sides-1){
  const skin=new T.BufferGeometry()
  const start=first*sides,end=(last+1)*sides
  for(const name of ['position','normal']){
    const values=g.attributes[name].array.subarray(start*3,end*3)
    skin.setAttribute(name,new T.BufferAttribute(values,3))
  }
  const indices=g.index.array.subarray(start*6,last*sides*6)
  skin.setIndex(new T.BufferAttribute(first?indices.map(i=>i-start):indices,1))
  k.piece(skin,0xa65d32,0,0,0,1,1,1,undefined,3,i=>shade[start+i])
}

export function chopTrunk(){
  const roots=workshop(),upper=workshop()
  const rows=[-.08,.01,.072,.144,.24,.365,.465,cutY]
  const join=rows.length-1
  for(let j=1;j<=96;j++)rows.push(cutY+8*j/96)
  const skin=barkSkin(rows)
  addBark(roots,skin,0,join)
  addBark(upper,skin,join)
  endGrain(roots,cutY-.022,.526)
  upper.round(cut,0,cutY+.008,0,.522,.015,.522,24)
  // Small flecks on the forest floor, never repeated along the standing stem.
  for(let i=0;i<24;i++){
    const t=i*2.399,r=.782+.331*sin(i*3.79)**2
    roots.leaf(i%3?0xcf8337:cut,r*sin(t),.036,r*cos(t),.058,.021,.036)
  }
  return [roots.finish('뿌리'),upper.finish('통줄기')]
}

// Each limb tapers through a raised collar into the fork and its twigs.
// Profiles are in local +X. The game turns the entire limb to the unsafe side.
function limb(patch,points,radius,tip=.02){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  const steps=points.length*2,sides=radius>.1?11:7
  const frames=path.computeFrenetFrames(steps,false)
  const centers=path.getSpacedPoints(steps)
  patch(0x95512b,sides,steps,(u,t,i,j)=>{
    const a=u*tau
    const r=(tip+(radius-tip)*(1-t)**1.38)*(1+.041*sin(3*a+6*t))
    return centers[j].clone().addScaledVector(frames.normals[j],r*cos(a))
      .addScaledVector(frames.binormals[j],r*sin(a)).toArray()
  },false,3,(i,j)=>.901+.19*sin(tau*i/sides+.4)+.095*j/steps)
}

// Curled, folded leaves radiate from each twig with darker, shaded undersides.
function rosette(k,patch,x,y,z,size,angle,palette){
  // A loose volume behind the outer leaves keeps the crown readable
  // edge-on, even when a neighbouring branch is casting a shadow.
  for(let i=0;i<5;i++){
    const a=angle+i*2.4,r=size*(i===0?.69:.51)
    k.leaf(palette[i%3],x+size*.41*cos(a),y+size*(.066+.19*sin(3*a)),z+size*.371*sin(a),
      r,r*.836,r*.971)
  }
  for(let i=0;i<10;i++){
    const a=i*2.4+angle
    const reach=size*(i<6?1:.71)
    const tilt=.29+.393*sin(i*4.32+angle)+(i>=6?.475:0)
    const dx=cos(a),dz=sin(a)
    patch(palette[(i<6?0:2)+i%2],2,4,(u,t)=>{
      const mid=sin(PI*t)
      const w=reach*(.012+.41*mid**.81)*(2*u-1)
      const d=reach*t
      return [x+dx*d+dz*w,y+reach*(tilt*t+.274*mid-.16*t*t)-.28*Math.abs(w),z+dz*d-dx*w]
    },false,0,(_,j)=>.784+.183*j)
  }
}

const foliage=[
  [0x537b32,0x79a039,0xa3bf42,0xbacb54],
  [0x437b39,0x649537,0x93bf43,0xb6cf4d],
  [0x627f2d,0x95aa32,0xb1c645,0xd0d954],
  [0x407336,0x659539,0x91b33f,0xb3cd49],
]
function growFork(k,variant){
  const {patch}=joinery(k)
  const sprig=(x,y,z,s,a)=>rosette(k,patch,x,y,z,s,a,foliage[variant])
  const twig=(...p)=>limb(patch,p,.071)
  const arm=(...p)=>limb(patch,p,.226,.047)
  switch(variant){
    case 0: // Long, low fork with two fans at different heights.
      arm([.349,.209,0],[.61,.287,0],[1.178,.384,-.025],[1.69,.319,.021],[2.22,.417,.06])
      twig([1.053,.374,0],[1.321,.574,.072],[1.64,.649,.127])
      sprig(1.56,.545,.116,.317,2.4)
      sprig(2.032,.342,.022,.396,.26)
      sprig(2.302,.389,.028,.262,.5)
      break
    case 1: // Short, upward crook with a dense crown.
      arm([.364,.232,0],[.732,.234,-.028],[1.067,.381,.04],[1.262,.644,.083],[1.49,.719,.036])
      twig([1.024,.35,.035],[1.343,.402,-.094],[1.665,.51,-.082])
      sprig(1.326,.609,.026,.348,.31)
      sprig(1.609,.416,-.02,.293,1.6)
      break
    case 2: // Bowed bough with a hanging tip.
      arm([.362,.291,0],[.753,.449,.017],[1.171,.495,.084],[1.645,.421,.019],[2.076,.173,-.042])
      twig([1.155,.495,.073],[1.426,.616,-.104],[1.81,.562,-.087])
      sprig(1.591,.47,-.07,.362,3.17)
      sprig(1.942,.229,.024,.323,.79)
      sprig(2.087,.097,-.057,.222,4.7)
      break
    case 3: // Wide, airy antler with three separate sprays.
      arm([.336,.18,0],[.714,.333,.041],[1.217,.322,.086],[1.793,.509,.004],[2.279,.643,-.105])
      twig([.954,.325,.032],[1.151,.589,.079],[1.337,.637,.074])
      twig([1.53,.439,.052],[1.902,.234,.102],[2.14,.26,.211])
      sprig(1.238,.554,.101,.231,3.5)
      sprig(2.139,.202,.183,.235,3.1)
      sprig(2.245,.548,-.059,.312,1.13)
      break
  }
}

export function logSection(variant,loose=true){
  const k=workshop()
  if(loose){
    addBark(k,barkSkin(Array.from({length:11},(_,j)=>cutY+stepY*j/10),true))
    endGrain(k,stepY,.546)
    k.round(cut,0,.003,0,.54,.015,.54,22)
  }
  growFork(k,variant)
  return k.finish(loose?'잘린 통나무':'가지')
}
