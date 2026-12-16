import {expect,it} from 'vitest'
import {Tracking} from './tracking.ts'
import {v} from './constants.ts'

it.each([true,false])('tracking remains forward and frame-rate independent (eyes %s)',eyes=>{
  const eye=eyes?v(0,1.6,1):v(0,3.34,-3)
  const simulate=(hz:number)=>{
    const cam=new Tracking()
    cam.follow(eye,v(0,.1,12),eyes,0,0)
    cam.follow(eye,v(3,2,6),eyes,0,1/hz)
    expect(cam.yaw).toBeGreaterThan(0)
    expect(cam.yaw).toBeLessThan(.12)
    for(let i=1;i<hz/2;i++)cam.follow(eye,v(3,2,6),eyes,0,1/hz)
    const x=cam.yaw
    cam.follow(eye,v(-4,0,-2),eyes,0,1/hz)
    expect(cam.yaw).toBe(x)
    cam.follow(eye,v(-3,1,10),eyes,1,0)
    expect(cam.yaw).toBeLessThan(0)
    return x
  }
  expect(simulate(30)).toBeCloseTo(simulate(120),8)
})
