import type { SoundPrefs } from './prefs.ts'

export function SoundSettings({ sound, onChange }: { sound: SoundPrefs; onChange(p: SoundPrefs): void }) {
  const slider = (key: 'volume' | 'engine', label: string) => (
    <label className="dr-sound-row">
      <span>{label}</span>
      <input
        type="range" min={0} max={100} step={1} aria-label={label} disabled={!sound.on}
        value={Math.round(sound[key] * 100)}
        onChange={(e) => onChange({ ...sound, [key]: Number(e.currentTarget.value) / 100 })}
      />
    </label>
  )
  return (
    <div className="dr-sound" role="group" aria-label="소리">
      <button type="button" aria-pressed={sound.on} className={`btn btn-ghost btn-sm dr-ghost${sound.on ? ' is-on' : ''}`} onClick={() => onChange({ ...sound, on: !sound.on })}>
        {sound.on ? '소리 켜짐' : '소리 꺼짐'}
      </button>
      {slider('volume', '전체 음량')}
      {slider('engine', '엔진 소리')}
    </div>
  )
}
