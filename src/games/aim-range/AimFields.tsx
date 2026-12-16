import { CROSS_COLORS, cm360, hipFov, scopedFov, type Settings } from './sens.ts'
import './aim-fields.css'

type Props = {
  s: Settings
  set: <K extends keyof Settings>(k: K, v: Settings[K]) => void
  spray: boolean
  custom: boolean
}

export function AimFields({ s, set, spray, custom }: Props) {
  return <>
    <div className="ar-form">
      <label>
        감도 기준
        <select className="input" value={s.game} onChange={(e) => set('game', e.target.value as Settings['game'])}>
          <option value="ow">오버워치</option>
          <option value="r6">레인보우식스 시즈</option>
          <option value="cm">직접 입력(cm/360)</option>
        </select>
      </label>
      <label>
        DPI
        <input className="input" type="number" min={100} max={32000} step={50} value={s.dpi} onChange={(e) => set('dpi', Number(e.target.value))} />
      </label>
      {s.game === 'cm' ? (
        <label>
          cm/360
          <input className="input" type="number" min={1} max={300} step={0.1} value={s.cm360} onChange={(e) => set('cm360', Number(e.target.value))} />
        </label>
      ) : (
        <label>
          게임 안 감도
          <input className="input" type="number" min={0.01} max={100} step={0.01} value={s.sens} onChange={(e) => set('sens', Number(e.target.value))} />
        </label>
      )}
      {s.game !== 'ow' && (
        <label>
          세로 시야각
          <input className="input" type="number" min={60} max={90} step={1} value={s.fov} onChange={(e) => set('fov', Number(e.target.value))} />
        </label>
      )}
      {s.game === 'r6' && spray && (
        <label>
          2.5배율 조준 감도
          <input className="input" type="number" min={1} max={200} step={1} value={s.ads} onChange={(e) => set('ads', Number(e.target.value))} />
        </label>
      )}
      <label>
        조준점
        <select className="input" value={s.crosshair} onChange={(e) => set('crosshair', e.target.value as Settings['crosshair'])}>
          <option value="dot">점</option>
          <option value="cross">십자</option>
        </select>
      </label>
      <div className="ar-colors" role="radiogroup" aria-label="조준점 색">
        {CROSS_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={s.color === c}
            aria-label={c}
            className="ar-color"
            style={{ background: c }}
            onClick={() => set('color', c)}
          />
        ))}
      </div>
      <label className="ar-check">
        <input type="checkbox" checked={s.sound} onChange={(e) => set('sound', e.target.checked)} /> 효과음
      </label>
      {custom && (
        <>
          <label>
            수직 반동 {s.customUp}%
            <input type="range" min={0} max={300} step={5} value={s.customUp} onChange={(e) => set('customUp', Number(e.target.value))} />
          </label>
          <label>
            좌우 반동 {s.customSide}%
            <input type="range" min={0} max={300} step={5} value={s.customSide} onChange={(e) => set('customSide', Number(e.target.value))} />
          </label>
          <label>
            연사 속도 {s.customRpm} RPM
            <input type="range" min={300} max={1200} step={10} value={s.customRpm} onChange={(e) => set('customRpm', Number(e.target.value))} />
          </label>
        </>
      )}
    </div>
    <p className="ar-note">
      지금 감도: 한 바퀴 {cm360(s).toFixed(1)}cm · 세로 시야각 {hipFov(s).toFixed(1)}°
      {spray ? ` · 조준 시 ${scopedFov(s).toFixed(1)}°` : ''}
    </p>
  </>
}
