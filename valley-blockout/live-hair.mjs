// The wardrobe owns the cut and the two dye swatches. The portrait owns
// the head shape, face, complexion, iris colour, beard and glasses.
import * as T from 'three'
import {DEFAULT_OUTFIT,wearItem} from '../src/games/fishing/wardrobe.ts'
import {HAIR_COLORS} from '../src/games/fishing/wearArt.ts'
import {normalizeFace} from './portrait-settings.mjs'
import {coiffure,curl,fitFace} from './fitting-face.mjs'
import {crown,fitHair} from './fitting-hair.mjs'
import {fabric} from './angler-finish.mjs'

const {PI,sin,cos,abs,max,min}=Math,tau=2*PI
const {lerp,smoothstep}=T.MathUtils
const tint=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),t).getHex()
const hairline={short:'B',spiky:'B',bob:'C',long:'C',ponytail:'F',bun:'B',twin:'B',mohawk:'D',afro:'E'}
const slot=(outfit,key)=>wearItem(key,outfit?.[key])?.id??DEFAULT_OUTFIT[key]
const tone=hex=>Number.parseInt(hex.slice(1),16)

export function hairFace(face,outfit){
  return {...normalizeFace(face),hair:hairline[slot(outfit,'hair')],hairColor:tone(HAIR_COLORS[slot(outfit,'hairColor')][0])}
}

export function drawHead(k,face){
  // The eye and eyebrow constraints still use the appropriate hairline.
  // Build the haircut on a separate bone attached to this same head.
  fitFace(k,face.body,true,face,false)
}

// Continuous ring loft with a rounded, turned-under hairline.
function loft(k,tone,point,steps,closed=true){
  const n=k.master?120:72,m=k.master?steps*2:steps
  const xyz=[],idx=[]
  for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
    xyz.push(...point(tau*i/n,j/m))
    if(j){
      const p=j*n+i,q=j*n+(i+1)%n
      idx.push(p-n,q-n,p,q-n,q,p)
    }
  }
  if(closed){
    const top=n*m,pole=top+n,mid=new T.Vector3()
    for(let i=0;i<n;i++){
      mid.add(new T.Vector3().fromArray(xyz,3*(top+i)))
      idx.push(top+i,top+(i+1)%n,pole)
    }
    xyz.push(...mid.divideScalar(n).toArray())
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  k.add(g,tone,fabric.matte)
}

// The forelocks part above the brows. At the temple the same surface
// folds down alongside the ear into a single, uninterrupted curtain.
function curtain(k,{light,base,shade},long,covered,hood){
  const fringe=a=>smoothstep(cos(a),.43,.75)
  const bottom=a=>lerp((long?-7.93:-.4)+.68*cos(a)+.31*sin(a*6+.34),6.89-.11*sin(3*a),fringe(a))
  function line(a,t){
    const low=bottom(a)
    const y=lerp(low,covered?8.49:11.83,t)
    const hem=1-smoothstep(t,0,.098)
    // Legs of the long style clear the folded rain hood at the back.
    const fall=smoothstep(-y,-3,3.7),cap=smoothstep(y,5.74,7.33)
    const r=covered?1-.19*cap-(hood?.155*smoothstep(y,-1.26,1.3):0):
      Math.sqrt(max(0,1-(max(0,(y-6.28)/5.55))**2))
    const lock=a+.061*sin(3*t+a*4)+.026*cos(t*6)
    const ripple=(.105*cos(15*lock)+.05*cos(21*lock))*(1-cap*.65)
    const w=6.48+.35*(long?-1:1)*fall+.32*sin(t*PI)+ripple-.57*hem
    const d=6.18+(long?1.39:.14)*fall+ripple-.47*hem
    return [sin(a)*w*r,y+.22*hem,cos(a)*d*r-.48-(long?fall*.92:0)]
  }
  // Turn the hem back inwards with a shaded inner lining, so the locks
  // behind the neck have a continuous back when seen from the front.
  loft(k,shade,(a,t)=>{
    const [x,y,z]=line(-a,t*.68)
    return [x*.83,y+.39,z*.85]
  },12,false)
  loft(k,base,(a,t)=>{
    if(t<.095){
      const [x,y,z]=line(a,0)
      const turn=t/.095
      return [x*lerp(.83,1,turn),y+.39-.54*sin(turn*PI*.76),z*lerp(.85,1,turn)]
    }
    return line(a,(t-.095)/.905*.997)
  },28)
  for(let i=-7;i<=7;i++){
    const a=PI+i*.383
    const path=[.99,.81,.61,.36,.17,.028].map((t,j)=>{
      const [x,y,z]=line(a+.044*sin(4*t+i)+.15*t,t)
      return [x,y+.19*cos(i*1.4)*(j===5?1:0),z]
    })
    curl(k,i%3?light:base,path,1.34,.39,[sin(a),0,cos(a)],[.12,.83,1,.94,.92,.05])
  }
  for(const s of [-1,1]){
    const edge=(x,y,z)=>[x*s*(hood?.91:1),y,z]
    const drop=long?-5.65:.28
    curl(k,shade,[edge(3.86,7.92,4.14),edge(4.98,6.08,3.57),
      edge(5.91,3.21,2.94),edge(5.8,1.61+drop*.39,3.44),
      edge(long?4.58:5.76,drop,long?4.74:3.49)],1.07,.61,[s,0,.58])
    curl(k,light,[edge(3.21,8.07,4.31),edge(4.79,6.23,3.71),
      edge(5.44,3.02,3.39),edge(5.34,1.61+drop*.39,3.91),
      edge(long?4.14:5.28,drop+.46,long?5.09:3.78)],.76,.48,[s,0,.57])
    for(let i=0;i<3;i++){
      const r=i*.3
      curl(k,i===0?light:base,[[.37*s-.5,8.77,4.68],edge(1.73,7.96,5.19),
        edge(3.31+r,7.32,4.67-r*.45),edge(4.51+r,6.54-.48*i,3.96-r*.9)],.93,.52)
    }
  }
}

// A swept ridge on shorn sides. Each section narrows on the way to
// the nape. With headgear only the short lower strip is visible.
function crest(k,{light,base,shade},covered){
  const spine=(a,r)=>[0,5.46+r*cos(a),-.25+r*sin(a)]
  const end=covered?-1.07:1.34
  const path=(x,r)=>Array.from({length:10},(_,j)=>{
    const a=lerp(-2.33,end,j/9)
    const [,y,z]=spine(a,r)
    return [x,y,z]
  })
  curl(k,shade,path(0,4.98),1.65,1.04,[0,-.67,-.78],[.12,.83,1,.93,.15])
  for(const s of [-1,1]){
    curl(k,base,path(s*.76,5.42),.66,.73,[0,-.67,-.78],[.18,.76,.92,1,.12])
    curl(k,light,path(s*.26,5.84),.51,.62,[0,-.67,-.78],[.16,.92,1,.81,.17])
  }
  if(covered)return
  for(let i=0;i<9;i++){
    const a=1.14-i*.35,r=7.25+2.07*max(0,cos(a))+.73*sin(i*3.7)
    curl(k,i%3?light:base,[spine(a,4.92),spine(a-.01,5.83),spine(a-.054,lerp(5.83,r,.52)),
      spine(a-.17,r)],1.13,1.62,[0,cos(a),sin(a)],[.48,1,.83,.045])
  }
}

function spikes(k,{light,base,shade}){
  crown(k,'B',base)
  for(let j=0;j<3;j++){
    const count=[11,8,4][j]
    for(let i=0;i<count;i++){
      const a=i*tau/count+.22*j-.15
      const r=4.82-j*1.73,high=8.43+1.39*j,lean=.49*sin(9*a+j)
      const pt=(d,y,tilt)=>[d*sin(a)+tilt,y,d*cos(a)-.44-tilt*.73]
      const path=[pt(r-.66,high-.82,0),pt(r,high+.18,0),pt(r+.42,high+1.25,lean*.29+.24),
        pt(r+1.38+.32*lean,high+2.96+.76*cos(4.4*i+j),lean+1.21)]
      curl(k,(i+j)%4?light:shade,path,1.99-j*.157,1.48-j*.107,
        [sin(a),0,cos(a)],[.54,1,.79,.41,.019])
    }
  }
}

function topknot(k,{light,base,shade}){
  // A twist around the knot, gathered into the binding under its centre.
  const point=(a,v)=>{
    const r=3.13+.18*cos(a*7+v*2.61)
    return [r*cos(v)*sin(a),12.18+2.55*sin(v)-.36*cos(a),-3.26+r*cos(v)*cos(a)]
  }
  loft(k,base,(a,t)=>point(a,(t-.5)*PI*.996),16)
  for(let i=0;i<9;i++){
    const path=Array.from({length:7},(_,j)=>point(i*tau/9-.69+j*.34,-1.38+j*.48))
    curl(k,i%3?light:shade,path,1.08,.47,[0,-1,.41])
  }
  k.oval(0x245965,0,10.5,-2.88,2.72,.58,2.69)
}

function tails(k,{light,base,shade},covered){
  for(const s of [-1,1]){
    const height=covered?4.48:6.41
    const joint=[s*5.69,height,-2.39]
    k.oval(0x255769,...joint,.74,.95,.99)
    for(let i=-2;i<=2;i++){
      const path=[joint,[s*(6.87+.13*i),height+.29,-2.15+i*.51],
        [s*(7.39+.24*i),height-1.64,-2.09+i*.59],
        [s*(7.48+.29*i),height-4.36,-1.48+i*.55],
        [s*(6.85+.29*i),height-6.74+.41*cos(i*3.91),-.33+.35*i]]
      curl(k,i===1?light:i===-2?shade:base,path,1.29,.95,[0,0,1],[.41,.91,.94,.78,.055])
    }
  }
}

// Overlapping ripples on one loft keep the curls connected from below.
// Their silhouette closes in towards the face under the brim of a hat.
function afro(k,{light,base,shade},covered){
  const ring=(a,t)=>{
    const f=smoothstep(cos(a),.13,.68)
    const low=lerp(.87+.19*cos(6*a),6.62+.15*sin(5*a),f)
    const y=lerp(low,covered?8.36:14.24,t)
    const phase=sin(13*a+1.05*sin(y*1.86))*sin(2.2*y+.92*sin(7*a))
    const radius=covered?7.19-1.87*smoothstep(y,4.83,7.17):8.18
    const radial=(radius+.31*phase+.17*cos(3*a+y))*
      Math.sqrt(1-min(.999,(max(0,y-7.42)/6.82)**2))*(1-.345*(1-smoothstep(t,0,.19)))
    return [sin(a)*radial,y+.16*phase,cos(a)*radial*.957-.56]
  }
  loft(k,base,ring,26)
  for(let row=0;row<(covered?2:5);row++){
    const n=[22,21,18,15,10][row]
    for(let j=0;j<n;j++){
      const a=tau*(j+row*.47)/n
      if(covered&&cos(a)>.58)continue
      const t=.17+.158*row+.043*sin(j*2.74+row)
      const line=[[0,-.08],[.119,-.026],[.1,.043],[.014,.089],[-.12,.03],[-.09,-.038],[.01,-.027]]
      const path=line.map(([u,v])=>ring(a+u,t+v))
      curl(k,(j+row)%5?light:shade,path,.928,.85,[sin(a),.21,cos(a)],[.49,1,.95,.88,.53])
    }
  }
}

export function drawHair(k,face,outfit){
  const hair=slot(outfit,'hair'),hat=slot(outfit,'hat'),covered=hat!=='none'
  const light=face.hairColor,shade=tone(HAIR_COLORS[slot(outfit,'hairColor')][1])
  const base=tint(light,shade,.48),colors={light,base,shade}
  k.type(fabric.matte)
  if(hair==='mohawk')return crest(k,colors,covered)
  if(hair==='bob'||hair==='long')return curtain(k,colors,hair==='long',covered,hat==='frog')
  if(hair==='afro'&&hat!=='frog')return afro(k,colors,covered)
  const style=hair==='ponytail'?'F':'B'
  coiffure(k,style,base,light,covered?'B':null)
  // Blend the short temple into the nape over, rather than across, the ear.
  for(const s of [-1,1]){
    curl(k,base,[[5.19*s,8.77,.61],[5.63*s,7.21,.28],[5.54*s,5.67,-.16],
      [5.37*s,4.55,-1.27],[4.91*s,3.91,-2.25]],1.36,.61,[s,0,0],[.42,.92,1,.89,.047])
    curl(k,light,[[4.53*s,7.66,2.49],[5.64*s,5.97,.56],[5.68*s,5.41,-.2],
      [5.44*s,4.74,-1.73]],.58,.37,[s,0,0])
  }
  if(!covered){
    if(hair==='spiky')spikes(k,colors)
    else fitHair(k,style,light)
    if(hair==='bun')topknot(k,colors)
  }
  if(hair==='twin')tails(k,colors,covered)
}
