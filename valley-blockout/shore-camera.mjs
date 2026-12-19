import {follow} from './view-rig.mjs'
export {follow,orbitRig} from './view-rig.mjs'
import {navigation} from './navigation.mjs'
export const viewpoints=[
  ['마을 전경',24,16.8,1.74,48.45,.572],
  ['회관',11.2,8.4,4,18.1,.434],
  ['상점가',26.4,16.42,2.12,21,.494],
  ['쉼터',37.9,6.64,4.11,17.8,.447],
  ['항구',35.42,26.24,1.29,25.54,.614]
]
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export function frameView(width,height,span,pitch,zoom){
  const ratio=width/height
  const aspect=clamp(ratio,.81,2.42)
  const horizontal=Math.min(64,Math.max(span,span*.559*aspect)/zoom)
  const w=horizontal*Math.min(1,ratio/aspect)
  return {w,h:horizontal/aspect,ratio}
}
export function limitFocus(x,z,w,h,pitch){
  const rx=Math.min(32,w*.5),rz=Math.min(26,h*.5/Math.sin(pitch))
  return {x:clamp(x,rx-8,56-rx),z:clamp(z,rz-8,44-rz)}
}

// The lens is the pivot. The camera looks north at yaw zero. Invert the
// same two ground axes for panning, the joystick and movement keys.
export function groundAxes(right,down,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return [c*right+s*down,c*down-s*right]
}
export function footprint(w,h,pitch,yaw){
  const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw)),depth=h/Math.sin(pitch)
  return [c*w+s*depth,s*w+c*depth]
}

const radians=Math.PI/180
const overhead=Math.PI/2

// Measure the playable perimeter once per area. A bend can extend the banks
// past the edge of the source grid. Leave a tile of breathing room around it.
export function mapBounds(world,shape){
  const d=world.tiles.length,w=world.tiles[0].length
  let width=w,depth=d
  if(shape){
    function include(x,z){
      const [u,v]=shape.point(x,z)
      width=Math.max(width,Math.abs(2*u-w))
      depth=Math.max(depth,Math.abs(2*v-d))
    }
    for(let i=0;i<=w;i++){include(i,0);include(i,d)}
    for(let j=0;j<=d;j++){include(0,j);include(w,j)}
  }
  return [width+2,depth+2]
}
function topWeight(pitch){
  const start=68*radians
  const t=clamp((pitch-start)/(overhead-start),0,1)
  return t*t*(3-2*t)
}
// Preserve established camera presets. Ease out to the whole rotated map
// over the last part of the tilt, keeping manual zoom proportional.
export function overheadFrame(frame,bounds,pitch,yaw,zoom){
  const weight=topWeight(pitch)
  if(!weight)return frame
  const [width,depth]=bounds,c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
  const {ratio}=frame
  const fit=Math.max(width*c+depth*s,(width*s+depth*c)*ratio)/zoom
  const w=frame.w+Math.max(0,fit-frame.w)*weight
  return {w,h:w/ratio,ratio}
}
// When zoomed in from above, the old oblique footprint would stop the pan
// short of the banks. An inscribed square lets the lens reach every corner.
export function panExtent({w,h},base,pitch,yaw){
  const weight=topWeight(pitch)
  const side=Math.min(w,h)/(Math.abs(Math.cos(yaw))+Math.abs(Math.sin(yaw)))
  return [w*(1-weight)+side*weight,h/Math.sin(base)*(1-weight)+side*weight]
}
export function placeOrbit(camera,pivot,distance,yaw,pitch){
  // Explicit yaw keeps the screen axes stable even when the optical axis
  // is parallel to world up and a look-at basis would lose the heading.
  camera.rotation.set(-pitch,yaw,0,'YXZ')
  camera.position.set(0,0,distance).applyQuaternion(camera.quaternion).add(pivot)
  camera.updateMatrixWorld()
}
// At a doorway the old heading can point directly at the door or ladder.
// Pick a clear line into the destination using the same map as WASD.
export function arrivalYaw(grid,pos,shape,nav=navigation(grid)){
  const [x,z]=shape?shape.point(...pos):pos
  const centre=Math.atan2(x-grid[0].length/2,z-grid.length/2)
  function reach(yaw){
    const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    for(let r=.25;r<=4.5;r+=.25){
      const u=x+dx*r,v=z+dz*r
      const [i,j]=shape?shape.inverse(u,v):[u,v]
      if(grid[Math.floor(j)]?.[Math.floor(i)]==null)return r-.25
    }
    return 4.5
  }
  let result=0,best=-Infinity
  for(let i=0;i<32;i++){
    const yaw=i*Math.PI/16
    // Reject a view that looks open between tile centres but clips a
    // railing or a tree with the actual radius of the moving character.
    const u=x-.6*Math.sin(yaw),v=z-.6*Math.cos(yaw)
    if(!nav.clear(pos,shape?shape.inverse(u,v):[u,v]))continue
    const score=reach(yaw)+.32*(reach(yaw-.28)+reach(yaw+.28))+.82*Math.cos(yaw-centre)
    if(score>best){best=score;result=yaw}
  }
  return result
}
// At head height the screen no longer describes a projected walking plane.
// A fixed up vector keeps strafing level even while looking straight down.
export function placeEye(camera,feet,eyeHeight,yaw,pitch,aspect,zoom,dt){
  const fov=clamp(66+21*(1.7-aspect),61,86)*radians
  camera.aspect=aspect
  camera.fov=2*Math.atan(Math.tan(fov/2)/zoom)/radians
  camera.updateProjectionMatrix()
  const y=feet.y+eyeHeight
  camera.position.set(feet.x,dt>=1?y:follow(camera.position.y,y,dt*2.7),feet.z)
  camera.rotation.set(-pitch,yaw,0,'YXZ')
  camera.updateMatrixWorld()
}
