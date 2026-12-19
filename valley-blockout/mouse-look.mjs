// Only the owning canvas can consume relative motion or release the cursor.
// A late lock grant must not capture the cursor after a menu opened.
export function mouseLook(canvas,{move,button,change}){
  const doc=canvas.ownerDocument, win=doc.defaultView
  let wanted=false,locked=false,waiting=false,disposed=false
  const owns=()=>doc.pointerLockElement===canvas
  function sync(){
    const active=owns()
    if(active&&(!wanted||disposed)){
      waiting=false
      doc.exitPointerLock?.()
      return
    }
    if(active===locked)return
    waiting=false
    locked=active
    if(!locked)wanted=false
    change(locked,false)
  }
  function failed(){
    if(!waiting)return
    waiting=false
    if(wanted&&!disposed)change(false,true)
    wanted=false
  }
  function request(){
    if(disposed||owns()||waiting)return
    if(!canvas.requestPointerLock){change(false,true);return}
    wanted=waiting=true
    try{
      // Older implementations report failure only through pointerlockerror.
      canvas.requestPointerLock()?.then(sync,failed)
    }catch{failed()}
  }
  function release(){
    wanted=false
    if(owns())doc.exitPointerLock?.()
    if(locked){locked=false;change(false,false)}
  }
  function motion(e){
    if(locked&&owns())move(e.movementX,e.movementY)
  }
  function trigger(e){
    if(locked&&owns()&&button&&e.button===0){
      e.preventDefault()
      button(e.type==='mousedown')
    }
  }
  function hide(){if(doc.hidden)release()}
  const listeners=[
    [doc,'pointerlockchange',sync],[doc,'pointerlockerror',failed],
    [doc,'mousemove',motion],[doc,'mousedown',trigger],[doc,'mouseup',trigger],
    [win,'blur',release],[doc,'visibilitychange',hide],
  ]
  for(const [target,event,fn] of listeners)target.addEventListener(event,fn)
  return {request,release,dispose(){
    disposed=true
    release()
    for(const [target,event,fn] of listeners)target.removeEventListener(event,fn)
  }}
}
