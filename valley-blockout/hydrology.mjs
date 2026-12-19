import {berth} from './ferry.mjs'
import * as T from 'three'
import {headlandReefs} from './strata.mjs'

// Stretch only the part beyond all playable terrain, currents and path
// stamps. A quadratic transition leaves the grid slope continuous at the
// join and reaches the original outer extent without a second skirt.
export function apron(value,size,keep,padding,extent){
  const outside=Math.max(-value,value-size)-keep
  if(outside<=0||padding>=extent)return value
  const fraction=outside/(padding-keep)
  return value+Math.sign(value)*fraction*fraction*(extent-padding)
}

// Signed distance in tile units to the nearest submerged contour. Bake only
// small neighbourhoods at layout time. The moving wave front can then split
// to either side of each piling without looping over the harbour in GLSL.
export function currents(world,width,height,pad,n){
  const field=new T.Float16BufferAttribute(width*height*3,3)
  const {tiles,items}=world
  function stamp(x,z,rx,rz=rx){
    const r=Math.min(rx,rz),falloff=Math.min(.91,.36+r)
    const left=Math.max(0,Math.floor((x-rx-falloff+pad)*n))
    const right=Math.min(width-1,Math.ceil((x+rx+falloff+pad)*n))
    const back=Math.max(0,Math.floor((z-rz-falloff+pad)*n))
    const front=Math.min(height-1,Math.ceil((z+rz+falloff+pad)*n))
    for(let j=back;j<=front;j++)for(let i=left;i<=right;i++){
      const dx=(i/n-pad-x)/rx,dz=(j/n-pad-z)/rz
      const d=Math.hypot(dx,dz)
      const strength=1-(d-1)*r/falloff,index=i+j*width
      if(strength<=field.getZ(index))continue
      const scale=Math.min(1,strength)/Math.max(.4,d)
      field.setXYZ(index,dx*scale,dz*scale,strength)
    }
  }
  for(const a of items){
    if(a.kind==='pier'){
      const count=a.d===7?5:3
      for(let j=0;j<count;j++)for(const side of [.168,1.832]){
        stamp(a.x+side,a.z+.203+j*(a.d-.406)/(count-1),.167)
      }
    }else if(a.kind==='rock'){
      const h=a.h??.65
      const r=world.id?.384*h/.65:.52*(.889+h*.536)
      stamp(a.x+.5,a.z+.5,r,r*.946)
    }else if(a.kind==='boat'||a.kind==='skiff'){
      const [x,z]=berth(tiles,a)
      stamp(x,z,1.87,.82)
    }
  }
  if(!world.id){
    for(const [x,z,size] of headlandReefs)stamp(x,z,.557*size)
  }else tiles.forEach((row,z)=>row.forEach((t,x)=>{
    if(t==='reef')stamp(x+.5,z+.5,.548)
    if(t!=='plank'&&t!=='jetty')return
    const along=!(world.id==='swamp'&&z===11)&&(tiles[z-1]?.[x]===t||tiles[z+1]?.[x]===t)
    for(const s of [-1,1]){
      if((along?row[x+s]:tiles[z+s]?.[x])===t)continue
      stamp(x+.5+(along?.47*s:0),z+.5+(along?0:.47*s),.147)
    }
  }))
  return field
}
