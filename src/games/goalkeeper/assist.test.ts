import {expect,it} from 'vitest'
import {Input,defaults as base,append} from './controls.ts'
import {copy,create,tick,type Match} from './match.ts'
import {logic} from './logic.ts'
import {v} from './constants.ts'

const defaults={...base,scheme:'height' as const}

function shot(x:number,y:number,z=8.4,vy=1.8){
  const s=create(55)
  s.time=4
  s.ball={p:v(x,y,z),u:v(0,vy,-20),spin:0,lift:0}
  return s
}

// Record the resolved action and replay the entire flight through the scoring logic.
function play(s:Match,button:number,side:number,move:number){
  const initial=copy(s),pad=new Input(),runs:number[]=[]
  pad.held.add(side<0?'KeyA':'KeyD')
  pad.action(defaults,button,s)
  pad.held.clear()
  expect(s).toEqual(initial)
  for(let i=0;i<100&&s.finish<0;i++){
    const input=pad.next(defaults)
    if(i===0)expect(input).toMatchObject({side,move})
    append(runs,input)
    tick(s,input)
  }
  const replay=logic.apply({seed:55,range:'mix'},initial,{type:'play',runs},{now:0,startedAt:0,deadline:null})
  expect(replay).toEqual({state:s})
  return s.results[0]
}

for(const side of [-1,1]){
  for(const button of [0,2]){
    it('허리 높이 슛은 두 입력 모두 먼 쪽은 미들, 가까운 쪽은 컬랩스로 막는다 '+side+'/'+button,()=>{
      expect(play(shot(side*2.8,1),button,side,4)).toBe('catch')
      expect(play(shot(side*1.4,1,4.4,1),button,side,2)).toBe('catch')
    })
  }
  it('낮거나 높은 슛은 높이를 맞춰야 막을 수 있다 '+side,()=>{
    const low=()=>shot(side*2.6,.17),high=()=>shot(side*2.6,2.05)
    expect(play(low(),0,side,1)).toBe('catch')
    expect(play(low(),2,side,3)).toBe('goal')
    expect(play(high(),2,side,3)).toBe('parry')
    expect(play(high(),0,side,1)).toBe('goal')
  })
}

it('보정은 공의 현재 위치만 보지 않고 실제 낙차까지 반영한다',()=>{
  const pad=new Input(),s=shot(2.8,1.85,6,-2.6)
  pad.x=1
  pad.action(defaults,0,s)
  expect(pad.next(defaults)).toMatchObject({side:1,move:4})
  s.ball.u.y=1
  pad.action(defaults,0,s)
  expect(pad.next(defaults)).toMatchObject({side:1,move:1})
})

it('무입력, 슛 전, 멀어지는 공은 방향이나 높이를 대신 고르지 않는다',()=>{
  const pad=new Input(),s=shot(-2.8,1)
  expect(pad.next(defaults).move).toBe(0)
  s.time=-1
  pad.action(defaults,0,s)
  expect(pad.next(defaults)).toMatchObject({side:0,move:1})
  s.time=4
  s.ball.u.z=20
  pad.action(defaults,2,s)
  expect(pad.next(defaults)).toMatchObject({side:0,move:3})
  expect(play(shot(-2.8,1),0,1,4)).toBe('goal')
})

it('수동 모드는 기존 미들, 컬랩스, Shift 로우, Space 하이 입력을 유지한다',()=>{
  const pad=new Input(),s=shot(-2.8,1),cfg={...defaults,scheme:'manual' as const}
  pad.action(cfg,0,s)
  expect(pad.next(cfg).move).toBe(4)
  pad.action(cfg,2,s)
  expect(pad.next(cfg).move).toBe(2)
  pad.action(cfg,0,s,true)
  expect(pad.next(cfg).move).toBe(1)
  pad.held.add('Space')
  pad.action(cfg,0,s)
  expect(pad.next(cfg).move).toBe(3)
})
