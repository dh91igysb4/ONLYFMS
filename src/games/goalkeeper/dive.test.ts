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
