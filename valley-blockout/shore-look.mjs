import {mobileProfile} from './render-budget.mjs'
import {THEME_LOOK} from '../src/games/fishing/gallery.ts'
import {atmosphere} from './weather.mjs'
import {weatherLight} from './sky-light.mjs'
import {waterMirror} from './water-mirror.mjs'
import {lightScatter} from './light-scatter.mjs'
import {canopyLight} from './forest-light.mjs'
import * as T from 'three'

// Light the actor and scenery with the same rig. The broad blue sky reaches
// into shadows and a weaker backlight picks out the round edges of props.
export function lightWorld(scene,world){
  const {tiles,id='village'}=world
  const below=/^(mine|cave)/.test(id),interior=/^(home|hall)/.test(id)
  scene.userData.forest=['forest','river','lake','swamp'].includes(id)
  const x=tiles[0].length*.5,z=tiles.length*.5
  const sun=new T.DirectionalLight(below?0xeadfff:0xffebcb,below?2.15:interior?2.37:3.26)
  sun.position.set(x-33,39,z+23)
  sun.target.position.set(x,1,z)
  sun.castShadow=true
  const r=Math.ceil(Math.hypot(x,z))+3
  Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:6,far:120})
  const size=x>15?(mobileProfile?1536:2048):1024
  sun.shadow.mapSize.set(size,size)
  Object.assign(sun.shadow,{radius:2.05,bias:-.00014,normalBias:.012})
  const sky=new T.HemisphereLight(below?0xc7cbff:0xd8ecff,interior?0xffc897:below?0x937fb3:0xffd6ac,below?1.29:interior?1.53:1.31)
  const rim=new T.DirectionalLight(below?0x97c3ff:0xfff1d6,below?.61:1.04)
  rim.position.set(x+29,19,z-42)
  if(below){
    sun.color.setHex(0xf3e6dc);sun.intensity=2.21
    sky.color.setHex(0xd0dfff);sky.groundColor.setHex(0x9f8595);sky.intensity=1.02
    rim.color.setHex(0x96cdff);rim.intensity=1.18
  }
  if(id==='forest'){
    sun.color.setHex(0xffebc2);sun.intensity=3.57
    sky.color.setHex(0xcfe7fe);sky.groundColor.setHex(0xf7d297);sky.intensity=1.46
    rim.color.setHex(0xfff4cd);rim.intensity=1.21
  }
  if(id==='swamp'){
    sky.color.setHex(0xc6e9ee);sky.groundColor.setHex(0xe4be93);sky.intensity=1.13
    sun.color.setHex(0xffe6b7);sun.intensity=2.91
    rim.color.setHex(0xc6f7e5);rim.intensity=1.09
  }else if(id==='summit'){
    sky.color.setHex(0xd7e5fb);sky.groundColor.setHex(0xd1dff3)
    sun.color.setHex(0xffecc8);sun.intensity=2.89
    rim.color.setHex(0xe3f9ff)
  }
  rim.target=sun.target
  for(const source of [sun,rim,sky,sun.shadow.camera])source.layers.enable(1)
  scene.add(sun,sun.target,sky,rim)
  scene.userData.outdoors=!below&&!interior
  if(scene.userData.outdoors)scene.userData.sunShadow=sun.shadow
  scene.userData.elevation=id==='summit'?1:id==='lake'?.56:0
  if(interior){
    sky.color.setHex(0xe2edff);sky.groundColor.setHex(0xffbd85)
    sky.intensity=1.27;sun.intensity=2.5
    rim.color.setHex(0xffe3bd);rim.intensity=.79
    if(id==='hall2'){
      const theme=world.live?.gallery?.theme
      rim.color.setHex(0xcff4ff);rim.intensity=1.31
      if(theme?.light){
        const tint=new T.Color(THEME_LOOK[theme.id].fxColor)
        const dim=theme.id==='abyss'||theme.id==='volcano'
        sun.color.lerp(tint,.32)
        sun.intensity=dim?1.63:2.23
        sky.color.lerp(tint,.52)
        sky.groundColor.lerp(tint,.34)
        rim.color.lerp(tint,.77)
        rim.intensity=1.72
      }
    }
  }else if(!below){
    // Reduce flat fill, preserve the existing palette across biomes.
    sky.intensity*=.94
    rim.intensity*=1.1
    sun.intensity*=1.047
  }
}

// MSAA lives on the offscreen colour buffers, where all the geometry is
// actually rendered. The screen pass never blurs the scene colour.
export function makePainter(renderer,time){
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const makeTarget=()=>new T.WebGLRenderTarget(1,1,{
    type:hdr?T.HalfFloatType:T.UnsignedByteType,
    samples:Math.min(mobileProfile?2:4,renderer.capabilities.maxSamples),
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
  })
  const target=makeTarget(),cover=makeTarget()
  const clear=new T.Color()
  const uniforms={
    page:{value:target.texture},depth:{value:target.depthTexture},
    foreground:{value:cover.texture},frontDepth:{value:cover.depthTexture},
    pixel:{value:new T.Vector2()},inverseWorld:{value:new T.Matrix4()},
    clip:{value:new T.Vector2()},perspective:{value:false},unit:{value:1},
    pavement:{value:null},hasPavement:{value:false},
    shadowField:{value:null},hasShadow:{value:false},toSun:{value:new T.Matrix4()},
    worldToClip:{value:new T.Matrix4()},arc:{value:new T.Vector3()},air:{value:new T.Vector2()},
    weather:{value:new T.Vector4()},airFx:{value:new T.Vector3()},
    mapOrigin:{value:new T.Vector2()},groundFocus:{value:new T.Vector3()},
    first:{value:false},origin:{value:new T.Vector3()},
    covered:{value:false},pitch:{value:1},poolHeight:{value:0},
    elevation:{value:0},focus:{value:0},outdoors:{value:false},forest:{value:false},time
  }
  const paint=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms,
    defines:mobileProfile?{AO_COUNT:8,REFLECTION_STEPS:5,SHAFT_STEPS:2}
      :{AO_COUNT:12,REFLECTION_STEPS:10,SHAFT_STEPS:6,HALATION:1,SUN_DEPTH:1},
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D page,foreground;
      uniform highp sampler2D depth,frontDepth;
      uniform bool covered,perspective,outdoors,forest,first;
      uniform vec3 origin,groundFocus;
      uniform vec4 weather;
      uniform vec2 mapOrigin;
      uniform vec2 pixel,clip;
      uniform mat4 inverseWorld;
      uniform float time,unit,pitch,poolHeight,focus;
      ${canopyLight}
      float distanceAt(float d){
        if(!perspective)return mix(clip.x,clip.y,d);
        return clip.x*clip.y/(clip.y-(clip.y-clip.x)*d);
      }
      float gap(vec2 offset,float eye){
        return eye-distanceAt(texture2D(depth,st+pixel*offset).r);
      }
      vec3 positionAt(vec2 uv,float d){
        vec4 p=inverseWorld*vec4(uv*2.-1.,d*2.-1.,1.);
        return p.xyz/p.w;
      }
      // Estimate the receiver normal from the shallower of the two depth
      // gradients, so a roof edge does not leave an outline on the sky.
      float slope(vec2 axis,float eye){
        float l=-gap(-axis,eye),r=gap(axis,eye);
        return abs(l)<abs(r)?l:r;
      }
      float contact(float eye,float stepSize){
        vec3 normal=normalize(vec3(-slope(vec2(1.,0.),eye),-slope(vec2(0.,1.),eye),stepSize));
        float shadow=0.;
        vec2 dir=vec2(.96,.28);
        for(int i=0;i<AO_COUNT;i++){
          float radius=max(stepSize*1.55,.043+.276*float(i)/float(AO_COUNT));
          vec2 delta=dir*radius;
          vec3 v=vec3(delta,gap(delta/stepSize,eye));
          float falloff=1.-smoothstep(.11,.89,length(v));
          shadow+=max(0.,dot(normal,normalize(v))-.12)*falloff;
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        return min(.54,shadow*(1.49/float(AO_COUNT)));
      }
      ${weatherLight}
      ${atmosphere}
      ${waterMirror}
      ${lightScatter}
      void main(){
        float d=texture2D(depth,st).r;
        float eye=distanceAt(d);
        float scale=perspective?unit*eye:unit;
        vec4 base=texture2D(page,st);
        vec3 rgb=base.rgb;
        vec3 world=positionAt(st,d);
        vec3 shade=vec3(1.);
        if(d<1.)shade-=contact(eye,scale)*vec3(1.04,1.,.88);
        rgb*=shade;
        if(outdoors&&perspective&&d<1.&&base.a<.999){
          float surfaceMask=clamp(2.*(1.-base.a),0.,1.);
          rgb=mix(rgb,mirrorAt(rgb,world,normalize(world-origin),scale,base.a),surfaceMask);
        }
        // Local and remote players share the world's depth buffer. Only
        // selected occluders have a second pass, never the player. Composite
        // over all visible materials, including the angler and held tools.
        if(covered&&texture2D(frontDepth,st).r<d){
          vec3 surface=texture2D(foreground,st).rgb;
          // Thin the foliage over the avatar more than on the periphery.
          float guard=1.-smoothstep(.38,1.1,length(world.xz-groundFocus.xz));
          rgb=mix(rgb,surface,.52-.39*guard);
        }
        if(outdoors&&d<1.)rgb=landscapeLight(rgb,world,eye);
        if(perspective&&outdoors){
          vec3 ray=world-origin;
          if(d>=1.)rgb=daylight(normalize(ray));
          else if(first)rgb=mix(rgb,horizonTint(),smoothstep(33.,89.,length(ray)));
          else if(eye-focus>32.)rgb=mix(rgb,daylight(normalize(ray)),smoothstep(32.,86.,eye-focus));
        }
        if(weather.x+weather.y+weather.z>0.)rgb=weatherAt(rgb,world,d>=1.,scale);
        if(airFx.y+airFx.z>0.)rgb=mistAt(rgb,world,d>=1.);
        // The procedural sky sits behind transparent flakes and streaks.
        if(first&&d>=1.&&weather.x+weather.y>0.)rgb=base.rgb+rgb*(1.-base.a);
        #ifdef HALATION
        if(d<1.)rgb+=glow();
        #endif
        vec2 border=st-.5;
        rgb*=1.057-.49*dot(border,border);
        // Roll off sunlit highlights gradually, keeping dark details coloured.
        rgb=max(rgb,vec3(0.));
        float peak=max(max(rgb.r,rgb.g),rgb.b);
        if(peak>.61)rgb*=(1.-.1521/(peak-.22))/peak;
        rgb+=vec3(.004,.004,.006);
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  })
  const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),paint)
  quad.frustumCulled=false
  screen.add(quad)
  const noSubject={visible:false}
  const field=new T.Frustum(),projection=new T.Matrix4()
  function render(scene,camera,angle,yaw,pivot,player,eye=player?.visible===false,output=null){
    const {width:w,height:h}=output??renderer.domElement
    const perspective=!!camera.isPerspectiveCamera,first=perspective&&eye
    if(mobileProfile&&first)cover.setSize(1,1)
    target.setSize(w,h)
    uniforms.pixel.value.set(1/w,1/h)
    uniforms.clip.value.set(camera.near,camera.far)
    uniforms.unit.value=2/(w*camera.projectionMatrix.elements[0])
    uniforms.pitch.value=angle
    uniforms.perspective.value=perspective
    uniforms.first.value=first
    const {weather,airFx,mapOrigin,arc,air}=scene.userData
    uniforms.pavement.value=scene.userData.pavement??null
    uniforms.hasPavement.value=!!scene.userData.pavement
    if(arc)uniforms.arc.value.copy(arc)
    else uniforms.arc.value.set(-.81,.91,.61).normalize()
    if(air)uniforms.air.value.copy(air)
    else uniforms.air.value.set(0,0)
    uniforms.worldToClip.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(airFx)uniforms.airFx.value.copy(airFx)
    else uniforms.airFx.value.set(0,0,0)
    if(mapOrigin)uniforms.mapOrigin.value.copy(mapOrigin)
    else uniforms.mapOrigin.value.set(0,0)
    if(weather)uniforms.weather.value.copy(weather)
    else uniforms.weather.value.set(0,0,0,0)
    uniforms.groundFocus.value.copy(player?.position??pivot)
    uniforms.origin.value.copy(camera.position)
    uniforms.focus.value=camera.position.distanceTo(pivot)
    uniforms.forest.value=!!scene.userData.forest
    uniforms.outdoors.value=scene.userData.outdoors
    uniforms.elevation.value=scene.userData.elevation??0
    uniforms.poolHeight.value=scene.userData.poolHeight??0
    uniforms.inverseWorld.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    const pxPerTile=1/(uniforms.unit.value*(perspective&&!first?uniforms.focus.value:1))
    if(scene.userData.chooseDetail?.(pivot,pxPerTile,perspective))renderer.shadowMap.needsUpdate=true
    scene.userData.galleryDetail?.(camera,h)
    uniforms.covered.value=scene.userData.updateCover(angle,yaw,perspective?camera.position:null,first?noSubject:player)
    // The shadow cache (shadow-cache.mjs) keeps the scenery's shadow while
    // people walk, so the scenery's own shadow is always drawn whole.
    if(scene.userData.shadowBudget?.(camera,renderer.shadowMap.needsUpdate,false))renderer.shadowMap.needsUpdate=true
    const neighbours=scene.userData.adjacent??[]
    for(const b of neighbours){
      const data=b.scene.userData
      const other=b.camera??=camera.clone(false)
      other.copy(camera,false)
      other.position.sub(b.offset)
      other.updateMatrixWorld()
      field.setFromProjectionMatrix(projection.multiplyMatrices(other.projectionMatrix,other.matrixWorldInverse))
      b.inFrame=field.intersectsBox(b.extent)
      if(!b.inFrame)continue
      if(b.distant){
        data.shadowBudget?.(other,false,false)
        continue
      }
      const near=b.focus??=new T.Vector3()
      near.copy(pivot).sub(b.offset)
      const proxy=b.subject??=new T.Object3D()
      proxy.position.copy(player.position).sub(b.offset)
      proxy.visible=!first&&player.visible
      if(data.treeClearance)data.treeClearance.value=first?.8:0
      if(data.chooseDetail?.(near,pxPerTile,perspective))b.shadowDirty=true
      if(data.updateCover(angle,yaw,perspective?other.position:null,proxy))uniforms.covered.value=true
      if(data.shadowBudget?.(other,b.shadowDirty,false))b.shadowDirty=true
    }
    // Keep every map in its original local space (including lights, shadow
    // projections and occlusion queries) but share one depth buffer and AO.
    function layer(buffer){
      renderer.setRenderTarget(buffer)
      renderer.render(scene,camera)
      if(!neighbours.length)return
      const clear=renderer.autoClear
      renderer.autoClear=false
      try{
        for(const b of neighbours){
          if(!b.inFrame||(b.distant&&!camera.layers.isEnabled(0)))continue
          b.camera.layers.mask=camera.layers.mask
          if(b.shadowDirty)renderer.shadowMap.needsUpdate=true
          // A solid scene background forces a colour AND depth clear in
          // Three.js even when autoClear is false (notably the village).
          const bg=b.scene.background
          b.scene.background=null
          try{renderer.render(b.scene,b.camera)}
          finally{b.scene.background=bg}
          b.shadowDirty=false
        }
      }finally{renderer.autoClear=clear}
    }
    if(first&&weather&&(weather.x||weather.y)){
      // Keep premultiplied precipitation over empty depth for the sky pass.
      const bg=scene.background,alpha=renderer.getClearAlpha()
      renderer.getClearColor(clear)
      scene.background=null
      renderer.setClearColor(0,0)
      try{layer(target)}
      finally{
        renderer.setClearColor(clear,alpha)
        scene.background=bg
      }
    }else layer(target)
    if(uniforms.covered.value){
      cover.setSize(w,h)
      const mask=camera.layers.mask
      camera.layers.set(1)
      try{layer(cover)}
      finally{camera.layers.mask=mask}
    }
    // Shadow map creation is lazy. Only bind a comparison-enabled depth
    // texture after the colour pass has populated this scene's map.
    const shadow=scene.userData.sunShadow
    const fieldDepth=shadow?.map?.depthTexture
    uniforms.hasShadow.value=fieldDepth?.compareFunction!=null
    uniforms.shadowField.value=uniforms.hasShadow.value?fieldDepth:null
    if(uniforms.hasShadow.value)uniforms.toSun.value.copy(shadow.matrix)
    renderer.setRenderTarget(output)
    renderer.render(screen,lens)
  }
  render.dispose=()=>{
    for(const buffer of [target,cover])buffer.dispose()
    quad.geometry.dispose()
    paint.dispose()
  }
  return render
}
