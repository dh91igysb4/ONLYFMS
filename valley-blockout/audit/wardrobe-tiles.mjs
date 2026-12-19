// Bake one catalogue sheet. Browsing 74 thumbnails requires no additional
// game renders. Match WEAR order and the 9 x 9 background in fitting.css.
import * as T from 'three'
import {DEFAULT_OUTFIT,WEAR} from '../../src/games/fishing/wardrobe.ts'
import {makeEquipment} from './equipment.mjs'
import {fittingView} from '../live-fitting.mjs'
import {fittingStudio} from '../fitting-studio.mjs'

function rodIcon(shop,id) {
  const rod=makeEquipment('rod',id)
  const pivot=new T.Group(),wrap=new T.Group()
  rod.rotation.y=.82
  const box=new T.Box3().setFromObject(rod)
  rod.position.copy(box.getCenter(new T.Vector3())).negate()
  wrap.scale.setScalar(1.21/box.getSize(new T.Vector3()).y)
  wrap.rotation.z=-.77
  wrap.position.y=.72
  wrap.add(rod)
  pivot.add(wrap)
  shop.draw({subject:{pivot,pose(){}},tilt:2,framing:{height:1,minWidth:1,y:.72}})
  rod.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
}

export function wardrobeTiles(){
  const size=136
  const canvas=document.createElement('canvas'),out=document.createElement('canvas')
  canvas.style.cssText='position:fixed;left:-800px;width:225px;height:225px'
  document.body.append(canvas)
  out.width=out.height=size*9
  const ctx=out.getContext('2d')
  ctx.fillStyle='#f5f2e9'
  ctx.fillRect(0,0,out.width,out.height)
  const fit=fittingView(canvas)
  const renderer=new T.WebGLRenderer()
  renderer.setSize(360,360,false)
  const shop=fittingStudio(renderer)
  for(const [i,w] of WEAR.entries()){
    const hair=w.slot==='hair'||w.slot==='hairColor',rod=w.slot==='rodSkin'
    const outfit={...DEFAULT_OUTFIT,...(hair?{hat:'none'}:{}),[w.slot]:w.id}
    if(rod)rodIcon(shop,w.id)
    else fit.draw({outfit,angle:w.slot==='hair'?-36:-12,close:hair||w.slot==='hat'})
    const crop=w.slot==='top'?.53:w.slot==='bottom'?.436:1
    const top=w.slot==='top'?.267:w.slot==='bottom'?.555:0
    const img=rod?renderer.domElement:canvas
    ctx.drawImage(img,img.width*(1-crop)/2,img.height*top,img.width*crop,img.height*crop,
      i%9*size,Math.floor(i/9)*size,size,size)
  }
  shop.dispose()
  renderer.dispose()
  fit.dispose()
  canvas.remove()
  return out.toDataURL('image/jpeg',.94)
}
