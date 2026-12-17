import {expect,it} from 'vitest'
import {distance,forwardStep,guardPose} from './anatomy.ts'
import {HEIGHT,PIPE,R,WIDTH,len,rotateYaw,sub,v} from './constants.ts'
import {firstContact,status} from './session.ts'
import {collide,copy,create,idle,keeperFrame,saves,tick} from './match.ts'

it.each([-1,1])('몸이 돌아간 상태에서 측면으로 뛰어 캐칭하고 두 손으로 공을 유지한다 (%i)',side=>{
  const yaw=side*.61
  const s=create(55)
  s.time=4
  s.keeper.z=3
  const start={...s.keeper}
  s.ball={p:rotateYaw(v(side*1.6,1,10.54),yaw,start),u:rotateYaw(v(0,1.8,-20),yaw),spin:0,lift:0}
  tick(s,{...idle,move:saves.dive,side,x:side,yaw})
  for(let i=0;i<38;i++)tick(s,{...idle,yaw:-yaw})
  expect(s.results).toEqual(['catch'])
  expect(s.keeper.yaw).toBe(yaw)
  const local=rotateYaw(guardPose(s.keeper).hip,-yaw,start)
  expect(local.x*side).toBeGreaterThan(.35)
  expect(local.x*side).toBeCloseTo(distance(s.keeper),6)
  expect(local.z-start.z).toBeCloseTo(forwardStep(s.keeper),6)
  const body=guardPose(s.keeper,1)
  for(const arm of body.arms)expect(len(sub(s.ball.p,arm.end))).toBeCloseTo(R+.025,4)
})

it('마우스로 뒤쪽을 지날 때 리플레이가 한 바퀴 역회전하지 않는다',()=>{
  const s=create(4)
  tick(s,{...idle,yaw:3.13})
  const prev=copy(s)
  tick(s,{...idle,yaw:-3.13})
  expect(keeperFrame(prev,s,.5).g.yaw).toBeCloseTo(Math.PI,6)
})

it('먼 슛을 장갑으로 쳐내면 골대 옆이나 위로 나간다',()=>{
  let wide=0,high=0,retries=0
  for(const side of [-1,1])for(const x of [2.3,2.4,2.6,2.8,3,3.1,3.2,3.3]){
    for(const y of [.17,.55,1,1.4,1.8,2.05])for(const speed of [16,20,24]){
      const s=create(55)
      s.time=4
      s.round=1 // Supporting striker can take the loose ball.
      s.ball={p:v(side*x,y,1.4+speed*.35),u:v(0,1.8,-speed),spin:0,lift:0}
      tick(s,{...idle,x:side,side,move:saves.dive})
      let parried=false
      while(s.tick<240&&s.finish<0){
        tick(s)
        if(!parried&&s.keeper.parry){
          parried=true
          expect(s.ball.u.z).toBeLessThan(0)
          expect(s.ball.u.x*side).toBeGreaterThan(0)
          expect(len(s.ball.u)).toBeLessThan(speed)
        }
      }
      if(s.retry)retries++
      if(!parried)continue
      expect(s.retry).toBe(false)
      expect(s.results).toEqual(['parry'])
      expect(s.ball.p.z).toBeLessThan(-R)
      if(s.ball.p.y>HEIGHT+PIPE+R)high++
      else{
        expect(s.ball.p.x*side).toBeGreaterThan(WIDTH+PIPE+R)
        wide++
      }
    }
  }
  expect(high).toBeGreaterThan(0)
  expect(wide).toBeGreaterThan(0)
  expect(retries).toBe(0)
})

it('타이밍이 어긋나 팔에 맞고 앞으로 흐른 공은 다시 찰 수 있다',()=>{
  const s=create(55)
  s.round=1
  s.time=4
  s.ball={p:v(2.8,1,1.4+16*.42),u:v(0,1.8,-16),spin:0,lift:0}
  tick(s,{...idle,x:1,side:1,move:saves.dive})
  while(s.tick<60&&!s.impact)tick(s)
  expect(s.impact?.surface).toBe('arm')
  expect(s.ball.u.z).toBeGreaterThan(0)
  while(s.tick<150&&!s.retry&&s.finish<0)tick(s)
  expect(s.retry).toBe(true)
})

it.each([[0,R],[0,.6],[.65,.8],[-.65,.8],[.9,R],[-.9,R],[2.4,1],[-2.4,1]])(
  '정면과 근거리에서 공을 지나치지 않고 첫 접촉을 같은 위치로 복기한다 (%f, %f)',(x,y)=>{
    const s=create(55)
    s.time=4
    s.ball={p:v(x,y,8.4),u:v(0,y===R?0:1.8,-20),spin:0,lift:0}
    const frames=[copy(s)],side=Math.sign(x)
    while(s.tick<90&&s.finish<0){
      tick(s,s.tick?idle:{...idle,move:saves.dive,x:side,side})
      frames.push(copy(s))
    }
    expect(s.results).toEqual([Math.abs(x)<1?'catch':'parry'])
    const impact=firstContact(frames)!
    expect(impact.label).toBe('손바닥')
    expect(status(s).contact).toBe(impact.label)
    const i=Math.floor(impact.cursor)
    const frame=keeperFrame(frames[i],frames[Math.min(i+1,frames.length-1)],impact.cursor-i)
    expect(len(sub(frame.p,s.impact!.p))).toBeLessThan(1e-6)
    expect(collide(guardPose(frame.g,frame.hold),frame.p)?.surface).toBe('palm')
  })

it('공을 차는 틱에 다이빙하면 발을 떠난 공만 참조한다',()=>{
  const s=create(91)
  s.time=-1
  const before=copy(s)
  tick(s,{...idle,x:1,side:1,move:saves.dive})
  expect(s.keeper.travel?.height).toBeDefined()
  expect(s.event).toBe('strike')
  expect(firstContact([before,s])).toBeUndefined()
})
