import type {Body,Guard} from './anatomy.ts'
import {R,rotateYaw,add,dot,ease,len,limit,mix,sides,sub,unit,v,type Vec} from './constants.ts'

export interface Glove {
  fingers:Vec
  palm:Vec
  grip:number
}
export const cross=(a:Vec,b:Vec)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x)
const reject=(a:Vec,b:Vec)=>add(a,b,-dot(a,b))

// The ball centre lies on the perpendicular bisector of the two glove
// centres. Turning that chord brings the ball down without moving a palm
// through the ground. Account for the thickness of the latex and padding.
export function pocket(body:Body){
  const [a,b]=body.arms.map(arm=>arm.end)
  const span=sub(b,a),front=unit(reject(rotateYaw(v(0,0,1),body.yaw??0),unit(span)))
  const depth=Math.sqrt(Math.max(.04**2,(R+.025)**2-dot(span,span)/4))
  const p=add(mix(a,b,.5),front,depth)
  p.y=Math.max(R,p.y)
  return p
}

// Rotate the whole hand back into the wrist's cone. Clipping each axis
// independently would shear the palm, especially on the upper hand.
function wrist(ray:Vec,along:Vec,normal:Vec,grip:number):Glove{
  let fingers=unit(along),palm=unit(reject(normal,fingers))
  const excess=Math.acos(limit(dot(ray,fingers),-1,1))-Math.PI*.305
  if(excess>0){
    const axis=unit(cross(fingers,ray)),c=Math.cos(excess),s=Math.sin(excess)
    const turn=(p:Vec)=>add(add(add(v(),p,c),cross(axis,p),s),axis,dot(axis,p)*(1-c))
    fingers=turn(fingers)
    palm=turn(palm)
  }
  return {palm,fingers,grip}
}

export function gloves(body:Body,g:Guard,carry:number,open:number,ground:number,sweep=0):Glove[]{
  const up=unit(sub(body.chest,body.hip)),front=v(0,0,1)
  const low=g.move===1||g.action==='tackle'
  const close=ease(0,.48,carry)
  const ball=close?pocket(body):null
  return sides.map((k,i)=>{
    const arm=body.arms[i],ray=unit(sub(arm.end,arm.mid))
    const inside=add(v(),body.across,-k)
    const bottom=g.side===k
    const lead=g.move===3?!bottom:bottom
    const parry=g.action==='long'&&g.side
    // Palms start down and in. Unfold the wrists as the elbows extend.
    const rest=unit(add(add(v(0,-.31,.87),ray,.34),inside,.1))
    const relaxed=add(v(0,-.83,.16),inside,.62)
    const bank=g.side?Math.abs(body.across.y):0
    const spread=parry?.08:.19
    let axis=add(up,inside,-spread)
    if(low&&!g.side)axis=v(.46*k,-.18,.98)
    if(g.action==='tackle')axis=v(g.side*.47,.03,1)
    let normal=add(front,inside,.42)
    if(low&&bank){
      // The lower hand stops the shot from behind. The top hand caps it.
      normal=mix(normal,bottom?v(0,.13,1):v(0,-.92,.52),bank)
    }
    if(parry){
      normal=lead?v(g.side*.30,g.move===3?.46:.15,1):add(front,inside,.78)
      if(lead)axis=add(axis,front,g.move===3?-.36:-.25)
      else axis=add(axis,front,.46)
    }
    if(g.action==='tackle'||low&&!g.side)normal=add(v(0,.2,.42),inside,1)
    if(g.parry?.hand===i)normal=add(normal,g.parry.direction,.48*sweep)
    const cushion=ground*(1-close)
    normal=mix(normal,add(v(0,-.82,.46),inside,.28),cushion*(bottom?.74:.27))
    const wrap=ball?unit(sub(ball,arm.end)):inside
    const behind=ease(.04,.13,body.arms[1-i].end.z-arm.end.z)
    const cradle=unit(add(add(up,front,.91-.76*behind),inside,.06))
    const aim=mix(mix(rest,axis,open),cradle,close)
    // Avoid digging the fingers under the pitch as the side of the hand lands.
    aim.y=Math.max(aim.y,(.066-arm.end.y)/.155*len(aim))
    const palm=mix(mix(relaxed,normal,open),wrap,close)
    return wrist(ray,aim,palm,.16*(1-open)*(1-close)+.73*close)
  })
}
