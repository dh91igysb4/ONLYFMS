// One still per appearance. Never create a WebGL context per rank or keep a
// pose loop running on a profile page. The visible canvases are 2D copies.
import * as T from 'three'
import { standingFigure } from './portrait-model.mjs'
import { outfitKey } from '../src/games/fishing/outfit.ts'

const shots=new Map()
let studio, timer
function makeStudio(){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,12)
  const key=new T.DirectionalLight(0xfff3e4,2.45),rim=new T.DirectionalLight(0xffefd8,1.8)
  key.position.set(-3,4,6);rim.position.set(3,2,-4)
  scene.add(key,rim,new T.HemisphereLight(0xf0f7ff,0xffddc6,1.7))
  function capture(look,head){
    const figure=standingFigure(look)
    try{
      scene.add(figure.pivot)
      // Measure the dressed rig, including tall hats and the shorter E body.
      const bounds=new T.Box3().setFromObject(head?figure.head:figure.pivot,true)
      const size=bounds.getSize(new T.Vector3()),mid=bounds.getCenter(new T.Vector3())
      const aspect=head?1:2/3
      const half=.52*Math.max(size.y,size.x/aspect,head ? .72 : 1.78)
      const y=mid.y
      Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half})
      camera.position.set(0,y+.24,5)
      camera.lookAt(0,y,0)
      camera.updateProjectionMatrix()
      const w=head?144:240,h=head?144:360
      renderer.setSize(w,h,false)
      renderer.render(scene,camera)
      if(renderer.getContext().isContextLost())throw Error('WebGL context lost')
      const still=document.createElement('canvas')
      still.width=w;still.height=h
      still.getContext('2d').drawImage(renderer.domElement,0,0)
      return still
    }finally{
      figure.pivot.removeFromParent()
      figure.dispose()
    }
  }
  return {capture,dispose(){renderer.dispose();renderer.forceContextLoss()}}
}

function image(look,head){
  const key=[outfitKey(look.outfit),look.faceCode,head].join('|')
  if(shots.has(key))return shots.get(key)
  studio??=makeStudio()
  clearTimeout(timer)
  timer=setTimeout(()=>{studio.dispose();studio=undefined},5000)
  const still=studio.capture(look,head)
  if(shots.size>=24)shots.delete(shots.keys().next().value)
  shots.set(key,still)
  return still
}

// Space out a long contribution list. A board switch cancels pending work.
const queue=new Set()
let frame=0
function next(){
  frame=0
  const job=queue.values().next().value
  if(!job)return
  queue.delete(job)
  job()
  if(queue.size&&!frame)frame=requestAnimationFrame(next)
}
export function requestPortrait(look,head,show){
  const job=()=>{
    try{show(image(look,head))}catch{ /* keep the original sprite if WebGL is unavailable */ }
  }
  queue.add(job)
  if(!frame)frame=requestAnimationFrame(next)
  return ()=>{
    queue.delete(job)
    if(!queue.size&&frame){cancelAnimationFrame(frame);frame=0}
  }
}
