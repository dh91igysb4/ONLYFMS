import type { CSSProperties } from 'react'

/**
 * 여러 칸 스위치(theme.css .switch). 보기에는 알약 스위치(고른 칸으로 손잡이가 미끄러짐), 속은 같은 name의 라디오.
 * 화면 설정(2026-11-29)에서 시작해 플랫폼의 고르기 칸(대전·멀티·제안 게시판)이 함께 쓴다.
 * label을 주면 묶음이 radiogroup으로 그 이름을 갖는다(fieldset legend가 없는 줄에서 쓴다).
 */
export function Switch<T extends string>({ name, options, labels, value, disabled, label, onChange }: {
  name: string
  options: readonly T[]
  labels: Record<T, string>
  value: string
  disabled?: boolean
  label?: string
  onChange: (v: T) => void
}) {
  const i = Math.max(0, options.indexOf(value as T))
  return (
    <div className="switch" role={label ? 'radiogroup' : undefined} aria-label={label}
      style={{ '--n': options.length, '--i': i } as CSSProperties}>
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
