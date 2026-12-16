import {expect,it} from 'vitest'
import {distance,guardPose,rest} from './anatomy.ts'
import {GRAVITY,R,len,v} from './constants.ts'
import {create,fly,idle,saves,tick} from './match.ts'

it.each([3,4])('공중에서 수평 속도와 중력 가속도를 유지한다 (자세 %i)',move=>{
  for(const action of [undefined,'long'] as const){
    const pose=(age:number)=>{
      const g={...rest(),move,side:1,age,action,travel:action?{lateral:2.8,depth:.24}:undefined}
      g.x=distance(g)
      return guardPose(g).hip
    }
    const h=.05
    for(const t of [.24,.39,.58]){
      const a=pose(t-h),b=pose(t),c=pose(t+h)
      expect((c.y-2*b.y+a.y)/h**2).toBeCloseTo(-GRAVITY,6)
      expect(c.x-b.x).toBeCloseTo(b.x-a.x,7)
      expect((c.x-b.x)/h).toBeLessThanOrEqual(6.651)
    }
  }
})

it('가속과 감속은 이동 방향에 관계없이 제한된다',()=>{
  for(const z of [0,1]){
    const s=create(7)
    const run={...idle,x:1,z,sprint:true}
    for(let i=0;i<12;i++)tick(s,run)
    const speed=()=>Math.hypot(s.keeper.vx,s.keeper.vz)
    expect(speed()).toBeCloseTo(8.6*.2)
    tick(s,{...run,x:-1,z:-z})
    expect(speed()).toBeCloseTo(8.6*.2-10/60)
    expect(s.keeper.vx).toBeGreaterThan(0)
  }
})

it('잔디에 닿으면 에너지가 줄고 구를 때 이동 거리만큼 회전한다',()=>{
  const ball={p:v(0,R,6),u:v(3,-4,-10),spin:0,lift:0}
  const speed=len(ball.u)
  expect(fly(ball)).toBe(true)
  expect(ball.u.y).toBeGreaterThan(0)
  expect(len(ball.u)).toBeLessThan(speed)
  const s=create(6)
  s.time=2;s.ball={...ball,p:v(0,R,6),u:v(3,0,-4)}
  tick(s)
  expect(s.ball.rotation!.x).toBeCloseTo((s.ball.p.z-6)/R,7)
  expect(s.ball.rotation!.z).toBeCloseTo(-s.ball.p.x/R,7)
})

it('좌우 반전한 슛은 더 가까운 장갑에 맞고 대칭으로 튕긴다',()=>{
  function shot(side:number){
    const s=create(55)
    s.time=4;s.ball={p:v(side*3.2,2.05,8.4),u:v(0,1.8,-20),spin:0,lift:0}
    tick(s,{...idle,side,x:side,move:saves.dive})
    for(let i=0;i<40&&s.contact<0;i++)tick(s)
    expect(s.contact).toBeGreaterThan(0)
    expect(len(s.ball.u)).toBeLessThan(20)
    return s.ball.u
  }
  const a=shot(1),b=shot(-1)
  expect(a.x).toBeCloseTo(-b.x,6)
  expect(a.y).toBeCloseTo(b.y,6)
  expect(a.z).toBeCloseTo(b.z,6)
})
