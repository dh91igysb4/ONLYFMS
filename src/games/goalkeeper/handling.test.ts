import {expect,it} from 'vitest'
import {guardPose,rest} from './anatomy.ts'
import {add,dot,len,mix,sub,unit,v} from './constants.ts'
import {copy,create,idle,keeperFrame,saves,tick,collide} from './match.ts'

function flight(x:number,y:number,z=8.4,vy=1.8){
  const s=create(55)
  s.time=4
  s.ball={p:v(x,y,z),u:v(0,vy,-20),spin:0,lift:0}
  const side=Math.sign(x),move=x?saves.dive:saves.tackle
  const frames=[copy(s)]
  do{
    tick(s,s.tick?idle:{...idle,x:side,side,move})
    frames.push(copy(s))
  }while(s.keeper.move&&s.tick<100)
  return frames
}
function contact(x:number,y:number){
  const frames=flight(x,y),i=frames.findIndex(f=>f.impact)
  const {phase,p}=frames[i].impact!
  const sample=keeperFrame(frames[i-1],frames[i],phase)
  expect(len(sub(sample.p,p))).toBeLessThan(1e-6)
  return {...guardPose(sample.g,sample.hold),ball:sample.p}
}

it.each([-1,1])('로우 캐칭에서 아래 손은 공 뒤에, 위 손은 공 위에 놓인다 (%i)',side=>{
  const b=contact(1.6*side,.17),bottom=side>0?1:0,top=1-bottom
  expect(b.arms[bottom].end.y).toBeLessThan(b.ball.y)
  expect(b.arms[top].end.y).toBeGreaterThan(b.ball.y)
  expect(b.gloves![bottom].palm.z).toBeGreaterThan(.9)
  expect(b.gloves![top].palm.y).toBeLessThan(-.65)
})

it.each([-1,1])('먼 슛은 높이에 따라 다른 팔을 뻗고 반대쪽 팔은 접는다 (%i)',side=>{
  for(const y of [1,2.05]){
    const b=contact(side*3.2,y),lead=(side>0)===(y===1)?1:0
    const save=b.arms[lead],support=b.arms[1-lead]
    expect(len(sub(b.ball,save.end))).toBeLessThan(.21)
    expect(len(sub(b.ball,support.end))).toBeGreaterThan(.32)
    expect(len(sub(save.end,save.joint))).toBeGreaterThan(len(sub(support.end,support.joint)))
    expect(b.gloves![lead].palm.z).toBeGreaterThan(.85)
    expect(b.gloves![lead].grip).toBeCloseTo(0)
  }
})

it.each([[1.6,.17],[1.32,.88,5.2,1],[1.6,1],[1.6,2.05],[3.2,1],[3.2,2.05],[0,.11,8.4,0]])(
  '다이빙 중 관절 길이와 손목 각도를 유지하고 잡은 공은 양손 사이에 남는다 (%f, %f)',(x,y,z=8.4,vy=1.8)=>{
    const frames=flight(x,y,z,vy)
    const end=frames[frames.length-1]
    expect(end.results[0]).toBe(x===3.2?'parry':'catch')
    let last=guardPose(rest())
    for(let i=1;i<frames.length;i++){
      const {g,hold,p}=keeperFrame(frames[i-1],frames[i],1)
      const pose=guardPose(g,hold)
      expect(dot(pose.forward,sub(pose.chest,pose.hip))).toBeCloseTo(0,6)
      for(const [j,arm] of pose.arms.entries()){
        const {fingers,palm,grip}=pose.gloves![j]
        expect(len(fingers)).toBeCloseTo(1,6)
        expect(len(palm)).toBeCloseTo(1,6)
        expect(dot(palm,fingers)).toBeCloseTo(0,6)
        expect(dot(fingers,unit(sub(arm.end,arm.mid)))).toBeGreaterThan(.57)
        expect(dot(palm,last.gloves![j].palm)).toBeGreaterThan(.80)
        expect(len(sub(arm.end,arm.mid))).toBeCloseTo(.365,5)
        expect(len(sub(arm.mid,arm.joint))).toBeCloseTo(.365,5)
        expect(arm.mid.y).toBeGreaterThan(.086)
        expect(add(arm.end,fingers,.145).y).toBeGreaterThan(.035)
        if(hold>.7){
          expect(grip).toBeGreaterThan(.6)
          expect(len(sub(p,arm.end))).toBeCloseTo(.135,4)
        }
      }
      if(hold>.7){
        const center=mix(pose.arms[0].end,pose.arms[1].end,.5)
        const chord=sub(pose.arms[1].end,pose.arms[0].end)
        expect(dot(chord,sub(p,center))).toBeCloseTo(0,5)
        expect(p.y).toBeGreaterThanOrEqual(.11)
      }
      last=pose
    }
  })

it('손바닥 앞면과 손등을 구분하고 장갑에서 떨어진 공을 잡지 않는다',()=>{
  const b=guardPose({...rest(),move:4,age:.3}),arm=b.arms[1],normal=b.gloves![1].palm
  expect(collide(b,add(arm.end,normal,.135))?.hand).toBe(true)
  expect(collide(b,add(arm.end,normal,-.135))?.hand).toBe(false)
  expect(collide(b,add(arm.end,normal,.22))).toBeUndefined()
})
