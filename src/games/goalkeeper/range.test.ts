import {expect,it} from 'vitest'
import {guardPose} from './anatomy.ts'
import {R,v} from './constants.ts'
import {append} from './controls.ts'
import {logic} from './logic.ts'
import {copy,create,idle,saves,tick,type Pad} from './match.ts'

function flight(x:number,y:number,move:number,side=Math.sign(x)){
  const s=create(55)
  s.time=4
  s.ball={p:v(x,y,8.4),u:v(0,1.8,-20),spin:0,lift:0}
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
  it.each([[.17,1],[1,4],[2.05,3]])('좌우 '+side+' 방향에서 높이 %f에 맞춰 자세 %d를 고르고 사거리를 구별한다',(height,pose)=>{
    const near=flight(side*1.6,height,saves.short)
    expect(near.pose).toMatchObject({action:'short',move:pose,side})
    expect(near.results).toEqual(['catch'])
    expect(flight(side*3.2,height,saves.short).results).toEqual(['goal'])
    const far=flight(side*3.2,height,saves.long)
    expect(far.pose).toMatchObject({action:'long',move:pose,side})
    expect(far.results).toEqual(['parry'])
    expect(flight(side*3.2,height,saves.long,-side).results).toEqual(['goal'])
  })
}

it('정면에서 양손이 닿아도 긴 선방은 공을 쳐낸다',()=>{
  expect(flight(0,1,saves.short).results).toEqual(['catch'])
  expect(flight(0,1,saves.long).results).toEqual(['parry'])
})

it('발 또는 하체에 맞은 공은 짧은 다이빙에서도 캐칭하지 않는다',()=>{
  const s=create(47)
  s.time=4
  tick(s,{...idle,move:saves.short,side:1})
  const boot=guardPose({...s.keeper,age:2/60}).legs[0].end
  s.ball={p:{...boot},u:v(0,0,-1),spin:0,lift:0}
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
  for(const move of [saves.short,saves.long]){
    const front=travel(move,0,1),back=travel(move,0,-1)
    expect(front.z).toBeGreaterThan(3.5)
    expect(back.z).toBeLessThan(3.5)
    expect(front.z-3.5).toBeCloseTo(3.5-back.z)
    const diagonal=travel(move,-1,1)
    expect(diagonal.x).toBeLessThan(0)
    expect(diagonal.z-3.5).toBeCloseTo(-diagonal.x)
    expect(diagonal.z).toBeLessThan(front.z)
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
    for(let i=0;i<15;i++)tick(s,p)
    return Math.hypot(s.keeper.vx,s.keeper.vz)
  }
  const run={...idle,x:1,z:1}
  expect(pace({...run,brace:true})).toBeCloseTo(2.4)
  expect(pace(run)).toBeCloseTo(5.5)
  expect(pace({...run,sprint:true})).toBeCloseTo(7.8)
})
