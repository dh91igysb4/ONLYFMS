import { useId, useState, useSyncExternalStore } from 'react'
import type { CSSProperties } from 'react'
import { ApiError, errorMessage, rpc } from '../../lib/api.ts'
import { PALETTES, PALETTE_IDS, isAppearance, isPaletteId } from '../../app/palettes.ts'
import type { Appearance } from '../../app/palettes.ts'
import { applyAppearance, resolveMode } from '../../app/appearance.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { BRAND_MODES, BRAND_MODE_LABEL, brandModeSnapshot, setBrandMode, subscribeBrandMode } from '../layout/brandMode.ts'
import type { BrandMode } from '../layout/brandMode.ts'

/** 여러 칸 스위치(theme.css .switch). 보기에는 알약 스위치, 속은 같은 name의 라디오 */
function Switch<T extends string>({ name, options, labels, value, disabled, onChange }: {
  name: string
  options: readonly T[]
  labels: Record<T, string>
  value: string
  disabled?: boolean
  onChange: (v: T) => void
}) {
  const i = Math.max(0, options.indexOf(value as T))
  return (
    <div className="switch" style={{ '--n': options.length, '--i': i } as CSSProperties}>
      <span className="switch-thumb" aria-hidden="true" />
      {options.map((o) => (
        <label key={o}>
          <input type="radio" name={name} value={o} checked={value === o} disabled={disabled}
            onChange={() => onChange(o)} />{labels[o]}
        </label>
      ))}
    </div>
  )
}

const APPEARANCE_LABEL: Record<Appearance, string> = {
  system: '시스템 설정',
  light: '라이트',
  dark: '다크',
}
const APPEARANCE_ORDER: Appearance[] = ['system', 'light', 'dark']

export function AppearanceSettings() {
  const { profile, refresh } = useAuth()
  const titleId = useId()
  const [palette, setPalette] = useState<string>(isPaletteId(profile?.palette) ? profile.palette : 'classic')
  const [appearance, setAppearance] = useState<string>(isAppearance(profile?.appearance) ? profile.appearance : 'dark')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const brandMode = useSyncExternalStore(subscribeBrandMode, brandModeSnapshot, () => 'all' as const)
  const [brandSaving, setBrandSaving] = useState(false)

  // 로고 표시 방식: 헤더에 먼저 반영하고 계정에 저장, 실패하면 되돌린다
  async function changeBrand(next: BrandMode) {
    const prev = brandMode
    setBrandMode(next)
    setError(null)
    setBrandSaving(true)
    try {
      await rpc('set_brand_mode', { p_mode: next })
      await refresh()
    } catch (e) {
      setBrandMode(prev)
      setError(errorMessage(e instanceof ApiError ? e.code : 'network'))
    } finally {
      setBrandSaving(false)
    }
  }

  const mode = resolveMode(isAppearance(appearance) ? appearance : 'dark')

  async function change(nextPalette: string, nextAppearance: string) {
    const prev = { palette, appearance }
    setPalette(nextPalette)
    setAppearance(nextAppearance)
    setError(null)
    applyAppearance(nextPalette, nextAppearance)
    setSaving(true)
    try {
      await rpc('set_appearance', { p_palette: nextPalette, p_appearance: nextAppearance })
      await refresh()
    } catch (e) {
      setPalette(prev.palette)
      setAppearance(prev.appearance)
      applyAppearance(prev.palette, prev.appearance)
      setError(errorMessage(e instanceof ApiError ? e.code : 'network'))
    } finally {
      setSaving(false)
    }
  }

  // 미리보기 색 칸(theme.css .choice-swatch). 테두리가 글자색 반투명이라 칸 색이 지금 화면 판과 같아도 보인다.
  const dot = (color: string) => <span className="choice-swatch" style={{ background: color }} />

  return (
    <section className="stack" aria-labelledby={titleId}>
      <h3 className="section-title" id={titleId}>화면 설정</h3>
      {error && <p className="form-error" role="alert">{error}</p>}

      <fieldset className="field">
        <legend style={{ fontWeight: 700 }}>화면 모드</legend>
        <Switch name="appearance" options={APPEARANCE_ORDER} labels={APPEARANCE_LABEL} value={appearance}
          disabled={saving} onChange={(a) => change(palette, a)} />
      </fieldset>

      <fieldset className="field">
        <legend style={{ fontWeight: 700 }}>로고 표시</legend>
        <Switch name="brand" options={BRAND_MODES} labels={BRAND_MODE_LABEL} value={brandMode}
          disabled={brandSaving} onChange={changeBrand} />
      </fieldset>

      <fieldset className="field">
        <legend style={{ fontWeight: 700 }}>팔레트</legend>
        <div className="choice-grid">
          {PALETTE_IDS.map((id) => {
            const t = PALETTES[id][mode]
            return (
              <label key={id} className="choice">
                <input type="radio" name="palette" value={id} checked={palette === id} disabled={saving}
                  onChange={() => change(id, appearance)} />{PALETTES[id].name}
                <span className="choice-swatches" aria-hidden="true">{dot(t.bg)}{dot(t.panel)}{dot(t.lime)}</span>
              </label>
            )
          })}
        </div>
      </fieldset>

    </section>
  )
}
