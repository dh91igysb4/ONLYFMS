// 과제 창(데일리 과제·업적 설계 2026-11-28 §9): 오늘(데일리 3개·리롤·주간) · 계절 도감(v54) · 업적(분야별·단계·칭호) · 지역 과제(기존 도전과제 10개).
import { useState } from 'react'
import { ChallengePanel } from './Menus.tsx'
import { rewardText, taskText, WEEK_NEED, type DailyTask } from './daily.ts'
import { ACHIEVEMENTS, CAT_NAMES, achvScore, achvValue, hasTitle, newAchv, type AchvCat } from './achievements.ts'
import { kstDayOf, newStats } from './stats.ts'
import { PATRON_TITLES, patronTitleOk } from './patron.ts'
import { SEASON_DECOS, SEASON_DEX, SEASON_TITLES, seasonDexNow, seasonTitleOk } from './seasonDex.ts'
import { SEASON_NAMES, seasonWeekEnd } from './clock.ts'
import { AREAS, SPECIES } from './data.ts'
import { DECOS } from './deco.ts'
import type { State, View } from './logic.ts'

type Tab = 'daily' | 'season' | 'achv' | 'region'
/** donated: 마을 금고 직접 기부 누계(금고 view.me.gift). 문턱을 넘은 후원 칭호를 칭호 목록에 더한다. 모르면 0 */
type Props = { view: View; busy: boolean; now: number; donated?: number; onReroll(index: number): void; onTitle(id: string | null): void }
const TIER_NAMES = { easy: '쉬움', normal: '보통', hard: '어려움' } as const
const MEDAL = ['동', '은', '금'] as const
const CATS: readonly AchvCat[] = ['collect', 'skill', 'record', 'explore', 'economy', 'isle', 'gallery', 'daily', 'hidden']
const num = (n: number) => n.toLocaleString('ko-KR')
const AREA_NAMES = Object.fromEntries(AREAS.map((a) => [a.id, a.name])) as Record<string, string>

/** 남은 시간 「n일 n시간」(1시간 미만은 「1시간 안」) */
function leftText(ms: number): string {
  const h = Math.floor(ms / 3_600_000)
  if (h < 1) return '1시간 안'
  return h >= 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${h}시간`
}

/** 계절 도감(v54): 이번 계절 주의 제철 어종을 다 낚으면 계절 칭호·꾸미기 */
function SeasonTab({ view, now }: { view: View; now: number }) {
  const cur = seasonDexNow(view.seasonDex, now)
  const list = SEASON_DEX[cur.season]
  const title = SEASON_TITLES.find((t) => t.season === cur.season)!
  const deco = DECOS.find((d) => d.id === SEASON_DECOS[cur.season])!
  const clears = view.seasonDex?.clears[cur.season] ?? 0
  return (
    <>
      <p className="muted">{`이번 계절 ${SEASON_NAMES[cur.season]} · ${cur.caught.length}/${list.length}종 · 남은 시간 ${leftText(seasonWeekEnd(cur.week) - now)}`}</p>
      <progress className="fish-goal-bar" max={list.length} value={cur.caught.length} aria-label="계절 도감 진행" />
      <p className="muted">
        {cur.done
          ? `이번 ${SEASON_NAMES[cur.season]} 도감을 완성했습니다(지금까지 ${clears}번). 4주 뒤 ${SEASON_NAMES[cur.season]}에 다시 시작합니다`
          : `이번 주 안에 모두 낚으면 칭호 "${title.title}"·섬 꾸미기 「${deco.name}」(작업대)를 얻습니다${clears > 0 ? `(지금까지 ${clears}번 완성)` : ''}. 계절이 바뀌면 처음부터 다시 셉니다`}
      </p>
      <ul className="fish-rods" aria-label="계절 도감">
        {list.map((id) => {
          const sp = SPECIES.find((x) => x.id === id)!
          const got = cur.caught.includes(id)
          return (
            <li key={id} className={`fish-rod${got ? ' fish-rod-owned' : ''}`}>
              <div className="fish-rod-info">
                <strong>{`${got ? '✓ ' : ''}${sp.name}`}</strong>
                <span className="muted">{AREA_NAMES[sp.area] ?? sp.area}</span>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function TaskRow({ t, canReroll, busy, onReroll }: { t: DailyTask; canReroll: boolean; busy: boolean; onReroll(): void }) {
  return (
    <li className={`fish-rod${t.done ? ' fish-rod-owned' : ''}`}>
      <div className="fish-rod-info">
        <strong>{`${TIER_NAMES[t.tier]} · ${taskText(t)}`}</strong>
        <progress className="fish-goal-bar" max={t.target} value={t.progress} aria-label={`${taskText(t)} 진행`} />
        <span className="muted">{t.done ? `완료 · 받은 보상 ${rewardText(t.reward)}` : `${num(t.progress)}/${num(t.target)} · 보상 ${rewardText(t.reward)}`}</span>
      </div>
      {canReroll && !t.done && (
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onReroll} aria-label={`${taskText(t)} 바꾸기`}>바꾸기</button>
      )}
    </li>
  )
}

export function GoalsPanel({ view, busy, now, donated = 0, onReroll, onTitle }: Props) {
  const [tab, setTab] = useState<Tab>('daily')
  const [cat, setCat] = useState<AchvCat>('collect')
  const daily = view.daily
  const today = kstDayOf(now)
  const achv = view.achv ?? newAchv()
  const state = { ...view, stats: view.stats ?? newStats() } as unknown as State
  const score = achvScore(achv)
  // 업적 칭호 + 후원 칭호(문턱을 넘었거나 지금 고른 것: 금고 값을 아직 못 받았어도 고른 칭호가 목록에서 빠지지 않게)
  const titles: { id: string; title: string }[] = [
    ...ACHIEVEMENTS.filter((d) => hasTitle(achv, d.id)),
    ...PATRON_TITLES.filter((t) => patronTitleOk(t.id, donated) || achv.title === t.id),
    ...SEASON_TITLES.filter((t) => seasonTitleOk(view.seasonDex, t.id)),
  ]
  return (
    <section className="fish-panel-body" aria-label="과제">
      <div className="fish-dex-tabs" role="tablist" aria-label="과제 종류">
        {([['daily', '오늘'], ['season', '계절 도감'], ['achv', '업적'], ['region', '지역 과제']] as const).map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`fish-dex-tab${tab === id ? ' fish-dex-tab-on' : ''}`} onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      {tab === 'daily' && (
        !daily || daily.day !== today || daily.tasks.length === 0 ? (
          <p className="muted">오늘의 과제를 불러오는 중입니다</p>
        ) : (
          <>
            <p className="muted">{`매일 자정(한국 시간)에 새 과제 3개 · 셋 다 하면 보너스 · 이번 주 ${daily.week.days}/${WEEK_NEED}일${daily.week.claimed ? ' (주간 보상 받음)' : ''}`}</p>
            <ul className="fish-rods" aria-label="오늘의 과제">
              {daily.tasks.map((t, i) => <TaskRow key={`${t.id}-${i}`} t={t} canReroll={!daily.rerolled} busy={busy} onReroll={() => onReroll(i)} />)}
            </ul>
            <p className="muted">{daily.rerolled ? '오늘은 과제를 이미 한 번 바꿨습니다' : '끝나지 않은 과제 하나를 하루 한 번 바꿀 수 있습니다'}</p>
          </>
        )
      )}
      {tab === 'season' && <SeasonTab view={view} now={now} />}
      {tab === 'achv' && (
        <>
          <p className="muted">{`업적 점수 ${num(score.score)} · ${score.count}단계`}</p>
          <label className="fish-goal-title">
            <span>칭호</span>
            <select value={achv.title ?? ''} disabled={busy || titles.length === 0} onChange={(e) => onTitle(e.target.value || null)} aria-label="칭호">
              <option value="">{titles.length === 0 ? '아직 칭호가 없습니다' : '보이지 않기'}</option>
              {titles.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
            </select>
          </label>
          <div className="fish-dex-tabs" role="tablist" aria-label="업적 분야">
            {CATS.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={cat === c} className={`fish-dex-tab${cat === c ? ' fish-dex-tab-on' : ''}`} onClick={() => setCat(c)}>{CAT_NAMES[c]}</button>
            ))}
          </div>
          <ul className="fish-rods" aria-label={`${CAT_NAMES[cat]} 업적`}>
            {ACHIEVEMENTS.filter((d) => d.cat === cat).map((d) => {
              const have = achv.tiers[d.id] ?? 0
              const maxed = have >= d.tiers.length
              if (d.cat === 'hidden') {
                return (
                  <li key={d.id} className={`fish-rod${maxed ? ' fish-rod-owned' : ''}`}>
                    <div className="fish-rod-info">
                      <strong>{maxed ? d.name : '???'}</strong>
                      <span className="muted">{maxed ? `${d.hint} · 칭호 "${d.title}"` : '조건을 채우면 드러납니다'}</span>
                    </div>
                  </li>
                )
              }
              const v = achvValue(state, d.id)
              const next = maxed ? d.tiers[d.tiers.length - 1] : d.tiers[have]
              return (
                <li key={d.id} className={`fish-rod${maxed ? ' fish-rod-owned' : ''}`}>
                  <div className="fish-rod-info">
                    <strong>{`${d.name}${have > 0 ? ` · ${d.tiers.length === 1 ? '달성' : MEDAL[have - 1]}` : ''}`}</strong>
                    <progress className="fish-goal-bar" max={next} value={Math.min(v, next)} aria-label={`${d.name} 진행`} />
                    <span className="muted">
                      {maxed ? `완료 · 칭호 "${d.title}"` : `${num(Math.min(v, next))}/${num(next)}${d.unit} · 다음 보상 ${num(d.gold[have])} JWD${have === d.tiers.length - 1 ? ` · 칭호 "${d.title}"` : ''}`}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {tab === 'region' && <ChallengePanel view={view} />}
    </section>
  )
}
