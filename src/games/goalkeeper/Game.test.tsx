import {act,fireEvent,render,screen,waitFor} from '@testing-library/react'
import {expect,it,vi} from 'vitest'
import {Game} from './Game.tsx'
import {create} from './match.ts'
import {logic} from './logic.ts'
import {preferences,defaults,save} from './controls.ts'

vi.mock('./stadium.ts',()=>({stadium:async()=>({render(){},dispose(){}})}))
it('실제 키 이벤트, 설정 저장, 일시 정지와 재생을 거쳐 20회 경기를 마친다',async()=>{
  let frame:FrameRequestCallback=()=>{}
  const raf=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{frame=cb;return 1})
  save({...defaults,scheme:'manual',audio:false})
  const send=vi.fn()
  const ui=render(<Game publicState={create(137)} score={null} finished={false} onAction={send} remainingMs={null} error={null} busy={false}/>)
  try{
    const click=(name:string|RegExp)=>fireEvent.click(screen.getByRole('button',{name}))
    await screen.findByRole('button',{name:/킥오프/})
    click('세부 · 4동작');click(/조작 및 경기 설정/);click('방향키');click('미들 키 변경')
    fireEvent.keyDown(window,{code:'Digit2'})
    expect(screen.getByRole('status').textContent).toContain('이미')
    fireEvent.keyDown(window,{code:'KeyQ'})
    expect(preferences().codes[3]).toBe('KeyQ')
    click(/킥오프/)
    act(()=>frame(100))
    fireEvent.keyDown(window,{code:'ArrowRight'})
    fireEvent.keyDown(window,{code:'KeyQ'})
    fireEvent.keyDown(window,{code:'Space'})
    fireEvent.keyUp(window,{code:'ArrowRight'})
    act(()=>frame(130))
    expect(screen.getByText('→ 미들')).toBeTruthy()
    act(()=>{for(let j=1;j<=36;j++)frame(130+200*j)})
    fireEvent.keyDown(window,{code:'Escape'})
    click('직전 장면')
    send.mockClear()
    click('골문 보기')
    fireEvent.input(screen.getByRole('slider'),{target:{value:35}})
    act(()=>frame(8200))
    expect(send).not.toHaveBeenCalled()
    click('닫기');click(/이어 하기/)
    act(()=>{for(let j=0;j<900;j++)frame(8400+j*200)})
    await waitFor(()=>expect(screen.getByText(/FULL TIME/)).toBeTruthy())
    expect(screen.getAllByRole('button')).toHaveLength(20)
  }finally{ui.unmount();raf.mockRestore();save(defaults)}
})

it.each([
  ['','미들'],['Digit1','로우'],['Digit3','하이'],['Digit2','컬랩스']
] as const)('F 토글과 세부 조작 %s + Space 입력',async(mod,label)=>{
  let frame:FrameRequestCallback=()=>{}
  const raf=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{frame=cb;return 1})
  save({...defaults,scheme:'manual',audio:false})
  const ui=render(<Game publicState={create(137)} score={null} finished={false} onAction={()=>{}} remainingMs={null} error={null} busy={false}/>)
  try{
    fireEvent.click(await screen.findByRole('button',{name:/킥오프/}))
    expect(screen.getByText(/준비 ON/)).toBeTruthy()
    fireEvent.keyDown(window,{code:'KeyF'})
    fireEvent.keyDown(window,{code:'KeyF',repeat:true})
    fireEvent.keyUp(window,{code:'KeyF'})
    fireEvent.keyDown(window,{code:'Escape'})
    fireEvent.click(screen.getByRole('button',{name:/이어 하기/}))
    expect(screen.getByText(/준비 OFF/)).toBeTruthy()
    fireEvent.keyDown(window,{code:'KeyF'})
    act(()=>frame(100))
    fireEvent.keyDown(window,{code:'KeyA'})
    if(mod)fireEvent.keyDown(window,{code:mod})
    fireEvent.keyDown(window,{code:'Space'})
    if(mod)fireEvent.keyUp(window,{code:mod})
    fireEvent.keyUp(window,{code:'KeyA'})
    act(()=>frame(140))
    expect(screen.getByText('← '+label)).toBeTruthy()
    expect(screen.getByText(/준비 ON/)).toBeTruthy()
  }finally{ui.unmount();raf.mockRestore();save(defaults)}
})

it.each([
  ['', 'KeyI','미들'],['ShiftLeft','KeyI','로우'],['Space','KeyI','하이'],['ShiftLeft','KeyO','컬랩스']
] as const)('키보드 전용 %s + %s',async(mod,code,label)=>{
  let frame:FrameRequestCallback=()=>{}
  const raf=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{frame=cb;return 1})
  save({...defaults,scheme:'manual',audio:false})
  const ui=render(<Game publicState={create(137)} score={null} finished={false} onAction={()=>{}} remainingMs={null} error={null} busy={false}/>)
  try{
    await screen.findByRole('button',{name:/킥오프/})
    const key=(code:string)=>fireEvent.keyDown(window,{code})
    key('KeyK')
    expect(preferences().keyboard).toBe(true)
    key('Enter')
    key('KeyV')
    expect(preferences().eyes).toBe(false)
    key('Escape')
    key('Enter')
    act(()=>frame(100))
    fireEvent.mouseDown(ui.container.querySelector('.ll-world')!,{button:2})
    key('KeyD')
    if(mod)key(mod)
    key(code)
    fireEvent.keyUp(window,{code:'KeyD'})
    act(()=>frame(140))
    expect(screen.getByText('→ '+label)).toBeTruthy()
  }finally{ui.unmount();raf.mockRestore();save(defaults)}
})

it('전체화면 요청이 거절되어도 경기와 정지 화면을 확대한 채 유지하고 복귀한다',async()=>{
  const ui=render(<Game publicState={create(137)} score={null} finished={false} onAction={()=>{}} remainingMs={null} error={null} busy={false}/>)
  const root=ui.container.querySelector('section')!
  root.requestFullscreen=vi.fn().mockRejectedValue(new Error('unsupported'))
  try{
    fireEvent.click(await screen.findByRole('button',{name:'전체화면'}))
    expect(root.dataset.expanded).toBe('true')
    const start=await screen.findByRole('button',{name:/킥오프/})
    await waitFor(()=>expect(start.hasAttribute('disabled')).toBe(false))
    fireEvent.click(start)
    expect(root.dataset.expanded).toBe('true')
    fireEvent.click(screen.getByRole('button',{name:/정지/}))
    fireEvent.click(screen.getByRole('button',{name:'전체화면 종료'}))
    expect(root.dataset.expanded).toBe('false')
    fireEvent.click(screen.getByRole('button',{name:'전체화면'}))
    fireEvent.keyDown(window,{code:'Escape'})
    expect(root.dataset.expanded).toBe('false')
  }finally{ui.unmount()}
})

it('브라우저에서 전체화면을 종료하면 사이트 레이아웃으로 복귀한다',async()=>{
  const ui=render(<Game publicState={create(137)} score={null} finished={false} onAction={()=>{}} remainingMs={null} error={null} busy={false}/>)
  const root=ui.container.querySelector('section')!
  try{
    fireEvent.click(await screen.findByRole('button',{name:'전체화면'}))
    expect(root.dataset.expanded).toBe('true')
    fireEvent(document,new Event('fullscreenchange'))
    expect(root.dataset.expanded).toBe('false')
  }finally{ui.unmount()}
})

it.each([
  ['mouse',0,'낮게'],['mouse',2,'높게'],
  ['keys',0,'낮게'],['keys',2,'높게'],
  ['touch',0,'낮게'],['touch',2,'높게']
] as const)('두 버튼 조작 · %s %i → %s',async(device,button,label)=>{
  const touch=device==='touch'
  if(touch)Object.defineProperty(navigator,'maxTouchPoints',{value:5,configurable:true})
  let frame:FrameRequestCallback=()=>{}
  const raf=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{frame=cb;return 1})
  save({...defaults,scheme:'height',audio:false,keyboard:device==='keys'})
  const ui=render(<Game publicState={create(73)} score={null} finished={false} onAction={()=>{}} remainingMs={null} error={null} busy={false}/>)
  try{
    const start=await screen.findByRole('button',{name:/킥오프/})
    expect(screen.getByText('높은 다이빙')).toBeTruthy()
    expect(screen.getByText('낮은 다이빙')).toBeTruthy()
    fireEvent.click(start)
    act(()=>frame(100))
    if(touch){
      expect(ui.container.querySelectorAll('.ll-pads button')).toHaveLength(2)
      fireEvent.pointerDown(screen.getByRole('button',{name:label}))
    }else{
      fireEvent.keyDown(window,{code:'KeyA'})
      if(device==='keys')fireEvent.keyDown(window,{code:button===0?'KeyI':'KeyO'})
      else fireEvent.keyDown(window,{code:'Space',shiftKey:button===2})
      fireEvent.keyUp(window,{code:'KeyA'})
    }
    act(()=>frame(130))
    expect(screen.getByText((touch?'정면 ':'← ')+label)).toBeTruthy()
    fireEvent.click(screen.getByRole('button',{name:/정지/}))
    fireEvent.click(screen.getByRole('button',{name:'세부 · 4동작'}))
    expect(preferences().scheme).toBe('manual')
    fireEvent.click(screen.getByRole('button',{name:/이어 하기/}))
    if(touch)expect(screen.getByRole('button',{name:'하이'})).toBeTruthy()
  }finally{
    ui.unmount()
    if(touch)Reflect.deleteProperty(navigator,'maxTouchPoints')
    raf.mockRestore()
    save(defaults)
  }
})

it('통합 다이빙에서 Ctrl로 수비 자세를 전환하고 질주와 일시 정지 후에도 유지한다',async()=>{
  let frame:FrameRequestCallback=()=>{}
  const raf=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{frame=cb;return 1})
  save({...defaults,keyboard:true,audio:false})
  const ui=render(<Game publicState={create(50)} score={null} finished={false} onAction={()=>{}} remainingMs={null} error={null} busy={false}/>)
  try{
    fireEvent.click(await screen.findByRole('button',{name:/킥오프/}))
    act(()=>{frame(100);frame(140)})
    expect(screen.queryByText('수비 자세')).toBeNull()
    fireEvent.keyDown(window,{code:'ControlLeft',ctrlKey:true})
    fireEvent.keyDown(window,{code:'ControlLeft',ctrlKey:true,repeat:true})
    fireEvent.keyUp(window,{code:'ControlLeft'})
    act(()=>frame(180))
    expect(screen.getByText('수비 자세')).toBeTruthy()

    fireEvent.keyDown(window,{code:'KeyA'})
    fireEvent.keyDown(window,{code:'ShiftLeft',shiftKey:true})
    act(()=>frame(340))
    expect(screen.getByText('질주')).toBeTruthy()
    expect(screen.queryByText('수비 자세')).toBeNull()
    fireEvent.keyUp(window,{code:'ShiftLeft'})
    act(()=>frame(500))
    expect(screen.getByText('수비 자세')).toBeTruthy()

    fireEvent.keyDown(window,{code:'Escape'})
    fireEvent.click(screen.getByRole('button',{name:/이어 하기/}))
    act(()=>{frame(600);frame(640)})
    expect(screen.getByText('수비 자세')).toBeTruthy()
    fireEvent.keyDown(window,{code:'ControlRight',ctrlKey:true})
    fireEvent.keyUp(window,{code:'ControlRight'})
    act(()=>frame(680))
    expect(screen.queryByText('수비 자세')).toBeNull()
  }finally{ui.unmount();raf.mockRestore();save(defaults)}
})

it.each([
  ['key','Space','다이빙'],['key','KeyE','태클'],['keys','Space','다이빙'],
  ['touch','다이빙','다이빙'],['touch','태클','태클']
])('통합 다이빙 기본 입력 %s %s → %s',async(device,code,label)=>{
  const touch=device==='touch'
  if(touch)Object.defineProperty(navigator,'maxTouchPoints',{value:5,configurable:true})
  let frame:FrameRequestCallback=()=>{}
  const raf=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{frame=cb;return 1})
  save({...defaults,keyboard:device==='keys',audio:false})
  const ui=render(<Game publicState={create(50)} score={null} finished={false} onAction={()=>{}} remainingMs={null} error={null} busy={false}/>)
  try{
    const start=await screen.findByRole('button',{name:/킥오프/})
    expect(screen.getByRole('button',{name:'통합 다이빙'}).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(start)
    act(()=>frame(100))
    if(touch){
      expect(ui.container.querySelectorAll('.ll-pads button')).toHaveLength(2)
      fireEvent.pointerDown(screen.getByRole('button',{name:code}))
    }else{
      fireEvent.keyDown(window,{code:'ControlLeft',ctrlKey:true})
      fireEvent.keyDown(window,{code:'KeyA',ctrlKey:true})
      act(()=>frame(120))
      expect(screen.getByText('수비 자세')).toBeTruthy()
      expect(fireEvent.keyDown(window,{code,ctrlKey:true})).toBe(false)
      fireEvent.keyUp(window,{code:'KeyA'})
      fireEvent.keyUp(window,{code:'ControlLeft'})
    }
    act(()=>frame(150))
    expect(screen.getByText((touch?'정면 ':'← ')+label)).toBeTruthy()
  }finally{
    ui.unmount()
    if(touch)Reflect.deleteProperty(navigator,'maxTouchPoints')
    raf.mockRestore()
    save(defaults)
  }
})

it.each(['auto','height','manual'] as const)('%s 마우스 회전과 이동은 기록하되 좌우 클릭과 Q로 다이빙하지 않는다',async scheme=>{
  let frame:FrameRequestCallback=()=>{}
  const raf=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{frame=cb;return 1})
  const send=vi.fn(),initial=create(50)
  save({...defaults,scheme,audio:false})
  const ui=render(<Game publicState={initial} score={null} finished={false} onAction={send} remainingMs={null} error={null} busy={false}/>)
  try{
    fireEvent.click(await screen.findByRole('button',{name:/킥오프/}))
    act(()=>frame(100))
    const field=ui.container.querySelector('.ll-world')!
    const event=new MouseEvent('mousemove',{bubbles:true})
    Object.defineProperty(event,'movementX',{value:1550})
    fireEvent(field,event)
    fireEvent.keyDown(window,{code:'KeyW'})
    for(const button of [0,2]){
      fireEvent.mouseDown(field,{button})
      fireEvent.mouseUp(field,{button})
    }
    fireEvent.keyDown(window,{code:'KeyQ'})
    act(()=>frame(280))
    fireEvent.keyDown(window,{code:'Escape'})
    const result=logic.apply({seed:50,range:'mix'},initial,send.mock.calls[0][0],{now:0,startedAt:0,deadline:null})
    if('error' in result)throw Error(result.error)
    const {keeper}=result.state
    expect(keeper.move).toBe(0)
    expect(keeper.yaw).toBeGreaterThan(1.4)
    expect(keeper.vx).toBeGreaterThan(1)
    expect(Math.abs(keeper.vz)).toBeLessThan(.1)
  }finally{ui.unmount();raf.mockRestore();save(defaults)}
})

it('맞은 부위를 표시하고 첫 접촉 순간에서 복기를 멈춘다',async()=>{
  let frame:FrameRequestCallback=()=>{}
  const raf=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{frame=cb;return 1})
  save({...defaults,audio:false})
  const s=create(55)
  s.time=4
  s.ball={p:{x:2.4,y:1,z:8.4},u:{x:0,y:1.8,z:-20},spin:0,lift:0}
  const ui=render(<Game publicState={s} score={null} finished={false} onAction={()=>{}} remainingMs={null} error={null} busy={false}/>)
  try{
    fireEvent.click(await screen.findByRole('button',{name:/킥오프/}))
    act(()=>frame(100))
    fireEvent.keyDown(window,{code:'KeyD'})
    fireEvent.keyDown(window,{code:'Space'})
    act(()=>{for(let t=200;t<=900;t+=100)frame(t)})
    expect(screen.getByText('손바닥에 맞음')).toBeTruthy()
    fireEvent.keyDown(window,{code:'Escape'})
    fireEvent.click(screen.getByRole('button',{name:'직전 장면'}))
    fireEvent.click(screen.getByRole('button',{name:'손바닥 접촉 순간'}))
    act(()=>frame(1000))
    const slider=screen.getByRole('slider') as HTMLInputElement
    const position=slider.valueAsNumber
    expect(position).toBeGreaterThan(0)
    expect(position).toBeLessThan(Number(slider.max))
    expect(screen.getByRole('button',{name:'재생'})).toBeTruthy()
    act(()=>frame(1180))
    expect(slider.valueAsNumber).toBe(position)
  }finally{ui.unmount();raf.mockRestore();save(defaults)}
})
