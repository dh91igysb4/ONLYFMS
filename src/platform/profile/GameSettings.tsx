import { KeeperSettings } from './KeeperSettings.tsx'
import { useState } from 'react'
import { AimFields } from '../../games/aim-range/AimFields.tsx'
import { DEFAULTS, loadSettings, sanitize, saveSettings, type Settings } from '../../games/aim-range/sens.ts'
import { KeyBinder } from '../../games/duel-racer/KeyBinder.tsx'
import { SoundSettings } from '../../games/duel-racer/SoundSettings.tsx'
import { CAR_IDS, CARS, COURSE_NAMES, PRACTICE_COURSE_IDS } from '../../games/duel-racer/constants.ts'
import { PAINTS } from '../../games/duel-racer/render/paint.ts'
import {
  loadSound, saveSound, loadGhostChoice, saveGhostChoice, loadCar, saveCar,
  loadPracticeCourse, savePracticeCourse, loadPaint, savePaint,
} from '../../games/duel-racer/prefs.ts'
import { loadRotView, saveRotView } from '../../games/fishing/viewPrefs.ts'

type Notice = (ok: boolean | null) => void

function Preference<T extends string | number>({ label, choices, load, save, notify }: {
  label: string
  choices: readonly (readonly [T, string])[]
  load: () => T
  save: (value: T) => boolean
  notify: Notice
}) {
  const [value, setValue] = useState(load)
  return <label>{label}
    <select className="input" value={value} onChange={e => {
      const next = choices.find(([id]) => String(id) === e.target.value)
      if (next) { setValue(next[0]); notify(save(next[0])) }
    }}>
      {choices.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>
}

function Aim({ notify }: { notify: Notice }) {
  const [s, change] = useState(loadSettings)
  const [invalid, error] = useState(false)
  function apply(next: Settings) {
    change(next)
    const safe = sanitize(next)
    const bad = (Object.keys(safe) as (keyof Settings)[]).some(key => safe[key] !== next[key])
    error(bad)
    if (!bad) notify(saveSettings(safe))
    else notify(null)
  }
  return <>
    <p className="muted">감도와 시야각은 에임 훈련장, 학교 캠퍼스, goalkeeper에서 함께 사용합니다. 감도는 펨타듀 밸리 1인칭에도 적용됩니다. 조준점과 반동은 에임 훈련장에만 적용됩니다.</p>
    <AimFields s={s} set={(k,v) => apply({ ...s, [k]: v })} spray custom />
    {invalid && <p className="form-error" role="alert">입력 범위를 확인해 주세요. 모든 값이 유효할 때 저장됩니다.</p>}
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => apply(DEFAULTS)}>에임 설정 초기화</button>
  </>
}

function Racing({ notify }: { notify: Notice }) {
  const [sound, change] = useState(loadSound)
  return <>
    <h4>차량 및 연습</h4>
    <div className="ps-grid">
      <Preference label="차량" choices={CAR_IDS.map(id => [id, CARS[id].name] as const)} load={loadCar} save={saveCar} notify={notify} />
      <Preference label="차량 색상" choices={PAINTS.map(p => [p.id, p.label] as const)} load={loadPaint} save={savePaint} notify={notify} />
      <Preference label="연습 코스" choices={PRACTICE_COURSE_IDS.map(id => [id, COURSE_NAMES[id]] as const)} load={loadPracticeCourse} save={savePracticeCourse} notify={notify} />
      <Preference label="고스트" choices={[['off','끄기'],['top','코스 1위'],['mine','내 기록']] as const} load={loadGhostChoice} save={saveGhostChoice} notify={notify} />
    </div>
    <h4>오디오</h4>
    <SoundSettings sound={sound} onChange={v => { change(v); notify(saveSound(v)) }} />
    <KeyBinder onSave={notify} />
  </>
}

export default function GameSettings() {
  const [selected, select] = useState('aim')
  const [status, notify] = useState<boolean | null>(null)
  return <section className="ps-games">
    <h3 className="section-title">게임 설정</h3>
    <p className="muted">변경 사항은 이 브라우저에 자동 저장됩니다. 실행 중인 게임은 다시 열어 주세요.</p>
    <div className="ps-nav ps-games-nav" role="group" aria-label="게임 선택">
      {Object.entries({ aim: '공통 감도 · 에임 훈련장', keeper: 'goalkeeper', racer: '레이싱', fishing: '펨타듀 밸리' }).map(([id,name]) =>
        <button type="button" key={id} aria-pressed={selected===id} onClick={() => { if(id!==selected){select(id); notify(null)} }}>{name}</button>)}
    </div>
    <div className="ps-notice" role={status===false?'alert':'status'}>{status===null ? '' : status ? '저장됨' : '저장되지 않았습니다. 브라우저 저장 권한을 확인해 주세요.'}</div>
    {selected==='aim' && <Aim notify={notify} />}
    {selected==='keeper' && <KeeperSettings notify={notify} />}
    {selected==='racer' && <Racing notify={notify} />}
    {selected==='fishing' && <>
      <div className="ps-grid">
        <Preference label="지도 회전 각도" choices={Array.from({length:8},(_,i)=>[i,i===0?'0° (기본)':i*45+'°'] as const)} load={loadRotView} save={saveRotView} notify={notify} />
      </div>
      <p className="muted">회전이 가능한 지역에서 적용됩니다. 게임에서 Z와 X로 바꾼 각도도 여기에 반영됩니다.</p>
      <p className="muted">1인칭 마우스 감도는 「공통 감도 · 에임 훈련장」의 감도를 사용합니다.</p>
    </>}
  </section>
}
