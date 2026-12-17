import {expect,it} from 'vitest'
import {logic,type Action} from './logic.ts'
import {collide,create,copy,fly,idle,launch,saves,score,tick,type Match} from './match.ts'
import {guardPose,rest,strikerPose} from './anatomy.ts'
import {len,sub,v,R,WIDTH,HEIGHT} from './constants.ts'
import {Input,defaults,valid,preferences,save} from './controls.ts'
import {Session} from './session.ts'
import {player,football} from './kit.ts'

const ctx={now:0,startedAt:0,deadline:null}
it('서버가 입력을 재계산하면 로컬 경기의 20개 결과와 모든 좌표가 일치한다',()=>{
  const puzzle=logic.pickPuzzle(()=>.314,{dist:'mid'})
  const start=logic.initState(puzzle,ctx)
  let server=start
  const game=new Session(start,{...defaults,audio:false},a=>{
    const out=logic.apply(puzzle,server,a as Action,ctx)
    if('error' in out)throw Error(out.error)
    server=out.state
  })
  game.change('live')
  while(!game.s.done && game.s.tick<12000){
    game.look(.017,-.02)
    if(game.s.time===7)game.pad.press(defaults,game.s.round%4+1)
    game.advance()
  }
  expect(game.s.results.length).toBe(20)
  expect(server).toEqual(game.s)
  expect(start.tick).toBe(0)
  expect(score(server)).toBeLessThanOrEqual(1000)
  expect(game.archive).toHaveLength(20)
  expect(game.archive.every(clip=>clip.length>60)).toBe(true)
})
it('조작 데이터의 누락, 범위 초과, 비정수 및 과도한 길이를 거절한다',()=>{
  const puzzle=logic.pickPuzzle(()=>.1,{})
  for(const runs of [[],[1],[1,0,0,8,0,0,0],[1,0,0,5,0,3,0],[1.1,0,0,1,1,0,0],
    [1,0,0,0,1,0,0],[601,0,0,0,0,1,0],[1,1000,0,0,0,0,0],[1,0,0,0,0,0,3143],[1,0,0,0,0,0,-.5]]){
    expect(logic.apply(puzzle,create(1),{type:'play',runs},ctx)).toEqual({error:'invalid_input'})
  }
})
it('두 이동 모드에서 키를 누른 시점의 방향을 보존하고 좌우 동시 입력을 중립으로 처리한다',()=>{
  for(const mode of ['WASD','방향키'] as const){
    const [l,r]=mode==='WASD'?['KeyA','KeyD']:['ArrowLeft','ArrowRight']
    const cfg={...defaults,mode}
    const pad=new Input()
    pad.held.add(l);pad.press(cfg,3);pad.held.add(r)
    expect(pad.next(cfg).side).toBe(-1)
    pad.press(cfg,1)
    expect(pad.next(cfg).side).toBe(0)
    pad.held.delete(l);pad.press(cfg,2);pad.held.clear()
    expect(pad.next(cfg).side).toBe(1)
    expect(pad.next(cfg).move).toBe(0)
    expect(valid(l,mode)).toBe(false)
  }
  save({...defaults,codes:['KeyJ','KeyK','KeyL']})
  expect(preferences().codes).toEqual(['KeyJ','KeyK','KeyL','Digit4'])
  save(defaults)
})
it('12개 자세에서 시각 메시와 판정은 같은 손 좌표를 쓴다',()=>{
  const rig=player(true)
  for(const side of [-1,0,1])for(const move of [1,2,3,4]){
    const g={...rest(),side,move,age:[0,.32,.22,.37,.34][move]}
    const body=guardPose(g)
    rig.draw(body)
    for(const arm of body.arms){
      expect(collide(body,arm.end)?.hand).toBe(true)
      const data=rig.mesh.instanceMatrix.array
      let found=false
      for(let i=0;i<rig.mesh.count;i++){
        const a=i*16+12
        if(len(sub(arm.end,v(data[a],data[a+1],data[a+2])))<1e-5)found=true
      }
      expect(found).toBe(true)
    }
    const y=body.arms[0].end.y
    if(move===1)expect(y).toBeLessThan(.45)
    if(move===2)expect(y).toBeGreaterThan(.55)
    if(move===3)expect(y).toBeGreaterThan(2)
    expect(Array.from(rig.mesh.instanceMatrix.array).every(Number.isFinite)).toBe(true)
  }
  expect(football().geometry.getAttribute('position').count).toBeGreaterThan(100)
})
it('정면 로우·하이·미들는 캐칭, 컬랩스는 블로킹으로 판정한다',()=>{
  for(const move of [1,2,3,4]){
    const s=create(move)
    s.time=8;s.keeper={...rest(),move,age:[0,.3,.19,.32,.27][move]}
    const body=guardPose({...s.keeper,age:s.keeper.age+1/60})
    const point=body.arms[0].end
    s.ball={p:v(0,move===2?.75:point.y,move===2?1.18:point.z+.1),u:v(0,0,-15),spin:0,lift:0}
    for(let j=0;j<4&&s.finish<0&&s.contact<0;j++)tick(s)
    expect(s.event).toBe(move===2?'glove':'catch')
  }
})
it('양발 슈팅은 발끝에 공이 있고 네 구종 모두 목표를 통과한다',()=>{
  const kinds=new Set(),feet=new Set()
  for(let i=0;i<100;i++){
    const k=create(137*i+4).play,b=launch(k)
    const body=strikerPose(k,0)
    const boot=body.legs[k.foot===1?1:0].end
    expect(Math.abs(len(sub(k.origin,boot))-.21)).toBeLessThan(.022)
    kinds.add(k.kind);feet.add(k.foot)
    let top=0
    for(let j=0;j<Math.round(k.seconds*240);j++){fly(b);top=Math.max(top,b.p.y)}
    expect(Math.abs(b.p.x-k.target.x)).toBeLessThan(.1)
    expect(Math.abs(b.p.z)).toBeLessThan(.11)
    expect(b.p.y).toBeLessThan(HEIGHT)
    if(k.kind==='skip')expect(top).toBeLessThan(.23)
    if(k.kind==='lob')expect(b.u.y).toBeLessThan(0)
  }
  expect(feet.size).toBe(2);expect(kinds.size).toBe(4)
})
it('골대와 크로스바는 공을 튕기고 골은 공 전체가 넘어가야 인정된다',()=>{
  for(const p of [v(WIDTH,1,.21),v(0,HEIGHT,.21),v(0,1,.22)]){
    const s=create(12)
    s.time=2;s.keeper.x=-6
    s.ball={p:{...p},u:v(0,0,-16),spin:0,lift:0}
    tick(s)
    if(p.x||p.y===HEIGHT){expect(s.event).toBe('post');expect(s.ball.u.z).toBeGreaterThan(0)}
    else{expect(s.ball.p.z).toBeGreaterThan(-R);expect(s.finish).toBe(-1);tick(s);expect(s.event).toBe('goal')}
  }
})
it('전진하면 슈터가 칩슛을 선택하며 이전 프레임은 변하지 않는다',()=>{
  const s=create(3,'near')
  s.keeper.z=3;s.time=-29
  const prev=copy(s)
  tick(s)
  expect(s.play.kind).toBe('lob')
  expect(prev.time).toBe(-29)
  expect(prev.play).not.toBe(s.play)
})
it('복기 중에는 경기가 멈추고 재생 위치를 바꿔도 새로운 입력이 생기지 않는다',()=>{
  const data:unknown[]=[]
  const g=new Session(create(8),{...defaults,audio:false},a=>data.push(a))
  g.change('live')
  while(g.s.round===0)g.advance()
  g.change('pause')
  const before=copy(g.s),n=data.length
  g.replay(0)
  const view={render:(m:Match)=>expect(m.round).toBe(0),dispose(){}}
  g.frame(100,view);g.frame(200,view)
  expect(g.cursor).toBeCloseTo(3)
  g.playing=false;g.cursor=6;g.frame(500,view)
  expect(g.s).toEqual(before);expect(data.length).toBe(n)
})
it('세컨드 볼은 같은 공격 안에서 끝나며 한 골만 계산한다',()=>{
  const s=create(5)
  s.round=1;s.partner=v(.1,R,6);s.time=52;s.tick=200;s.contact=154
  s.ball={p:v(0,R,6),u:v(),spin:0,lift:0}
  tick(s,idle)
  expect(s.retry).toBe(true)
  for(let i=0;i<300&&s.finish<0;i++)tick(s)
  expect(s.results).toHaveLength(1)
})

it('일시 정지하면 수비 토글은 유지하고 질주와 공 보기, 대기 중인 다이빙은 해제한다',()=>{
  const game=new Session(create(4),{...defaults,audio:false},()=>{})
  game.change('live')
  const pad=game.pad
  expect(pad.read(defaults).brace).toBe(false)
  pad.toggleDefense(defaults)
  expect(pad.read(defaults)).toMatchObject({brace:true,sprint:false})
  pad.held.add('ShiftLeft')
  expect(pad.read(defaults)).toMatchObject({brace:false,sprint:true})
  pad.held.add('KeyR')
  expect(game.focusBall).toBe(true)
  pad.press(defaults,saves.dive)
  game.change('pause')
  game.change('live')
  expect(game.focusBall).toBe(false)
  expect(pad.next(defaults)).toMatchObject({move:0,brace:true,sprint:false})
  pad.toggleDefense(defaults)
  expect(pad.read(defaults).brace).toBe(false)
  expect(pad.read({...defaults,scheme:'height'}).brace).toBe(true)
})

it('질주 중에 수비 자세를 전환하면 질주를 끝낼 때 새 선택을 적용한다',()=>{
  const pad=new Input()
  pad.held.add('ShiftRight')
  pad.toggleDefense(defaults)
  expect(pad.read(defaults)).toMatchObject({brace:false,sprint:true})
  pad.held.delete('ShiftRight')
  expect(pad.read(defaults).brace).toBe(true)
  pad.held.add('ShiftRight')
  pad.toggleDefense(defaults)
  pad.held.delete('ShiftRight')
  expect(pad.read(defaults).brace).toBe(false)
})

it('터치 스틱은 정지 시 자동 수비하고 물리 키보드로도 자세를 전환할 수 있다',()=>{
  const pad=new Input()
  pad.touch=true
  expect(pad.read(defaults).brace).toBe(true)
  pad.x=.6
  expect(pad.read(defaults).brace).toBe(false)
  pad.x=0
  pad.toggleDefense(defaults)
  expect(pad.read(defaults).brace).toBe(false)
  pad.toggleDefense(defaults)
  expect(pad.read(defaults).brace).toBe(true)
})

it('통합 다이빙과 태클, 질주가 서버 재생에서도 동일하게 적용된다',()=>{
  const initial=create(52),puzzle={seed:52,range:'mix' as const}
  let server=initial
  const game=new Session(initial,{...defaults,audio:false},a=>{
    const out=logic.apply(puzzle,server,a as Action,ctx)
    if('error' in out)throw Error(out.error)
    server=out.state
  })
  game.change('live')
  game.pad.held.add('ShiftLeft')
  game.pad.held.add('KeyD')
  for(let i=0;i<40;i++)game.advance()
  expect(game.s.keeper.vx).toBeGreaterThan(5.5)
  game.pad.clear()
  game.pad.toggleDefense(defaults)
  game.advance()
  expect(game.s.keeper.brace).toBe(true)
  const actions=new Set()
  while(!game.s.done && game.s.tick<12000){
    if(game.s.time===5){
      game.pad.x=Math.sign(game.s.play.target.x)
      game.pad.press(defaults,game.s.round%3===2?saves.tackle:saves.dive)
      game.pad.x=0
    }
    game.advance()
    if(game.s.keeper.action)actions.add(game.s.keeper.action)
  }
  expect(actions).toEqual(new Set(['short','long','tackle']))
  expect(game.s.results.length).toBe(20)
  expect(server).toEqual(game.s)
})
