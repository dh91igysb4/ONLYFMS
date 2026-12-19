// Canvas contacts are independent of the thumbstick's pointer capture.
// Commit a walking tap only on release, after ruling out orbit and pinch.
export function cameraGestures(canvas,{rotate,pan,scale,tap,finish}){
  const pointers=new Map()
  function pair(){
    const [a,b]=pointers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
  }
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointerdown=e=>{
    if(canvas.ownerDocument?.pointerLockElement===canvas)return
    if(pointers.size>=2||e.button<0||e.button>2)return
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey,moved:false})
    if(pointers.size===2)for(const p of pointers.values())p.moved=true
  }
  canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId)
    if(!p)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(!p.moved&&Math.hypot(dx,dy)<(e.pointerType==='touch'?8:4))return
    const prev=pointers.size===2?pair():null
    p.moved=true;p.x=e.clientX;p.y=e.clientY
    if(prev){
      const next=pair()
      if(prev.d>12&&next.d>12)scale(next.d/prev.d)
      pan(next.x-prev.x,next.y-prev.y,true)
    }else if(p.pan)pan(dx,dy)
    else rotate(dx,dy)
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    const p=pointers.get(e.pointerId)
    pointers.delete(e.pointerId)
    if(p?.moved&&!pointers.size)finish()
    if(e.type==='pointerup'&&p&&!p.pan&&!p.moved&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<8)tap(e)
  }
  return ()=>{
    for(const id of pointers.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
    pointers.clear()
  }
}
