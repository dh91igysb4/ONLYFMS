import * as T from 'three'
import {seasonIds} from './catch-season.mjs'
import {catchAura} from './catch-aura.mjs'
import {catchModel,exhibitDepth} from './catch-model.mjs'

// Same meshes as catches. One context per open viewer, one fish at a time.
export function catchView(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.05,10)
  cam.position.z=3
  const key=new T.DirectionalLight(0xfff0d3,2.25)
  key.position.set(-2.7,4,3.6)
  const rim=new T.DirectionalLight(0xb6efff,3.1)
  rim.position.set(2,3,-3)
  const fill=new T.HemisphereLight(0xe8ffff,0xf8dabc,1.64)
  scene.add(fill,key,rim)
  renderer.shadowMap.type=T.PCFShadowMap
  Object.assign(key.shadow.camera,{left:-.81,right:.81,top:.81,bottom:-.81,near:4,far:8})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow,{intensity:.64,bias:-.00014,normalBias:.0018,radius:1.65})
  let fish,aura,shownShiny=false
  const clay=new T.MeshStandardMaterial({color:0xc8bbab,roughness:.66})
  const clayGround=new T.Color(0xa5b4be)
  function draw(id,seconds=0,angle=-.23,tilt=.13,study=false,zoom=1,fx=.5,fy=.5,shiny=false){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    const scale=Math.min(2,Math.max(1.28,devicePixelRatio),1440/Math.max(w,h))
    const x=Math.round(w*scale),y=Math.round(h*scale)
    if(canvas.width!==x||canvas.height!==y)renderer.setSize(x,y,false)
    if(id!==fish?.id||shownShiny!==shiny){
      shownShiny=shiny
      aura?.dispose();aura=null
      fish?.dispose()
      fish=catchModel(id,true,shiny)
      if(fish){
        scene.add(fish.model)
        key.castShadow=renderer.shadowMap.enabled=!!fish.profile||seasonIds.includes(id)
        if(key.castShadow)exhibitDepth(fish)
        aura=catchAura(fish,true)
        if(aura)scene.add(aura.group)
      }
    }
    if(!fish){renderer.clear();return}
    const {model,size}=fish
    scene.background=study?clayGround:null
    scene.overrideMaterial=study?clay:null
    if(aura){
      aura.group.visible=!study
      aura.update(seconds,model,cam)
    }
    // A broadside fish may be taller on a turn. Use its current projected
    // extent rather than clipping the extended dorsal, crest or tail.
    const vertical=Math.abs(Math.sin(tilt))*Math.hypot(size.x*Math.sin(angle),size.z*Math.cos(angle))
    const height=Math.max(size.y,Math.hypot(size.y*Math.cos(tilt),vertical))
    const width=Math.max(1.26,(height+.24)*w/h)/zoom
    const cx=width*(zoom-1)*(fx-.5),cy=width*h/w*(zoom-1)*(.5-fy)
    cam.left=cx-width/2;cam.right=cx+width/2;cam.top=cy+width*.5*h/w;cam.bottom=cy-width*.5*h/w
    cam.updateProjectionMatrix()
    model.rotation.set(tilt,angle,.035*Math.sin(seconds*1.76),'XYZ')
    model.position.y=.022*Math.sin(seconds*2.41)
    fish.animate(seconds)
    renderer.render(scene,cam)
  }
  return {draw,dispose(){aura?.dispose();clay.dispose();key.shadow.dispose();fish?.dispose();renderer.dispose()}}
}

export function mountCatchView(canvas,id,shiny=false){
  const view=catchView(canvas)
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  let drag,angle=-.24,tilt=.17,frame,at=0,dirty=true,paused=still,clock=0
  let study=false,zoom=1,fx=.5,fy=.5
  const clamp=T.MathUtils.clamp
  function draw(ms){
    if(!document.hidden&&(dirty||(!paused&&ms-at>=33))){
      if(!paused)clock+=Math.min(.06,(ms-at)*.001)
      view.draw(id,clock,angle+.085*Math.sin(clock*.96),tilt,study,zoom,fx,fy,shiny)
      at=ms;dirty=false
    }
    frame=requestAnimationFrame(draw)
  }
  function press(e){
    if(!e.isPrimary||e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    drag=[e.clientX,e.clientY,angle,tilt,fx,fy]
  }
  function move(e){
    if(!drag||!e.isPrimary)return
    const dx=(e.clientX-drag[0])/canvas.clientWidth,dy=(e.clientY-drag[1])/canvas.clientHeight
    if(zoom>1){
      fx=clamp(drag[4]-dx/(zoom-1),0,1)
      fy=clamp(drag[5]-dy/(zoom-1),0,1)
    }else{
      angle=drag[2]+dx*5.4
      tilt=clamp(drag[3]+dy*2.8,-1.57,1.57)
    }
    dirty=true
  }
  function end(){drag=null}
  function key(e){
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key]
    if(!step)return
    e.preventDefault();e.stopPropagation()
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')angle+=step*Math.PI/6
    else tilt=clamp(tilt+.26*step,-1.57,1.57)
    dirty=true
  }
  const events={pointerdown:press,pointermove:move,lostpointercapture:end,keydown:key}
  for(const [key,fn] of Object.entries(events))canvas.addEventListener(key,fn)
  const obs=new ResizeObserver(()=>{dirty=true})
  obs.observe(canvas)
  draw(0)
  return {
    select(value,variant=false){
      if(variant!==shiny){shiny=variant;dirty=true}
      if(value!==id){id=value;angle=-.24;tilt=.17;fx=fy=.5;dirty=true}
    },
    inspect(clay,magnify){
      study=clay;zoom=magnify?2:1
      if(!magnify)fx=fy=.5
      dirty=true
    },
    pause(value){paused=value},
    dispose(){
      cancelAnimationFrame(frame);obs.disconnect()
      for(const [key,fn] of Object.entries(events))canvas.removeEventListener(key,fn)
      view.dispose()
    }
  }
}
