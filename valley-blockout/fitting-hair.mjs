import * as T from 'three'
import {fabric} from './angler-finish.mjs'
import {tones,hairTones} from './fitting-face.mjs'

const {PI,sin,cos,max,min,abs,exp}=Math
const tau=PI*2,V=(...a)=>new T.Vector3(...a)
const tint=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),t).getHex()

// The hairline runs lower at the temples than over the brow. Shape the
// silhouette here, then sculpt locks that sweep into the fringe and nape.
export function crown(k,id,tone){
  const [width,height,brow,fore,tilt,weight]={
    B:[6.04,11.62,7.26,5.74,-.66,.12],
    C:[6.18,11.63,7.61,5.53,.04,.09],
    D:[5.96,11.61,7.87,5.46,.36,.047],
    E:[6.49,12.2,7.14,5.73,.47,.23],
    F:[5.95,11.25,7.53,5.53,-.11,.05]
  }[id]
  const w=k.master?96:54,h=k.master?24:13,points=[],idx=[]
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const a=tau*i/w,c=cos(a),s=sin(a),f=max(0,c)
    const angle=(j-1)/(h-1)*PI*.5,up=max(0,sin(angle)),r=cos(angle)
    const rel=weight*r*(.73*cos(a*7+up*3.7)+.54*sin(a*9-up*4.6)+.43*cos(a*4))
    const base=5.32+(brow-5.32)*f**1.31-.24*s*f-.13*sin(3*a)+.11*sin(7*a)
    const y=base+(height-base)*up+tilt*s*r*up*1.55+rel-.12*(1-c)*r*up
    const x=s*r*(width+rel)
    const part=id==='C'?.38*exp(-((x+.7)**2)/.96)*up*max(0,c*r+.74):0
    const z=c*r*((fore+.45)*f+5.87*(1-f)+rel)-.45-.15*up
    // Roll the foundation into the nape so it disappears beneath each
    // existing lock instead of ending in a level line above the ears.
    const rim=j===0?.747:1-(.165*(1-f)+.034*f)*(1-up)**2.3
    points.push(x*rim,y-part+(j===0?.43:0),z*rim)
    if(j){
      const l=j*w+i,q=j*w+(i+1)%w
      idx.push(l-w,q-w,l,q-w,q,l)
    }
  }
  const pole=points.length/3
  points.push(0,height-(id==='C'?.17:0),-.6)
  for(let i=0;i<w;i++)idx.push(pole-w+i,pole-w+(i+1)%w,pole)
  mesh(k,tone,points,idx)
}
function mesh(k,tone,points,idx){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  k.add(g,tone,fabric.matte)
}

// The wide axis of each lock stays tangent to the skull as it sweeps
// over the crown. Both ends taper into the neighbouring layer.
function wave(k,tone,points,width,depth){
  const path=new T.CatmullRomCurve3(points.map(p=>V(...p)))
  const n=k.master?14:9,m=k.master?24:14,pos=[],idx=[]
  let last
  for(let i=0;i<=m;i++){
    // Span the inside of a curl when choosing the section plane, so
    // adjacent sections do not fold over one another at a tight bend.
    const t=i/m,p=path.getPoint(t)
    const d=path.getPoint(min(1,t+.159)).sub(path.getPoint(max(0,t-.159))).normalize()
    const radial=V(p.x,p.y-6.3,p.z+.43).normalize()
    const across=V().crossVectors(d,radial).normalize()
    if(last&&last.dot(across)<0)across.negate()
    last=across
    const outward=V().crossVectors(across,d).normalize()
    const size=.16+.86*sin(PI*t)**.61
    for(let j=0;j<n;j++){
      const a=j*tau/n
      const v=p.clone().addScaledVector(across,size*width*cos(a))
        .addScaledVector(outward,size*depth*sin(a))
      pos.push(v.x,v.y,v.z)
      if(i){
        const l=n*i+j,q=n*i+(j+1)%n
        idx.push(l-n,l,q-n,q-n,l,q)
      }
    }
  }
  const end=m*n
  for(let i=1;i<n-1;i++)idx.push(0,i,i+1,end,end+i+1,end+i)
  mesh(k,tone,pos,idx)
}
export function fitHair(k,id,color){
  const [hair,light]=color===undefined?tones[id].slice(2,4):hairTones(color)
  const base=tint(hair,0x130e1a,.14),glint=tint(hair,light,.47)
  crown(k,id,base)
  const lock=(path,w,d,c=hair)=>wave(k,c,path,w,d)
  const pair=(s,path,w,d,c)=>lock(path.map(([x,y,z])=>[s*x,y,z]),w,d,c)
  if(id==='D'||id==='F'){
    // Seat the swept sections against the temple, just behind the fringe.
    for(const s of [-1,1])pair(s,[[3.41,8.56,2.91],[4.58,8.05,2.9],
      [5.17,7.24,2.13],[5.4,6.46,1.06],[5.14,5.76,.37]],1.19,.61,base)
  }
  // These overlap the upper ends of the short locks at the back. The
  // lowest tips alternate so no horizontal join remains at eye level.
  for(let j=-4;j<=4;j++){
    const a=j*.313,s=sin(a),c=cos(a),wide=id==='E',updo=id==='F'
    const gap=.19*sin(j*3.8),drift=id==='C'?.33*s:id==='B'?.29:-.18
    const p=[
      [3.4*s+drift,10.34+.52*c,-.43-3.24*c],
      [5.02*s+drift,9.17+.19*c,-1.1-4.66*c],
      [5.45*s+gap,7.58,-1.07-5.04*c],
      [5.34*s,5.54+gap,-1.04-4.98*c],
      [4.94*s-.13,3.41+.41*cos(4.67*j),-.64-4.77*c]
    ]
    if(updo){
      p[0]=[2.93*s,9.15,-3.87-1.06*c]
      p[1]=[4.52*s,7.96,-2.21-3.47*c]
      p[2]=[5.27*s,6.86,-1.19-4.84*c]
    }
    lock(p,wide?1.51:1.15,wide?1.02:.71,j===-2||j===1?glint:hair)
  }
  if(id==='B'){
    // A single off-centre break, combed forward, then to his right.
    lock([[2.75,8.41,3.8],[1.18,8.94,4.95],[-1.12,8.23,5.33],
      [-3.55,7.52,4.36],[-5.14,6.08,2.6]],1.21,.77)
    lock([[2.52,9.32,3.25],[.86,10.32,3.94],[-1.93,10.15,3.99],
      [-4.47,8.58,3.26],[-5.87,6.43,1.19]],1.25,.8,glint)
    lock([[2.05,10.6,1.25],[-.43,11.47,2.39],[-3.27,10.94,2.41],
      [-5.41,9.22,1.74],[-5.85,6.6,.37]],1.48,.83)
    lock([[3.34,10.14,-1.21],[.52,11.64,.04],[-2.66,11.57,.18],
      [-5.42,9.26,-.04],[-5.49,6.52,-1.05]],1.54,.71)
    lock([[1.91,10.38,1.38],[3.8,9.87,2.63],[5.21,8.06,2.13],
      [5.57,5.36,1.36]],1.41,.66)
    lock([[2.23,8.69,4.05],[3.8,8.43,4.11],[5.08,6.95,2.97],[5.41,4.85,1.29]],.89,.51,glint)
  }
  if(id==='C'){
    for(const s of [-1,1]){
      // A soft centre part broadens towards the ear and gathers into
      // a narrow plait at the mastoid. The long braids live on the face.
      for(let i=0;i<4;i++){
        const a=i*.45+.08,u=cos(a),v=sin(a)
        lock([[-.72+s*.19,7.8+3.43*v,4.83*u],
          [s*2.23-.38,8.84+2.54*v,4.81*u-.1],
          [s*(4.47+.85*v),8.23+1.22*v,3.83*u-.34],
          [s*5.87,6.82+.34*v,1.64-2.98*v],
          [s*5.43,4.55,-1.35]],1.02+i*.096,.69,i===1?glint:hair)
      }
      pair(s,[[.21,11.21,-.35],[2.97,10.82,-2.2],[4.91,8.73,-3.27],
        [5.38,6.06,-2.28],[5.12,3.91,-1.26]],1.34,.64,glint)
      pair(s,[[.32,10.23,-3.59],[2.92,8.69,-4.97],[4.96,6.69,-3.61],
        [5.19,4.6,-1.38]],1.29,.63)
      for(let i=0;i<3;i++){
        const y=6.85-i*1.05,z=-1.57+i*.19
        pair(s,[[5.19,y+.52,z-.75],[5.81,y-.15,z-.51],
          [5.73,y-.83,z+.26],[5.13,y-1.35,z+.51]],.64,.52,i%2?glint:hair)
      }
    }
  }
  if(id==='D'){
    // A broad, swept quiff. The leading edge follows the temples and
    // turns toward the part instead of forming a row of raised ridges.
    lock([[-3.81,7.13,3.48],[-2.26,7.92,4.83],[.03,8.39,5.09],
      [2.84,8.11,4.74],[4.89,7.34,2.78],[5.27,6.29,1.31]],1.31,.64)
    lock([[-4.74,7.29,2.61],[-2.63,9.11,4.32],[.71,9.68,4.78],
      [3.41,9.38,3.83],[5.06,8.26,2.01],[5.45,7.11,-.49]],1.36,.7,glint)
    lock([[-4.77,8.15,1.89],[-2.65,10.43,3.16],[.68,11.11,3.17],
      [3.61,10.57,2.22],[5.06,8.91,.12],[4.94,7.74,-2.01]],1.4,.85)
    lock([[-4.48,8.87,.84],[-2.42,11.02,1.2],[1.17,11.93,.96],
      [3.99,10.77,.11],[5.43,8.19,-1.59],[4.52,6.8,-3.19]],1.45,.77)
    lock([[-4.83,8.53,-1.49],[-2.65,10.95,-1.16],[.98,11.65,-1.37],
      [3.86,10.21,-2.18],[4.73,8.17,-2.91],[4.33,6.88,-3.73]],1.45,.6)
    for(const s of [-1,1]){
      pair(s,[[3.25,7.74,3.64],[4.81,8.92,2.32],[5.6,8.98,-.28],
        [5.41,7.56,-2.88],[4.31,5.44,-3.72]],1.16,.57)
      pair(s,[[5.23,5.21,1.98],[5.56,7.13,2.23],[5.86,7.78,.21],
        [5.84,6.93,-1.5],[5.42,5.57,-2.1]],.71,.4,0x857468)
      pair(s,[[5.31,6.05,1.93],[5.77,6.53,1.41],[6,6.47,-.37],
        [5.67,5.49,-1.67]],.51,.32,0x62564e)
    }
  }
  if(id==='E'){
    // Each soft S-shaped lock overlaps the one below it, with the centre
    // shifted between rows to keep a wavy edge rather than a uniform cap.
    for(let i=-2;i<=2;i++){
      const x=1.97*i,h=abs(i*.5)
      lock([[x*.57-.85,11.45,-.21],[x-.77+h*.31,11.88-h*1.52,2.22-.35*h],
        [x+.27-h*.21,10.51-h*1.05,4.17-h*1.44],[x-.39+h*.25,9.15-h*.94,5.4-h*1.68],
        [x+.4,7.39-h*.47,5.29-h*1.53]],1.42,1.02,i===1?glint:hair)
      lock([[x*.75,9.31,-4.45],[x+.57,11.56-1.44*h,-2.87+h],
        [x+.94,12.19-1.62*h,-.57],[x-.23,11.98-h*1.94,1.92],
        [x-.48,10.2-h*1.41,2.93]],1.47,1.04,i===-1?glint:hair)
    }
    for(const s of [-1,1])for(let j=0;j<3;j++){
      const z=2.53-j*2.22
      pair(s,[[3.76,10.5,z],[5.87,9.11+.14*j,z-.32],[5.95,7.75,z+.26],
        [6.18,6.32,z+.45],[5.58,4.37-j*.6,z-.14]],1.52,1.06,j===1?glint:hair)
    }
  }
  if(id==='F'){
    // The long side fringe and shallow crown sections tuck around the
    // ears and lead into the ponytail. Keep the roots and part asymmetric.
    lock([[-2.75,7.97,4.14],[-.97,7.23,5.39],[1.62,6.97,5.24],
      [3.81,6.39,4.18],[5.19,5.27,2.02]],.85,.54)
    lock([[-2.23,8.94,3.83],[-.74,8.42,5.14],[2.14,8.11,5.03],
      [4.61,7.43,3.3],[5.71,6.24,1.18]],1.17,.56,glint)
    lock([[-2.92,9.67,2.56],[-.38,9.98,4.16],[2.61,9.42,3.96],
      [5.16,8.19,2.11],[5.88,7.54,-.41],[4.43,6.91,-3.68]],1.46,.56)
    lock([[-4.23,7.94,2.92],[-2.29,10.38,2.17],[.22,11.15,2.07],
      [3.39,10.51,.96],[5.21,8.47,-1.43],[4.19,6.91,-3.52]],1.49,.58)
    lock([[-2.01,8.21,4.42],[-3.83,7.61,4.12],[-5.04,6.55,2.71],
      [-5.68,5.45,1.36]],.87,.53)
    for(const s of [-1,1]){
      pair(s,[[1.06,10.41,1.89],[2.63,10.84,-.31],[3.09,10.03,-2.65],
        [2.14,8.79,-5.12],[.47,7.71,-6.29]],1.51,.51)
      pair(s,[[3.18,8.13,3.48],[4.88,8.85,1.75],[5.65,7.95,-1.31],
        [3.85,7.67,-4.55],[.51,7.83,-6.37]],1.17,.54)
      pair(s,[[4.73,5.58,2.91],[5.89,6.52,1.34],[5.84,6.97,-1.82],
        [3.99,7.43,-4.87],[.46,7.65,-6.6]],.84,.48,glint)
      pair(s,[[5.15,4.78,-.35],[5.16,5.17,-3.21],[3.41,6.43,-5.22],
        [.46,7.58,-6.51]],1.02,.54)
    }
  }
}
