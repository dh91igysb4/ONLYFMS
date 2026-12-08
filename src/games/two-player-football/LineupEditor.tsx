// Two player football 자유 배치 편집기 (2026-12-08 사용자 결정: 진형을 마음대로 배치).
// 내 진영(좌석 0 기준 x 0~500)을 골문이 아래로 오게 세워서 보여 주고, 원판을 끌어 옮긴다.
import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { FORMATIONS, legalSpot, validLineup } from './formations.ts'
import { DISC_R, FIELD, type Vec } from './physics.ts'
import { TEAMS, teamById, type Level } from './teams.ts'

const TOP = 20 // 가운데 줄 위 여백
const GOAL_LINE = TOP + FIELD.w / 2 // 골라인 화면 y
const VB_W = FIELD.h
const VB_H = GOAL_LINE + FIELD.goalD + 10
const MOUTH_TOP = FIELD.h / 2 - FIELD.goalW / 2

/** 좌석 0 기준 자리 → 화면(viewBox) 좌표. mirror면 좌우를 뒤집는다(좌석 1은 경기장에서 골문을 아래로 두면 좌우가 바뀐다) */
export function toView([x, y]: Vec, mirror: boolean): Vec {
  return [mirror ? FIELD.h - y : y, GOAL_LINE - x]
}

export function fromView([sx, sy]: Vec, mirror: boolean): Vec {
  const x = Math.round(GOAL_LINE - sy)
  const y = Math.round(mirror ? FIELD.h - sx : sx)
  return [
    Math.min(FIELD.w / 2 - DISC_R, Math.max(DISC_R, x)),
    Math.min(FIELD.h - DISC_R, Math.max(DISC_R, y)),
  ]
}

/** 놓을 수 없는 원판 번호(벽·골대·가운데 원에 걸리거나 다른 원판과 겹침) */
export function badSpots(spots: Vec[]): Set<number> {
  const bad = new Set<number>()
  spots.forEach((p, i) => {
    if (!legalSpot(p)) bad.add(i)
    for (let j = 0; j < spots.length; j++) {
      if (j === i) continue
      const dx = p[0] - spots[j][0]
      const dy = p[1] - spots[j][1]
      if (dx * dx + dy * dy < 4 * DISC_R * DISC_R) bad.add(i)
    }
  })
  return bad
}

const copy = (s: Vec[]): Vec[] => s.map(([x, y]) => [x, y] as Vec)

const dots = (n: Level) => '●'.repeat(n) + '○'.repeat(5 - n)

/** 팀 고르기(처음 배치 때만). 팀 색 견본은 CLAUDE.md 색 예외(Two player football 팀 색) */
function TeamPicker({ team, onTeam }: { team: string | null; onTeam(id: string): void }) {
  return (
    <div className="tpf-teams" role="radiogroup" aria-label="팀">
      {TEAMS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="radio"
          aria-checked={team === t.id}
          aria-label={t.name}
          className={`tpf-team${team === t.id ? ' tpf-chosen' : ''}`}
          onClick={() => onTeam(t.id)}
        >
          <span className="tpf-swatch" style={{ background: t.home.main, borderColor: t.home.trim }} aria-hidden="true" />
          <span className="tpf-team-name">{t.name}</span>
          <span className="tpf-stats muted">
            <span>에임 {dots(t.aim)}</span>
            <span>파워 {dots(t.power)}</span>
            <span>시간 {dots(t.time)}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

export function LineupEditor({ seatName, mirror, busy, onPick, initial, teamPick = false }: {
  seatName: string
  mirror: boolean
  busy: boolean
  /** teamPick이면 고른 팀도 함께 넘긴다 */
  onPick(spots: Vec[], team: string | null): void
  /** 시작 배치(득점 뒤 다시 배치는 지금 진형). 없으면 첫 미리 정한 진형 */
  initial?: Vec[]
  /** 처음 배치: 팀도 고른다 */
  teamPick?: boolean
}) {
  const [spots, setSpots] = useState<Vec[]>(() => copy(initial ?? FORMATIONS[0].spots))
  const [preset, setPreset] = useState<string | null>(initial ? null : FORMATIONS[0].id)
  const [team, setTeam] = useState<string | null>(null)
  const kit = teamById(team)?.home ?? null
  const [drag, setDrag] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const clipId = `tpf-clip-${useId().replace(/:/g, '')}`
  const bad = badSpots(spots)
  const ok = validLineup(spots)
  const ready = ok && (!teamPick || team !== null)

  const pointerToField = (e: ReactPointerEvent): Vec | null => {
    const r = svgRef.current?.getBoundingClientRect()
    if (!r || r.width === 0 || r.height === 0) return null
    return fromView([((e.clientX - r.left) / r.width) * VB_W, ((e.clientY - r.top) / r.height) * VB_H], mirror)
  }
  const move = (e: ReactPointerEvent) => {
    if (drag === null) return
    const p = pointerToField(e)
    if (!p) return
    setSpots((old) => old.map((q, i) => (i === drag ? p : q)))
    setPreset(null)
  }

  const [cx, cy] = toView([FIELD.w / 2, FIELD.h / 2], mirror)
  const c = FIELD.cornerR
  const W = FIELD.h
  const field = `M0 ${TOP} H${W} V${GOAL_LINE - c} A${c} ${c} 0 0 1 ${W - c} ${GOAL_LINE} H${c} A${c} ${c} 0 0 1 0 ${GOAL_LINE - c} Z`

  return (
    <div className="stack tpf-pick">
      <p className="tpf-pick-title">{teamPick ? `${seatName}의 팀과 진형을 정해 주세요` : `${seatName}의 진형을 다시 배치해 주세요`}</p>
      {teamPick && <TeamPicker team={team} onTeam={setTeam} />}
      <p className="muted tpf-pick-help">원판을 끌어 옮겨요. 아래 버튼은 시작 배치예요.</p>
      <div className="tpf-presets">
        {FORMATIONS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`btn tpf-preset${preset === f.id ? ' tpf-chosen' : ''}`}
            aria-pressed={preset === f.id}
            onClick={() => { setSpots(copy(f.spots)); setPreset(f.id) }}
          >
            {f.label}
          </button>
        ))}
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="tpf-lineup"
        role="group"
        aria-label="배치판"
        onPointerMove={move}
        onPointerUp={(e) => { move(e); setDrag(null) }}
        onPointerCancel={() => setDrag(null)}
      >
        <defs>
          <clipPath id={clipId}><path d={field} /></clipPath>
        </defs>
        <path d={field} className="tpf-lineup-field" />
        <g clipPath={`url(#${clipId})`}>
          <rect x={(W - 300) / 2} y={GOAL_LINE - 130} width={300} height={130} className="tpf-lineup-line" />
          <rect x={(W - 150) / 2} y={GOAL_LINE - 50} width={150} height={50} className="tpf-lineup-line" />
          <circle cx={cx} cy={cy} r={FIELD.centerR + DISC_R} className="tpf-lineup-no" />
          <circle cx={cx} cy={cy} r={FIELD.centerR} className="tpf-lineup-line" />
        </g>
        <path d={field} className="tpf-lineup-edge" />
        <rect x={MOUTH_TOP} y={GOAL_LINE} width={FIELD.goalW} height={FIELD.goalD} className="tpf-lineup-goal" />
        {spots.map((p, i) => {
          const [x, y] = toView(p, mirror)
          return (
            <g
              key={i}
              role="button"
              aria-label={`${i + 1}번 원판`}
              className={`tpf-lineup-disc${bad.has(i) ? ' tpf-bad' : ''}${i === 0 ? ' tpf-gk' : ''}${drag === i ? ' tpf-drag' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault()
                try { svgRef.current?.setPointerCapture?.(e.pointerId) } catch { /* jsdom 등 */ }
                setDrag(i)
              }}
            >
              <circle cx={x} cy={y} r={DISC_R} style={kit && !bad.has(i) ? { fill: kit.main, stroke: kit.trim } : undefined} />
              <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="middle" style={kit && !bad.has(i) ? { fill: kit.number } : undefined}>{i + 1}</text>
            </g>
          )
        })}
      </svg>
      {!ok && <p className="error tpf-pick-help">빨간 원판은 놓을 수 없는 자리예요(벽·골대·가운데 원·다른 원판과 겹침).</p>}
      {teamPick && team === null && <p className="muted tpf-pick-help">팀을 골라 주세요.</p>}
      <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={() => onPick(copy(spots), teamPick ? team : null)}>
        이 배치로
      </button>
    </div>
  )
}
