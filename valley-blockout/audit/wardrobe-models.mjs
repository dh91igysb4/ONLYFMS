// Preview geometry in makeAngler's head-local coordinates (24 units per tile).
// The original save key is also the model name. "hat:none" clears the slot.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HAT_ART } from '../../src/games/fishing/wearArt.ts'
import { SPRITES } from '../../src/games/fishing/sprites.ts'

export const wearableIds = Object.freeze([
  'hat:beanie','hat:beanie-coral','hat:cap','hat:bucket','hat:straw','hat:captain',
  'hat:pirate','hat:frog','hat:crown','hat:fish-hat',
])

const { PI, sin, cos, pow } = Math
const tau = PI*2
const radial = (a,r,y,z=-.38) => [r*sin(a),y,z+r*cos(a)]
const wool = (a,y,r) => radial(a,r*(1+.021*cos(a*24)),y+.19*cos(a),-.3-.11*(y-7))
const block = (a,y,r) => radial(a,r,y+.17*cos(a)*Math.min(1,r))

export function makeWearable(id) {
  if (!wearableIds.includes(id)) return null
  const name = id.substring(4)
  const p = HAT_ART[name].palette ?? SPRITES['player-idle'].palette
  const group = new T.Group()
  group.name = id
  group.userData.id = id
  const mats = new Map()
  function mesh(geometry,color,metal=0) {
    const key=color+' '+metal
    if(!mats.has(key)) mats.set(key,new T.MeshStandardMaterial({
      color,metalness:metal,roughness:.84-metal,side:T.DoubleSide,
    }))
    const part = new T.Mesh(geometry,mats.get(key))
    part.castShadow=part.receiveShadow=true
    group.add(part)
    return part
  }
  function bead(color,x,y,z,w,h=w,d=w,metal=0) {
    const part=mesh(new T.SphereGeometry(1,24,14),color,metal)
    part.position.set(x,y,z)
    part.scale.set(w,h,d)
    return part
  }
  // Stitch successive contours with no duplicated vertices at the back seam.
  function surface(color,point,n,m,closed=true,metal=0) {
    const xyz=[],index=[],stride=closed?n:n+1
    for(let j=0;j<=m;j++) for(let i=0;i<stride;i++) {
      xyz.push(...point(closed?tau*i/n:i/n,j/m,j))
      if (j>0&&i<n) {
        const a=stride*(j-1)+i,b=stride*(j-1)+(i+1)%stride
        index.push(a,b,a+stride,b,b+stride,a+stride)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setIndex(index)
    g.computeVertexNormals()
    mesh(g,color,metal)
  }
  function profile(color,rows,shape=block,n=56,metal=0) {
    surface(color,(a,u,j)=>shape(a,...rows[j]),n,rows.length-1,true,metal)
  }
  function piping(color,path,r=.09,loop=true,metal=0,steps=56) {
    const points=Array.from({length:steps+Number(!loop)},(_,i)=>new T.Vector3(...path(i/steps)))
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points,loop),steps,r,6,loop),color,metal)
  }
  function dome(color) {
    profile(color,[[7.24,5.84],[7.07,6.2],[7.28,6.52],[8.84,6.44],[10.3,5.99],
      [11.46,4.92],[12.29,3.5],[12.76,1.81],[12.91,.015]])
  }
  function visor(color,trim) {
    // Curve the peak to meet the cap at each temple.
    const point=(t,v)=>{
      const a=(t-.5)*2.54,f=Math.max(0,sin(PI*t))**.62
      return radial(a,6.34+4.23*v*f,7.66-.61*sin(a)**2-.71*v*f)
    }
    surface(color,point,48,6,false)
    piping(color,t=>point(t,1),.175,false)
    piping(trim,t=>point(t,.89),.054,false)
  }
  if(name.startsWith('beanie')) {
    profile(p.h,[[7.4,5.74],[7.65,6.59],[9.36,6.48],[10.96,6.01],[12.27,5.05],
      [13.29,3.73],[13.86,2.13],[14.02,.018]],wool,120)
    profile(p.c,[[7.32,5.8],[6.97,6.36],[7.05,6.84],[7.31,6.96],
      [8.5,6.93],[8.81,6.69],[8.88,6.23]],wool,120)
    for(let i=0;i<12;i++){
      const a=i*tau/12
      piping(p.H,t=>wool(a,9.09+1.65*t,6.61-.48*t),.102,false,0,8)
    }
    const pom=bead(p.p,0,15.37,-1.19,2.19,2.1,2.14)
    const pos=pom.geometry.attributes.position
    for(let i=0;i<pos.count;i++){
      const v=new T.Vector3().fromBufferAttribute(pos,i)
      v.multiplyScalar(1+.066*cos(11*v.x)*sin(9*v.y)*cos(8*v.z))
      pos.setXYZ(i,v.x,v.y,v.z)
    }
    pom.geometry.computeVertexNormals()
  } else if(name==='cap') {
    dome(p.n)
    visor(p.N,p.n)
    bead(p.N,0,12.91,-.38,.51,.25,.51)
    for(let i=0;i<6;i++){
      const a=(i+.5)*tau/6
      piping(p.N,t=>radial(a,6.56*cos(t*PI/2),7.42+5.57*sin(t*PI/2)),.062,false)
    }
    bead(p.w,0,9.5,5.92,.59,.59,.19)
    bead(p.w,0,7.92,-6.85,1.43,.32,.12)
  } else if(name==='bucket'||name==='straw') {
    const straw=name==='straw', body=straw?p.y:p.u, trim=straw?p.Y:p.U
    profile(body,[[7.23,5.76],[7.2,6.63],[8.31,6.46],[11.23,5.69],[11.98,5.18],
      [12.26,4.25],[12.1,3.62],[11.99,.019]])
    profile(straw?p.d:p.U,[[7.65,6.56],[7.8,6.74],[9.07,6.4],[9.22,6.14]])
    const brim=(a,t)=>radial(a,6.27+t*(straw?4.81:2.42),7.94+.23*cos(a)-
      (straw?.89:2.06)*t+(.38*sin(2*a+.67)+.18*cos(4*a))*t*t)
    surface(body,brim,64,8)
    piping(trim,t=>brim(t*tau,1),.172)
    for(let j=1;j<6;j++) piping(trim,t=>brim(t*tau,j/6),.047)
    if(straw) for(let j=0;j<6;j++) piping(trim,t=>block(t*tau,9.47+j*.32,6.18-j*.084),.047)
  } else if(name==='captain') {
    visor(p.b,p.g)
    profile(p.b,[[7.04,5.78],[6.92,6.38],[7.24,6.69],[9.26,6.56]])
    profile(p.W,[[8.77,6.43],[9.26,7.41],[10.53,7.79]])
    profile(p.w,[[8.98,6.16],[9.36,7.46],[10.29,7.88],[11.57,7.97],[12.41,7.54],[12.97,6.37],
      [13.21,4.61],[13.23,.03]],(a,y,r)=>radial(a,r,y+.088*r*cos(a)))
    piping(p.g,t=>radial((t-.5)*2.83,6.76,7.78+1.06*cos(t*PI)**2),.151,false,.35)
    for(const s of [-1,1]) bead(p.g,...radial(s*1.39,6.79,8.79),.38,.38,.38,.36)
    bead(p.b,0,10.59,7.23,1.15,1.3,.47)
    bead(p.g,0,10.59,7.51,.91,1.06,.29,.43)
  } else if(name==='pirate') {
    dome(p.b)
    const edge=(a,u)=>radial(a,6.18+u*(2.91-1.54*cos(a*2)),
      7.19+u*(4.62+2.44*cos(4*a)+.8*cos(a)))
    surface(p.b,edge,84,12)
    piping(p.g,t=>edge(t*tau,1),.19)
    piping(p.g,t=>edge(t*tau,.19),.28)
  } else if(name==='frog') {
    dome(p.g)
    const flap=(a,t)=>radial(a,6.37+.13*sin(PI*t),7.82+.19*cos(a)-t*(.67+5.94*(1-Math.max(0,cos(a))**4)))
    surface(p.g,flap,64,6)
    piping(p.G,t=>flap(t*tau,1),.28)
    for(const s of [-1,1]){
      bead(p.g,s*3.46,12.21,2.03,2.43,2.7,2.49)
      bead(p.w,s*3.46,12.51,3.53,1.94,2.06,1.28)
      bead(p.e,s*3.09,12.87,4.68,.76,.83,.37)
    }
  } else if(name==='crown') {
    // A low velvet lining closes the gap above the cropped head mesh in
    // overhead views without changing the open silhouette of the points.
    const lining=new T.Color(p.r).multiplyScalar(.28)
    profile(lining,[[8.18,6.04],[9.68,6.08],[10.38,5.61],[10.98,4.43],[11.23,2.14],[11.31,.01]])
    const points=(a,t)=>radial(a,6.19+t*1.15,9.26+t*(1.18+3.51*pow((1+cos(a*8))/2,1.51)))
    surface(p.y,points,96,6,true,.32)
    piping(p.y,t=>points(t*tau,1),.167,true,.3,96)
    profile(p.Y,[[7.92,5.36],[7.58,6.43],[7.74,6.64],[9.54,6.66],[9.66,6.08]],block,64,.36)
    for(const y of [7.73,9.54]) piping(p.y,t=>block(t*tau,y,6.63),.18,true,.34)
    for(let i=0;i<8;i++) {
      const a=i*tau/8
      bead(p.y,...points(a,1),.4,.4,.4,.37)
      bead(p.y,...block(a,8.64,6.64),.95,.95,.35,.4).rotation.y=a
      bead(i%2?p.r:p.b,...block(a,8.64,6.91),.75,.75,.34,.21).rotation.y=a
    }
  } else if(name==='fish-hat') {
    dome(p.O)
    bead(p.o,.8,10.34,-.06,7.34,4.52,6.88)
    for (const s of [-1,1]) {
      bead(p.w,5.39,11.21,s*5.13,1.28,1.35,.84).rotation.y=s*.67
      bead(p.e,5.93,11.28,s*5.64,.72,.81,.41).rotation.y=s*.67
      bead(p.O,-.67,9.36,s*6.52,2.52,1.01,.68).rotation.z=.29
      bead(p.o,-7.64,10.64+s*1.52,-.1,3.39,1.34,1.44).rotation.z=-s*.57
    }
    bead(p.f,.4,14.27,-.2,2.76,1.8,.71).rotation.z=-.23
    piping(p.O,t=>[7.58+.43*sin(t*PI),9.93-.12*sin(t*PI),4.39*(t-.5)],.14,false)
  }
  // Merge repeated stitching and trim by finish. Preserve distinct metals.
  for(const material of mats.values()){
    const parts=group.children.filter(part=>part.material===material)
    if(parts.length<2)continue
    const geometries=parts.map(part=>{
      part.updateMatrix()
      part.geometry.deleteAttribute('uv')
      return part.geometry.applyMatrix4(part.matrix)
    })
    const batch=new T.Mesh(mergeGeometries(geometries),material)
    batch.castShadow=batch.receiveShadow=true
    group.remove(...parts)
    group.add(batch)
    geometries.forEach(g=>g.dispose())
  }
  group.scale.set(1.105,1,1.085)
  if(name.startsWith('beanie')){
    group.scale.set(1.012,1.024,1.027)
    group.rotation.x=-.108
    group.rotation.z=.047
    group.position.set(.24,-.72,.71)
  }
  return group
}
