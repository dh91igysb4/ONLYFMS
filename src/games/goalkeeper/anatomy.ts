import {v,add,sub,unit,dot,len,mix,ease,limit,sides,type Vec} from './constants.ts'

export interface Guard {
  x:number;z:number;vx:number;vz:number;stride:number
  move:number;side:number;age:number;brace:boolean
  reach?:Readonly<{point:Readonly<Vec>;weight:number}>
  action?:'short'|'long'|'tackle'
  travel?:Readonly<{lateral:number;depth:number;height?:number}>
}
export interface Limb { joint:Vec; mid:Vec; end:Vec }
export interface Body { hip:Vec; chest:Vec; head:Vec; arms:Limb[]; legs:Limb[]; across:Vec; forward:Vec }
export const rest=():Guard=>({x:0,z:.86,vx:0,vz:0,stride:0,move:0,side:0,age:0,brace:false})
export const duration=(g:Guard)=>g.action==='tackle'?1.04:g.side?timings[g.move][4]:[0,.59,.66,.79,.57][g.move]
const timings=[
  [0,0,0,0,0,0,0,0,0],
  // plant, reach, hip contact, slide end, ready, lateral, forward, dip, peak
  [.094,.316,.375,.532,1.00,1.69,.31,.20,.31],
  [.052,.205,.306,.410,.79,.88,.16,.145,.28],
  [.110,.380,.766,.887,1.27,2.56,.36,.163,1.405],
  [.086,.332,.614,.762,1.14,2.64,.34,.154,.935]
]
export function diveTravel(g:Guard){
  if(!g.side||!g.move)return 0
  const [plant,reach,land,stop]=timings[g.move], t=g.age
  const airborne=g.move===3||g.move===4
  const airEnd=airborne?land:reach
  const f=limit((t-plant)/(airEnd-plant))
  const u=airborne?f+.33*f*(1-f):f
  // Smooth push followed by sustained lateral velocity, then turf friction.
  const pre=g.move===2?.10:g.move===3?.094:.115
  const coast=airborne?.92:.834
  return pre*limit(t/plant)**2+(coast-pre)*u+
    (1-coast)*(1-(1-limit((t-airEnd)/(stop-airEnd)))**2)
}
// Integrate a push off the planted foot, constant speed and a braking slide.
// The same curve anchors the planted leg and moves the collision skeleton.
function rangeTravel(g:Guard){
  const tackle=g.action==='tackle',short=g.action==='short'
  const push=tackle?.06:.08,brake=short?.19:tackle?.24:.30,stop=short?.42:tackle?.59:.54
  const t=Math.min(g.age,stop)
  const d=t<push?t*t/(2*push):t-push/2-Math.max(0,t-brake)**2/(2*(stop-brake))
  return d/((stop+brake-push)/2)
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
  const arc=h0+(.295-h0)*lift+4*(peak-(.87-dip+.295)/2)*lift*(1-lift)
  const h=high||middle?arc:h0-(.87-dip-peak)*swing-(peak-.295)*flat
  const hip=v(g.x,h+(.87-h)*rise-.009*fold,g.z)
  const tilt=(high?.77:middle?.984:short?.858:.988)
  const r=(.145*load+(tilt-.145)*swing+(.998-tilt)*flat)*(1-.31*gather)*active
  const pitch=.24+(.23*load-.36*swing+.25*gather)*active
  const up=unit(v(s*r,Math.sqrt(Math.max(0,1-r*r)),pitch))
  const across=v(Math.sqrt(Math.max(0,1-r*r)),-s*r,0)
  const front=unit(v(-up.z*across.y,up.z*across.x,Math.sqrt(up.x**2+up.y**2)))
  const hands:Vec[]=[],boots:Vec[]=[]
  for(const k of sides){
    const near=s===k
    const ready=v(.41*k,.12,.396)
    const reachTime=ease(near?.012:plant*.69,reach*(near?.88:1),t)
    const down=near?-1:1
    const center=g.travel?.height??(middle?1.01:high?2.19:short?.93:.23)
    const y=center+down*(high?.13:short?.184:.112)
    const landingY=near?.122:.34
    const lowering=middle?ease(reach+.075,land,t):high?ease(reach+.03,land,t):short?ease(reach+.025,land+.053,t):0
    const targetY=y+(landingY-y)*lowering
    const spread=middle?(near?1.21:1.23):high?(near?1.04:1.23):short?(near?.97:1.04):near?1.19:1.10
    const sweep=v(s*(spread-.22*fold),targetY-hip.y,near?.335:.402)
    const wind=mix(ready,v(k*.32+s*.18,high?-.14:-.18,.40),load)
    let hand=add(hip,mix(wind,sweep,reachTime))
    const recovery=add(hip,v(near?.37*s:-.075*s,near?.13-hip.y:.18,.38))
    hand=mix(hand,recovery,gather)
    hand=mix(hand,add(hip,ready),rise)
    const tuck=add(add(add(hip,up,.267),front,.36),across,k*.111)
    hand=mix(hand,tuck,carry)
    hand.y=Math.max(.116,hand.y)
    hands.push(hand)
    // Keep the plant foot in place while the pelvis starts moving.
    const step=near?ease(0,plant*.91,t):0
    const release=ease(near?plant+.04:plant*.68,near?reach+.04:reach,t)
    const pinned=v(k*.31+s*(step*(short?.07:.24)-distance(g)),.105-hip.y+.082*4*step*(1-step),.115*step-forwardStep(g))
    const fly=high||middle?4*lift*(1-lift)*(middle?.68:1):0
    const kick=near?0:4*swing*(1-swing)
    const trail=v(-s*((near?.79:.54)-.14*fold),.115-hip.y+
      (near?0:.24*swing)+fly*(near?.8:1.03)+.17*kick,near?-.18:.3+.14*kick)
    const leg=mix(pinned,trail,release)
    // Fold the inside leg under the hips on a close save, then slide out.
    if(short && near){
      const bend=ease(plant*.5,reach,t)*(1-ease(land,stop+.04,t))
      leg.x+=s*.41*bend
      leg.z-=.21*bend
    }
    const crouch=v(near?s*.15:-s*.49,.108-hip.y,near?-.23:.19)
    const stand=v(k*.31,.105-hip.y,0)
    boots.push(add(hip,mix(mix(leg,crouch,gather),stand,rise)))
  }
  return athlete(hip,up,across,front,hands,boots)
}

// Two equal bones, with a pole vector that keeps elbows back and knees forward.
function chain(joint:Vec,target:Vec,pole:Vec,bone:number):Limb{
  const ray=sub(target,joint), d=len(ray), axis=unit(ray)
  const end=add(joint,axis,Math.min(d,bone*2))
  const normal=unit(add(pole,axis,-dot(axis,pole)))
  const mid=add(mix(joint,end,.5),normal,Math.sqrt(Math.max(0,bone*bone-d*d/4)))
  mid.y=Math.max(.087,mid.y)
  return {joint,mid,end}
}
function athlete(hip:Vec,up:Vec,across:Vec,forward:Vec,hands:Vec[],boots:Vec[]):Body{
  const chest=add(hip,up,.51), head=add(chest,up,.235)
  return {hip,chest,head,across,forward,
    arms:sides.map((s,i)=>armChain(add(chest,across,.202*s),hands[i],forward,across,s)),
    legs:sides.map((s,i)=>chain(add(hip,across,s*.115),boots[i],add(forward,across,s*.24),.448))}
}
const armBone=.365
function armChain(shoulder:Vec,hand:Vec,forward:Vec,across:Vec,side:number){
  return chain(shoulder,hand,add(add(v(0,-1,0),forward,-.65),across,side*.52),armBone)
}
export function guardPose(g:Guard,carry=0):Body{
  if(g.action==='tackle')return slide(g,carry)
  const body=basePose(g,carry)
  if(!g.move||!g.reach)return body
  const {point,weight}=g.reach
  // Frame the ball with the palms along the shoulder line, even when diving sideways.
  for(const i of [0,1]){
    const arm=body.arms[i], side=sides[i]
    const aim=add(point,body.across,side*.104)
    const ray=sub(aim,arm.joint)
    const reachable=add(arm.joint,unit(ray),Math.min(2*armBone,len(ray)))
    const offset=sub(reachable,arm.end), gap=len(offset)
    // Extend toward the chosen side, but don't drag the arms back across the torso.
    const outward=g.side?ease(-.25,0,g.side*(point.x-arm.end.x)):1
    const influence=outward*weight*(1-carry)*(1-ease(.12,.50,gap))*(1-ease(.80,1.40,len(ray)))
    if(influence<=0)continue
    const hand=add(arm.end,offset,influence*Math.min(1,.24/(gap||1)))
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
    const cradle=add(add(add(hip,up,.30),forward,.35-.21*down),across,.119*k)
    return mix(mix(start,ground,extend),cradle,carry)
  })
  return athlete(hip,up,across,forward,hands,feet)
}
function basePose(g:Guard,carry:number):Body{
  if(g.side && g.move)return flank(g,carry)
  const {move:m,side:s,age:t}=g
  const low=m===1, block=m===2, high=m===3
  const prep=ease(0,.085,t)
  const push=ease(.035,block?.175:low?.26:.33,t)
  const landing=ease(high?.42:.29,high?.73:.48,t)
  const hold=m?1-ease(duration(g)-(s?.27:.18),duration(g),t):0
  const reach=hold*ease(.01,block?.15:high?.29:.215,t)
  const stride=limit(Math.sqrt(g.vx*g.vx+g.vz*g.vz)/5)*(1-hold)
  const beat=1-4*Math.abs((g.stride%1)-.5)
  const base=.87-(g.brace?.12:0)-.045*stride*Math.abs(beat)
  const roll=s*hold*(block?.91:low?.99:.80)*push+s*hold*landing*(high?.185:block?.07:0)
  const up=unit(v(roll,Math.sqrt(Math.max(0,1-roll*roll)),.16*(1-hold)+.08))
  const across=unit(v(up.y,-up.x,0))
  const forward=unit(v(-up.z*across.y,up.z*across.x,Math.sqrt(up.x**2+up.y**2)))
  const air=4*limit((t-.065)/.6)*(1-limit((t-.065)/.6))
  const height=s ? (high? .87-.13*prep+.73*air-.49*landing : .87-.16*prep-.42*push)
    : high? .87-.13*prep+.435*air : low?.87-.455*prep:g.action&&m===4?.82:.87-.47*prep
  const hip=v(g.x,base+(height-base)*hold,g.z)
  const feet:Vec[]=[], hands:Vec[]=[]
  for(const k of sides){
    const boot=add(hip,v(k*.31,.105-base+Math.max(0,k*beat)*.14*stride,k*beat*.31*stride))
    const ready=add(hip,v(k*(g.brace?.54:.41),g.brace?.22:.12-k*.1*stride*beat,.396))
    let glove:Vec, toe:Vec
    if(s){
      const lead=k===s
      const dx=block?1.08:low?1.19:1.24
      const y=block?1.01:low?.215:2.20
      glove=add(hip,v(s*(dx-(lead?.06:0)),y-hip.y+(lead?(block?-.22:-.09):(block?.22:.09))-(high?1.9*landing:0),.25))
      const stretch=high?.79:low?.77:.51
      toe=add(hip,v(-s*(stretch+(lead?-.21:.04)),0,lead?.19:-.21))
      toe.y=.112+(high?air*(lead?.72:1.04):lead?0:.20*push)
      toe=mix(add(hip,v(k*.32,.10-hip.y,.04)),toe,push)
    }else{
      glove=add(hip,m===4?v(k*.12,.13,.47):block?v(k*.78,.32,.32):high?v(.134*k,1.134,.35):v(.114*k,-.29,.33))
      if(g.travel?.height!==undefined)glove.y=g.travel.height
      toe=add(hip,v(k*(block?.82:low?.42:.195),.107-hip.y+(high?air*.344:0),block?(k<0?-.18:.19):0))
    }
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
