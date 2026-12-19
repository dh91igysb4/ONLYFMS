import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sceneAvatar } from './audit/scene-avatar.mjs'
import { decodeAvatar } from '../src/games/fishing/outfit.ts'

const player={pos:{x:0,y:0},facing:'down',moving:false,walkMs:0}
export function standingFigure(look){
  const rig=sceneAvatar()
  rig.draw({...look,player,phase:'idle',held:'none'})
  rig.pivot.updateMatrixWorld(true)
  return rig
}

// Freeze the dressed rig, including its separate hat materials, in a single
// mesh. Cut the cabinet bust below the collar, relative to each body's eyes.
function sculpture(look,bust){
  const figure=standingFigure(look)
  try{
    const parts=[],shade=new T.Color(),dark=new T.Color(0x281c17),gold=new T.Color(0xffca74)
    const base=figure.pivot.userData.eyeHeight-.387
    figure.pivot.traverseVisible(part=>{
      if(!part.isMesh)return
      const g=part.geometry.clone().applyMatrix4(part.matrixWorld)
      for(const key of Object.keys(g.attributes))if(!['position','normal','color'].includes(key))g.deleteAttribute(key)
      const {position,color}=g.attributes
      if(bust){
        const idx=g.index.array,kept=[]
        for(let i=0;i<idx.length;i+=3){
          const a=idx[i],b=idx[i+1],c=idx[i+2]
          if(Math.max(position.getY(a),position.getY(b),position.getY(c))>base)kept.push(a,b,c)
        }
        if(!kept.length)return
        g.setIndex(kept)
        for(let i=0;i<position.count;i++)if(position.getY(i)<base)position.setY(i,base)
      }
      const tint=new T.BufferAttribute(new Float32Array(position.count*3),3)
      for(let i=0;i<position.count;i++){
        if(color)shade.fromBufferAttribute(color,i)
        else shade.copy(part.material.color)
        if(bust){
          shade.multiplyScalar(.65+.35*T.MathUtils.smoothstep(position.getY(i),base,base+.12))
        }else{
          const tone=.27*shade.r+.59*shade.g+.14*shade.b
          shade.lerp(dark,.18).lerp(gold,.53*Math.pow(tone,.65))
        }
        tint.setXYZ(i,shade.r,shade.g,shade.b)
      }
      g.setAttribute('color',tint)
      parts.push(g)
    })
    const geometry=mergeGeometries(parts)
    geometry.computeBoundingBox()
    return geometry
  }finally{
    figure.dispose()
  }
}

export function portraitBust(look){
  const g=sculpture(look,true)
  const {min,max}=g.boundingBox
  const scale=Math.min(.685/(max.x-min.x),.685/(max.y-min.y))
  const depth=Math.min(.48/(max.z-min.z),scale)
  g.translate(-(min.x+max.x)/2,-min.y,-min.z)
  g.scale(scale,scale,depth)
  return g
}

// The dark patina in the shadows keeps eyes and spectacles distinct from bronze.
export function castPatron(data){
  const geometry=sculpture(decodeAvatar(data),false)
  const {min,max}=geometry.boundingBox
  const scale=Math.min(1.40/(max.y-min.y),.92/(max.x-min.x),.92/(max.z-min.z))
  geometry.translate(-(min.x+max.x)/2,-min.y,-(min.z+max.z)/2)
  geometry.scale(scale,scale,scale)
  const cast=new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.41,metalness:.32,side:T.DoubleSide,
  }))
  cast.name='후원자 동상'
  cast.position.set(.5,.608,.485)
  cast.castShadow=cast.receiveShadow=true
  return cast
}
