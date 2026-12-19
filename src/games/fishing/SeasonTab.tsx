import { useState, useEffect } from 'react'
import { FishIcon } from './FishIcon.tsx'
import { ItemIcon } from './ItemIcon.tsx'
import { FishViewer } from './FishViewer.tsx'
import type { View } from './logic.ts'
import { SEASON_DECOS, SEASON_DEX, SEASON_TITLES, seasonDexNow } from './seasonDex.ts'
import { SEASON_NAMES, seasonWeekEnd } from './clock.ts'
import { AREAS, SPECIES } from './data.ts'
import { DECOS } from './deco.ts'

const AREA_NAMES = Object.fromEntries(AREAS.map((a) => [a.id, a.name])) as Record<string, string>

/** 남은 시간 「n일 n시간」(1시간 미만은 「1시간 안」) */
function leftText(ms: number): string {
  const h = Math.floor(ms / 3_600_000)
  if (h < 1) return '1시간 안'
  return h >= 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${h}시간`
}

/** 계절 도감(v54): 이번 계절 주의 제철 어종을 다 낚으면 계절 칭호·꾸미기 */
export function SeasonTab({ view, now, models }: { view: View; now: number; models?: boolean }) {
  const [inspect, setInspect] = useState<string | null>(null)
  const [clock, setClock] = useState(now)
  useEffect(() => {
    const offset = now - Date.now()
    const timer = window.setInterval(() => setClock(Date.now() + offset), 30_000)
    return () => window.clearInterval(timer)
  }, [now])
  const time = Math.max(clock, now)
  const cur = seasonDexNow(view.seasonDex, time)
  const list = SEASON_DEX[cur.season]
  const title = SEASON_TITLES.find((t) => t.season === cur.season)!
  const deco = DECOS.find((d) => d.id === SEASON_DECOS[cur.season])!
  const clears = view.seasonDex?.clears[cur.season] ?? 0
  return (
    <>
      {models ? <div className="fv-season-summary" data-season={cur.season}>
        <div className="fv-season-count">
          <strong>{SEASON_NAMES[cur.season]} 도감</strong>
          <span>{cur.caught.length} / {list.length}종</span>
          <small>{leftText(seasonWeekEnd(cur.week) - time)} 남음</small>
        </div>
        <progress max={list.length} value={cur.caught.length} aria-label="계절 도감 진행" />
        <div className="fv-season-reward">
          <ItemIcon id={'deco-' + deco.id} models />
          <div><strong>{cur.done ? '이번 주 완성' : clears ? '이미 획득한 보상' : '이번 주 완성 보상'}</strong>
            <p>칭호 ‘{title.title}’ · {deco.name} 제작 {clears ? '가능' : '해금'}</p></div>
        </div>
      </div> : <>
      <p className="muted">{`이번 계절 ${SEASON_NAMES[cur.season]} · ${cur.caught.length}/${list.length}종 · 남은 시간 ${leftText(seasonWeekEnd(cur.week) - time)}`}</p>
      <progress className="fish-goal-bar" max={list.length} value={cur.caught.length} aria-label="계절 도감 진행" />
      <p className="muted">
        {cur.done
          ? `이번 ${SEASON_NAMES[cur.season]} 도감을 완성했습니다(지금까지 ${clears}번). 4주 뒤 ${SEASON_NAMES[cur.season]}에 다시 시작합니다`
          : `이번 주 안에 모두 낚으면 칭호 "${title.title}"·섬 꾸미기 「${deco.name}」(작업대)를 얻습니다${clears > 0 ? `(지금까지 ${clears}번 완성)` : ''}. 계절이 바뀌면 처음부터 다시 셉니다`}
      </p>
      </>}
      <ul className="fish-rods fv-season" aria-label="계절 도감">
        {list.map((id) => {
          const sp = SPECIES.find((x) => x.id === id)!
          const got = cur.caught.includes(id)
          const known = got || !!view.dex[id]
          const expanded = known && inspect === id
          return (
            <li key={id} data-caught={got || undefined} className={`fish-rod${got ? ' fish-rod-owned' : ''}`}>
              {models && <FishIcon id={id} models silhouette={!known} />}
              <div className="fish-rod-info">
                <strong>{`${got ? '✓ ' : ''}${sp.name}`}</strong>
                <span className="muted">{AREA_NAMES[sp.area] ?? sp.area}</span>
              </div>
              {models && known && <button type="button" className="btn btn-sm btn-ghost"
                aria-label={sp.name + ' 3D 보기'} aria-expanded={expanded}
                onClick={() => setInspect(expanded ? null : sp.id)}>{expanded ? '접기' : '3D 보기'}</button>}
              {models && expanded && <FishViewer species={sp} />}
            </li>
          )
        })}
      </ul>
    </>
  )
}
