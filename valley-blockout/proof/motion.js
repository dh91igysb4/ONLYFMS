// Pose studies use the playable hierarchy, materials and planted ankle solve.
// They do not book an action, change inventory or touch a game save.
import * as T from 'three'
import {makeAngler} from '../shore-walker.mjs'
import {workshop} from '../hall.mjs'

function handRake(){
  const k=workshop()
  k.round(0xad6032,0,2.61,0,.347,12.43,.298,9)
  k.round(0x293842,0,8.38,0,.43,1.33,.401,9)
  k.box(0x35435b,0,9.292,0,4.62,.693,.61)
  for(const x of [-2,-1,0,1,2]){
    k.beam(0x35435b,[x,9.36,.0],[x,10.07,.65],.316)
    k.beam(0x35435b,[x,10.07,.65],[x,10.71,2.31],.31)
  }
  return k.finish('손갈퀴')
}
const canvas=document.getElementById('motion')
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,20)
const sun=new T.DirectionalLight(0xffebcb,3.26)
sun.position.set(-3.3,3.9,2.3)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-4,right:4,bottom:-4,top:4,near:.1,far:18})
sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.005;sun.shadow.radius=2.6
const rim=new T.DirectionalLight(0xfff1d6,1.04)
rim.position.set(2.9,1.8,-4.2)
const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.ShadowMaterial({opacity:.24}))
floor.rotation.x=-Math.PI/2;floor.receiveShadow=true
scene.add(sun,rim,floor,new T.HemisphereLight(0xd8ecff,0xffd6ac,1.31))
const rigs=['walk','run','cast','tool'].map((mode,i)=>{
  const rig=makeAngler(false,'master')
  rig.pivot.position.x=(i-1.5)*2.07-.16
  scene.add(rig.pivot)
  if(mode==='tool'){
    rig.pivot.getObjectByName('대나무 낚싯대').visible=false
    rig.tool=handRake()
    rig.tool.scale.setScalar(.831)
    rig.pivot.getObjectByName('낚싯대 든 손').add(rig.tool)
  }
  return {...rig,mode}
})
const slider=document.getElementById('pose')
const play=document.getElementById('play')
let frame=0,time=0,last=0,playing=!matchMedia('(prefers-reduced-motion:reduce)').matches
function draw(now){
  frame=0
  if(playing&&last)time=(time+Math.min(.05,(now-last)/1000)/3)%1
  last=now
  slider.value=Math.round(time*1000)
  for(const [j,rig] of rigs.entries()){
    const stride=j<2?1.64*(1+((j===0?3:5)*time)%1):0
    const t=(time*2)%1,p=Math.sin(t*Math.PI)**2
    rig.pose(j<2?.95:.74,Math.sin(Math.PI*stride/.82),stride,{mode:rig.mode,t})
    if(rig.tool){
      const arm=rig.tool.parent.parent.parent
      arm.rotation.x=-.63+.356*p
      rig.tool.parent.parent.rotation.x=-.72+.293*p
      rig.tool.rotation.set(1.87+1.173*p-arm.rotation.x-rig.tool.parent.parent.rotation.x,0,-.053)
    }
  }
  renderer.render(scene,camera)
  if(playing)frame=requestAnimationFrame(draw)
}
function refresh(){
  cancelAnimationFrame(frame);last=0
  play.textContent=playing?'멈추기':'재생'
  frame=requestAnimationFrame(draw)
}
function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setSize(w,h,false)
  Object.assign(camera,{left:-4.2,right:4.2,top:4.2*h/w,bottom:-4.2*h/w})
  camera.position.set(0,2.25,8);camera.lookAt(0,.95,0);camera.updateProjectionMatrix()
  refresh()
}
slider.oninput=()=>{playing=false;time=Number(slider.value)/1000;refresh()}
play.onclick=()=>{playing=!playing;refresh()}
new ResizeObserver(resize).observe(canvas)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();else cancelAnimationFrame(frame)})
resize()
