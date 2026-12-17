import { useEffect, useState } from 'react'
import {
  preferences, save, valid, reserved, keyboardConfig, manualGuide, labels, key, defaults, type Config,
} from '../../games/goalkeeper/controls.ts'

export function KeeperSettings({ notify }: { notify: (saved: boolean | null) => void }) {
  const [cfg, set] = useState(preferences)
  const [slot, bind] = useState(-1)
  const [error, warn] = useState('')
  function change(next: Config) {
    notify(null)
    if (next.codes.some(c => !valid(c,next.mode))) {
      warn('이동키와 겹치는 보조 키를 먼저 바꿔 주세요.')
      return
    }
    set(next)
    warn('')
    bind(-1)
    notify(save(next))
  }
  useEffect(() => {
    if (slot < 0) return
    function listen(e: KeyboardEvent) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if(e.code === 'Escape') { bind(-1); warn(''); return }
      if(e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      if(!valid(e.code,cfg.mode) || (cfg.keyboard && reserved.includes(e.code)) ||
        cfg.codes.some((code,i) => i !== slot && code === e.code)) {
        warn('이미 사용 중이거나 지정할 수 없는 키입니다.')
        return
      }
      change({...cfg, codes: cfg.codes.map((c,i)=>i===slot?e.code:c)})
    }
    window.addEventListener('keydown',listen,true)
    return () => window.removeEventListener('keydown',listen,true)
  })
  return <>
    <div className="ps-grid">
      <label>조작 방식<select className="input" value={cfg.keyboard?'keys':'mouse'} onChange={e => change(e.target.value==='keys'?keyboardConfig(cfg):{...cfg,keyboard:false})}>
        <option value="mouse">마우스 + 키보드</option><option value="keys">키보드 전용</option>
      </select></label>
      <label>선방 방식<select className="input" value={cfg.scheme} onChange={e=>change({...cfg,scheme:e.target.value as Config['scheme']})}>
        <option value="auto">통합 다이빙</option>
        <option value="height">높이 선택 (낮게·높게)</option>
        <option value="manual">세부 조작 (4동작)</option>
      </select></label>
      <label>이동 키<select className="input" value={cfg.mode} onChange={e => change({...cfg,mode:e.target.value as Config['mode']})}>
        <option>WASD</option><option>방향키</option>
      </select></label>
      <label>카메라<select className="input" value={cfg.eyes?'eyes':'behind'} onChange={e => change({...cfg,eyes:e.target.value==='eyes'})}>
        <option value="eyes">1인칭</option><option value="behind">3인칭</option>
      </select></label>
      <label><input type="checkbox" checked={cfg.audio} onChange={e => change({...cfg,audio:e.target.checked})} />경기 소리</label>
    </div>
    {cfg.scheme==='manual'&&<>
    <h4>선방 보조 키</h4>
    <p>버튼을 누른 다음 원하는 키를 입력하세요. Esc로 취소할 수 있습니다.</p>
    <div className="ps-grid">
      {labels.map((name,i)=><button key={name} className="btn btn-ghost" type="button" onClick={()=>{warn('');notify(null);bind(slot===i?-1:i)}}>
        {name}　{slot===i?'입력 대기':key(cfg.codes[i])}
      </button>)}
    </div>
    </>}
    {error && <p role="alert">{error}</p>}
    {!cfg.keyboard&&cfg.eyes&&<p className="muted">마우스로 몸을 돌리면 이동과 다이빙 방향도 함께 바뀝니다.</p>}
    {cfg.scheme==='auto' ? <>
      <p className="muted">{cfg.mode} 이동·방향 · Space 다이빙 · 높이와 거리 자동 조절</p>
      <p className="muted">가까운 공은 잡고 먼 공은 골대 옆이나 위로 쳐냅니다.</p>
      <p className="muted">Ctrl 수비 자세 전환 · Shift 질주 · E 슬라이딩 태클 · {cfg.keyboard
        ? '공 자동 추적 · V 시점 변경'
        : 'R 공 보기'}</p>
    </> : <>
      <p className="muted">{cfg.scheme==='manual'
        ? manualGuide(cfg)
        : (cfg.keyboard?'I 낮게 · O 높게':'Space 낮게 · Shift + Space 높게')+' · 좌우 이동 키로 방향을 정하고 허리 높이는 둘 다 막을 수 있어요.'}</p>
      <p className="muted">F 준비 자세 전환{cfg.keyboard?' · 공 자동 추적 · V 시점 변경':''}</p>
    </>}
    <button type="button" className="btn btn-ghost" onClick={()=>change(defaults)}>goalkeeper 설정 초기화</button>
  </>
}
