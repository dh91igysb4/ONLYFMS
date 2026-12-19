import * as T from 'three'

// The sun's shadow map covers the whole map and its camera never moves, so
// the scenery's depth only changes when the scenery itself does. Draw it once,
// keep a depth copy, and while people move copy it back and draw only the
// moving casters on top. A frame that changes the scenery (map entry, detail
// level, borders, edit mode...) still sets shadowMap.needsUpdate and redraws
// everything.
//
// scene.userData.fixedShadow: the scene's own children that belong to the
// cached scenery. Children added later (the player, friends, tackle, catches,
// effects) are drawn every refresh. A scene without the set is drawn as before.
// renderer.shadowMap.movers = scene: redraw only the movers of that scene in
// its next render (ignored when a full redraw is due anyway).
export function shadowCache(renderer){
  const map=renderer.shadowMap,draw=map.render
  const caches=new Map(),root=new T.Object3D()
  const idle=()=>{}
  const drop=c=>{c.depthTexture.dispose();c.dispose()}
  function cacheOf(light){
    const {map:shadow}=light.shadow
    let c=caches.get(light)
    if(c&&(c.width!==shadow.width||c.height!==shadow.height)){
      drop(c)
      c=null
    }
    if(!c){
      c=new T.WebGLRenderTarget(shadow.width,shadow.height,{depthBuffer:true,
        depthTexture:new T.DepthTexture(shadow.width,shadow.height,T.UnsignedIntType)})
      renderer.initRenderTarget(c)
      if(!caches.has(light)){
        // Scenes dispose their lights' shadows when they are dropped.
        const shadow=light.shadow,release=shadow.dispose
        shadow.dispose=function(){
          const c=caches.get(light)
          if(c)drop(c)
          caches.delete(light)
          shadow.dispose=release
          return release.call(this)
        }
      }
      caches.set(light,c)
    }
    return c
  }
  // Only plain 2D sun maps can be copied. Anything else is drawn as before.
  const plain=lights=>lights.every(l=>l.isDirectionalLight&&!l.shadow.map?.isWebGLCubeRenderTarget)
  function movers(scene,fixed){
    const out=[]
    for(const c of scene.children)if(!fixed.has(c))out.push(c)
    return out
  }
  function drawMovers(lights,scene,camera,list){
    if(!list.length)return
    root.children=list
    const clear=renderer.clear
    renderer.clear=idle
    map.needsUpdate=true
    try{draw.call(map,lights,root,camera)}
    finally{
      renderer.clear=clear
      root.children=[]
    }
  }
  map.render=function(lights,scene,camera){
    const fixed=scene.userData.fixedShadow
    const only=map.movers===scene
    if(only)map.movers=null
    if(!map.enabled||!lights.length||!fixed||!plain(lights)||map.autoUpdate)return draw.call(map,lights,scene,camera)
    if(!map.needsUpdate&&!only)return
    const kept=scene.userData.fixedShown
    let full=map.needsUpdate||!kept||lights.some(l=>{
      const c=caches.get(l),m=l.shadow.map
      return !m||!c||c.width!==m.width||c.height!==m.height
    })
    if(!full)for(const [c,shown] of kept)if(c.parent!==scene||c.visible!==shown){full=true;break}
    const list=movers(scene,fixed)
    if(full){
      const shown=new Map()
      for(const c of list){
        shown.set(c,c.visible)
        c.visible=false
      }
      map.needsUpdate=true
      try{draw.call(map,lights,scene,camera)}
      finally{for(const [c,v] of shown)c.visible=v}
      scene.userData.fixedShown=new Map([...fixed].map(c=>[c,c.visible]))
      for(const l of lights)renderer.copyTextureToTexture(l.shadow.map.depthTexture,cacheOf(l).depthTexture)
    }else for(const l of lights)renderer.copyTextureToTexture(caches.get(l).depthTexture,l.shadow.map.depthTexture)
    drawMovers(lights,scene,camera,list)
  }
  return {dispose(){
    map.render=draw
    caches.forEach(drop)
    caches.clear()
  }}
}
