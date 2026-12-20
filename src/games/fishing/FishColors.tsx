import './shinyMenus.css'

/** 도감과 전시관은 같은 색 선택기를 쓰되 도감에서 본 색은 전시에 영향을 주지 않는다. */
export function FishColors({ name, shiny, exhibit = false, disabled = false, onPick }: {
  name: string; shiny: boolean; exhibit?: boolean; disabled?: boolean; onPick(value: boolean): void
}) {
  const verb = exhibit ? '전시' : '보기'
  return (
    <span role="group" className="fish-colors" aria-label={`${name} ${verb} 색상`}>
      {[false, true].map((color) => {
        const label = color ? '이로치' : '일반색'
        return (
          <button key={label} type="button" disabled={disabled} aria-pressed={color === shiny}
            aria-label={`${name} ${label} ${verb}`} onClick={() => { if (color !== shiny) onPick(color) }}>
            {color && <span aria-hidden="true">✦ </span>}{label}
          </button>
        )
      })}
    </span>
  )
}

export function ShinyBadge({ count }: { count?: number }) {
  return count ? <span className="fish-shiny-badge"><span aria-hidden="true">✦ </span>이로치 {count}마리</span> : null
}
