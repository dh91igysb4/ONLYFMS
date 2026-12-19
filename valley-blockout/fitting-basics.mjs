import * as T from 'three'
import {fabric} from './angler-finish.mjs'

const {sin,cos,PI,max,min,abs}=Math
const mix=(a,b,t)=>a+(b-a)*t
const ivory=0xfff3da,jersey=0xf1e2c7,thread=0xdecbae,teal=0x477d7b
const indigo=0x414e74,skin=0xffcca0
const russet=0x995638,vamp=0xa9603b,welt=0xb8794b,rubber=0x48302c,edge=0x74402e

// Rows describe a continuous pattern in the local space of one bone.
// Reuse the same surface function to sew seams into the changing radius.
function garment(k,color,rows,tailor,count=32,type=fabric.knit){
  const n=count*(k.master?2:1)
  const p=[],indices=[]
  function at(a,y,d=0){
    let i=1
    while(i<rows.length-1&&rows[i][0]<y)i++
    const [y1,x1,z1,s1=0]=rows[i-1],[y2,x2,z2,s2=0]=rows[i]
    const t=(y-y1)/(y2-y1)
    const [fold,dy]=tailor(a,y)
    return [(mix(x1,x2,t)+fold+d)*sin(a),y+dy,(mix(z1,z2,t)+fold+d)*cos(a)+mix(s1,s2,t)]
  }
  function ring(y){
    const base=p.length/3
    for(let i=0;i<n;i++){
      p.push(...at(i*2*PI/n,y))
      if(!base)continue
      const a=base+i,b=base+(i+1)%n
      indices.push(a-n,b-n,a,a,b-n,b)
    }
  }
  ring(rows[0][0])
  for(let j=1;j<rows.length;j++){
    const lo=rows[j-1][0],hi=rows[j][0]
    const divisions=Math.ceil((hi-lo)*(k.master?3.1:1.68))
    for(let i=1;i<=divisions;i++)ring(mix(lo,hi,i/divisions))
  }
  const end=p.length/3-n
  for(let i=1;i<n-1;i++)indices.push(0,i+1,i,end,end+i,end+i+1)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  k.add(geometry,color,type)
  return at
}

function torsoDrape(a,y){
  const pleat=.087*sin(6*a+.28*y)+.043*sin(9*a-.46*y)
  const ease=max(0,1-abs(y-1.04)/2.11)
  const waist=.103*sin(3*a+2.73*y)+.069*cos(6*a-3.21*y)
  const front=(1+cos(a))*.5
  const dip=.88*front**3*max(0,min(1,(y-8.04)/2.41))
  return [pleat+ease*waist,.094*sin(3*a+.38*y)*ease-dip]
}

export function basicShirt(k){
  // The seat bridges the hip pivots even with one foot a full step ahead.
  k.type(fabric.denim)
  k.form(indigo,[[-3.18,3.64,2.56,-.16],[-2.98,4.08,2.96,-.15],
    [-2.21,4.74,3.42,-.15],[-1.18,5.06,3.86,-.09],[.54,4.96,3.94]])
  k.type(fabric.matte)
  k.form(skin,[[9.66,2.55,2.61,.14],[10.38,2.86,2.86,.148],
    [11.32,2.76,2.81,.11],[12.27,3.05,3.12,.19]])
  // Two moving thighs need extra ease diagonally across the hips. Keep
  // the waist narrow in profile by adding it only over those quadrants.
  const ease=a=>.407*sin(2*a)**2
  const body=garment(k,ivory,[
    [-.33,5.44,4.23],[-.14,5.68,4.36],[.01,5.88,4.51],[.19,6.11,4.74],
    [.49,6.18,4.85],[.93,6.11,4.78],[1.53,5.89,4.64],[2.52,5.58,4.43],
    [3.82,5.49,4.42],[5.88,5.76,4.58],[7.66,6.11,4.68],
    [8.43,6.13,4.6],[9.08,5.98,4.38],[9.58,5.61,4.04],[9.96,5.1,3.81],
    [10.32,4.21,3.46],[10.54,3.47,3.21],[10.72,2.67,2.61]
  ],(a,y)=>{
    const [fold,dy]=torsoDrape(a,y)
    return [fold+ease(a)*min(1,max(0,1-y/2.55)),dy]
  },40)
  // Raglan seams run from the neck towards the armpit, leaving the
  // shoulder cap free to move with the upper arm.
  k.type(fabric.knit)
  for(const side of [-1,1])for(const back of [false,true]){
    const seam=[]
    for(let i=0;i<=9;i++){
      const t=i/9,a=side*(.733+.489*t)
      seam.push(body(back?PI-a:a,10.37-3.89*t,.019))
    }
    k.seam(thread,.049,seam)
  }
  // Fine flat ribs rather than a button or zipper at the neckline.
  const collar=(a,y)=>[.029*cos(24*a),-.88*((1+cos(a))*.5)**3]
  garment(k,jersey,[[10.14,3.77,3.67],[10.34,3.96,3.69],
    [10.61,3.84,3.62],[10.94,3.51,3.33],[11.13,3.19,3.13],[11.17,2.65,2.63]],collar,72)
  garment(k,teal,[[10.53,3.845,3.62],[10.57,3.91,3.692],
    [10.77,3.71,3.512],[10.81,3.62,3.45]],collar,72)
  garment(k,jersey,[[-1.06,5.78,4.51],[-1,5.87,4.62],
    [-.84,5.9,4.65],[-.34,5.94,4.64],[-.12,5.98,4.64],[.08,5.87,4.51]],
    (a,y)=>{
      const lift=max(0,-y)*max(0,cos(a))*sin(2*a)**2
      return [.03*cos(30*a)+ease(a)+.236*lift,.04*sin(3*a)+.362*lift]
    },90)
}

export function basicSleeve(k,side){
  garment(k,ivory,[
    [-6.66,.46,.51],[-6.47,1.02,1.16],[-6.09,1.48,1.54],[-5.45,1.76,1.76],
    [-4.86,1.83,1.87],[-4.32,1.87,1.96],[-3.97,1.79,1.92],[-3.62,1.94,2.04],
    [-2.78,1.96,2.09],[-1.27,2.01,2.23],[-.21,2.03,2.22],
    [.39,1.96,2.13],[1.12,1.66,1.79],[1.64,1.11,1.19],[1.91,.64,.67],[2.01,.208,.275]
  ],(a,y)=>{
    const tension=max(0,1-abs(y+3.91)/1.42)
    return [.041*sin(5*a+side*y*.52)+.084*tension*cos(3*a+side*4.52*y),
      .145*tension*sin(side*a+1.08)]
  },24)
}

export function basicCuff(k,side){
  // The gathered edge stays over the wrist ribbing when the elbow bends.
  garment(k,ivory,[
    [-3.94,1.45,1.61],[-3.71,1.72,1.77],[-3.45,1.99,2.06],
    [-3.09,2.07,2.12],[-2.64,1.97,2.08],[-2.27,1.88,1.98],
    [-1.82,1.98,2.03],[-1.27,1.81,1.94],[-.63,1.78,1.83],
    [.11,1.8,1.84],[.69,1.63,1.71],[1.24,1.19,1.23],[1.53,.67,.73]
  ],(a,y)=>{
    const tension=max(0,1-abs(y+2.53)/1.69)
    return [.043*sin(side*5*a+.93*y)+.087*tension*sin(side*4*a-2.91*y),
      .151*tension*sin(side*a+.55*y)]
  },24)
  k.type(fabric.knit)
  k.form(jersey,[[-4.79,1.39,1.53],[-4.68,1.58,1.68],[-4.43,1.63,1.75],
    [-3.84,1.67,1.77],[-3.65,1.74,1.82],[-3.49,1.67,1.74]],.018)
}

export function basicShin(k,side){
  // Centre the rounded knee over the shared 5.61-unit leg pivot.
  const denim=garment(k,indigo,[
    [-4.29,1.74,1.82],[-3.43,1.93,2.02],[-2.92,2.05,2.16],
    [-2.61,2.09,2.17],[-2.32,1.97,2.11],[-1.91,2.12,2.19],
    [-1.26,2.06,2.16],[-.31,2.14,2.24],[.27,2.09,2.16],
    [.88,1.79,1.93],[1.51,1.26,1.36],[1.76,.59,.68]
  ],(a,y)=>[.037*sin(4*a+side*y*.72),.109*sin(a*2)*max(0,1-abs(y+2.59))],24,fabric.denim)
  k.type(fabric.denim)
  k.seam(0x344366,.055,[-2.95,-2.59,-2.27,-1.91,-1.26,-.42]
    .map(y=>denim(side*1.56,y,.017)))
  k.type(fabric.boot)
  k.form(russet,[[-6.49,1.76,1.93],[-5.51,1.97,2.08],[-4.91,1.98,2.11],
    [-4.31,1.95,2.06],[-3.74,2.05,2.18],[-3.06,2.14,2.22],[-2.86,2.09,2.18]])
  k.form(edge,[[-3.67,2.06,2.17],[-3.54,2.22,2.34],[-3.25,2.28,2.38],
    [-2.94,2.25,2.37],[-2.78,2.08,2.19]])
}

export function basicBoot(k,side){
  // Heel and forefoot have a common contact plane 2.5 below the ankle.
  k.type(fabric.boot)
  k.form(rubber,[[-2.5,2.06,3.19,.79],[-2.39,2.24,3.42,.83],
    [-2.19,2.32,3.52,.88],[-1.89,2.31,3.51,.86],[-1.71,2.24,3.45,.84]])
  k.form(welt,[[-1.93,2.28,3.49,.86],[-1.81,2.35,3.54,.86],
    [-1.68,2.334,3.53,.86],[-1.56,2.23,3.43,.85]])
  const toe=garment(k,vamp,[
    [-1.81,2.22,3.41,.86],[-1.6,2.29,3.47,.84],[-1.26,2.31,3.46,.82],
    [-.86,2.28,3.41,.77],[-.44,2.23,3.17,.69],[-.09,2.17,2.89,.52],
    [.21,2.09,2.54,.36],[.58,2.03,2.21,.16],[1.04,1.91,2.05,.04],[1.53,1.71,1.9]
  ],a=>[side*.046*sin(2*a),0],36,fabric.boot)
  // Shallow stitched line across the toe box, two waxed laces.
  k.seam(edge,.063,Array.from({length:13},(_,i)=>{
    const t=(i-6)/6
    return toe(t*1.14,-.447-1.19*t*t,.016)
  }))
  for(const [y,width] of [[-.155,.46],[.263,.424]]){
    k.seam(0xc48b55,.099,[-1,-.5,0,.5,1].map(t=>toe(t*width,y-.11*t*t,.081)))
    for(const s of [-1,1])k.oval(edge,...toe(s*width,y-.11,.037),.151,.14,.116)
  }
}
