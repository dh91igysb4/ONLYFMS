import * as T from 'three'
import {sceneAvatar} from './audit/scene-avatar.mjs'
import {fittingStudio} from './fitting-studio.mjs'

// A still studio view with the same clothing, face, rig and hand grip as
// the map. The menu only redraws on a change or resize, never on a game tick.
export function fittingView(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.type=T.PCFShadowMap
  const shop=fittingStudio(renderer,'game')
  const avatar=sceneAvatar()
  const player={pos:{x:0,y:0},facing:'down',moving:false,walkMs:0}
  function draw({outfit,faceCode,angle=0,close=false,rod=false}){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    const scale=Math.min(2,Math.max(devicePixelRatio,1.6),1200/Math.max(w,h))
    const x=Math.round(w*scale),y=Math.round(h*scale)
    if(canvas.width!==x||canvas.height!==y)renderer.setSize(x,y,false)
    avatar.setFrame({player,phase:'idle',held:rod?'rod':'none',faceCode,outfit})
    const framing=close?{height:1.12,y:1.241,minWidth:1.12}:
      rod?{height:2.64,y:1.01,minWidth:2.13}:{height:2.19,y:.923,minWidth:1.25}
    shop.draw({subject:avatar,angle,face:close,rod,tilt:close?3:6,framing})
  }
  return {draw,dispose(){
    avatar.dispose()
    shop.dispose()
    renderer.dispose()
  }}
}
