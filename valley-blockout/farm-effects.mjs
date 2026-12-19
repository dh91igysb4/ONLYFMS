import * as T from 'three'
import {workshop} from './hall.mjs'
import {oval,produce} from './farm-plants.mjs'
import {serving} from './farm-stations.mjs'
import {RECIPES} from '../src/games/fishing/farm/data.ts'

// Travel in world coordinates from the actual wrist to the mapped lot.
// Only this short-lived group changes per gesture, not the terrain cache.
export function farmEffects(scene,rig,ground){
  const hand=new T.Vector3(),pieces=[]
  let targets
  function clear(){
    for(const {mesh} of pieces){
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    pieces.length=0
    targets=undefined
  }
  function update(action){
    if(targets!==action?.targets){
      clear()
      if(!action)return
      targets=action.targets
      const {kind}=action
      const scatter=kind==='sow'||kind==='feed'
      for(const [i,target] of targets.entries()){
        const k=workshop()
        if(scatter){
          for(let j=0;j<7;j++){
            const r=kind==='sow'?.034:.043
            oval(k,j%2?0xffcf59:0xffeaad,.152*Math.sin(4*j),.089*Math.cos(j*5),.119*Math.cos(j),r,r*.71,r*1.28)
          }
        }else if(RECIPES[target.item])serving(k,target.item,0,-.118,0)
        else produce(k,target.item,0,0,0,.143)
        const mesh=k.finish(kind)
        mesh.material.defines.SHORE_VIEW=1
        mesh.castShadow=false
        scene.add(mesh)
        const lot=ground(target.x,target.z)
        lot.y+=kind==='feed'?.147:kind==='load'||kind==='collect'?1.094:.369
        pieces.push({mesh,lot,delay:.206*i/Math.max(1,targets.length-1)})
      }
    }
    if(!action)return
    const inward=action.kind==='collect'||action.kind==='harvest'
    rig.handPosition(hand)
    for(const {mesh,lot,delay} of pieces){
      const u=T.MathUtils.clamp((action.t-.174-delay)/.489,0,1)
      const arc=Math.sin(u*Math.PI)
      mesh.visible=u>0&&u<1
      mesh.position.lerpVectors(hand,lot,inward?1-u:u)
      mesh.position.y+=arc*(inward?.327:.369)
      mesh.rotation.z=arc*.67
      mesh.scale.setScalar(Math.min(action.kind==='collect'?.76:1,arc*2.11))
    }
  }
  return {clear,update}
}
