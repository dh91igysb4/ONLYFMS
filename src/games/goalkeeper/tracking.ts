import {limit,type Vec} from './constants.ts'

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
