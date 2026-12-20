import {regionShape} from './region-shape.mjs'
// The 3D world bends the walking grid (region-shape.mjs). The camera's
// forward is a direction in the bent world, so a walk input built from it
// must be pulled back through the bend before it moves the player on the
// straight grid. Otherwise the player slides sideways by the local shear
// (up to ~50° on some maps).
// Step a short distance (about one frame of walking) along the input in the
// world and map that point back with the exact inverse. The bend is only
// piecewise smooth beside roads, so a finite step follows it better than a
// derivative taken at one point.
export const TURN_STEP=.05
export function groundTurn(id){
  const shape=regionShape(id)
  if(!shape)return null
  // World direction (x east, y south, as the walk input) at grid point (x, z)
  // in tiles → grid direction whose image in the world points the same way
  // with the same length.
  return (x,z,v)=>{
    if(!v.x&&!v.y)return v
    const len=Math.hypot(v.x,v.y),e=TURN_STEP
    const [u,w]=shape.point(x,z)
    const [gx,gz]=shape.inverse(u+v.x/len*e,w+v.y/len*e)
    const dx=(gx-x)/e*len,dz=(gz-z)/e*len
    if(!Number.isFinite(dx)||!Number.isFinite(dz)||Math.hypot(dx,dz)>4*len)return v
    return {x:dx,y:dz}
  }
}
// The bend itself, for tests that measure where the 3D player ends up.
export const groundShape=regionShape
