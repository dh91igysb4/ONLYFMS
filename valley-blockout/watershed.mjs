import {regionOn} from '../src/games/fishing/regions.ts'
// Coordinates are the map's continuous tile coordinates, before the two
// reversible horizontal shears. Elevations line up even though maps stream
// individually. The datum at the western end of the village river is zero.
export const datum={gorge:0,summit:5.32,lake:1.24,river:0,forest:0,tideflat:0}
const {hypot,abs,max,min,sin,cos}=Math
const clamp=t=>min(1,max(0,t))
export const ease=(l,r,x)=>{const a=clamp((x-l)/(r-l));return a*a*(3-2*a)}
export function shelf(id,z){
  if(id==='river')return 1.24*(1-ease(2.55,10.95,z))
  if(id!=='lake'&&id!=='summit')return 0
  const first=id==='lake'?35.5:38.5
  // A true ramp, with short radiused landings. The steepest pair of tile
  // centres differs by .3825, just below the controller's .41 step limit.
  const drop=t=>1.02*(1-(.5*clamp(t/3)+.5*ease(-.55,3.55,t)))
  return drop(z-first)+drop(z-first-6)
}
export function trailRise(id,x,z){
  // Northeast approach rises to meet the snowline at the same height as
  // the summit's southern switchback. The main lake itself stays level.
  if(id==='gorge')return shelf('river',z)*(1-ease(.1,8,x))
  if(id==='cape')return -.17*(1-ease(.1,3,x))*ease(16,19,z)*(1-ease(22,25,z))
  if(id==='river')return shelf(id,z)*(ease(0,9,x)-1)
  return id==='lake'?2.10*ease(40,44.5,x)*(1-ease(.75,11.5,z)):0
}
// Centreline [x,z,half width]. Only the ice outlet and the head of the
// cataract may start beneath another surface. Both portal ends have a
// straight run past the transition and share their bank spacing.
export const channels={
  summit:[[26,24,.48],[26.58,25.64,.54],[28.44,27.09,.63],[28.77,29.47,.71],
    [30.58,31.76,.61],[30.66,34.2,.78],[29.12,37.6,.64],[29.49,39.5,.65],
    [30.01,42.35,.73],[29.31,44.72,.67],[28.85,47.2,.84],[29,49,1.03],[29,54,1.03]],
  lake:[[21.55,21.3,.99],[21.66,24.84,.94],[22.05,26.46,.69],[21.37,28.7,.64],
    [22.2,31.04,.82],[21.61,33.74,.7],[22.59,36.03,.86],[22.27,37.81,.83],
    [20.3,39.45,.85],[20.7,41.28,.63],[20.22,42.97,.78],[21.39,45.45,.87],
    [21.5,47,.87],[21.5,53,.87]],
  river:[[21.5,-5,.87],[21.5,1,.87],[21.78,2.37,.68],[24.31,2.58,.76],
    [26.69,2.57,.79],[26.73,4.09,.71],[26.84,5.82,.61],[26.89,7.26,.74],
    [28.82,8.91,.85],[28.9,10.21,.96],[27.34,12.58,1.48]],
  spill:[[29,-5,1.03],[29,.6,1.03],[29.1,1.73,1.02],[28.87,3.9,1.15],[28.94,5.24,1.49]],
  woodland:[[51,17,2.5],[47.25,17,2.1],[46,18.56,1.74],[45,21.4,1.65],[45,30.9,1.58],
    [44.16,33.64,1.64],[37.64,34.32,1.57],[28.33,34.6,1.38],[19.3,34.14,1.54],[10,34.57,1.5],
    [6.28,34.89,1.59],[5,36.69,1.84],[5,40,1.95]],
  tidalWest:[[17.74,24.44,.56],[19.46,24.28,.397],[20.52,24.25,.47]],
  tidalEast:[[36.64,22.76,.53],[35.52,22.75,.429],[34.51,23.12,.59]],
  tideflat:[[28.46,20.7,.6],[29.47,20.02,.41],[29.96,18.33,.46],[30.4,17.54,.57]]
}
// Arc length is also the animation coordinate. This avoids reversing the
// texture at the right angle underneath the gorge bridge.
function curve(list){
  for(let n=0;n<3;n++){
    const next=[list[0]]
    for(let i=1;i<list.length;i++)for(const f of [.2,.8])
      next.push(list[i].map((v,j)=>list[i-1][j]+f*(v-list[i-1][j])))
    next.push(list.at(-1));list=next
  }
  const segments=[]
  let s=0
  for(let j=1;j<list.length;j++){
    const [x,z,r]=list[j-1],[a,b,w]=list[j],d=hypot(a-x,b-z)
    if(d<1e-6)continue
    segments.push({x,z,r,dx:(a-x)/d,dz:(b-z)/d,d,s,dr:(w-r)/d})
    s+=d
  }
  const rows=new Map()
  for(const seg of segments){
    for(let j=Math.floor(seg.z-4-seg.d);j<=seg.z+4+seg.d;j++){
      if(!rows.has(j))rows.set(j,[])
      rows.get(j).push(seg)
    }
  }
  return {list,segments,rows}
}
export const drainage=Object.fromEntries(Object.entries(channels).map(([id,p])=>[id,curve(p)]))
export function stream(id,x,z){
  const key=id==='lake'&&z<10?'spill':id==='tideflat'?(x<23?'tidalWest':x>32?'tidalEast':id):id
  const rows=drainage[key]?.rows.get(Math.floor(z))
  if(!rows)return null
  let best=10,at,run
  for(const a of rows){
    const u=x-a.x,v=z-a.z
    if(abs(u)>4+a.d)continue
    const t=max(0,min(a.d,u*a.dx+v*a.dz)),d=(u-t*a.dx)**2+(v-t*a.dz)**2
    if(d<best){best=d;at=a;run=t}
  }
  if(!at)return null
  const width=at.r+at.dr*run+.044*sin(x*2.57+z*2.2)*ease(0,2,abs(z))*ease(0,2,abs(z-(id==='lake'?48:50)))
  const side=Math.sqrt(best)*Math.sign((x-at.x)*at.dz-(z-at.z)*at.dx||1)
  return {key,side,width,dist:abs(side)-width,s:at.s+run,dx:at.dx,dz:at.dz}
}
export function channelHeight(key,z){
  if(key==='spill')return 4.08-.09*ease(.42,2.37,z)-1.77*ease(2.36,3.67,z)-.18*ease(3.67,4.35,z)
  return shelf(key,z)+(key==='summit'?.54*(1-ease(24,29,z)):0)
}
// The tile on the far side of a transfer may be a different material, or
// even a different width. Share a full cross section at each sill and fade
// it back into both local banks. Follow the spillway profile as it drops.
const sills={
  fall:[29,1.03,5.32,.8],gorge:[21.5,1.10,1.24,.74],
  rapids:[17.5,2.5,0,.74],bend:[17,3,0,.74],mouth:[5,2,0,.74]
}
const joins={
  summit:[[sills.fall,50]],lake:[[sills.fall,0],[sills.gorge,48]],
  river:[[sills.gorge,0],[sills.bend,0,true],...(regionOn('gorge')?[[sills.rapids,48,true]]:[])],
  gorge:[[sills.rapids,0,true]],
  forest:[[sills.bend,48,true],[sills.mouth,38]],tideflat:[[sills.mouth,0]]
}
export function sharedBank(id,x,z){
  for(const [sill,edge,west] of joins[id]){
    const along=abs((west?x:z)-edge)
    if(along>=1.75)continue
    const [center,radius,head,bank]=sill
    const dist=abs((west?z:x)-center)-radius
    if(dist>=1.86)continue
    const t=(1-ease(.19,1.75,along))*(1-ease(1.05,1.86,dist))
    const level=sill===sills.fall&&id==='lake'?channelHeight('spill',z):head-datum[id]
    return {t,y:level+bank*ease(.015,.54,dist),wet:1-ease(-.35,.35,dist)}
  }
}
export const footbridges=[
  // Centre, span across the stream, width along it and optional construction.
  ...(regionOn('gorge')?[['river',27.5,7.5,4,1]]:[]),
  ['river',29,9.5,4,1],['lake',21.5,45.5,5,1],
  ['lake',20.5,39.5,5,1,'stone'],
  ['summit',30,42.5,4,1],['summit',29,48.5,4,1]
]
export function deckAt(id,x,z){
  for(const [area,u,v,w,d] of footbridges){
    if(area===id&&abs(x-u)<=w*.5&&abs(z-v)<=d*.5)
      return shelf(id,v)+(id==='summit'?.8:.74)+.108*(1-((x-u)*2/w)**2)
  }
  return null
}

// Footing is sampled from the very same indexed, sheared triangles as the
// visible floor. The inverse shear gives the local cell. At a curved edge
// one of its four neighbours may own the actual sample.
const fields=new WeakMap()
export function rememberTerrain(world,geometry,shape){
  fields.set(world,terrainSampler(geometry,shape))
}
export function terrainSampler(geometry,shape){
  const {position:p,mask=geometry.attributes.coast}=geometry.attributes
  const {stride,rows,margin,res}=geometry.userData.sampleGrid??{
    stride:geometry.parameters.widthSegments+1,rows:geometry.parameters.heightSegments+1,margin:6,res:4}
  const heightSegments=rows-1,indices=geometry.index.array
  return (x,z,wet=false)=>{
    const i=Math.floor((x+margin)*res),j=Math.floor((z+margin)*res),[u,v]=shape?shape.point(x,z):[x,z]
    for(const offset of [0,1,-1,stride,-stride,stride+1,stride-1,-stride+1,-stride-1]){
      const k=j*stride+i+offset
      if(k<0||k>=stride*heightSegments)continue
      const base=6*(k-Math.floor(k/stride))
      for(const tri of [base,base+3]){
        const a=indices[tri],b=indices[tri+1],c=indices[tri+2]
        const ax=p.getX(a),az=p.getZ(a),bx=p.getX(b)-ax,bz=p.getZ(b)-az,cx=p.getX(c)-ax,cz=p.getZ(c)-az
        const det=bx*cz-bz*cx
        const s=((u-ax)*cz-(v-az)*cx)/det,t=((v-az)*bx-(u-ax)*bz)/det
        if(s>=-1e-5&&t>=-1e-5&&s+t<=1.00001)return wet
          ?mask.getX(a)*(1-s-t)+mask.getX(b)*s+mask.getX(c)*t
          :p.getY(a)*(1-s-t)+p.getY(b)*s+p.getY(c)*t
      }
    }
    return null
  }
}
export function terrainHeight(world,x,z){return fields.get(world)?.(x,z)??null}

// Build abutments from real board / dry-cell contacts. Cover the last few
// centimetres underneath each plank end without filling the river beneath it.
export function landings(world,height){
  const spans=[],{tiles}=world
  const wood=t=>t==='plank'||t==='jetty'
  tiles.forEach((row,z)=>row.forEach((t,x)=>{
    if(!wood(t))return
    for(const [dx,dz] of [[1,0],[0,1],[0,-1],[-1,0]]){
      const bank=tiles[z+dz]?.[x+dx]
      if(!bank||wood(bank)||!['mud','trail','lawn','beach','flowers','moss','packed','snow'].includes(bank))continue
      if(bank==='mud'&&world.lowTide===false)continue
      spans.push([x+.5+.5*dx,z+.5+.5*dz,dx,dz,height(world,x,z)])
    }
  }))
  return (x,z,y)=>{
    let dry=0,lip=y
    for(const [a,b,dx,dz,h] of spans){
      const u=(x-a)*dx+(z-b)*dz,v=Math.abs((x-a)*dz-(z-b)*dx)
      if(v>.67||u<-.32||u>.64)continue
      const blend=(1-ease(.5,.67,v))*ease(-.32,-.05,u)*(1-ease(.14,.64,u))
      // Adjacent planks meet at their half-tile boundary. Apply their
      // common falloff only once, including on the span centreline.
      if(blend>dry){dry=blend;lip=h}
    }
    // Only the lip raised to deck height is dry. One sample in from
    // the span, the stream retains its original depth and animation.
    return dry?{y:y+(lip-y)*dry,dry}:null
  }
}
