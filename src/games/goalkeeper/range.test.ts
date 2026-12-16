import {expect,it} from 'vitest'
import {guardPose} from './anatomy.ts'
import {R,v} from './constants.ts'
import {append} from './controls.ts'
import {logic} from './logic.ts'
import {copy,create,idle,saves,tick,type Pad} from './match.ts'

function flight(x:number,y:number,move:number=saves.dive,side=Math.sign(x),vx=0){
  const s=create(55)
  s.time=4
  s.ball={p:v(x,y,8.4),u:v(vx,1.8,-20),spin:0,lift:0}
  const initial=copy(s),runs:number[]=[]
  const start={...idle,move,side,x:side}
  append(runs,start)
  tick(s,start)
  const pose={...s.keeper}
  for(let i=1;i<100&&s.finish<0;i++){
    append(runs,idle)
    tick(s)
  }
  const replay=logic.apply({seed:55,range:'mix'},initial,{type:'play',runs},{now:0,startedAt:0,deadline:null})
  expect(replay).toEqual({state:s})
  return {pose,results:s.results}
}

for(const side of [-1,1]){
  it.each([[.17,1],[1,4],[2.05,3]])('같은 다이빙 입력으로 방향 '+side+', 높이 %f에 맞춰 자세 %d와 거리를 정한다',(height,pose)=>{
    const near=flight(side*1.6,height)
    expect(near.pose).toMatchObject({action:'short',move:pose,side})
    expect(near.results).toEqual(['catch'])
    const far=flight(side*3.2,height)
    expect(far.pose).toMatchObject({action:'long',move:pose,side})
    expect(far.results).toEqual(['parry'])
    expect(flight(side*3.2,height,saves.dive,-side).results).toEqual(['goal'])
  })
  it.each([2.3,2.5,2.7])('방향 '+side+' 거리 %fm의 허리 슛은 거리 전환 구간에서도 막는다',x=>{
    const save=flight(side*x,1)
    expect(['catch','parry']).toContain(save.results[0])
  })
}

it('공의 위치와 슈터의 목표가 같아도 실제 횡속도에 따라 다이빙 거리가 달라진다',()=>{
  const inward=flight(2.4,1,saves.dive,1,-2.3)
  const outward=flight(2.4,1,saves.dive,1,2.3)
  expect(inward.pose.action).toBe('short')
  expect(inward.results).toEqual(['catch'])
  expect(outward.pose.action).toBe('long')
  expect(outward.results).toEqual(['parry'])
})

it('정면의 허리 높이 슛은 제자리에서 잡는다',()=>{
  const front=flight(0,1)
  expect(front.pose).toMatchObject({side:0,action:'short'})
  expect(front.results).toEqual(['catch'])
})

it('기존 6번 입력 기록도 통합 다이빙과 같은 판정으로 재생한다',()=>{
  for(const x of [1.6,3.2])expect(flight(x,1,6)).toEqual(flight(x,1))
})

it('발 또는 하체에 맞은 공은 짧은 다이빙에서도 캐칭하지 않는다',()=>{
  const s=create(47)
  s.time=4
  s.ball={p:v(1.6,1,8.4),u:v(0,1.8,-20),spin:0,lift:0}
  tick(s,{...idle,move:saves.dive,side:1,x:1})
  expect(s.keeper.action).toBe('short')
  const boot=guardPose({...s.keeper,age:2/60}).legs[0].end
  s.ball={p:{...boot,z:boot.z+.15},u:v(0,0,-1),spin:0,lift:0}
  tick(s)
  expect(s.event).toBe('glove')
  expect(s.results).not.toContain('catch')
})

function travel(move:number,x:number,z:number,frames=30){
  const s=create(1)
  s.keeper.z=3.5
  tick(s,{...idle,move,side:Math.sign(x),x,z})
  for(let i=1;i<frames;i++)tick(s,{...idle,x:-x,z:-z})
  return s.keeper
}
it('입력 순간의 전진·후진·대각선 방향을 유지하고 회복하면 행동을 해제한다',()=>{
  const front=travel(saves.dive,0,1),back=travel(saves.dive,0,-1)
  expect(front.z).toBeGreaterThan(3.5)
  expect(back.z).toBeLessThan(3.5)
  expect(front.z-3.5).toBeCloseTo(3.5-back.z)
  for(const x of [-1,1])for(const z of [-1,1]){
    const diagonal=travel(saves.dive,x,z)
    expect(x*diagonal.x).toBeGreaterThan(0)
    expect(z*(diagonal.z-3.5)).toBeCloseTo(x*diagonal.x)
    expect(Math.abs(diagonal.z-3.5)).toBeLessThan(front.z-3.5)
  }
  for(const move of Object.values(saves)){
    const done=travel(move,1,0,80)
    expect(done.move).toBe(0)
    expect(done.action).toBeUndefined()
    expect(done.travel).toBeUndefined()
  }
})

it('태클은 몸을 낮춰 앞으로 미끄러지며 땅볼을 잡고 높은 공은 통과시킨다',()=>{
  const g=travel(saves.tackle,0,0,16)
  const body=guardPose(g)
  expect(g.action).toBe('tackle')
  expect(g.z).toBeGreaterThan(4.9)
  expect(body.hip.y).toBeLessThan(.3)
  for(const arm of body.arms){
    expect(arm.end.y).toBeLessThan(.22)
    expect(arm.end.z).toBeGreaterThan(body.head.z)
  }
  expect(flight(0,R,saves.tackle).results).toEqual(['catch'])
  expect(flight(0,2,saves.tackle).results).toEqual(['goal'])
})

it('전력 질주와 일반 이동, 수비 자세의 속도를 구별한다',()=>{
  function pace(p:Pad){
    const s=create(12)
    for(let i=0;i<56;i++)tick(s,p)
    return Math.hypot(s.keeper.vx,s.keeper.vz)
  }
  const run={...idle,x:1,z:1}
  expect(pace({...run,brace:true})).toBeCloseTo(2.4)
  expect(pace(run)).toBeCloseTo(5.5)
  expect(pace({...run,sprint:true})).toBeCloseTo(7.8)
})

it('슛을 차기 전에는 목표를 미리 읽지 않고, 늦은 다이빙은 먼 공을 놓친다',()=>{
  const before=create(91)
  const other=copy(before)
  other.play={...before.play,target:v(3.4,2.2,0)}
  const pad={...idle,move:saves.dive,x:1,side:1}
  tick(before,pad)
  tick(other,pad)
  expect(before.keeper).toEqual(other.keeper)
  expect(before.keeper.travel?.height).toBeUndefined()
  const late=create(91)
  late.time=4
  late.ball={p:v(3.2,1,3),u:v(0,0,-20),spin:0,lift:0}
  tick(late,pad)
  for(let i=1;i<30&&late.finish<0;i++)tick(late)
  expect(late.results).toEqual(['goal'])
})

it('이동한 골키퍼를 기준으로 다이빙 거리를 정한다',()=>{
  const s=create(91)
  s.keeper.x=1.6
  s.time=4
  s.ball={p:v(3.2,1,8.4),u:v(0,1.8,-20),spin:0,lift:0}
  tick(s,{...idle,move:saves.dive,x:1,side:1})
  expect(s.keeper.action).toBe('short')
  for(let i=1;i<100&&s.finish<0;i++)tick(s)
  expect(s.results).toEqual(['catch'])
})
