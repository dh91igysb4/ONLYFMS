import { hipDegPerCount, loadSettings } from '../aim-range/sens.ts'
import {useEffect,useRef,useState,type PointerEvent} from 'react'
import type {GameProps} from '../ui.ts'
import {keyboardConfig,reserved,defaults,directions,manualGuide,front,key,labels,preferences,save,valid,type Config} from './controls.ts'
import {saves,type Match} from './match.ts'
import {Session,firstContact,resultNames,status,type Phase} from './session.ts'
import './goalkeeper.css'

export function Game(props:GameProps){
  const host=useRef<HTMLDivElement>(null), stage=useRef<HTMLDivElement>(null)
  const send=useRef(props.onAction)
  send.current=props.onAction
  const [game]=useState(()=>new Session(props.publicState as Match,preferences(),a=>send.current(a)))
  const [phase,setPhase]=useState<Phase>(game.phase)
  const [cfg,config]=useState(game.config)
  const [loading,progress]=useState(0)
  const [stats,setStats]=useState(false)
  const [settings,showSettings]=useState(false)
  const [binding,bind]=useState(-1)
  const [warning,warn]=useState('')
  const [hud,setHud]=useState(()=>status(game.s,game.config.scheme==='height'))
  const [,redraw]=useState(0)
  const [touch,setTouch]=useState(()=>navigator.maxTouchPoints>0)
  useEffect(()=>{
    game.pad.touch=touch&&!cfg.keyboard
  },[game,touch,cfg.keyboard])
  const kickoff=useRef<HTMLButtonElement>(null)
  const slider=useRef<HTMLInputElement>(null)
  const look=useRef<{id:number;x:number;y:number}|null>(null)
  const stick=useRef(-1)
  const [ready,setReady]=useState(game.pad.brace)
  function toggleReady(){
    game.pad.brace=!game.pad.brace
    setReady(game.pad.brace)
  }
  function change(next:Phase){
    setStats(false);showSettings(false);look.current=null;stick.current=-1;bind(-1);warn('')
    game.change(next);setPhase(next)
    if(next!=='live'&&document.pointerLockElement===host.current?.firstElementChild)document.exitPointerLock()
  }
  function update(c:Config){
    if(c.codes.some(k=>!valid(k,c.mode))){warn('이동키와 겹치는 선방 키를 먼저 변경하세요.');return}
    if(!!c.keyboard!==!!game.config.keyboard||c.eyes!==game.config.eyes)game.camera={yaw:0,pitch:0}
    game.config=c;config(c);bind(-1)
    warn(save(c)?'':'브라우저 저장이 꺼져 있어 이번 경기에서만 적용됩니다.')
  }
  useEffect(()=>{
    if((phase!=='menu'&&phase!=='pause')||binding>=0)return
    function selectKeyboard(e:KeyboardEvent){
      if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLSelectElement)return
      if((settings||stats)&&e.code==='Escape'){setStats(false);showSettings(false);return}
      if(cfg.keyboard&&e.code==='Enter'&&!(e.target instanceof HTMLButtonElement)){
        e.preventDefault()
        kickoff.current?.click()
        return
      }
      if(e.code!=='KeyK')return
      e.preventDefault()
      update(keyboardConfig(cfg))
      kickoff.current?.focus()
    }
    window.addEventListener('keydown',selectKeyboard)
    return ()=>window.removeEventListener('keydown',selectKeyboard)
  },[phase,binding,cfg,settings,stats])
  const [expanded,setExpanded]=useState(false)
  useEffect(()=>{
    const root=stage.current
    const sync=()=>setExpanded(document.fullscreenElement===root)
    document.addEventListener('fullscreenchange',sync)
    return ()=>document.removeEventListener('fullscreenchange',sync)
  },[])
  useEffect(()=>{
    if(!expanded)return
    function escape(e:KeyboardEvent){
      if(e.code==='Escape'&&!document.fullscreenElement&&binding<0&&!settings&&!stats&&phase!=='review'&&phase!=='live')setExpanded(false)
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[expanded,phase,binding,settings,stats])
  async function fullscreen(){
    const root=stage.current
    if(!root)return
    if(document.fullscreenElement===root){
      try{await document.exitFullscreen()}catch{setExpanded(document.fullscreenElement===root)}
      return
    }
    setExpanded(!expanded)
    // Keep the viewport layout on phones and embedded browsers without native fullscreen.
    if(!expanded){
      try{await root.requestFullscreen?.()}catch{ /* CSS fallback remains active */ }
    }
  }
  useEffect(()=>{
    if(binding<0)return
    const listen=(e:KeyboardEvent)=>{
      e.preventDefault()
      if(e.code==='Escape'){bind(-1);warn('');return}
      if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||(cfg.keyboard&&reserved.includes(e.code))||!valid(e.code,cfg.mode)){warn('이동키와 기능키는 사용할 수 없어요.');return}
      if(cfg.codes.some((c,i)=>i!==binding&&c===e.code)){warn('이미 지정된 키예요.');return}
      update({...cfg,codes:cfg.codes.map((c,i)=>i===binding?e.code:c)})
    }
    window.addEventListener('keydown',listen)
    return ()=>window.removeEventListener('keydown',listen)
  },[binding,cfg])
  useEffect(()=>{
    let disposed=false,id=0,previous='',active=false
    const container=host.current!
    let scene:Awaited<ReturnType<typeof import('./stadium.ts').stadium>>|undefined
    function frame(now:number){
      if(disposed||!scene)return
      game.frame(now,scene)
      if(game.phase==='review'){
        if(slider.current)slider.current.value=String(Math.round(game.cursor))
        if(game.playing!==active){active=game.playing;redraw(n=>n+1)}
      }else if(game.phase==='live'||game.phase==='report'){
        const next=status(game.s,game.config.scheme==='height'), json=JSON.stringify(next)
        if(json!==previous){previous=json;setHud(next)}
        if(game.phase==='report'&&document.pointerLockElement===container.firstElementChild)document.exitPointerLock()
        if(game.phase==='report')setPhase('report')
      }
      id=requestAnimationFrame(frame)
    }
    import('./stadium.ts').then(mod=>mod.stadium(container,n=>{if(!disposed)progress(Math.min(n,99))})).then(view=>{
      if(disposed){view.dispose();return}
      scene=view;progress(100)
      id=requestAnimationFrame(frame)
    }).catch(()=>{if(!disposed)progress(-1)})
    const radians = hipDegPerCount(loadSettings())*Math.PI/180
    function down(e:KeyboardEvent){
      if(game.phase==='review'&&e.code==='Escape'){change(game.origin);return}
      if(game.phase!=='live'||e.altKey||e.metaKey)return
      const c=game.config
      const autoDive=c.scheme==='auto'
      if(e.ctrlKey&&!autoDive)return
      if(e.code==='Escape'){change('pause');return}
      if(e.code==='Space'&&(autoDive||!c.keyboard)){
        e.preventDefault()
        if(!e.repeat)game.pad.dive(c,game.s,game.heading,e.shiftKey)
        return
      }
      if(autoDive){
        if(e.code==='KeyE'){
          e.preventDefault()
          if(!e.repeat)game.pad.press(c,saves.tackle,game.heading)
          return
        }
        if(e.code==='ControlLeft'||e.code==='ControlRight'){
          e.preventDefault()
          if(!e.repeat)game.pad.toggleDefense(c)
          return
        }
        if(e.code.startsWith('Shift')||(!c.keyboard&&e.code==='KeyR')){
          e.preventDefault()
          game.pad.held.add(e.code)
          return
        }
      }else if(e.code==='KeyF'){e.preventDefault();if(!e.repeat)toggleReady();return}
      if(c.keyboard&&reserved.includes(e.code)){
        e.preventDefault()
        if(e.repeat)return
        if(e.code==='KeyV')update({...c,eyes:!c.eyes})
        else if(!autoDive)game.pad.action(c,e.code==='KeyI'?0:2,game.s,e.shiftKey)
        return
      }
      const code=c.scheme==='manual'?c.codes.indexOf(e.code):-1
      if(code>=0){
        e.preventDefault()
        if(!c.keyboard)game.pad.held.add(e.code)
        else if(!e.repeat)game.pad.press(c,code+1)
      }else if(directions[c.mode].includes(e.code)||(!autoDive&&e.code.startsWith('Shift'))||(c.scheme==='manual'&&e.code==='Space')){
        e.preventDefault();game.pad.held.add(e.code)
      }
    }
    const up=(e:KeyboardEvent)=>game.pad.held.delete(e.code)
    const pause=()=>{if(game.phase==='live')change('pause')}
    const locked=()=>{if(!document.pointerLockElement)pause()}
    const rotate=(e:MouseEvent)=>{
      const locked=document.pointerLockElement
      const overField=!locked&&game.fps&&e.target instanceof Node&&container.contains(e.target)
      if((locked&&locked===container.firstElementChild)||overField){
        game.look((e.movementX||0)*radians,(e.movementY||0)*radians)
      }
    }
    window.addEventListener('keydown',down)
    window.addEventListener('keyup',up)
    window.addEventListener('blur',pause)
    document.addEventListener('pointerlockchange',locked)
    document.addEventListener('mousemove',rotate)
    return ()=>{
      disposed=true;cancelAnimationFrame(id);game.flush();game.sound.stop();scene?.dispose()
      window.removeEventListener('keydown',down)
      window.removeEventListener('keyup',up)
      window.removeEventListener('blur',pause)
      document.removeEventListener('pointerlockchange',locked)
      document.removeEventListener('mousemove',rotate)
    }
  },[game])
  const review=(i:number)=>{game.replay(i);setPhase(game.phase)}
  const toggle=()=>redraw(n=>n+1)
  const frames=game.archive[game.selected]
  const impact=phase==='review'&&frames?firstContact(frames):undefined
  const live=phase==='live'
  function moveStick(e:PointerEvent<HTMLDivElement>){
    if(stick.current!==e.pointerId)return
    const r=e.currentTarget.getBoundingClientRect()
    const x=((e.clientX-r.left)/r.width-.5)*2.75,z=(.5-(e.clientY-r.top)/r.height)*2.75
    const radius=Math.hypot(x,z)
    const gain=radius<.12?0:Math.min(1,(radius-.12)/.88)/radius
    game.pad.x=x*gain;game.pad.z=z*gain
    e.currentTarget.style.setProperty('--x',game.pad.x*32+'%')
    e.currentTarget.style.setProperty('--z',-game.pad.z*32+'%')
  }
  const autoDive=cfg.scheme==='auto', manual=cfg.scheme==='manual'
  const schemes=<div className="ll-row ll-mode ll-save-mode">
    <button aria-pressed={autoDive} onClick={()=>update({...cfg,scheme:'auto'})}>통합 다이빙</button>
    <button aria-pressed={cfg.scheme==='height'} onClick={()=>update({...cfg,scheme:'height'})}>높이 선택</button>
    <button aria-pressed={manual} onClick={()=>update({...cfg,scheme:'manual'})}>세부 · 4동작</button>
  </div>
  const mobile=touch&&!cfg.keyboard
  const [low,high]=mobile?['아래 버튼','위 버튼']:cfg.keyboard?['I','O']:['Space','Shift + Space']
  const [left,right]=cfg.mode==='WASD'?['A','D']:['←','→']
  const modeNames=cfg.keyboard?['Shift + I','O','Space + I','I']:cfg.codes.map(k=>key(k)+' + Space')
  const guide=autoDive?<>
    <div className="ll-guide">
      <div><small>다이빙</small><strong>{mobile?'다이빙 버튼':'Space'}</strong></div>
      <div><small>슬라이딩 태클</small><strong>{mobile?'태클 버튼':'E'}</strong></div>
    </div>
    <p>{mobile?'스틱으로':cfg.mode+'로'} 방향을 잡고 다이빙하세요. 가까운 공은 잡고 먼 공은 골대 옆이나 위로 쳐내요.</p>
    <p>{mobile?'스틱을 놓으면 수비 자세, 끝까지 밀면 질주해요.':
      (!cfg.keyboard&&cfg.eyes?'마우스로 몸 돌리기 · ':'')+'Ctrl 수비 자세 전환 · Shift 질주'+(cfg.keyboard?' · V 시점 전환':' · R 공 보기')}</p>
  </>:<>
    <div className="ll-guide">
      <div><small>낮은 다이빙</small><strong>{low}</strong></div>
      <div><small>높은 다이빙</small><strong>{high}</strong></div>
    </div>
    <p>{mobile?'왼쪽 스틱으로':left+' / '+right+' 키로'} 방향을 잡고 선방하세요. 방향을 넣지 않으면 정면을 막아요. 허리 높이는 두 버튼 모두 가능해요.</p>
  </>
  const rangeName={mix:'거리 혼합',near:'1대1',mid:'박스 앞',far:'중거리'}[game.s.range]
  const results=game.s.results
  function page(value:'overview'|'settings'|'stats'){
    bind(-1);warn('');showSettings(value==='settings');setStats(value==='stats')
  }
  const panel=phase==='menu'||phase==='pause'
  return <section className="ll" data-expanded={expanded} data-touch={touch&&!cfg.keyboard} data-phase={phase} data-settings={settings||stats} data-hub={panel} ref={stage} onContextMenu={e=>e.preventDefault()}>
    <div className="ll-world" ref={host} onPointerDown={e=>{
      if(!live||cfg.keyboard)return
      if(e.pointerType==='mouse'&&(game.fps||e.button!==1))return
      e.preventDefault()
      if(e.pointerType==='touch'){setTouch(true);if(!manual)return}
      look.current={id:e.pointerId,x:e.clientX,y:e.clientY}
      e.currentTarget.setPointerCapture(e.pointerId)
    }}
      onPointerMove={e=>{
        const old=look.current
        if(!old||old.id!==e.pointerId||document.pointerLockElement)return
        game.look((e.clientX-old.x)*.004,(e.clientY-old.y)*.004)
        old.x=e.clientX;old.y=e.clientY
      }} onLostPointerCapture={()=>{look.current=null}}/>
    {panel&&<div className="fm">
      <nav>
        <div className="fm-club"><svg viewBox="0 0 44 50" width="39" aria-hidden="true"><path fill="#e5cffd" d="M2 3 22 0 42 3V26Q42 40 22 50Q2 40 2 26Z"/><path fill="#54248b" d="M5 6 22 3 39 6V26Q39 38 22 46Q5 38 5 26Z"/><path fill="#fff" d="M19 14H9v19h11V22h-6v4h2v3h-3V18h6zm3 0h4v7l5-7h5l-7 9 7 10h-5l-5-8v8h-4z"/></svg><span>goalkeeper<small>경기과학고</small></span></div>
        <small>훈련 센터</small>
        <button aria-current={!stats&&!settings} onClick={()=>page('overview')}><i>⌂</i>경기 개요</button>
        <button aria-current={stats} onClick={()=>page('stats')}><i>▥</i>경기 분석</button>
        <button aria-current={settings} onClick={()=>page('settings')}><i>⚙</i>조작 및 경기 설정</button>
        <button onClick={fullscreen} aria-pressed={expanded}><i aria-hidden="true">⛶</i>{expanded?'전체화면 종료':'전체화면'}</button>
        <div className="fm-team"><b>GK</b> 골키퍼 <small>1</small></div>
      </nav>
      <div className="fm-head"><div><small>1군　 /　 골키퍼 훈련</small><h2>{settings?'환경 설정':stats?'경기 분석':phase==='pause'?'일시 정지':'경기 개요'}</h2></div>
      {warning&&<small className="fm-warn" role="status">{warning}</small>}
      {loading<0?<p>운동장 로딩 실패 · WebGL 2 지원을 확인해 주세요.</p>:
        <button ref={kickoff} className="ll-go" disabled={loading!==100||binding>=0} onClick={e=>{
          e.currentTarget.blur()
          change('live')
          if(!touch&&!cfg.keyboard){
            try{void host.current?.querySelector('canvas')?.requestPointerLock?.()?.catch(()=>{})}catch{ /* Unlocked mouse movement still works over the pitch. */ }
          }
        }}>
          {loading<100?'경기장 준비 '+loading+'%':phase==='pause'?'이어 하기':cfg.keyboard?'킥오프 · Enter':'킥오프'}　›
        </button>}
      </div>
      <div className="fm-poster">
        <small>GSHS　 /　 NIGHT SESSION</small>
        <h2>골키퍼<br/>선방 훈련</h2>
        <span>경기과학고 운동장</span>
      </div>
      <div className="fm-card fm-info"><h3>훈련 정보 <small>개인 훈련</small></h3>
       <dl><dt>슈팅 거리</dt><dd>{rangeName}</dd><dt>진행 상황</dt><dd>{results.length} / 20회</dd><dt>획득 점수</dt><dd>{hud.score.toLocaleString()} / 1,000</dd></dl>
       <div className="fm-progress"><i style={{width:results.length*5+'%'}}/></div>
       <div className="fm-flex"><button onClick={()=>update({...cfg,eyes:!cfg.eyes})}>시점　{cfg.eyes?'1인칭':'3인칭'}</button>{!autoDive&&<button onClick={toggleReady}>준비　{ready?'ON':'OFF'}</button>}</div>
       {phase==='pause'&&<div className="fm-flex">
        {game.archive[results.length-1]&&<button onClick={()=>review(results.length-1)}>직전 장면</button>}
        <button onClick={()=>{change('report');send.current({type:'give_up'})}}>경기 종료</button>
       </div>}
      </div>
      <div className="fm-card fm-actions">
        <h3>선방 조작 <small>{autoDive?'거리·높이 자동':manual?'세부 · 4동작':'높이 선택'}</small></h3>
        {!manual?guide:
        <table><thead><tr><th>유형</th><th>조작</th><th>정면 동작</th><th>보조 키</th></tr></thead>
        <tbody>{labels.map((l,i)=><tr key={l}><td><i/>{l}</td><td>{mobile?l:modeNames[i]}</td><td>{front[i]}</td><td>{key(cfg.codes[i])}</td></tr>)}</tbody></table>}
      </div>
      <div className="fm-card fm-controls"><h3>조작 방식</h3>
      <div className="ll-row ll-mode">
        <button aria-pressed={!cfg.keyboard} onClick={()=>update({...cfg,keyboard:false})}>{touch?'터치 조작':'마우스 + 키보드'}</button>
        <button aria-pressed={!!cfg.keyboard} onClick={()=>{update(keyboardConfig(cfg));kickoff.current?.focus()}}>키보드 전용 (K)</button>
      </div>
      {schemes}
      <div className="fm-awards"><span>캐칭 <b>+50</b></span><span>선방 <b>+40</b></span><span>실점 <b>0</b></span></div></div>
      {settings&&<div className="fm-options fm-card"><h3>조작 및 경기 설정</h3>
      <div className="ll-row">
        {(['WASD','방향키'] as const).map(mode=><button key={mode} aria-pressed={cfg.mode===mode} onClick={()=>update({...cfg,mode})}>{mode}</button>)}
        <button onClick={()=>update({...cfg,eyes:!cfg.eyes})}>{cfg.eyes?'1인칭':'3인칭'}</button>
        <button onClick={()=>update({...cfg,audio:!cfg.audio})}>소리 {cfg.audio?'켬':'끔'}</button>
      </div>
      {schemes}
      {!manual?guide:<>
      <p>높이와 거리에 맞게 동작을 직접 고르세요.</p>
      <div className="ll-list">
        <div><small>보조 키</small><small>좌우 입력</small><small>정면</small></div>
        {labels.map((name,i)=><div key={name}>
          <button aria-label={name+' 키 변경'} onClick={()=>{bind(binding===i?-1:i);warn('')}}>{binding===i?'입력…':key(cfg.codes[i])}</button>
          <b>{name}<small className="ll-combo">{mobile?'':modeNames[i]}</small></b><span>{front[i]}</span>
        </div>)}
      </div>
      </>}
      <div className="ll-row"><small>{cfg.keyboard?'공 자동 추적 · V 시점 전환':touch?manual?'스틱 이동 · 화면 드래그로 시선 조절':'스틱 이동 · 공 자동 추적':cfg.eyes?'마우스로 몸과 시선 회전':'마우스 시점 조절'}{!autoDive&&!mobile&&' · F 준비 자세 전환'}</small><button onClick={()=>update(defaults)}>초기화</button></div>
      {!autoDive&&<div className="ll-row"><button onClick={toggleReady} aria-pressed={ready}>준비 자세 {ready?'ON':'OFF'}</button></div>}
      </div>}
      {stats&&<div className="fm-card fm-options"><h3>슈팅 결과 <small>{results.length} / 20</small></h3>
      {(['catch','parry','miss','goal'] as const).map(r=>{
        const n=results.filter(x=>x===r).length
        return <div className="fm-stat" key={r}><b>{resultNames[r]}</b><div className="fm-progress"><i data-out={r} style={{width:100*n/(results.length||1)+'%'}}/></div>{n}회</div>
      })}
      <h3>장면 다시 보기</h3>
      <div className="ll-grid">{results.map((r,i)=><button key={i} disabled={!game.archive[i]} data-out={r} onClick={()=>review(i)}>{i+1} {resultNames[r]}</button>)}</div>
      {!results.length&&<p>첫 공격이 끝나면 이곳에서 결과와 리플레이를 확인할 수 있어요.</p>}
      </div>}
    </div>}
    {live&&<>
      <div className="ll-top"><div className="ll-score">
        <div><b>GK</b><strong>{hud.score}</strong><small>PTS</small><span>{String(hud.n).padStart(2,'0')} / 20</span></div>
        <div className="ll-meter">{Array.from({length:20},(_,i)=><i key={i} data-out={game.s.results[i]??(i===hud.n-1?'now':'')}/>)}</div>
      </div>
        {hud.speed>0&&<div className="ll-board">{hud.kind}　{hud.speed} km/h</div>}
        <button onClick={()=>change('pause')}>Ⅱ 정지</button></div>
      {hud.result&&<strong className="ll-call" data-result={hud.result}>{hud.result}{hud.result==='캐칭'?'　+50':hud.result==='선방'||hud.result==='골문 밖'?'　+40':''}
        {hud.contact&&hud.result!=='캐칭'&&<small>{hud.contact}{hud.result==='실점'?'에 맞고 들어감':'에 맞음'}</small>}
      </strong>}
      <div className="ll-bottom">
        {!mobile&&!autoDive&&<span><kbd>F</kbd> 준비 {ready?'ON':'OFF'}</span>}
        {autoDive&&!hud.gesture&&(hud.brace||hud.sprint)&&<span>{hud.brace?'수비 자세':'질주'}</span>}
        {hud.gesture?<span>{hud.gesture}</span>:!mobile&&<span>{autoDive?
          'Space 다이빙 · E 태클 · Ctrl 수비 전환 · Shift 질주':!manual?
          left+' / '+right+' 방향 · '+low+' 낮게 · '+high+' 높게':
          manualGuide(cfg)}</span>}
      </div>
      {touch&&!cfg.keyboard&&<>
        <div className="ll-stick" onPointerDown={e=>{if(stick.current!==-1)return;stick.current=e.pointerId;if(autoDive)game.pad.ctrlBrace=undefined;e.currentTarget.setPointerCapture(e.pointerId);moveStick(e)}}
         onPointerMove={moveStick} onLostPointerCapture={e=>{if(stick.current!==e.pointerId)return;stick.current=-1;game.pad.x=game.pad.z=0;e.currentTarget.removeAttribute('style')}}><i/></div>
        {autoDive?<div className="ll-pads ll-simple ll-auto">
          <button className="ll-tackle" onPointerDown={e=>{e.preventDefault();game.pad.press(cfg,saves.tackle)}}>태클</button>
          <button onPointerDown={e=>{e.preventDefault();game.pad.press(cfg,saves.dive)}}>다이빙</button>
        </div>:!manual?<div className="ll-pads ll-simple">
          <button onPointerDown={e=>{e.preventDefault();game.pad.action(cfg,2,game.s)}}>높게</button>
          <button onPointerDown={e=>{e.preventDefault();game.pad.action(cfg,0,game.s)}}>낮게</button>
        </div>:<div className="ll-pads">{labels.map((l,i)=><button key={l} data-save={i+1} onPointerDown={()=>game.pad.press(cfg,i+1)}>{l}</button>)}
          <button aria-pressed={ready} onClick={toggleReady}>준비 {ready?'ON':'OFF'}</button></div>}
      </>}
    </>}
    {phase==='report'&&<div className="ll-cover"><div className="ll-sheet">
      {expanded&&<button onClick={fullscreen}>전체화면 종료</button>}
      <div className="ll-kicker">FULL TIME　/　GSHS</div><h1>{props.score??hud.score} <em>PTS</em></h1>
      <p>캐칭 {game.s.results.filter(r=>r==='catch').length}　선방 {game.s.results.filter(r=>r==='parry').length}　실점 {game.s.results.filter(r=>r==='goal').length}</p>
      <div className="ll-rate"><b>{Math.round(game.s.results.filter(r=>r==='catch'||r==='parry').length/Math.max(1,game.s.results.length)*100)}%</b> 선방 비율 · 전체 공격 기준</div>
      <small>공격 번호를 선택하면 다시 볼 수 있어요.</small>
      <div className="ll-grid">{game.s.results.map((r,i)=><button key={i} disabled={!game.archive[i]} data-out={r} onClick={()=>review(i)}>{i+1} {resultNames[r]}</button>)}</div>
    </div></div>}
    {phase==='review'&&frames&&<div className="ll-film">
      <div className="ll-top"><div className="ll-board">REPLAY　{game.selected+1} / 20</div>
        {impact&&<button onClick={()=>{game.cursor=impact.cursor;game.playing=false;toggle()}}>{impact.label} 접촉 순간</button>}
        <button onClick={()=>change(game.origin)}>닫기</button></div>
      <div className="ll-tools"><input type="range" aria-label="재생 위치" ref={slider} min={0} max={frames.length-1} defaultValue={0}
        onInput={e=>{game.cursor=e.currentTarget.valueAsNumber;game.playing=false;toggle()}}/>
        <button onClick={()=>{if(game.cursor===frames.length-1)game.cursor=0;game.playing=!game.playing;toggle()}}>{game.playing?'멈춤':'재생'}</button>
        {[.25,.5,1].map(n=><button key={n} aria-pressed={game.rate===n} onClick={()=>{game.rate=n;toggle()}}>{n}×</button>)}
        <button onClick={()=>{game.angle=game.angle==='front'?'sideline':'front';toggle()}}>{game.angle==='front'?'측면 보기':'골문 보기'}</button>
      </div>
    </div>}
  </section>
}
