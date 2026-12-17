import {GRAVITY,rotateYaw,wrapAngle,COUNT,HEIGHT,PIPE,R,WIDTH,add,dot,ease,len,limit,mix,sub,unit,v,type Vec} from './constants.ts'
import {cross,pocket} from './handling.ts'
import {distance,forwardStep,duration,guardPose,rest,type Body,type Guard,type Kick} from './anatomy.ts'

export type Range='mix'|'near'|'mid'|'far'
export type Outcome='goal'|'catch'|'parry'|'miss'
export type Ball={p:Vec; u:Vec; spin:number; lift:number; rotation?:Readonly<Vec>}
export type Play=Kick & {kind:'drive'|'bend'|'lob'|'skip'; target:Vec; seconds:number}
// Codes 5 and 6 used to request different ranges. Both now resolve to the same dive.
export const saves={dive:5,tackle:7} as const
export type Pad={x:number;z:number;move:number;side:number;brace:boolean;sprint?:boolean;yaw?:number}
// Run length, two axes, action, side, pace, absolute heading in milliradians.
export const runSize=7
export const idle:Pad={x:0,z:0,move:0,side:0,brace:false}
type Surface='palm'|'back'|'fingers'|'torso'|'head'|'arm'|'leg'
type Contact={point:Vec;hand:boolean;surface:Surface;glove?:number}
export interface Match {
  seed:number;range:Range;tick:number;round:number;time:number;done:boolean
  keeper:Guard;ball:Ball;play:Play;results:Outcome[]
  partner:Vec;first?:Play;previousAim?:Vec;turnAt?:number
  impact?:Readonly<{tick:number;phase:number;p:Readonly<Vec>;surface:Surface}>
  finish:number;event:string;stamp:number;contact:number;retry:boolean;speed:number
}
export function random(seed:number){
  let n=seed|0
  return ()=>{n=(Math.imul(1664525,n)+1013904223)|0;return (n>>>0)/4294967296}
}
function supportingRun(k:Play){return v(k.origin.x>0?-3.25:3.25,R,7)}
function kickoff(k:Play){
  // Variation before the approach leaves the final touch and strike on the same clock.
  return -124-Math.floor(k.seconds*14)-Math.floor(Math.abs(k.origin.x)*2.2)
}
function plan(seed:number,index:number,range:Range):Play{
  const r=random(seed^Math.imul(index+37,0x9e3779b9))
  r();r()
  const distance=range==='mix'?(index<6?'far':index<13?'mid':r()<.7?'near':'mid'):range
  const near=distance==='near'
  const z=near?6+3*r():distance==='mid'?11+5*r():17+6*r()
  const origin=v((2*r()-1)*Math.min(8,z*.49),R,z)
  const sign=r()<.5?-1:1
  const tx=sign*(.08+3.25*r())
  const n=r(), kind=n<.27?'skip':n<.53&&!near?'bend':n>.9?'lob':'drive'
  const target=v(tx,kind==='skip'?R:kind==='lob'?1.72:.44+1.62*r(),0)
  const seconds=kind==='lob'?1.32+z*.009:len(sub(origin,target))/(near?13+2.6*r():19+6*r())
  const foot=kind==='bend'?(origin.x<0?1:-1):r()<.5?-1:1
  const kick={origin,target,kind,seconds,foot,aim:sub(target,origin)} as Play
  kick.aim=launch(kick).u
  return kick
}
const ballAt=(p:Vec):Ball=>({p:{...p},u:v(),spin:0,lift:0})
export function create(seed:number,range:Range='mix'):Match{
  const play=plan(seed,0,range)
  return {seed,range,tick:0,round:0,time:kickoff(play),done:false,keeper:rest(),play,partner:supportingRun(play),ball:ballAt(play.origin),
    finish:-1,event:'',stamp:-1,contact:-1,retry:false,speed:0,results:[]}
}
export function copy(s:Match):Match{
  return {...s,keeper:{...s.keeper},ball:{...s.ball,p:{...s.ball.p},u:{...s.ball.u}},results:[...s.results]}
}
export const score=(s:Match)=>s.results.reduce((a,b)=>a+(b==='catch'?50:b==='goal'?0:40),0)

// One shared trajectory integrator for both the launch solution and live play.
const dt=1/240
export function fly(b:Ball,h=dt,ground=true){
  const {u,p}=b, speed=len(u),drag=.012*speed
  const ax=-drag*u.x-b.spin*u.z, az=-drag*u.z+b.spin*u.x
  // Magnus acceleration is perpendicular to flight, including on the descent.
  const lift=b.lift/Math.max(.001,Math.hypot(u.x,u.z))
  const ay=-GRAVITY-drag*u.y+lift*(u.x*u.x+u.z*u.z)
  const dx=(ax-lift*u.y*u.x)*h,dy=ay*h,dz=(az-lift*u.y*u.z)*h
  p.x+=(u.x+dx/2)*h;p.y+=(u.y+dy/2)*h;p.z+=(u.z+dz/2)*h
  u.x+=dx;u.y+=dy;u.z+=dz
  b.spin*=1-.32*h
  b.lift*=1-.19*h
  if(!ground||p.y>=R)return false
  p.y=R
  const bounce=u.y<-.65
  if(bounce){
    // Friction impulse cannot exceed mu times the normal impulse.
    const retain=Math.max(0,1+.48*1.48*u.y/(Math.hypot(u.x,u.z)||1))
    u.y*=-.48;u.x*=retain;u.z*=retain
    b.spin*=.4;b.lift=0
  }else{
    u.y=0
    const friction=Math.max(0,1-1.8*h/(len(u)||1))
    u.x*=friction;u.z*=friction
  }
  return bounce
}
// Accumulate angles only for actual match frames. Prediction needs no graphics state.
// Ground roll follows distance / radius. In flight the spin coefficients
// represent angular speed scaled by the ball's aerodynamic response.
function advanceBall(b:Ball){
  const {x,z}=b.p
  const bounce=fly(b)
  const turn=b.p.y<=R&&!bounce
    ?v((b.p.z-z)/R,0,(x-b.p.x)/R)
    :v(b.lift*75*dt,-b.spin*75*dt,0)
  b.rotation=add(b.rotation??v(),turn)
  return bounce
}
export function launch(k:Play){
  const b=ballAt(k.origin), t=k.seconds
  b.spin=k.kind==='bend'?k.foot*.53:0
  b.lift=k.kind==='drive'?-.17:k.kind==='lob'?.135:0
  b.u=add(v(),sub(k.target,k.origin),1/t)
  b.u.y=k.kind==='skip'?1.09:b.u.y+GRAVITY*t/2
  for(let j=0;j<9;j++){
    const test={...b,p:{...b.p},u:{...b.u}}
    for(let i=0;i<Math.floor(t*240);i++)fly(test,dt,k.kind==='skip')
    fly(test,t-Math.floor(t*240)/240,k.kind==='skip')
    const err=sub(k.target,test.p)
    if(k.kind==='skip')err.y=0
    if(len(err)<.002)break
    b.u=add(b.u,err,1/t)
  }
  return b
}

export function localFlight(b:Ball,g:Guard){
  return g.yaw?{...b,p:rotateYaw(b.p,-g.yaw,g),u:rotateYaw(b.u,-g.yaw)}:b
}

// Intercept the live flight at hand depth, including a forward or backward step.
// Never read the planned target. A shot that has not been released cannot steer the keeper.
function intercept(b:Ball,g:Guard){
  const probe={...b,p:{...b.p},u:{...b.u}},future={...g}
  for(let i=0;i<=240;i++){
    future.age=i*dt
    // Clamp on the pitch, then project back to the glove plane. Turning
    // toward a post can otherwise predict a contact behind the goal line.
    const step=rotateYaw(v(distance(future)*g.side,0,forwardStep(future)),g.yaw??0)
    step.x=limit(g.x+step.x,-7,7)-g.x
    step.z=limit(g.z+step.z,.14,7.5)-g.z
    const plane=g.z+rotateYaw(step,-(g.yaw??0)).z+.43
    if(probe.p.z<=plane)return {dx:(probe.p.x-g.x)*g.side,height:probe.p.y,time:future.age}
    fly(probe)
  }
}

const catchStep=1.02, extendedStep=2.86
function savePose(hit:{dx:number;height:number;time:number},canFold:boolean){
  if(hit.height<.55)return 1
  if(hit.height>=1.54)return 3
  return canFold&&hit.dx>0&&hit.dx<1.68&&hit.time<.23?2:4
}

function startSave(s:Match,p:Pad){
  const g=s.keeper
  g.side=p.side;g.age=0;g.vx=g.vz=0
  if(p.move<saves.dive){g.move=p.move;return}
  if(p.move===saves.tackle){
    g.action='tackle';g.move=1
    const yaw=g.side*.49
    g.travel={lateral:2.65*Math.abs(Math.sin(yaw)),depth:2.65*Math.cos(yaw)}
    return
  }
  // Fix direction on input. A centred save never turns into a sideways dive.
  const sideways=p.side?(Math.abs(p.x)||1):0
  const length=Math.hypot(sideways,p.z)||1
  const x=sideways/length,z=p.z/length
  const step=(range:number)=>({lateral:x*range,depth:z?z*range:p.side?.25:.18})
  g.action='short'
  g.travel=step(p.side?catchStep*.64:catchStep)
  g.move=4
  const b=localFlight(s.ball,g)
  if(s.time<0||b.u.z>=0||b.p.z<=g.z)return
  g.travel=step(catchStep)
  let hit=intercept(b,g)
  if(!hit)return
  // Within one step, stay on the feet and bring the chest behind the ball.
  // A full lateral extension would put both gloves past the shot.
  const compact=hit.dx>0&&hit.dx<1.08&&x>.7
  if(compact){
    g.travel={...step(limit(hit.dx-.16,.08,.85)/x),step:true}
  }else if(hit.dx>0){
    const pose=savePose(hit,true)
    const spread=pose===3?.95:pose===2?.87:1.10
    const required=Math.max(.15,hit.dx-spread)
    const extension=pose===3?.36:.34
    const shortReach=distance({...g,move:pose,age:extension})
    if(required>shortReach)g.action='long'
    // Match the push to the live arrival time. The leg speed limit makes
    // range nonlinear, so solve travel with the same curve as the actual dive.
    const age=limit(hit.time-dt,extension-.03,extension+.04)
    let low=0,high=g.action==='long'?extendedStep:catchStep
    for(let i=0;i<10;i++){
      const mid=(low+high)/2
      if(distance({...g,move:pose,age,travel:step(mid)})<required)low=mid
      else high=mid
    }
    g.travel=step(high)
  }
  if(z||g.yaw)hit=intercept(b,g)??hit
  g.move=savePose(hit,!compact&&g.action==='short')
  g.travel={...g.travel,height:limit(hit.height,g.side&&!compact?.20:.12,2.27)}
}
function move(s:Match,p:Pad){
  const g=s.keeper
  // Once planted, the dive keeps its launch heading even if the player looks around.
  if(!g.move)g.yaw=p.yaw??0
  if(!g.move && p.move){
    startSave(s,p)
  }
  g.sprint=!!p.sprint&&!g.move&&!!(p.x||p.z)
  g.brace=p.brace&&!g.move&&!p.sprint
  if(g.move){
    const old=distance(g), oldZ=forwardStep(g)
    g.age+=1/60
    const step=!g.side&&g.move===2&&g.age<.18?.033:0
    const delta=rotateYaw(v(g.side*(distance(g)-old),0,forwardStep(g)-oldZ+step),g.yaw??0)
    g.x+=delta.x
    g.z+=delta.z
    if(g.age>=duration(g)){g.move=g.side=g.age=0;delete g.action;delete g.travel;delete g.parry}
  }else{
    const scale=(p.sprint?7.8:g.brace?2.4:5.5)/Math.max(1,Math.sqrt(p.x*p.x+p.z*p.z))
    // One traction budget for both axes, including changes of direction.
    const wish=rotateYaw(v(p.x,0,p.z),g.yaw??0)
    const dx=wish.x*scale-g.vx,dz=wish.z*scale-g.vz
    const braking=dx*g.vx+dz*g.vz<0
    const fraction=Math.min(1,(braking?10:8.6)/60/(Math.hypot(dx,dz)||1))
    g.vx+=dx*fraction;g.vz+=dz*fraction
    g.x+=g.vx/60;g.z+=g.vz/60
    g.stride+=Math.sqrt(g.vx*g.vx+g.vz*g.vz)/140
  }
  g.x=limit(g.x,-7,7);g.z=limit(g.z,.14,7.5)
}
function nearest(a:Vec,b:Vec,p:Vec){
  const d=sub(b,a)
  return mix(a,b,limit(dot(sub(p,a),d)/(dot(d,d)||1)))
}
// Rounded patch in the actual glove plane, from the wrist to the
// proximal fingers. A ball across the back of the hand is not in its grasp.
const palmContact=R+.046
function palmPoint(body:Body,i:number,p:Vec){
  const center=body.arms[i].end,glove=body.gloves?.[i]
  if(!glove)return center
  const offset=sub(p,center),width=cross(glove.fingers,glove.palm)
  return add(add(center,width,limit(dot(width,offset),-.055,.055)),
    glove.fingers,limit(dot(glove.fingers,offset),-.052,.088))
}
export function collide(body:Body,p:Vec):Contact|undefined{
  const {arms,legs,hip,chest,head}=body
  const a=palmPoint(body,0,p),b=palmPoint(body,1,p)
  const left=len(sub(a,p)),right=len(sub(b,p))
  if(Math.min(left,right)<palmContact){
    // Resolve against an actual palm even on a perfectly centred shot.
    // The midpoint between two palms can be empty space.
    const i=left<=right?0:1
    const point=i===0?a:b
    const face=body.gloves?.[i].palm
    const behind=face&&dot(sub(p,arms[i].end),face)<-.007
    return {point,hand:!behind,surface:behind?'back':'palm',glove:i}
  }
  const core=nearest(hip,chest,p)
  if(len(sub(core,p))<R+.205)return {point:core,hand:false,surface:'torso'}
  if(len(sub(head,p))<R+.14)return {point:head,hand:false,surface:'head'}
  for(const [i,limb] of [...arms,...legs].entries()){
    const surface=i<arms.length?'arm':'leg'
    const upper=nearest(limb.joint,limb.mid,p)
    if(len(sub(upper,p))<R+.092)return {point:upper,hand:false,surface}
    const glove=body.gloves?.[i]
    const end=glove?add(limb.end,glove.fingers,-.069):limb.end
    const lower=nearest(limb.mid,end,p)
    if(len(sub(lower,p))<R+(glove?.048:.092))return {point:lower,hand:false,surface}
  }
}
function fingertip(body:Body,b:Ball):Contact|undefined{
  for(const [i,arm] of body.arms.entries()){
    const axis=body.gloves?.[i].fingers??unit(sub(arm.end,arm.mid))
    const palm=body.gloves?.[i].palm??body.forward
    const width=cross(axis,palm)
    const base=add(add(arm.end,axis,.129),palm,.024)
    const tip=add(base,width,limit(dot(sub(b.p,base),width),-.046,.046))
    if(len(sub(tip,b.p))>=R+.03)continue
    // A graze can only parry. Give the palms priority if the incoming ball is
    // about to meet either one within the current pose's 60 Hz time step.
    const next=add(b.p,b.u,1/60)
    if(body.arms.some((a,i)=>{
      const p=nearest(b.p,next,a.end)
      const fingers=body.gloves?.[i].fingers
      return (!fingers||dot(sub(p,a.end),fingers)<.155)&&len(sub(p,palmPoint(body,i,p)))<palmContact
    }))return
    return {point:tip,hand:false,surface:'fingers',glove:i}
  }
}
function event(s:Match,name:string){s.event=name;s.stamp=s.tick}
function finish(s:Match,outcome:Outcome){
  s.results.push(outcome);s.finish=s.tick
  event(s,outcome)
}
// A firm wrist redirects the incoming shot past the frame. Aim to clear
// the near face of the post/bar by a whole ball, not just its centre line.
function parry(b:Ball,face:Vec,speed:number){
  const {p,u}=b
  const side=Math.sign(p.x)||Math.sign(u.x)||Math.sign(face.x)||1
  const depth=Math.max(.1,p.z-PIPE-R)
  const wide=Math.max(WIDTH+PIPE+R+.35-Math.abs(p.x),depth*.52)
  const rise=Math.max(HEIGHT+PIPE+R+.36-p.y,depth*.34)
  const over=p.y>1.55&&rise<wide*1.6
  const outward=over?Math.max(.18,depth*.34):wide
  const horizontal=Math.hypot(outward,depth)
  const aim=v(side*outward,over?rise:.22*horizontal,-depth)
  // A glancing touch keeps more speed than a hard change of direction.
  const retained=speed*(.71+.15*dot(unit(u),unit(aim)))
  if(over){
    // Allow for gravity on the way to the bar. A weak touch may still fall short.
    const time=len(aim)/retained
    aim.y+=.5*GRAVITY*time*time
  }
  return add(v(),unit(aim),retained)
}
function touch(s:Match,body:Body,phase=1){
  const b=s.ball,g=s.keeper
  if(s.tick-s.contact<9 && s.contact>=0)return
  const hit=collide(body,b.p)??(g.move&&s.time>0?fingertip(body,b):undefined)
  if(!hit)return
  const speed=len(b.u)
  const both=body.arms.every(a=>len(sub(a.end,b.p))<.38)
  const block=g.move===2&&!g.side
  const secure=g.action==='short'?hit.hand
    :g.action==='tackle'?hit.hand&&b.p.y<.55
    :g.action==='long'?false
    :!block && (hit.hand || (g.brace&&hit.surface==='torso'&&b.p.y>.75&&b.p.y<1.32)) &&
      speed<(both?29:g.brace?22:17.5)
  const surface=hit.surface
  function record(){
    // Keep the contact sample between the two render frames. A deflection
    // can already be well clear of the glove by the next 60 Hz tick.
    s.impact={tick:s.tick,phase,p:{...b.p},surface}
  }
  if(secure && g.z<=5.6875){
    if(hit.hand){
      // Resolve penetration of the padded palm along the incoming path.
      const d=sub(b.p,hit.point),ray=unit(b.u),along=dot(d,ray)
      const depth=(R+.025)**2-dot(d,d)
      if(depth>0&&along<0){
        b.p=add(b.p,ray,-Math.min(speed*dt,along+Math.sqrt(along*along+depth)))
        b.p.y=Math.max(R,b.p.y)
      }
    }
    record()
    b.u=v()
    finish(s,'catch')
    return
  }
  // A padded glove presents a flatter striking surface than a bare limb.
  const radial=unit(sub(b.p,hit.point))
  const glove=hit.glove!==undefined
  const front=rotateYaw(v(0,0,1),body.yaw??0)
  const face=hit.glove===undefined?front:body.gloves?.[hit.glove].palm??front
  const n=glove&&dot(radial,front)>0&&dot(b.u,face)<0?unit(mix(radial,face,.38)):radial
  const closing=dot(b.u,n)
  if(closing>=0)return
  record()
  if(hit.glove!==undefined&&g.move&&g.action!=='tackle'&&s.contact<0&&b.u.z<0&&dot(b.u,front)<-4&&b.p.z>PIPE+R){
    b.u=parry(b,face,speed)
    g.parry={hand:hit.glove,age:g.age,direction:rotateYaw(unit(b.u),-(g.yaw??0))}
  }else{
    // Body blocks, late ricochets and loose balls can still offer a second shot.
    const tangent=add(b.u,n,-closing)
    const restitution=glove?.46:.36
    const retain=Math.max(0,1+.52*(1+restitution)*closing/(len(tangent)||1))
    b.u=add(add(v(),tangent,retain),n,-restitution*closing)
  }
  b.spin=0;b.lift=0;s.contact=s.tick
  event(s,'glove')
}
function pipe(b:Ball){
  const p=b.p
  if(Math.abs(p.z)>R+PIPE)return false
  const post=v(p.x<0?-WIDTH:WIDTH,limit(p.y,0,HEIGHT),0)
  const cross=v(limit(p.x,-WIDTH,WIDTH),HEIGHT,0)
  for(const anchor of [post,cross]){
    const d=sub(p,anchor)
    if(len(d)>=PIPE+R)continue
    const normal=unit(d), speed=dot(normal,b.u)
    if(speed<0){
      b.p=add(anchor,normal,PIPE+R)
      b.u=add(b.u,normal,-1.68*speed)
      b.spin=0;b.lift=0
      return true
    }
  }
  return false
}
function reset(s:Match){
  delete s.impact
  if(++s.round===COUNT){s.done=true;return}
  const play=plan(s.seed,s.round,s.range)
  Object.assign(s,{play,partner:supportingRun(play),first:undefined,previousAim:undefined,turnAt:undefined,time:kickoff(play),keeper:rest(),ball:ballAt(play.origin),finish:-1,contact:-1,retry:false,speed:0,event:''})
}
function followUp(s:Match){
  delete s.impact
  const origin={...s.ball.p},target=v(s.keeper.x>0?-2.1:2.1,.54,0)
  const play:Play={origin,target,kind:'drive',foot:1,aim:sub(target,origin),seconds:Math.max(.36,len(sub(origin,target))/16)}
  play.aim=launch(play).u
  s.first=s.play;s.previousAim=undefined;s.turnAt=undefined
  s.play=play;s.ball=ballAt(origin);s.contact=-1;s.time=-21;s.retry=true;s.speed=0
  event(s,'second')
}
export function carry(s:Match){
  return s.finish>=0 && s.results[s.results.length-1]==='catch'?limit((s.tick-s.finish)/16):0
}
// Substep collision, live view and replay must sample the same hands.
function sampleGuard(prev:Guard,next:Guard,a:number){
  const g={...next}
  const fromYaw=prev.yaw??0
  g.yaw=fromYaw+wrapAngle((g.yaw??0)-fromYaw)*a
  g.x=prev.x+(g.x-prev.x)*a
  g.z=prev.z+(g.z-prev.z)*a
  g.stride=prev.stride+(g.stride-prev.stride)*a
  if(g.move){
    const age=prev.move===g.move?prev.age:0
    g.age=age+(next.age-age)*a
    const from=prev.reach,to=g.reach
    if(from||to)g.reach={
      point:from&&to?mix(from.point,to.point,a):(from??to)!.point,
      weight:(from?.weight??0)*(1-a)+(to?.weight??0)*a
    }
  }
  return g
}
export function keeperFrame(prev:Match,s:Match,a:number){
  const g=sampleGuard(prev.keeper,s.keeper,a)
  const impact=s.impact
  let p=mix(prev.ball.p,s.ball.p,a)
  if(impact&&impact.tick===s.tick&&prev.tick!==s.tick){
    const {phase}=impact
    p=a<=phase?mix(prev.ball.p,impact.p,a/phase):mix(impact.p,s.ball.p,(a-phase)/(1-phase))
  }
  return {g,p,hold:carry(prev)*(1-a)+carry(s)*a}
}
// Predict only from the in-flight ball. Use the same drag, spin and bounce as live play.
function trackGloves(s:Match){
  const g=s.keeper,old=g.reach
  if(!g.move||g.action==='tackle'){delete g.reach;return}
  const b=localFlight(s.ball,g)
  const plane=g.z+.43
  const arrival=b.u.z<-.5?(b.p.z-plane)/-b.u.z:Infinity
  if(s.time>0&&s.finish<0&&s.contact<0&&arrival>=-.025&&arrival<.22){
    const probe={...b,p:{...b.p},u:{...b.u}}
    for(let i=0;i<54&&probe.p.z>plane;i++)fly(probe)
    const point=rotateYaw(v(probe.p.x,probe.p.y,plane),g.yaw??0,g)
    const weight=ease(.035,.16,g.age)*(1-ease(.09,.22,arrival))
    g.reach={
      point:old?mix(old.point,point,.48):point,
      weight:Math.min(weight,(old?.weight??0)+.2)
    }
  }else if(old){
    // Release gradually after a parry or miss instead of chasing the rebound.
    if(old.weight<=.12)delete g.reach
    else g.reach={point:old.point,weight:old.weight-.12}
  }
}
export function tick(s:Match,input:Pad=idle){
  if(s.done)return
  s.tick++;s.time++
  const previous=s.time>0&&s.finish<0&&Math.abs(s.ball.p.z-s.keeper.z)<3?{...s.keeper}:null
  // A dive on the strike tick may react to the released ball, never the prior setup.
  if(s.time===0&&s.finish<0)s.ball={...launch(s.play),rotation:s.ball.rotation}
  move(s,s.finish>=0?{...idle,yaw:input.yaw}:input)
  trackGloves(s)
  const body=guardPose(s.keeper,carry(s))
  if(s.finish>=0){
    if(s.tick-s.finish>=80){reset(s);return}
    const last=s.results[s.results.length-1]
    if(last==='catch'){
      // Absorb the shot over the first three ticks. Once gripped, the ball
      // follows both palms without a frame of lag, even in free fall.
      s.ball.p=mix(s.ball.p,pocket(body),limit((s.tick-s.finish+1)/4))
    }else{
      for(let j=0;j<4;j++)advanceBall(s.ball)
      const {p,u}=s.ball
      if(last==='goal'){
        if(p.z< -1.57){p.z=-1.57;u.z=Math.min(1.4,-.125*u.z);u.x*=.22;u.y*=.26}
        p.x=limit(p.x,-3.43,3.43);p.y=Math.min(p.y,2.2)
      }
    }
    return
  }
  if(s.time<0){
    if(s.time===-28 && s.keeper.z>2.45 && !s.retry && s.play.origin.z<10 && s.play.origin.z-s.keeper.z>2){
      const lob:Play={...s.play,kind:'lob',target:v(s.play.target.x*.63,1.63,0),seconds:1.33}
      lob.aim=launch(lob).u
      s.previousAim=s.play.aim;s.turnAt=s.tick
      s.play=lob
    }
    if(s.time===-19 && !s.retry && s.play.kind!=='lob'){
      const {origin,target}=s.play
      const lean=s.keeper.x-origin.x*s.keeper.z/origin.z
      if(Math.abs(lean)>.8 && target.x*lean>0){
        const change={...s.play,target:v(-target.x,target.y,0)}
        change.aim=launch(change).u
        s.previousAim=s.play.aim;s.turnAt=s.tick
        s.play=change
      }
    }
    const k=s.play
    if(!s.retry){
      const d=limit(-s.time/60-.32,0,1.24)
      const dir=unit(v(k.aim.x,0,k.aim.z))
      const roll=4*(d*2%1)*(1-d*2%1)
      const last=s.ball.p
      s.ball.p=add(k.origin,dir,-3.92*d+.29*roll)
      s.ball.rotation=add(s.ball.rotation??v(),v((s.ball.p.z-last.z)/R,0,(last.x-s.ball.p.x)/R))
    }
    if(len(sub(s.ball.p,body.hip))<1.85){
      touch(s,body)
      if(s.contact>=0 && s.finish<0)finish(s,'parry')
    }
    return
  }
  if(s.time===0){
    s.speed=Math.round(len(s.ball.u)*3.6)
    event(s,'strike')
    return
  }
  for(let j=0;j<4 && s.finish<0;j++){
    const b=s.ball
    if(advanceBall(b))event(s,'bounce')
    if(pipe(b))event(s,'post')
    if(b.p.z< -R){
      finish(s,Math.abs(b.p.x)<WIDTH-PIPE && b.p.y<HEIGHT-PIPE?'goal':s.contact>=0?'parry':'miss')
    }else if(Math.abs(b.p.z-s.keeper.z)<1.8){
      const g=s.keeper
      if(previous&&j<3){
        const f=(j+1)/4
        touch(s,guardPose(sampleGuard(previous,g,f)),f)
      }else touch(s,body,(j+1)/4)
    }
  }
  if(s.finish>=0)return
  if(s.contact>=0 && !s.retry && s.round%3===1){
    const b=s.ball
    const target=v(b.p.x+.15*b.u.x,R,b.p.z+.15*b.u.z)
    s.partner=mix(s.partner,target,limit(.124/(len(sub(target,s.partner))||1)))
  }
  if(s.contact>=0 && s.tick-s.contact>38){
    const b=s.ball
    if(!s.retry && s.round%3===1 && len(sub(b.p,s.partner))<.45 && b.p.z<11 && Math.abs(b.p.x)<8 && b.p.y<R+.035 && Math.abs(b.u.y)<1.8){
      followUp(s)
      return
    }
    if(s.retry||s.round%3!==1||s.tick-s.contact>75)finish(s,'parry')
  }
  if(s.finish<0 && s.time>210)finish(s,s.contact>=0?'parry':'miss')
}
