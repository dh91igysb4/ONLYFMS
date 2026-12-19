import * as T from 'three'
import {makePainter} from './shore-look.mjs'
import {castIds,makeCandidate} from './fitting.mjs'

// One key, fill and rim for all five figures and both levels of detail.
// Turn the model around the ankle line, leaving the light fixed.
export function fittingStudio(renderer,quality='game',paint=makePainter(renderer,{value:0})){
  const shop=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,60)
  const target=new T.Vector3(),key=new T.DirectionalLight(0xfff2de,2.57)
  key.position.set(-3.4,5.35,5.8)
  key.target.position.set(0,.85,0)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-4,right:4,bottom:-4,top:4,near:.08,far:23})
  const res=quality==='master'?3072:1536
  key.shadow.mapSize.set(res,res)
  Object.assign(key.shadow,{bias:-.00008,normalBias:.0027,radius:3})
  const rim=new T.DirectionalLight(0xffefd8,1.61)
  rim.position.set(2.8,2,-4)
  const fill=new T.HemisphereLight(0xeff7ff,0xffdcc4,1.55)
  // A seamless backdrop. Let the cast shadow fade into the paper,
  // with a broad contact pool below each pair of boots.
  const span={value:1},centres={value:5}
  const floor=new T.Mesh(new T.PlaneGeometry(150,150),new T.ShadowMaterial({transparent:false}))
  floor.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{span,centres})
    shader.vertexShader='varying vec2 planeXY;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nplaneXY=position.xy;')
    shader.fragmentShader='varying vec2 planeXY; uniform float span,centres;\n'+shader.fragmentShader.replace(/gl_FragColor = vec4\( color,.*;/, `
      float dx=planeXY.x-span*clamp(floor(planeXY.x/span+.5*centres),0.,centres-1.)+.5*span*(centres-1.);
      float d=length(vec2(dx,planeXY.y*1.23));
      float occlusion=.47*exp(-d*d*12.)+.08*exp(-d*d*2.);
      float inkShadow=(1.-getShadowMask())*.26*(1.-smoothstep(.24,1.49,planeXY.y));
      vec3 paper=mix(vec3(1.25,1.172,1.046),vec3(.91,.87,.81),smoothstep(.24,7.,planeXY.y));
      gl_FragColor=vec4(paper*(1.-occlusion-inkShadow),1.);
    `)
  }
  floor.rotation.x=-Math.PI/2;floor.position.y=-.003;floor.receiveShadow=true
  shop.add(key,key.target,rim,fill,floor)
  shop.background=new T.Color(.91,.87,.81)
  Object.assign(shop.userData,{outdoors:false,poolHeight:-100,updateCover:()=>false})
  const clayMat=new T.MeshStandardMaterial({color:0xdbccb9,roughness:.815})
  const racks=new Map()
  function outfits(look){
    if(!racks.has(look))racks.set(look,castIds.map(id=>{
      const rig=makeCandidate(id,false,quality,look)
      shop.add(rig.pivot)
      return {id,...rig,rod:rig.pivot.getObjectByName('대나무 낚싯대'),mat:rig.pivot.children[0].material}
    }))
    for(const [key,sets] of racks)if(key!==look)for(const entry of sets)entry.pivot.visible=false
    return racks.get(look)
  }
  // The editor supplies one live rig. Never construct the ten gallery
  // models when only an individual portrait is being edited.
  let live=null
  function draw({subject=null,framing,ids=castIds,look='base',angle=0,tilt=5,face=false,clay=false,rod=false,mode='idle',t=0}={}){
    const a=angle*Math.PI/180,b=tilt*Math.PI/180
    const {width,height}=renderer.domElement,aspect=width/height
    if(live!==subject){
      if(live)shop.remove(live.pivot)
      if(subject)shop.add(subject.pivot)
      live=subject
    }
    if(subject){
      for(const sets of racks.values())for(const entry of sets)entry.pivot.visible=false
      ids=[0]
    }
    const models=subject?[{id:0,...subject}]:outfits(look)
    const spread=rod?2.19:face?(look==='base'?.784:.923):1.135
    span.value=spread;centres.value=ids.length
    for(const {id,pivot,pose,rod:pole,mat} of models){
      const index=ids.indexOf(id)
      pivot.visible=index!==-1
      if(!pivot.visible)continue
      pivot.position.x=(index-(ids.length-1)/2)*spread
      if(pole)pole.visible=rod
      pivot.position.y=face?1.217-pivot.userData.eyeHeight:0
      if(!subject)pivot.traverse(obj=>{if(obj.isMesh)obj.material=clay?clayMat:mat})
      const travel=mode==='walk'||mode==='run',step=1.64*(1+t*(mode==='run'?1.86:1.17))
      pose(a,travel?Math.sin(step*Math.PI/.82):0,travel?step:undefined,{mode,t:(t*.65)%1})
    }
    const h=face?(look==='base'?.726:.83):rod?2.12:tilt>75?1.3:2.02
    const half=.5*(framing
      ? Math.max(framing.minWidth,framing.height*aspect)
      : Math.max(ids.length===1&&tilt>75?1.415:ids.length*spread,h*aspect))
    Object.assign(camera,{left:-half,right:half,bottom:-half/aspect,top:half/aspect})
    target.set(rod?.53*Math.sin(a):0,face?1.295:rod?.829:.817,rod?.53*Math.cos(a):0)
    if(framing)target.y=framing.y
    camera.position.set(0,Math.sin(b),Math.cos(b)).multiplyScalar(9).add(target)
    camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
    renderer.shadowMap.needsUpdate=true
    paint(shop,camera,b,0,target,null)
  }
  return {draw,dispose(){
    for(const models of racks.values())for(const rig of models)rig.dispose()
    floor.geometry.dispose();floor.material.dispose();clayMat.dispose();key.shadow.dispose()
    paint.dispose?.()
  }}
}
