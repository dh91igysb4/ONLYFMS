import {cross,gloves,type Glove} from './handling.ts'
import {GRAVITY,rotateYaw,v,add,sub,unit,dot,len,mix,ease,limit,sides,type Vec} from './constants.ts'

export interface Guard {
  x:number;z:number;vx:number;vz:number;stride:number
  move:number;side:number;age:number;brace:boolean
  sprint?:boolean
  yaw?:number
  reach?:Readonly<{point:Readonly<Vec>;weight:number}>
  parry?:Readonly<{hand:number;age:number;direction:Vec}>
  action?:'short'|'long'|'tackle'
  travel?:Readonly<{lateral:number;depth:number;height?:number;step?:boolean}>
}
export interface Limb { joint:Vec; mid:Vec; end:Vec }
export interface Body { yaw?:number; gloves?:Glove[]; hip:Vec; chest:Vec; head:Vec; arms:Limb[]; legs:Limb[]; across:Vec; forward:Vec }
export const rest=():Guard=>({x:0,z:.86,vx:0,vz:0,stride:0,move:0,side:0,age:0,brace:false})
export const duration=(g:Guard)=>g.action==='tackle'?1.04:g.side&&!g.travel?.step?timings[g.move][4]:[0,.59,.66,.79,.57][g.move]
const timings=[
  [0,0,0,0,0,0,0,0,0],
  // plant, reach, hip contact, slide end, ready, lateral, forward, dip, low hold height
  [.094,.316,.375,.532,1.00,1.69,.31,.20,.31],
  [.052,.205,.306,.410,.79,.88,.16,.145,.28],
  [.110,.380,.986,1.106,1.49,4.23,.36,.163,0],
  [.086,.332,.714,.854,1.22,3.82,.34,.154,0]
]
// Integral of a linear push, constant airborne velocity and a braking slide.
function glide(t:number,push:number,land:number,stop:number){
  t=Math.min(t,stop)
  return t<push?t*t/(2*push):t-push/2-Math.max(0,t-land)**2/(2*(stop-land))
}
export function diveTravel(g:Guard){
  if(!g.side||!g.move)return 0
  const [plant,reach,land,stop]=timings[g.move]
  const brake=g.move>=3?land:reach
  return glide(g.age,plant,brake,stop)/glide(stop,plant,brake,stop)
}
// Integrate a push off the planted foot, constant speed and a braking slide.
// The same curve anchors the planted leg and moves the collision skeleton.
function rangeTravel(g:Guard){
  const tackle=g.action==='tackle',short=g.action==='short'
  const push=tackle?.06:.08,brake=short?.19:tackle?.24:.30,stop=short?.42:tackle?.59:.54
  // For a jumping save, travel specifies the impulse at take-off. Braking
  // starts on landing even when the hands already reached the shot.
  const airborne=g.side&&g.move>=3&&!g.travel?.step
  const [, ,land,end]=timings[g.move]
  const impulseTime=glide(stop,push,brake,stop)
  const range=g.travel?Math.hypot(g.travel.lateral,g.travel.depth):0
  const scale=airborne?Math.max(impulseTime,range/6.65):impulseTime
  return glide(g.age,push,airborne?land:brake,airborne?end:stop)/scale

}
export function distance(g:Guard){return g.travel?rangeTravel(g)*g.travel.lateral:diveTravel(g)*timings[g.move][5]}
export function forwardStep(g:Guard){return g.travel?rangeTravel(g)*g.travel.depth:diveTravel(g)*timings[g.move][6]}
export function flank(g:Guard,carry=0):Body{
  const {move:m,age:t,side:s}=g
  const [plant,reach,land,stop,end,, ,dip,peak]=timings[m]
  const high=m===3, short=m===2, middle=m===4
  const load=ease(0,plant,t)
  const lift=limit((t-plant)/(land-plant))
  const flat=ease(reach,land,t)
  const gather=ease(stop,end-.135,t), rise=ease(stop+.075,end,t)
  const fold=ease(land-.04,stop+.09,t)*(1-gather)
  const swing=ease(plant*.28,reach,t)
  const active=1-rise
  const h0=.87-dip*load
  const arc=h0+(.295-h0)*lift+GRAVITY/2*(land-plant)**2*lift*(1-lift)
  // Match vertical speed on the final extension of the planted leg.
  const velocity=(.295-(.87-dip))/(land-plant)+GRAVITY*(land-plant)/2
  const push=limit(t/plant)
  const takeoff=velocity*plant*push**3*(push-1)
  const h=high||middle?arc+takeoff:h0-(.87-dip-peak)*swing-(peak-.295)*flat
  const settle=ease(land-.015,land+.063,t)*(1-rise)
  const hip=v(g.x,h+(.87-h)*rise-.041*settle,g.z)
  const tilt=(high?.77:middle?.984:short?.858:.988)
  const r=(.145*load+(tilt-.145)*swing+(.998-tilt)*flat)*(1-.31*gather)*active
  const pitch=.24+(.23*load-.36*swing+.25*gather)*active
  const up=unit(v(s*r,Math.sqrt(Math.max(0,1-r*r)),pitch))
  const across=v(Math.sqrt(Math.max(0,1-r*r)),-s*r,0)
  const front=cross(across,up)
  const hands:Vec[]=[],boots:Vec[]=[]
  for(const k of sides){
    const near=s===k
    const ready=v(.41*k,.12,.396)
    // The lower hand leads on low saves. On a high parry the upper arm
    // comes over the head, with the opposite arm free to brace for landing.
    const lead=high?!near:near
    const reachTime=ease(short?0:plant*(lead?.16:.72),reach*(lead?.86:1),t)
    const deflect=g.action==='long'
    const press=ease(plant,reach*.91,t)*(1-ease(reach+.04,land+.055,t))
    const down=near?-1:1
    const center=g.travel?.height??(middle?1.01:high?2.19:short?.93:.23)
    const y=center+down*(high?.13:short?.184:.112)
    const landingY=near?.122:.34
    const lowering=middle?ease(reach+.087,land,t):high?ease(reach+.15,land,t):short?ease(reach+.025,land+.053,t):0
    const targetY=y+(landingY-y)*lowering
    const spread=middle?(near?1.21:1.23):high?(near?1.04:1.23):short?(near?.97:1.04):near?1.19:1.10
    const sweep=v(s*(spread-.22*fold),targetY-hip.y,near?.335:.402)
    if(deflect){
      // Do not lock both elbows on a shot at the limit of reach.
      sweep.x+=s*(lead?.042:-.32)*press
      sweep.y+=(lead?(high?.062:0):near?-.25:.14)*press
      sweep.z+=(lead?.05:-.09)*press
    }
    // Absorb the ground with a flexed lower arm, clear of the rib cage.
    const brace=ease(Math.max(reach,land-.15),land+.04,t)*(1-gather)
    sweep.x-=s*brace*(near?.20:.35)
    sweep.z+=brace*(near?.10:.04)
    const wind=mix(ready,v(k*.32+s*(short?.25:.18),short?.13:high?-.14:-.18,.40),load)
    let hand=add(hip,mix(wind,sweep,reachTime))
    const recovery=add(hip,v(near?.37*s:-.075*s,near?.13-hip.y:.18,.38))
    hand=mix(hand,recovery,gather)
    hand=mix(hand,add(hip,ready),rise)
    // Keep a caught ball in front through the descent. Flex both elbows
    // after the lower glove meets the turf, then secure against the chest.
    const tuck=add(add(add(hip,up,.294),front,.36),across,k*.119)
    const cushion=ease(land-.035,stop+.07,t)
    const extended=add(add(add(hip,up,.95),front,.423),across,k*.118)
    const ground=ease(Math.max(0,land-.23),land-.018,t)
    // Roll the pocket toward the turf. The lower palm stays behind the
    // ball while the upper hand comes over its crown.
    extended.y+=((near?.121:.265)-extended.y)*ground
    extended.z+=(near?-.076:.057)*ground
    hand=mix(hand,mix(extended,tuck,cushion),ease(0,.89,carry))
    hand.y=Math.max(.116,hand.y)
    hands.push(hand)
    // Keep the plant foot in place while the pelvis starts moving.
    const step=near?ease(0,plant*.91,t):0
    const release=short&&near?ease(0,reach,t):ease(near?plant+.028:plant*.54,near?reach+.04:reach-.025,t)
    const pinned=v(k*.31+s*(step*(short?.07:.24)-distance(g)),.105-hip.y+.082*4*step*(1-step),.115*step-forwardStep(g))
    const fly=high||middle?4*lift*(1-lift)*(middle?.68:1):0
    const kick=near?0:4*swing*(1-swing)
    const scissor=(middle||high)?ease(plant,reach+.06,t)*(1-ease(land-.24,land,t)):0
    const trail=v(-s*((near?.79:.54)-.14*fold),.115-hip.y+
      (near?0:.21*swing)+fly*(near?.84:1.06)+.13*kick,
      near?-.18-.12*scissor:.3+.09*kick+.1*scissor)
    const leg=mix(pinned,trail,release)
    // Fold the inside leg under the hips on a close save, then slide out.
    if(short && near){
      const bend=ease(plant*.5,reach,t)*(1-ease(land,stop+.04,t))
      leg.x+=s*.32*bend
      leg.z-=.18*bend
    }
    const crouch=v(near?s*.15:-s*.49,.108-hip.y,near?-.23:.19)
    const stand=v(k*.31,.105-hip.y,0)
    const ankle=add(hip,mix(mix(leg,crouch,gather),stand,rise))
    if(near)ankle.y-=.019*settle*(1-gather)
    boots.push(ankle)
  }
  return athlete(hip,up,across,front,hands,boots)
}

// Two equal bones, with a pole vector that keeps elbows back and knees forward.
function chain(joint:Vec,target:Vec,pole:Vec,bone:number,side:number):Limb{
  const ray=sub(target,joint), d=len(ray), axis=unit(ray)
  // Smoothly approach full extension instead of snapping into IK lock.
  const margin=bone*.08,remaining=bone*2-d
  const span=remaining>margin?d:bone*2-margin*margin/(2*margin-remaining)
  const end=add(joint,axis,span)
  const center=mix(joint,end,.5),radius=Math.sqrt(Math.max(0,bone*bone-span*span/4))
  const elbow=bone===armBone
  const folded=1-ease(.14,.43,center.y)
  const tangent=unit(v(-axis.z,0,axis.x))
  const guide=add(pole,tangent,folded*(elbow?side*1.2:-side*1.46*ease(-.04,.18,-axis.z)))
  const normal=unit(add(guide,axis,-dot(axis,guide)))
  let mid=add(center,normal,radius)
  if(mid.y<.087){
    // Intersect the IK circle with the turf clearance plane. A straight Y
    // clamp shortens the forearm when the lower elbow takes the load.
    const vertical=cross(tangent,axis)
    const lift=limit((.087-center.y)/(vertical.y||1),-radius,radius)
    const offset=Math.sqrt(Math.max(0,radius*radius-lift*lift))
    mid=add(add(center,vertical,lift),tangent,dot(tangent,normal)<0?-offset:offset)
  }
  return {joint,mid,end}
}
function athlete(hip:Vec,up:Vec,across:Vec,forward:Vec,hands:Vec[],boots:Vec[]):Body{
  const chest=add(hip,up,.51), head=add(chest,up,.235)
  return {hip,chest,head,across,forward,
    arms:sides.map((s,i)=>armChain(add(chest,across,.202*s),hands[i],forward,across,s)),
    legs:sides.map((s,i)=>chain(add(hip,across,s*.115),boots[i],add(forward,across,s*.24),.448,s))}
}
const armBone=.365
function armChain(shoulder:Vec,hand:Vec,forward:Vec,across:Vec,side:number){
  // Bank the elbow plane with the shoulders. A world-down pole would
  // pull the upper forearm through the face on a horizontal dive.
  // Transport the bend direction from chest-forward to the hand ray.
  // Projecting a fixed pole directly onto that ray can flip the elbow.
  const axis=unit(sub(hand,shoulder))
  const bend=add(cross(across,forward),across,side*(.63+.48*Math.abs(across.y)))
  const pole=add(bend,add(forward,axis),-dot(bend,axis)/Math.max(.001,1+dot(forward,axis)))
  return chain(shoulder,hand,pole,armBone,side*(1-2*ease(.48,.84,-forward.y)))
}
export function guardPose(g:Guard,carry=0):Body{
  // Solve in the keeper's frame, then turn joints, glove planes and the catch
  // pocket together. The reach target, like the incoming ball, is in field space.
  const yaw=g.yaw??0
  const local=yaw&&g.reach?{...g,reach:{...g.reach,point:rotateYaw(g.reach.point,-yaw,g)}}:g
  const body=solve(local,carry)
  // Follow the ball with the striking hand for a fraction of a second.
  // Re-solve the elbow so the forearm cannot stretch on a fingertip save.
  const touch=g.parry
  const elapsed=touch?g.age-touch.age:0
  const sweep=ease(0,.096,elapsed)*(1-ease(.1,.26,elapsed))*(1-ease(duration(g)-.12,duration(g),g.age))
  if(touch&&sweep){
    const i=touch.hand,arm=body.arms[i]
    const hand=add(arm.end,touch.direction,.115*sweep)
    body.arms[i]=armChain(arm.joint,hand,body.forward,body.across,sides[i])
  }
  const side=g.side&&!g.travel?.step&&g.action!=='tackle'
  const [,reach,land,stop]=timings[g.move]
  const extend=side?reach*.79:g.action==='tackle'?.14:g.move===3?.26:.16
  const relax=side?stop:duration(g)-.16
  const open=g.move?ease(.022,extend,g.age)*(1-ease(relax,duration(g),g.age)):0
  const ground=side?ease(land-.08,stop,g.age):0
  body.gloves=gloves(body,local,carry,open,ground,sweep)
  if(yaw){
    const point=(p:Vec)=>rotateYaw(p,yaw,g)
    body.yaw=yaw
    body.chest=point(body.chest)
    body.head=point(body.head)
    body.forward=rotateYaw(body.forward,yaw)
    body.across=rotateYaw(body.across,yaw)
    for(const limb of [...body.arms,...body.legs]){
      limb.joint=point(limb.joint)
      limb.mid=point(limb.mid)
      limb.end=point(limb.end)
    }
    for(const glove of body.gloves){
      glove.fingers=rotateYaw(glove.fingers,yaw)
      glove.palm=rotateYaw(glove.palm,yaw)
    }
  }
  return body
}
function solve(g:Guard,carry:number):Body{
  if(g.action==='tackle')return slide(g,carry)
  const body=basePose(g,carry)
  if(!g.move||!g.reach)return body
  const {point,weight}=g.reach
  // Frame the ball with the palms along the shoulder line, even when diving sideways.
  for(const i of [0,1]){
    const arm=body.arms[i], side=sides[i]
    const upper=side!==g.side
    if(g.action==='long'&&g.side&&upper!==(g.move===3))continue
    const aim=add(point,body.across,side*(g.action==='long'?.024:.104))
    const ray=sub(aim,arm.joint)
    const reachable=add(arm.joint,unit(ray),Math.min(2*armBone,len(ray)))
    const offset=sub(reachable,arm.end), gap=len(offset)
    // Extend toward the chosen side, but don't drag the arms back across the torso.
    const fold=g.action==='short'
    const outward=g.side?ease(fold?-.51:-.25,fold?-.18:0,g.side*(point.x-arm.end.x)):1
    const align=fold?1-ease(.28,.62,gap):1-ease(.12,.50,gap)
    const follow=g.move===2?ease(.09,.20,g.age):1
    const influence=outward*weight*(1-carry)*follow*align*(1-ease(.80,1.40,len(ray)))
    if(influence<=0)continue
    const hand=add(arm.end,offset,influence*Math.min(1,(fold?.31:.24)/(gap||1)))
    hand.y=Math.max(.116,hand.y)
    body.arms[i]=armChain(arm.joint,hand,body.forward,body.across,side)
  }
  return body
}
// Hands go out first; the chest drops behind them, then the knees tuck under the hips.
function slide(g:Guard,carry:number):Body{
  const t=g.age,down=ease(.01,.21,t)*(1-ease(.55,duration(g),t))
  const extend=ease(0,.14,t)*(1-ease(.49,.93,t))
  const yaw=g.side*.49*extend, pitch=.18+1.23*down
  const heading=v(Math.sin(yaw),0,Math.cos(yaw)),across=v(heading.z,0,-heading.x)
  const up=add(v(0,Math.cos(pitch),0),heading,Math.sin(pitch))
  const forward=add(v(0,-Math.sin(pitch),0),heading,Math.cos(pitch))
  const hip=v(g.x,.87-.645*down,g.z)
  const feet=sides.map(k=>add(add(v(g.x,.11,g.z),across,k*(.31-.15*down)),heading,-.81*down))
  const hands=sides.map(k=>{
    const start=add(add(hip,across,.41*k),heading,.396)
    start.y+=.12
    const ground=add(add(v(g.x,.135,g.z),across,.118*k),heading,1.14)
    const cradle=add(add(add(hip,up,.30+.16*down),forward,.35-.19*down),across,.119*k)
    return mix(mix(start,ground,extend),cradle,carry)
  })
  return athlete(hip,up,across,forward,hands,feet)
}
function basePose(g:Guard,carry:number):Body{
  if(g.side && g.move&&!g.travel?.step)return flank(g,carry)
  const {move:m,age:t}=g
  const low=m===1, block=m===2, high=m===3
  const prep=ease(0,.085,t)
  const hold=m?1-ease(duration(g)-.18,duration(g),t):0
  const reach=hold*ease(.01,block?.15:high?.29:.215,t)
  const stride=limit(Math.sqrt(g.vx*g.vx+g.vz*g.vz)/5)*(1-hold)
  const beat=1-4*Math.abs((g.stride%1)-.5)
  const base=.87-(g.brace?.12:0)-.045*stride*Math.abs(beat)
  // Drop the hips and bring the shoulders over the ball for a ground scoop.
  // Lowering only the palm target leaves the arms too short to reach the turf.
  const drop=g.action==='short'?(1-ease(.5,.86,g.travel?.height??1))*prep*hold*(1-carry):0
  const scoop=low?drop:0
  const lean=g.travel?.step?g.side*.24*reach*(1-carry):0
  const up=unit(v(lean,1,.16*(1-hold)+.08+.70*scoop))
  const across=unit(v(1,-lean,0))
  const forward=cross(across,up)
  const air=4*limit((t-.085)/.6)*(1-limit((t-.085)/.6))
  const height=high?.87-.13*prep+(GRAVITY*.6**2/8)*air:low?.87-.455*prep:g.action&&m===4?.82:.87-.47*prep
  const hip=v(g.x,base+(height-base)*hold-drop*(low?.068:.14),g.z)
  const feet:Vec[]=[], hands:Vec[]=[]
  for(const k of sides){
    const boot=add(hip,v(k*.31,.105-base+Math.max(0,k*beat)*.14*stride,k*beat*.31*stride))
    const ready=add(hip,v(k*(g.brace?.54:.41),g.brace?.22:.12-k*.1*stride*beat,.396))
    const glove=add(hip,m===4?v(k*.12,.13,.47):block?v(k*.78,.32,.32):high?v(.134*k,1.134,.35):v(.114*k,-.29,.33))
    if(g.travel?.height!==undefined)glove.y=g.travel.height
    glove.x+=lean*.65
    if(scoop)glove.z+=scoop*.09
    const toe=add(hip,v(k*(block?.82:low?.42:.195),.107-hip.y+(high?air*.344:0),block?(k<0?-.18:.19):0))
    const hand=mix(ready,glove,reach)
    hand.y=Math.max(.117,hand.y)
    const cradle=add(add(add(hip,up,.294),forward,.36),across,.119*k)
    hands.push(mix(hand,cradle,carry))
    feet.push(mix(boot,toe,hold*prep))
  }
  return athlete(hip,up,across,forward,hands,feet)
}

export type Kick={origin:Vec; foot:number; aim:Vec; kind:string}
export function strikerPose(k:Kick,time:number):Body{
  const f=unit(v(k.aim.x,0,k.aim.z)), right=v(f.z,0,-f.x)
  const local=(x:number,y:number,z:number)=>add(add(v(k.origin.x,y,k.origin.z),right,x),f,z)
  const run=limit(-time-.32,0,1.24)
  const phase=1-4*Math.abs((run*1.98%1)-.5)
  const load=ease(-.46,-.12,time)*(1-ease(-.12,0,time))
  const plant=ease(-.36,-.07,time)*(1-ease(.21,.73,time))
  const through=ease(0,.14,time)
  const drive=through*(1-ease(.14,.54,time))
  const h=k.foot, curl=k.kind==='bend', scoop=k.kind==='lob'
  const lateral=-h*(.215+.22*run-.085*drive)
  const z=-.36-4.15*run+.33*through
  const hip=local(lateral,.93-.064*plant-.065*run*Math.abs(phase),z)
  const up=unit(add(add(v(0,1,0),f,.135+(scoop?-.25:.17)*plant),right,-h*.14*plant))
  const twist=h*(load*.42-drive*(curl?.72:.42))
  const across=unit(add(right,f,twist))
  const boots:Vec[]=[], hands:Vec[]=[]
  for(const sign of sides){
    const active=sign===h
    const neutral=local(lateral+sign*.175,.103+Math.max(0,phase*sign)*.22*run,z+sign*phase*.32*run)
    const target=active?local((curl?.25:.05)*h*load-(curl?.28:.12)*h*drive,
      .118+load*(scoop?.34:.58)+drive*(scoop?.77:k.kind==='skip'?.33:.64),-.211-.88*load+.65*drive)
      :local(-h*.305,.102,-.16)
    boots.push(mix(neutral,target,plant))
    hands.push(local(lateral+sign*(.29+plant*(active?.29:.53)),hip.y-.08+plant*(active?.24:.43),
      z+.18+(active?-1:1)*(.52*load-.56*drive)-sign*phase*.34*run))
  }
  return athlete(hip,up,across,f,hands,boots)
}
