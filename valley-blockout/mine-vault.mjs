import * as T from 'three'
import {bandOf} from '../src/games/fishing/mine/data.ts'
import {railShelves} from './mine-path.mjs'
import {regionShape} from './region-shape.mjs'
import {randomStream} from './scenery.mjs'

const {sin,cos,PI,min,max,floor}=Math
const {smoothstep,clamp}=T.MathUtils
const beds=[0x485670,0x634f76,0x684354].map(hex=>new T.Color(hex))

// A continuous underside, including the rock behind the cutaway walls.
// Work in the same half-tile lattice as the gallery floor, then warp once.
export function mineVault(world,light){
  const {tiles,id}=world,h=tiles.length,w=tiles[0].length
  const level=id==='cave'?0:Number(id.slice(4))
  const shape=regionShape(id),rand=randomStream(2137+level)
  const open=tiles.map(row=>row.map(t=>t!=='cavern'))
  for(const {x,z} of railShelves(world))for(let i=x-2;i<=x+2;i++)open[z][i]=true
  const vertices=[],colors=[],index=[],tint=new T.Color()
  // Sample the same lamps, pools and seams that illuminate the walls. The
  // reflected colour grows weaker on the high roof over the larger chambers.
  function point(x,y,z,shade){
    vertices.push(x,y,z)
    tint.copy(beds[bandOf(level)-1])
    if(!level)tint.lerp(beds[1],1-smoothstep(z,18,23)).lerp(beds[2],1-smoothstep(z,8,13))
    if(light){
      const {width,height,data}=light.image
      const i=clamp(floor(width*(x+6)/(w+12)),0,width-1)
      const j=clamp(floor(height*(z+6)/(h+12)),0,height-1)
      const p=4*(j*width+i),fade=.2*(1-.67*smoothstep(y,3,8))/142
      tint.r+=fade*data[p];tint.g+=fade*data[p+1];tint.b+=fade*data[p+2]
      shade*=.16+.84*data[p+3]/255
    }
    tint.multiplyScalar(shade)
    // Reflected green at the forest threshold falls off under the lintel.
    // Keep it on the far return of the cavern, behind the exit marker.
    if(!level&&z>34){
      const mouth=Math.hypot((x-25.8)*.64,(y-.78)*.43)
      const glow=smoothstep(z,34.05,35.26)*(1-smoothstep(mouth,.54,1.52))
      tint.r+=glow*(.49+1.24*glow)
      tint.g+=glow*(.76+1.29*glow)
      tint.b+=glow*(.45+.86*glow)
    }
    tint.toArray(colors,colors.length)
  }

  // Fluted calcite pendants occur in clusters along the low lips of folds.
  // Each root extends up inside its bed. The tips clear the tallest gantry.
  function pendants(x,y,z){
    const angle=rand()*PI*2,n=8
    for(let i=0;i<4;i++){
      const shift=i?.23+.22*rand():0,a=angle+2.4*i
      const u=x+shift*cos(a),v=z+shift*sin(a)
      const len=min(y-4.36,1.24+1.17*rand())*(i?.42+.37*rand():1)
      const r=len*(.108+.077*rand()),lean=.23*r*cos(a)
      const rings=[[-.83,2.34,.38],[0,2.21,.58],[.17,1.22,.83],[.41,.97,.92],
        [.47,.78,.74],[.83,.48,1.25],[.981,.22,1.57]]
      for(const [t,scale,glow] of rings){
        const base=vertices.length/3
        for(let j=0;j<n;j++){
          const b=2*PI*j/n,flute=sin(3*b+a+t*.38)
          const radius=scale*r*(1+.16*flute)
          point(u+cos(b)*radius+t*lean,y-len*t,v+sin(b)*radius,glow+.14*flute)
          if(t<0)continue
          const p=base+j,q=base+(j+1)%n
          index.push(p-n,q-n,p,q-n,q,p)
        }
      }
      const tip=vertices.length/3
      point(u+lean,y-len,v,1.71)
      for(let j=0;j<n;j++)index.push(tip,tip-n+j,tip-n+(j+1)%n)
    }
  }
  const drips=[],stride=(w+10)*2+1
  for(let j=0;j<=(h+10)*2;j++)for(let i=0;i<stride;i++){
    const x=i*.5-5+.14*(rand()-.5),z=j*.5-5+.14*(rand()-.5)
    let wall=25,air=25
    for(let b=floor(z)-4;b<=z+4;b++)for(let a=floor(x)-4;a<=x+4;a++){
      const d=(x-a-.5)**2+(z-b-.5)**2
      if(open[b]?.[a])air=min(air,d)
      else wall=min(wall,d)
    }
    const outside=smoothstep(Math.sqrt(air),1.45,3.86)
    const width=smoothstep(Math.sqrt(wall),.6,3.87)
    const seam=sin(2.24*x-z*.73+.61*cos(z*1.42))
    const fold=.42*sin(.37*x+.59*z)+.37*cos(.89*x-.5*z)+.057*seam
    const y=5.68+width*1.94+fold+.39*max(0,seam)**3+rand()*.27-outside*7.6
    const [u,v]=shape.point(x,z)
    const p=vertices.length/3
    point(u,y,v,(.71-.19*seam-.14*fold)*(1-.68*outside))
    if(air<.74&&y>5.54&&seam<-.31&&rand()<.029)drips.push([u,y,v])
    if(i&&j){
      const a=p-stride-1
      index.push(a,a+1,p,a,p,p-1)
    }
  }
  for(const xyz of drips)pendants(...xyz)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(index);g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.89}))
  mesh.name='갱도 궁륭과 종유석'
  return mesh
}
