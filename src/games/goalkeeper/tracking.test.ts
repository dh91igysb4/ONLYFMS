import {expect,it} from 'vitest'
import {BallFocus,Tracking} from './tracking.ts'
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

it.each([true,false])('R focus eases into the shot, then returns to manual aim over 200 ms (eyes %s)',eyes=>{
  const eye=v(0,1.5,0),manual=v(-1,1.5,1),ball=v(3,1.5,6)
  for(const hz of [30,120]){
    const focus=new BallFocus()
    expect(focus.aim(eye,manual,ball,eyes,0,0)).toBe(manual)
    const first=focus.aim(eye,manual,ball,eyes,0,1/hz,1/hz)
    expect(first.x).toBeLessThan(0)
    let held=first
    for(let i=2;i<=hz;i++)held=focus.aim(eye,manual,ball,eyes,0,i/hz,1/hz)
    expect(held.x/held.z).toBeCloseTo(.5,5)
    const middle=focus.aim(eye,manual,ball,eyes,0,1.10)
    expect(middle.x).toBeLessThan(held.x)
    expect(middle.x).toBeGreaterThan(-.7)
    expect(focus.aim(eye,manual,ball,eyes,0,1.2)).toBe(manual)
    const changed=v(.42,1.65,1)
    expect(focus.aim(eye,changed,ball,eyes,0,1.3)).toBe(changed)
  }
})
it('a new round, lens switch and reset clear temporary focus immediately',()=>{
  const focus=new BallFocus()
  const eye=v(),manual=v(0,0,1),ball=v(6,2,10)
  focus.aim(eye,manual,ball,true,1,0,.1)
  expect(focus.aim(eye,manual,ball,true,2,.01)).toBe(manual)
  focus.aim(eye,manual,ball,true,2,.02,.1)
  expect(focus.aim(eye,manual,ball,false,2,.03)).toBe(manual)
  focus.aim(eye,manual,ball,false,2,.04,.1)
  focus.reset()
  expect(focus.aim(eye,manual,ball,false,2,.05)).toBe(manual)
})
