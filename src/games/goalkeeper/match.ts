import {COUNT,HEIGHT,PIPE,R,WIDTH,add,dot,ease,len,limit,mix,sub,unit,v,type Vec} from './constants.ts'
import {distance,forwardStep,duration,guardPose,rest,type Body,type Guard,type Kick} from './anatomy.ts'

export type Range='mix'|'near'|'mid'|'far'
export type Outcome='goal'|'catch'|'parry'|'miss'
export type Ball={p:Vec; u:Vec; spin:number; lift:number}
export type Play=Kick & {kind:'drive'|'bend'|'lob'|'skip'; target:Vec; seconds:number}
// Codes 5 and 6 used to request different ranges. Both now resolve to the same dive.
export const saves={dive:5,tackle:7} as const
export type Pad={x:number;z:number;move:number;side:number;brace:boolean;sprint?:boolean}
export const idle:Pad={x:0,z:0,move:0,side:0,brace:false}
export interface Match {
  seed:number;range:Range;tick:number;round:number;time:number;done:boolean
  keeper:Guard;ball:Ball;play:Play;results:Outcome[]
  partner:Vec;first?:Play;previousAim?:Vec;turnAt?:number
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
  const ay=-9.81-drag*u.y+b.lift*speed
  u.x+=ax*h;u.y+=ay*h;u.z+=az*h
  p.x+=u.x*h;p.y+=u.y*h;p.z+=u.z*h
  b.spin*=1-.32*h
  b.lift*=1-.19*h
  if(!ground||p.y>=R)return false
  p.y=R
  const bounce=u.y<-.65
  if(bounce){
    u.y*=-.38;u.x*=.925;u.z*=.925
    b.spin*=.4;b.lift=0
  }else{
    u.y=0
    const friction=Math.max(0,1-1.8*h/(len(u)||1))
    u.x*=friction;u.z*=friction
  }
  return bounce
}
export function launch(k:Play){
  const b=ballAt(k.origin), t=k.seconds
  b.spin=k.kind==='bend'?k.foot*.53:0
  b.lift=k.kind==='drive'?-.17:k.kind==='lob'?.135:0
  b.u=add(v(),sub(k.target,k.origin),1/t)
  b.u.y=k.kind==='skip'?1.09:b.u.y+4.905*t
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

// Intercept the live flight at hand depth, including a forward or backward step.
// Never read the planned target. A shot that has not been released cannot steer the keeper.
function intercept(b:Ball,g:Guard){
  const probe={...b,p:{...b.p},u:{...b.u}},future={...g}
  for(let i=0;i<=240;i++){
    future.age=i*dt
    const plane=limit(g.z+forwardStep(future),.14,7.5)+.43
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
  g.travel=step(catchStep)
  g.move=4
  const b=s.ball
  if(s.time<=0||b.u.z>=0||b.p.z<=g.z)return
  let hit=intercept(b,g)
  if(!hit)return
  if(hit.dx>0){
    // Aim for contact at normal full extension. Keep the push-off and recovery
    // clocks fixed so diving too early or too late can still miss.
    const pose=savePose(hit,true)
    const spread=pose===3?.95:pose===2?.87:1.10
    const required=Math.max(.15,hit.dx-spread)
    const age=pose===3?.36:.34
    let range=catchStep,available=distance({...g,age})
    if(required>available){
      g.action='long'
      range=extendedStep
      g.travel=step(range)
      available=distance({...g,age})
    }
    g.travel=step(range*Math.min(1,required/available))
    // An angled dive also changes the depth at which the ball meets the gloves.
    if(z)hit=intercept(b,g)??hit
  }
  g.move=savePose(hit,g.action==='short')
  g.travel={...g.travel,height:limit(hit.height,.20,2.27)}
}
function move(s:Match,p:Pad){
  const g=s.keeper
  if(!g.move && p.move){
    startSave(s,p)
  }
  g.brace=p.brace&&!g.move&&!p.sprint
  if(g.move){
    const old=distance(g), oldZ=forwardStep(g)
    g.age+=1/60
    g.x+=g.side*(distance(g)-old)
    g.z+=forwardStep(g)-oldZ
    if(!g.side && g.move===2 && g.age<.18)g.z+=.033
    if(g.age>=duration(g)){g.move=g.side=g.age=0;delete g.action;delete g.travel}
  }else{
    const scale=(p.sprint?7.8:g.brace?2.4:5.5)/Math.max(1,Math.sqrt(p.x*p.x+p.z*p.z))
    g.vx+=limit(p.x*scale-g.vx,-.81,.81)
    g.vz+=limit(p.z*scale-g.vz,-.81,.81)
    g.x+=g.vx/60;g.z+=g.vz/60
    g.stride+=Math.sqrt(g.vx*g.vx+g.vz*g.vz)/140
  }
  g.x=limit(g.x,-7,7);g.z=limit(g.z,.14,7.5)
}
function nearest(a:Vec,b:Vec,p:Vec){
  const d=sub(b,a)
  return mix(a,b,limit(dot(sub(p,a),d)/(dot(d,d)||1)))
}
const palmContact=R+.147
export function collide(body:Body,p:Vec){
  const {arms,legs,hip,chest,head}=body
  for(const arm of arms)if(len(sub(arm.end,p))<palmContact)return {point:arm.end,hand:true}
  const core=nearest(hip,chest,p)
  if(len(sub(core,p))<R+.205)return {point:core,hand:false}
  if(len(sub(head,p))<R+.14)return {point:head,hand:false}
  for(const limb of [...arms,...legs]){
    for(const point of [nearest(limb.joint,limb.mid,p),nearest(limb.mid,limb.end,p)]){
      if(len(sub(point,p))<R+.092)return {point,hand:false}
    }
  }
}
function fingertip(body:Body,b:Ball){
  for(const arm of body.arms){
    const tip=add(arm.end,unit(sub(arm.end,arm.mid)),.135)
    if(len(sub(tip,b.p))>=R+.10)continue
    // A graze can only parry. Give the palms priority if the incoming ball is
    // about to meet either one within the current pose's 60 Hz time step.
    const next=add(b.p,b.u,1/60)
    if(body.arms.some(a=>len(sub(nearest(b.p,next,a.end),a.end))<palmContact))return
    return {point:tip,hand:false}
  }
}
function event(s:Match,name:string){s.event=name;s.stamp=s.tick}
function finish(s:Match,outcome:Outcome){
  s.results.push(outcome);s.finish=s.tick
  event(s,outcome)
}
function touch(s:Match,body:Body){
  const b=s.ball,g=s.keeper
  if(s.tick-s.contact<9 && s.contact>=0)return
  const hit=collide(body,b.p)??(g.reach&&g.reach.weight>.5?fingertip(body,b):undefined)
  if(!hit)return
  const speed=len(b.u)
  const both=body.arms.every(a=>len(sub(a.end,b.p))<.38)
  const block=g.move===2&&!g.side
  const secure=g.action==='short'?hit.hand
    :g.action==='tackle'?hit.hand&&b.p.y<.55
    :g.action==='long'?false
    :!block && (hit.hand || (g.brace&&hit.point!==body.head&&b.p.y>.75&&b.p.y<1.32)) &&
      speed<(both?29:g.brace?22:17.5)
  if(secure && g.z<=5.6875){
    b.u=v()
    finish(s,'catch')
    return
  }
  const n=unit(sub(b.p,hit.point)), ref=add(b.u,n,-1.45*Math.min(dot(b.u,n),0))
  b.u=v(limit(ref.x*.63,-12,12),Math.max(1.55,ref.y*.53),Math.max(3.4+speed*.09,ref.z*.58))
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
  if(++s.round===COUNT){s.done=true;return}
  const play=plan(s.seed,s.round,s.range)
  Object.assign(s,{play,partner:supportingRun(play),first:undefined,previousAim:undefined,turnAt:undefined,time:kickoff(play),keeper:rest(),ball:ballAt(play.origin),finish:-1,contact:-1,retry:false,speed:0,event:''})
}
function followUp(s:Match){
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
// Predict only from the in-flight ball. Use the same drag, spin and bounce as live play.
function trackGloves(s:Match){
  const g=s.keeper,b=s.ball,old=g.reach
  if(!g.move||g.action==='tackle'){delete g.reach;return}
  const plane=g.z+.43
  const arrival=b.u.z<-.5?(b.p.z-plane)/-b.u.z:Infinity
  if(s.time>0&&s.finish<0&&s.contact<0&&arrival>=-.025&&arrival<.22){
    const probe={...b,p:{...b.p},u:{...b.u}}
    for(let i=0;i<54&&probe.p.z>plane;i++)fly(probe)
    const point=v(probe.p.x,probe.p.y,plane)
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
  move(s,s.finish>=0?idle:input)
  trackGloves(s)
  const body=guardPose(s.keeper,carry(s))
  if(s.finish>=0){
    if(s.tick-s.finish>=80){reset(s);return}
    const last=s.results[s.results.length-1]
    if(last==='catch'){
      s.ball.p=mix(s.ball.p,mix(body.arms[0].end,body.arms[1].end,.5),.32)
    }else{
      for(let j=0;j<4;j++)fly(s.ball)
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
      s.ball.p=add(k.origin,dir,-3.92*d+.29*roll)
    }
    if(len(sub(s.ball.p,body.hip))<1.85){
      touch(s,body)
      if(s.contact>=0 && s.finish<0)finish(s,'parry')
    }
    return
  }
  if(s.time===0){
    s.ball=launch(s.play);s.speed=Math.round(len(s.ball.u)*3.6)
    event(s,'strike')
    return
  }
  for(let j=0;j<4 && s.finish<0;j++){
    const b=s.ball
    if(fly(b))event(s,'bounce')
    if(pipe(b))event(s,'post')
    if(b.p.z< -R){
      finish(s,Math.abs(b.p.x)<WIDTH-PIPE && b.p.y<HEIGHT-PIPE?'goal':s.contact>=0?'parry':'miss')
    }else if(Math.abs(b.p.z-s.keeper.z)<1.8)touch(s,body)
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
