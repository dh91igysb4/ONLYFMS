import * as T from 'three'

// Shared by the headland geometry and the current field. Positions are in
// world units, so editing a headland also moves its sub-surface shoal.
export const headlandReefs=[
  [.18,27.51,1.363],[1.33,27.69,1.13],[2.38,27.34,1.37],[3.38,27.35,1.02],
  [4.31,26.78,1.29],[5.74,26.37,.774],[6.774,26.63,.528],[3.34,30.99,.841],
  [38.84,28.57,.621],[47.95,27.71,1.04],[48.885,27.41,1.29]
]

const cache=new Map()
const up=new T.Vector3(0,1,0)
const spin=new T.Quaternion()
const {sin,cos,PI}=Math
// Trace an angular footprint, then loft it through a wave-cut notch, a
// recessed bedding plane and a chipped cap. Consecutive contours share a
// dip angle, but wear away faster on the seaward face. The small version
// omits the narrow bedding plane for stones that project to a few pixels.
function formation(seed,fine,side){
  const key=seed*6+3*Number(fine)+side
  if(cache.has(key))return cache.get(key)
  let state=7919+seed*439
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const n=fine?10:7,p=[],bands=[],rim=[]
  const phase=rand()*PI*2,slope=rand()*.22-.11
  for(let j=0;j<n;j++){
    const a=side?(side>0?-.5:.5)*PI+PI*j/(n-1):(j+rand()*.39)*2*PI/n
    const r=(.914+.139*rand())/Math.pow(cos(a)**4+sin(a)**4,.19)
    const lip=.052*sin(3*a+phase)+.028*sin(6*a)+.083*rand()
    rim.push([r*cos(a),r*sin(a),lip,rand()-.5])
  }
  const step=.26+.24*rand()
  const layers=fine?[[0,.81],[.117,1],[step,.968],[step+.049,.886],[step+.069,.961],
    [.756,.91],[.9,.841],[.975,.731],[1,.575]]:
    [[0,.82],[.23,1],[.81,.886],[1,.593]]
  const add=(band,...indices)=>(bands[band]??=[]).push(...indices)
  for(let i=0;i<layers.length;i++){
    const [t,r]=layers[i]
    for(let j=0;j<n;j++){
      const [x,z,lip,chip]=rim[j]
      const k=r-lip*t+.045*chip*(1-t)
      const bed=fine&&i>=2&&i<=4?.081*z+.057*chip:0
      const y=t+t*(slope*x*k+.071*z*k+.048*chip)+bed
      const fault=side?.174*z*k-.173*y+side*(.012+t*t*.039+.061*Math.max(0,(t-.91)/.09)):.169*t
      p.push(x*k+fault,y,z*k-.093*t)
      if(i){
        const a=i*n+j,b=i*n+(j+1)%n
        const part=!fine?1:i===1||i===4||side&&j===n-1?0:i>=7?3:sin(phase+j*.88)>.24?2:1
        add(part,a-n,a,b,b,b-n,a-n)
      }
    }
  }
  // Fan out from each cap centre. The split halves have their own centres
  // so nonplanar chips cannot turn the top into overlapping triangles.
  const cap=(layers.length-1)*n,base=p.length/3
  p.push(.246*side,0,0,side?.302*side-.173:.17,1.012,-.093)
  for(let j=0;j<n;j++){
    const b=(j+1)%n
    add(fine?0:1,base,j,b)
    add(fine?3:1,base+1,cap+b,cap+j)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(bands.flat());g.computeVertexNormals()
  const parts=[]
  for(const [tone,idx] of bands.entries()){
    if(!idx)continue
    // Preserve smoothing across the colour seams, not across the fault.
    const part=new T.BufferGeometry(),map=new Map(),points=[],normals=[]
    part.setIndex(idx.map(i=>{
      if(!map.has(i)){
        map.set(i,points.length/3)
        points.push(p[3*i],p[3*i+1],p[3*i+2])
        const attr=g.attributes.normal
        normals.push(attr.getX(i),attr.getY(i),attr.getZ(i))
      }
      return map.get(i)
    }))
    part.setAttribute('position',new T.Float32BufferAttribute(points,3))
    part.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    parts.push([part,[.58,1,.85,1.21][tone]])
  }
  cache.set(key,parts)
  return parts
}
const shade=new T.Color()
export function weatheredStone(k,tint,x,bottom,z,rx,height,rz,yaw,seed,side=0){
  const parts=formation(Math.floor(seed)&15,rx>.36&&height>.39,side)
  spin.setFromAxisAngle(up,yaw)
  for(const [g,factor] of parts){
    const color=factor===1?tint:shade.setHex(tint).multiplyScalar(factor).getHex()
    k.piece(g,color,x,bottom,z,rx,height,rz,spin,6)
  }
}

export function rocks(k){
  const {rand,pick}=k
  const angle=rand()*PI*2
  // Two displaced slabs sit across an oblique joint, with a skerry and
  // smaller scree descending into the surf. Undercut feet are embedded.
  const rock=(x,z,r,h,d,c,a,side=0)=>weatheredStone(k,c,.5+x*cos(angle)+z*sin(angle),-.094,
    .5+z*cos(angle)-x*sin(angle),r,h,d,angle+a,rand()*16,side)
  rock(0,0,.577,1.028,.56,pick([0x788595,0x87898b,0x7f8086]),0,-1)
  rock(.016,.031,.519,.771+.154*rand(),.484,0x738193,0,1)
  rock(-.039,.46,.411,.389,.22,0x8e97a1,-.194)
  rock(-.344,-.389,.286,.513,.246,0x626d7d,.49)
  for(let i=0;i<7;i++){
    const a=i*2.4+rand()*.88,r=.062+rand()*.11,s=.557+.206*rand()
    rock(s*cos(a),s*sin(a),r,.068+.83*r,r*.764,pick([0x666b77,0xa19489,0x86848a]),a)
  }
}
