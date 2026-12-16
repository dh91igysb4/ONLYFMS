import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import url from './keeper.glb?url'

type Part=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>

// Each panel has its own roughness coordinate. One 1 KiB texture is shared
// between the four moving parts, instead of a draw call per panel.
function finishes(){
  const data=new Uint8Array(256*4)
  for(let i=0;i<256;i++)data.set([i,i,i,255],4*i)
  const map=new T.DataTexture(data,256,1)
  map.needsUpdate=true
  return map
}

export function keeperGear(scene:T.Object3D){
  function part(name:string){
    const mesh=scene.getObjectByName(name)
    if(!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)
       || !mesh.geometry.hasAttribute('color') || !mesh.geometry.hasAttribute('uv')){
      throw new Error('Invalid goalkeeper part '+name)
    }
    return mesh as Part
  }
  const glove=part('Glove'), sleeve=part('Sleeve')
  const grip=glove.morphTargetDictionary?.Grip
  if(grip===undefined)throw new Error('Missing goalkeeper grip')
  const map=finishes()
  for(const piece of [glove,sleeve]){
    piece.position.set(0,0,0)
    piece.castShadow=piece.receiveShadow=true
    piece.material.roughness=1
    piece.material.roughnessMap=map
  }
  return {
    fit(side:number,elbow:T.Bone,palm:T.Bone){
      const hand=glove.clone(), arm=sleeve.clone()
      hand.scale.x=arm.scale.x=side
      elbow.add(arm)
      palm.add(hand)
      return (curl:number)=>{hand.morphTargetInfluences![grip]=T.MathUtils.clamp(curl,0,1)}
    },
    dispose(){map.dispose()}
  }
}

export async function loadGear(){
  try{
    return keeperGear((await new GLTFLoader().loadAsync(url)).scene)
  }catch(error){
    // A failed optional download must not stop kickoff or change the hit test.
    console.warn('Using built-in goalkeeper gloves',error)
    return undefined
  }
}
