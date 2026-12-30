import {graphicsQuality} from '../src/games/fishing/graphics.ts'

// Optional on-device display: shore.html?stats=1#walk. No telemetry leaves
// the tab. Count distinct attribute/index buffers including retained LODs.
export function meshBytes(scene){
  const buffers=new Set()
  function count(g){
    for(const a of Object.values(g.attributes))buffers.add(a.array.buffer)
    if(g.index)buffers.add(g.index.array.buffer)
  }
  scene.traverse(m=>{
    if(m.geometry)count(m.geometry)
    if(m.instanceMatrix)buffers.add(m.instanceMatrix.array.buffer)
    if(m.instanceColor)buffers.add(m.instanceColor.array.buffer)
    const stand=m.userData.stand
    if(stand)for(const a of [stand.original,stand.order,stand.hidden])buffers.add(a.buffer)
    if(stand?.colors)buffers.add(stand.colors.buffer)
  })
  scene.userData.detailResources?.forEach(({far},near)=>{
    count(near)
    if(far)count(far)
  })
  let size=0
  for(const buf of buffers)size+=buf.byteLength
  return size
}
export function frameMeter(renderer){
  if(!new URLSearchParams(location.search).has('stats'))return null
  renderer.info.autoReset=false
  const label=document.createElement('output')
  label.style.cssText='position:absolute;top:64px;left:12px;pointer-events:none;padding:7px 10px;border-radius:10px;color:#fffbdb;background:#0e342ddd;white-space:pre;font:600 11px/1.55 monospace'
  renderer.domElement.parentNode.append(label)
  const intervals=[]
  let start=null,last=0,triangles=0,calls=0,subject
  const reset=()=>{start=null}
  document.addEventListener('visibilitychange',reset)
  measure.dispose=()=>{
    document.removeEventListener('visibilitychange',reset)
    label.remove()
  }
  return measure
  function measure(now,scene,residents){
    if(start===null||subject!==scene||now-last>1500){
      subject=scene;start=last=now;intervals.length=0;triangles=calls=0
      label.textContent='측정 중…'
      return
    }
    intervals.push(now-last);last=now
    triangles+=renderer.info.render.triangles
    calls+=renderer.info.render.calls
    if(now-start<900)return
    const frames=intervals.length
    const p95=intervals.sort((a,b)=>a-b)[Math.ceil(frames*.95)-1]
    const fps=(frames*1000/(now-start)).toFixed(1)
    // Include offscreen and temporarily retained neighbours as well as
    // the current area. Only traverse these resources when the HUD refreshes.
    const meshes=(residents?.()??[scene]).reduce((sum,part)=>sum+meshBytes(part),0)
    const size=(meshes/1048576).toFixed(1)
    label.textContent=fps+' FPS · p95 '+p95.toFixed(1)+' ms\n'+
      Math.round(triangles/frames/1000)+'k △ · '+Math.round(calls/frames)+' draws\n'+
      (mobileProfile?'낮음':'높음')+' · 메시 '+size+' MiB'
    intervals.length=0;start=now;triangles=calls=0
  }
}

// The query switch also lets a desktop capture exercise the phone pipeline
// at the same resolution and camera pose. Touch-capable laptops with a mouse
// as primary input keep the desktop settings.
export function useMobileBudget(search,coarse){
  return graphicsQuality(search,coarse)==='low'
}
export let mobileProfile=useMobileBudget(globalThis.location?.search,
  globalThis.matchMedia?.('(pointer: coarse)').matches??false)

// All scene builders and passes read this live binding synchronously. Scope
// it to one draw so adjacent worlds, previews and other renderers stay independent.
export function withRenderBudget(low,draw){
  const previous=mobileProfile
  mobileProfile=low
  try{return draw()}finally{mobileProfile=previous}
}

export function renderDensity(width,height,dpr,phone=mobileProfile){
  // Keep 2x sampling for a 390 × 555 viewport. Bound simultaneous HDR,
  // depth, foreground and MSAA allocations on larger phones and tablets.
  const maxPixels=phone?1105920:2304000
  return Math.min(dpr,2,Math.sqrt(maxPixels/Math.max(1,width*height)))
}
