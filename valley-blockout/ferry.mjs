import {Group} from 'three'

// Dock tiles describe an interaction, not the vessel's dimensions. All
// routes use the same 4 × 2 hull, stern first at east-facing landings.
// South-facing landings meet the port rail. Keep the water stamp in sync.
export function berth(tiles,a){
  if(a.kind==='boat')return [a.x+2,a.z+1]
  return dockCentre(a.x,a.z,a.front[1]===-1,tiles[a.z-1]?.[a.x]==='beach')
}

export function dockCentre(x,z,south,beach=false){
  return south?[x+.5,z+1.06]:[x+2.06,z+(beach?1.06:.5)]
}

export function moor(scene,hull,tiles,a,y){
  const [x,z]=berth(tiles,a)
  const pivot=new Group()
  pivot.position.set(x,y+.06,z)
  hull.position.set(-2,-.06,-1)
  pivot.add(hull)
  scene.add(pivot)
  return pivot
}

export function rockFerry(pivot,rest,t){
  pivot.position.y=rest+.042*Math.sin(1.73*t)+.012*Math.sin(2.47*t)
  pivot.rotation.x=.023*Math.sin(1.73*t-.83)
  pivot.rotation.z=.013*Math.sin(1.32*t+.73)
}
