import { CROSS_COLORS, cm360, hipFov, scopedFov, type Settings } from './sens.ts'
import { Reticle } from './Reticle.tsx'
import { DOT_TYPES, RETICLE_TYPES, X_RANGE, type DotType, type ReticleType } from './reticle.ts'
import './aim-fields.css'

const TYPE_NAME: Record<ReticleType, string> = { dot: '점', crosshairs: '십자선', circle: '원형', both: '원형 및 십자선' }
const DOT_NAME: Record<DotType, string> = { circle: '기본', ring: '고리', square: '사각형', triangle: '삼각형', cross: '십자', heart: '하트' }
type XKey = keyof typeof X_RANGE
const has = (...t: ReticleType[]) => t
/** 오버워치 조준선 고급 설정의 순서. 종류마다 쓰는 항목만 보인다 */
const NUMS: readonly (readonly [XKey, string, string, number, readonly ReticleType[]])[] = [
  ['xThick', '두께', '', 0.1, has('crosshairs', 'circle', 'both')],
  ['xRot', '회전', '°', 1, has('crosshairs', 'both')],
  ['xLen', '십자선 길이', '', 0.1, has('crosshairs', 'both')],
  ['xGap', '중앙 간격', '', 0.1, has('crosshairs', 'circle', 'both')],
  ['xOp', '불투명도', '%', 1, has('crosshairs', 'circle', 'both')],
  ['xOutOp', '외곽선 불투명도', '%', 1, RETICLE_TYPES],
  ['xOutThick', '외곽선 두께', '', 0.1, RETICLE_TYPES],
  ['xOutShift', '외곽선 이동', '', 0.1, RETICLE_TYPES],
  ['xDotSize', '점 크기', '', 0.1, RETICLE_TYPES],
  ['xDotOp', '점 불투명도', '%', 1, RETICLE_TYPES],
]

type Props = {
  s: Settings
  set: <K extends keyof Settings>(k: K, v: Settings[K]) => void
  spray: boolean
  custom: boolean
}

function ReticleFields({ s, set }: Pick<Props, 's' | 'set'>) {
  const dpr = window.devicePixelRatio || 1
  const screenH = (window.screen?.height || 1080) * dpr
  return (
    <fieldset className="ar-reticle-set">
      <legend>조준선</legend>
      <div className="ar-previews" aria-hidden="true">
        {['dark', 'light'].map((k) => (
          <div key={k} className={`ar-preview ar-preview-${k}`}><Reticle s={s} screenH={screenH} dpr={dpr} /></div>
        ))}
      </div>
      <div className="ar-form">
        <label>
          조준선 종류
          <select className="input" value={s.crosshair} onChange={(e) => set('crosshair', e.target.value as ReticleType)}>
            {RETICLE_TYPES.map((t) => <option key={t} value={t}>{TYPE_NAME[t]}</option>)}
          </select>
        </label>
        <label>
          색상
          <input className="input ar-hex" type="color" value={s.color} onChange={(e) => set('color', e.target.value)} />
        </label>
        <div className="ar-colors" role="radiogroup" aria-label="조준선 색">
          {CROSS_COLORS.map((c) => (
            <button
              key={c} type="button" role="radio" aria-checked={s.color === c} aria-label={c} className="ar-color" style={{ background: c }}
              onClick={() => set('color', c)}
            />
          ))}
        </div>
        <label>
          외곽선 색상
          <input className="input ar-hex" type="color" value={s.xOutColor} onChange={(e) => set('xOutColor', e.target.value)} />
        </label>
        {NUMS.filter(([, , , , t]) => t.includes(s.crosshair)).map(([k, name, unit, step]) => (
          <label key={k}>
            {name}{unit && ` (${unit})`}
            <input className="input" type="number" min={X_RANGE[k][0]} max={X_RANGE[k][1]} step={step} value={s[k]} onChange={(e) => set(k, Number(e.target.value))} />
          </label>
        ))}
        <label>
          점 종류
          <select className="input" value={s.xDotType} onChange={(e) => set('xDotType', e.target.value as DotType)}>
            {DOT_TYPES.map((t) => <option key={t} value={t}>{DOT_NAME[t]}</option>)}
          </select>
        </label>
        <label className="ar-check">
          <input type="checkbox" checked={s.xScale} onChange={(e) => set('xScale', e.target.checked)} /> 해상도에 맞게 크기 조정
        </label>
      </div>
      <p className="ar-note">오버워치의 조준선 고급 설정에 있는 숫자를 그대로 넣으면 됩니다. 게임이 그리는 방식은 공개되어 있지 않아 모양이 조금 다를 수 있습니다.</p>
    </fieldset>
  )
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
    <ReticleFields s={s} set={set} />
    <p className="ar-note">
      지금 감도: 한 바퀴 {cm360(s).toFixed(1)}cm · 세로 시야각 {hipFov(s).toFixed(1)}°
      {spray ? ` · 조준 시 ${scopedFov(s).toFixed(1)}°` : ''}
    </p>
  </>
}
