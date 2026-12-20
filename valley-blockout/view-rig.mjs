// Shared by the walk-through and the game. Angles are in radians, positive pitch looks down.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const radians=Math.PI/180
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const overhead=Math.PI/2
const constrainTilt=a=>clamp(a,22*radians,overhead)
const constrainLook=a=>clamp(a,-80*radians,84*radians)
const defaultLook=12*radians

export function follow(current,goal,dt){
  return current+(goal-current)*(-Math.expm1(-8.7*dt))
}
export function orbitRig(){
  let yaw=0,target=0,tilt=null,returnTilt=null
  let first=false,look=defaultLook
  return {
    get yaw(){return yaw},
    get firstPerson(){return first},
    setFirstPerson(value){first=value},
    arrive(angle){yaw=target=wrap(angle);look=defaultLook},
    get heading(){return (Math.round(yaw/radians)+360)%360},
    pitch:base=>first?look:tilt??base,
    toggleTop(){
      if(first)return
      if(tilt===overhead){tilt=returnTilt;returnTilt=null}
      else {returnTilt=tilt;tilt=overhead}
    },
    reset(params,eye=params?.get('view')==='first'){
      const angle=Number(params?.get('yaw')),elevation=Number(params?.get('tilt'))
      yaw=target=Number.isFinite(angle)?wrap(angle*radians):0
      tilt=params?.has('tilt')&&Number.isFinite(elevation)?constrainTilt(elevation*radians):null
      returnTilt=null
      first=eye
      const down=Number(params?.get('look'))
      look=params?.has('look')&&Number.isFinite(down)?constrainLook(down*radians):defaultLook
    },
    save(params){
      // A bookmark should reopen the intended angle, not an easing frame.
      const angle=(Math.round(target/radians)%360+360)%360
      if(angle||first)params.set('yaw',angle)
      if(tilt!==null)params.set('tilt',Math.round(tilt/radians))
      if(first){
        params.set('view','first')
        if(look!==defaultLook)params.set('look',Math.round(look/radians))
      }
    },
    mouse(dx,dy,sensitivity=.0026){
      // Relative mouse travel is independent of frame time, CSS size and device pixel ratio.
      // sensitivity: radians per count (the game passes the shared aim setting).
      yaw=target=wrap(yaw-dx*sensitivity)
      look=constrainLook(look+dy*sensitivity)
    },
    drag(dx,dy,width,height,base){
      // Direct manipulation tracks the pointer without a second easing pass.
      if(first){
        const sensitivity=2.55/Math.max(290,Math.min(width,height))
        yaw=target=wrap(yaw-dx*sensitivity)
        look=constrainLook(look+dy*sensitivity)
        return
      }
      yaw=target=wrap(yaw-dx*2*Math.PI/Math.max(590,width))
      if(dy){
        tilt=constrainTilt((tilt??base)+dy*1.74/Math.max(330,height))
        if(tilt!==overhead)returnTilt=null
      }
    },
    turn(step,reduced){
      target+=(first?-step:step)*Math.PI/4
      if(reduced)yaw=target=wrap(target)
    },
    advance(dt){
      if(yaw===target)return false
      yaw=follow(yaw,target,dt*1.94)
      if(Math.abs(target-yaw)<.0008)yaw=target=wrap(target)
      return yaw!==target
    }
  }
}
