import {expect,it} from 'vitest'
import {distance,forwardStep,guardPose,rest,duration} from './anatomy.ts'
for(const move of [1,2,3,4]){
  it('dive '+move+' travels continuously on both sides and recovers',()=>{
    const g={...rest(),move,side:1}
    let last=0
    for(let i=0;i<=100;i++){
      g.age=duration(g)*i/100
      g.x=distance(g);g.z=.86+forwardStep(g)
      expect(g.x).toBeGreaterThanOrEqual(last-1e-9)
      expect(g.x-last).toBeLessThan(.1)
      last=g.x
      const a=guardPose(g),b=guardPose({...g,x:-g.x,side:-1})
      expect(a.hip.y).toBeGreaterThan(.25)
      for(const j of [0,1]){
        for(const part of ['arms','legs'] as const){
          const u=a[part][j].end,w=b[part][1-j].end
          expect(u.x).toBeCloseTo(-w.x)
          expect(u.y).toBeCloseTo(w.y)
          expect(u.y).toBeGreaterThan(.08)
        }
      }
    }
    expect(last).toBeCloseTo([0,1.69,.88,2.56,2.64][move])
    expect(guardPose(g).hip.y).toBeCloseTo(.87)
    expect(guardPose(g).head.z).toBeCloseTo(guardPose({...g,move:0,side:0}).head.z)
  })
}

import {create,idle,tick} from './match.ts'
for(const side of [-1,1]){
  it('waist-height shot on side '+side+' is parried by the arm or caught with both gloves',()=>{
    for(const x of [2.4,2.8,3]){
      const s=create(12)
      s.time=1
      s.ball={p:{x:side*x,y:1,z:8.4},u:{x:0,y:1.8,z:-20},spin:0,lift:0}
      tick(s,{...idle,move:4,side})
      for(let i=0;i<100&&s.finish<0;i++)tick(s)
      expect(s.results[0]).toBe(x===2.4?'parry':'catch')
      if(x!==2.4)expect(Math.abs(s.ball.p.y-1)).toBeLessThan(.05)
    }
  })
}

import {len,sub,v} from './constants.ts'
function incoming(x:number,y:number,side:number,move=4){
  const s=create(12)
  s.time=1
  s.ball={p:v(x,y,8.4),u:v(0,1.8,-20),spin:0,lift:0}
  tick(s,{...idle,move,side})
  for(let i=1;i<20;i++)tick(s)
  return s
}
for(const side of [-1,1]){
  it('손끝에 닿은 공만 쳐 내고 손이 닿지 않는 더 먼 공은 통과한다 '+side,()=>{
    const tip=incoming(side*3.12,1,side),far=incoming(side*3.32,1,side)
    for(const s of [tip,far]){
      for(let i=0;i<80&&s.finish<0;i++)tick(s)
    }
    expect(tip.results[0]).toBe('parry')
    expect(far.results[0]).toBe('goal')
  })
  it('같은 미들 다이빙에서도 공 높이에 맞게 팔꿈치와 장갑만 조절한다 '+side,()=>{
    const low=incoming(side*2.8,.77,side),high=incoming(side*2.8,1.28,side)
    const a=guardPose(low.keeper),b=guardPose(high.keeper)
    expect(a.hip).toEqual(b.hip)
    expect(a.legs).toEqual(b.legs)
    for(const i of [0,1]){
      expect(b.arms[i].end.y-a.arms[i].end.y).toBeGreaterThan(.2)
      for(const arm of [a.arms[i],b.arms[i]]){
        expect(len(sub(arm.end,arm.mid))).toBeCloseTo(.365,5)
        expect(len(sub(arm.mid,arm.joint))).toBeCloseTo(.365,5)
      }
    }
    for(const s of [low,high]){
      for(let i=0;i<60&&s.finish<0;i++)tick(s)
      expect(s.results[0]).toBe('catch')
    }
  })
}
it('반대편 다이빙과 무입력은 자동 선방하지 않는다',()=>{
  for(const s of [incoming(-2.8,1,1),incoming(2.8,1,0,0)]){
    expect(guardPose(s.keeper)).toEqual(guardPose({...s.keeper,reach:undefined}))
    for(let i=0;i<60&&s.finish<0;i++)tick(s)
    expect(s.results[0]).toBe('goal')
  }
})
it('슛 전이나 멀어지는 공에는 손을 유도하지 않는다',()=>{
  for(const time of [-10,3]){
    const s=create(1)
    s.time=time
    s.ball={p:v(0,1,2),u:v(0,0,time<0?-12:12),spin:0,lift:0}
    tick(s,{...idle,move:4})
    expect(s.keeper.reach).toBeUndefined()
  }
})
