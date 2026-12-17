import {wrapAngle,add,ease,limit,sub,v,type Vec} from './constants.ts'

// Keep the horizon stable as the ball crosses the keeper or rebounds behind them.
export class Tracking {
  yaw=0
  pitch=0
  private round=-1
  private eyes=false
  follow(eye:Vec,ball:Vec,eyes:boolean,round:number,dt:number){
    const reset=this.round!==round||this.eyes!==eyes
    this.round=round
    this.eyes=eyes
    const dx=ball.x-eye.x, dz=ball.z-eye.z
    if(!reset&&dz<(eyes?.75:3.5))return
    const depth=Math.max(eyes?2.4:6,dz)
    const yaw=limit(Math.atan2(dx,depth)*(eyes?.78:.42),eyes?-.72:-.31,eyes?.72:.31)
    const pitch=eyes?limit((ball.y-eye.y)/Math.hypot(depth,dx)*.61-.045,-.4,.33)
      :limit(-.35+(ball.y-.85)*.042,-.39,-.20)
    const k=reset?1:1-Math.exp(-9.5*dt)
    this.yaw+=(yaw-this.yaw)*k
    this.pitch+=(pitch-this.pitch)*k
  }
}

// A temporary look-at override. The player's mouse orientation is never overwritten.
export class BallFocus {
  private last?:{yaw:number;pitch:number;eyes:boolean;round:number;time:number}
  reset(){this.last=undefined}
  aim(eye:Vec,manual:Vec,ball:Vec,eyes:boolean,round:number,time:number,focusDt?:number){
    const last=this.last
    if(last&&(last.round!==round||last.eyes!==eyes||time<last.time))this.reset()
    const prev=this.last
    if(focusDt===undefined&&!prev)return manual
    const dir=sub(manual,eye)
    const manualYaw=Math.atan2(dir.x,dir.z)
    const manualPitch=Math.atan2(dir.y,Math.hypot(dir.x,dir.z))
    let yaw=prev?.yaw??manualYaw,pitch=prev?.pitch??manualPitch
    if(focusDt!==undefined){
      const target=sub(ball,eye)
      // Stop panning as the ball passes the keeper to avoid whipping the camera around.
      if(target.z>(eyes?.6:3.5)){
        const k=1-Math.exp(-16*focusDt)
        yaw+=wrapAngle(Math.atan2(target.x,target.z)-yaw)*k
        pitch+=(limit(Math.atan2(target.y,Math.hypot(target.x,target.z)),-.75,.62)-pitch)*k
      }
      this.last={yaw,pitch,eyes,round,time}
    }else if(prev){
      // The release has no input delta. Measure it on the interpolated match clock.
      const k=ease(0,.2,time-prev.time)
      if(k>=1){this.reset();return manual}
      yaw+=wrapAngle(manualYaw-yaw)*k
      pitch+=(manualPitch-pitch)*k
    }
    return add(eye,v(Math.sin(yaw),Math.tan(pitch),Math.cos(yaw)))
  }
}
