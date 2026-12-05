// 시즌 소속 판정 (설계 docs/superpowers/specs/2026-11-01-football-data-layer-design.md §3.6). 순수 함수만.
// 경력(spells.csv)은 날짜 그대로 두고, "몇 시즌에 어느 팀"은 여기서 한 규칙으로 계산한다. 입출력은 derive-seasons.ts.
import { CALENDAR_YEAR_NATIONS, CALENDAR_YEAR_PERIODS } from './leagues.ts'
import { cmp } from './wikidata.ts'

/** 경력 한 줄에서 판정에 쓰는 열 (spells.csv와 같은 이름) */
export type SpellInput = {
  player_id: string; team_id: string; start_date: string; end_date: string; date_precision: string; loan: string
  /** 출전 수(빈칸 = 모름). 임대가 원 소속 경력을 통째로 지울 때만 본다 */
  apps?: string
}
export type Membership = { player_id: string; season: string; team_id: string; primary: string; days: string; estimated: string }

/**
 * 시즌 달력. start: 시즌 시작 월-일. windowEnd: 개막 이적시장이 끝난 다음 날(이 날 전에 끝난 구간은 그 시즌 소속이 아님).
 * split: 가을–봄(7/1 시작, 9/1까지 이적). year: 단일 연도(1/1 시작, 3/31까지 이적).
 */
export const CALENDARS = {
  split: { start: '07-01', windowEnd: '09-02' },
  year: { start: '01-01', windowEnd: '04-01' },
} as const
export type Calendar = keyof typeof CALENDARS

/** 나라의 시즌 달력. year(시즌 번호)를 주면 시기에 따라 바꾼 나라(CALENDAR_YEAR_PERIODS)도 그 시즌 달력으로, 없으면 늘 단일 연도인 나라만 'year' */
export function calendarOf(nationId: string | undefined, year?: number): Calendar {
  if (!nationId) return 'split'
  if (CALENDAR_YEAR_NATIONS.includes(nationId)) return 'year'
  const p = CALENDAR_YEAR_PERIODS[nationId]
  return year !== undefined && p?.some(([a, b]) => year >= a && year <= b) ? 'year' : 'split'
}

/** 시즌 s의 [시작, 끝) */
export function seasonRange(cal: Calendar, s: number): { from: string; to: string; windowEnd: string } {
  const c = CALENDARS[cal]
  return { from: `${s}-${c.start}`, to: `${s + 1}-${c.start}`, windowEnd: `${s}-${c.windowEnd}` }
}

/** 연도 단위 시작 Y: Y년 안의 첫 시즌 경계 */
export const yearStart = (cal: Calendar, y: number) => `${y}-${CALENDARS[cal].start}`
/** 연도 단위 종료 Y: Y-01-01 뒤의 첫 시즌 경계 (가을–봄 Y-07-01, 단일 연도 (Y+1)-01-01) */
export const yearEnd = (cal: Calendar, y: number) => cal === 'year' ? `${y + 1}-01-01` : `${y}-07-01`

/**
 * 시즌과 이보다 적게 겹치면 소속으로 치지 않는다. 종료일을 '마지막 날'(6/30)로 적은 경력과 '다음 팀 시작일'로 적은
 * 경력이 섞여 있어 시즌 경계에 하루이틀 걸치는 구간(임대 복귀일 등)을 거른다.
 */
export const MIN_DAYS = 7

const DAY = 86_400_000
const ms = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)))
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY)
const max = (a: string, b: string) => (a > b ? a : b)
const min = (a: string, b: string) => (a < b ? a : b)

/**
 * 판정용 구간 [from, to). estimated: 연도 단위 날짜나 열린 경력 닫기로 만든 경계가 있음.
 * played: 출전 기록이 있는 경력을 자르지 않은 그대로의 구간(개막 이적시장 안에 시작해 끝났어도 그 시즌에 뛴 것)
 */
export type Interval = { from: string; to: string; estimated: boolean; played?: boolean }
type Built = { spell: SpellInput; from: string; to: string | null; estimated: boolean }
export type CalOf = (teamId: string, season: number) => Calendar

/** 날짜만 해석한 구간. 종료일이 없거나 오늘 뒤면 to = null (나중에 닫는다) */
function baseOf(spell: SpellInput, calOf: CalOf, today: string): Built {
  const isYear = spell.date_precision === 'year'
  const sy = Number(spell.start_date.slice(0, 4))
  let from = isYear ? yearStart(calOf(spell.team_id, sy), sy) : spell.start_date
  let to: string | null = null
  if (spell.end_date) {
    const ey = Number(spell.end_date.slice(0, 4))
    to = isYear ? yearEnd(calOf(spell.team_id, ey), ey) : spell.end_date
    // 가을–봄 팀에서 시작·종료가 같은 해면 그해 1~6월(겨울 임대 등 반 시즌)로 본다.
    // 단 앞 시즌이 단일 연도인 달력 전환 해(러시아 2011, 칠레 2013, 아르헨티나 2016, 우크라이나 1992)는 1~6월이 어느 시즌에도
    // 걸리지 않으므로 그해 7~12월로 보고 새 가을–봄 첫 시즌에 넣는다(바르코스 벨레스 2016: 2016-17 리그 1라운드 데뷔)
    if (isYear && to <= from) {
      if (calOf(spell.team_id, sy - 1) === 'year') to = `${sy + 1}-01-01`
      else from = `${sy}-01-01`
    }
    if (to > today) to = null
  }
  return { spell, from, to, estimated: isYear }
}

/**
 * 뒤 경력이 없는 열린 구간의 끝. 생일이 있고 오늘 기준 만 40세를 넘었고 구간이 5년 이상 전에 시작했으면
 * max(시작 + 1년, 만 38세 해 6월 30일)에서 닫는다(은퇴 선수의 종료일 누락, 설계 2026-11-25 §3.4).
 * 최근 5년 안에 시작한 구간은 40세 넘어 뛰는 현역(호날두 등)일 수 있어 연다. 아니면 null(오늘까지 연다). 연도만 있는 생일은 그해 1월 1일.
 */
export function openEndFor(from: string, birth: string | undefined, today: string): string | null {
  if (!birth || !/^\d{4}/.test(birth)) return null
  const b = birth.length === 4 ? `${birth}-01-01` : birth.slice(0, 10)
  const by = Number(b.slice(0, 4))
  const turned40 = `${by + 40}${b.slice(4)}`
  if (today <= turned40) return null
  if (from > `${Number(today.slice(0, 4)) - 5}${today.slice(4)}`) return null
  const plusYear = `${Number(from.slice(0, 4)) + 1}${from.slice(4)}`
  return max(plusYear, `${by + 38}-06-30`)
}

/**
 * 선수 한 명의 경력을 판정용 구간으로. 열린 경력은 그 뒤 다른 팀 완전 이적(임대는 아무 경력) 시작일로 닫고, 없으면 오늘까지
 * (birth가 있고 40세가 넘었으면 openEndFor로 닫는다).
 * 원 소속 구간에서는 다른 팀 임대 구간을 뺀다. 결과는 팀별 구간 목록.
 */
export function playerIntervals(spells: readonly SpellInput[], calOf: CalOf, today: string, birth?: string): { team_id: string; intervals: Interval[] }[] {
  const built = spells.map((s) => baseOf(s, calOf, today))
  for (const b of built) {
    if (b.to !== null) continue
    const isLoan = b.spell.loan === 'true'
    const next = built
      .filter((o) => o !== b && o.spell.team_id !== b.spell.team_id && o.from > b.from && (isLoan || o.spell.loan !== 'true'))
      .map((o) => o.from).sort()[0]
    const closed = next === undefined ? openEndFor(b.from, birth, today) : null
    if (next !== undefined) { b.to = next; b.estimated = true } else if (closed !== null) { b.to = closed; b.estimated = true } else b.to = max(today, b.from)
  }
  const done = built.filter((b) => b.to! > b.from) as (Built & { to: string })[]
  const loans = done.filter((b) => b.spell.loan === 'true')
  const out: { team_id: string; intervals: Interval[] }[] = []
  const played = (s: SpellInput) => Number(s.apps) > 0
  const minus = (b: Built & { to: string }, ls: readonly (Built & { to: string })[]) => {
    let pieces: Interval[] = [{ from: b.from, to: b.to, estimated: b.estimated }]
    for (const l of ls) {
      if (l.spell.team_id === b.spell.team_id) continue
      pieces = pieces.flatMap((p) => {
        if (l.to <= p.from || l.from >= p.to) return [p]
        const est = p.estimated || l.estimated
        const parts: Interval[] = []
        if (l.from > p.from) parts.push({ from: p.from, to: l.from, estimated: est })
        if (l.to < p.to) parts.push({ from: l.to, to: p.to, estimated: est })
        return parts
      })
    }
    return pieces
  }
  for (const b of done) {
    let pieces: Interval[] = b.spell.loan === 'true' ? [{ from: b.from, to: b.to, estimated: b.estimated }] : minus(b, loans)
    // 연도 단위 임대들이 출전 기록이 있는 원 소속 경력을 통째로 덮으면(요보 마르세유: 2001–03에서 테네리페 2001–02·에버턴 2002–03)
    // 1) 출전 기록이 있는 임대만 뺀다(출전 0인 임대는 짧게 다녀온 것으로 본다). 2) 그래도 시즌 소속이 안 생기면
    // 원 소속에서 뛴 건 임대 전 반 시즌이다. 연도 단위면 시작 해 1~6월(겨울 입단, 자카리아 유벤투스 2022 → 2021-22,
    // 콰드라도 첼시 2015 → 2014-15), 일 단위면 시작일부터 한 해. 둘 다 추정
    if (b.spell.loan !== 'true' && played(b.spell) && !countsAny(b.spell.team_id, pieces, calOf)) {
      pieces = minus(b, loans.filter((l) => played(l.spell)))
      if (!countsAny(b.spell.team_id, pieces, calOf)) {
        const y = Number(b.spell.start_date.slice(0, 4))
        pieces = b.spell.date_precision === 'year'
          ? [{ from: `${y}-01-01`, to: `${y}-07-01`, estimated: true }]
          : [{ from: b.from, to: min(b.to, `${y + 1}${b.from.slice(4)}`), estimated: true }]
      }
      for (const p of pieces) p.estimated = true
    }
    if (played(b.spell) && pieces.length === 1 && pieces[0].from === b.from && pieces[0].to === b.to) pieces[0].played = true
    out.push({ team_id: b.spell.team_id, intervals: pieces })
  }
  return out
}

/** 출전 기록이 있는 경력 전체가 개막 이적시장 안에 시작해 끝났으면(마르크 기우 선덜랜드 2025-08-06~09-01, 2경기) 그 시즌에 뛴 것 */
const inWindow = (iv: Interval, r: { from: string }) => iv.played === true && iv.from >= r.from

/** 구간들이 시즌 소속을 하나라도 만드는지 (deriveMemberships와 같은 판정: 개막 이적시장 안에서 끝난 구간 제외, 시즌별 MIN_DAYS) */
function countsAny(team: string, pieces: readonly Interval[], calOf: CalOf): boolean {
  const days = new Map<number, number>()
  for (const iv of pieces) {
    for (let s = Number(iv.from.slice(0, 4)) - 1; s <= Number(iv.to.slice(0, 4)); s++) {
      const r = seasonRange(calOf(team, s), s)
      if (iv.from >= r.to || iv.to <= r.from || (iv.to < r.windowEnd && !inWindow(iv, r))) continue
      const d = daysBetween(max(iv.from, r.from), min(iv.to, r.to))
      if (d > 0) days.set(s, (days.get(s) ?? 0) + d)
    }
  }
  return [...days.values()].some((d) => d >= MIN_DAYS)
}

/**
 * 시즌 소속. 구간이 시즌과 겹치면 소속, 단 개막 이적시장 안에서 끝난 구간은 빼고(출전 전 이적으로 본다).
 * 한 시즌 여러 팀이면 머문 날이 가장 많은 팀이 primary, 같으면 늦게 온 팀.
 */
export function deriveMemberships(
  spells: readonly SpellInput[],
  teamNation: ReadonlyMap<string, string>,
  opts: { from: number; to: number; today: string; birth?: ReadonlyMap<string, string>; active?: ReadonlySet<string> },
): Membership[] {
  const calOf: CalOf = (t, s) => calendarOf(teamNation.get(t), s)
  const byPlayer = new Map<string, SpellInput[]>()
  for (const s of spells) {
    const list = byPlayer.get(s.player_id)
    if (list) list.push(s); else byPlayer.set(s.player_id, [s])
  }
  const rows: Membership[] = []
  for (const [player, list] of byPlayer) {
    type Acc = { team: string; days: number; estimated: boolean; arrived: string }
    const seasons = new Map<number, Map<string, Acc>>()
    for (const { team_id, intervals } of playerIntervals(list, calOf, opts.today, opts.active?.has(player) ? undefined : opts.birth?.get(player))) {
      for (const iv of intervals) {
        const first = Math.max(opts.from, Number(iv.from.slice(0, 4)) - 1)
        const last = Math.min(opts.to, Number(iv.to.slice(0, 4)))
        for (let s = first; s <= last; s++) {
          const r = seasonRange(calOf(team_id, s), s)
          if (iv.from >= r.to || iv.to <= r.from) continue
          if (iv.to < r.windowEnd && !inWindow(iv, r)) continue
          const days = daysBetween(max(iv.from, r.from), min(iv.to, r.to))
          if (days <= 0) continue
          let m = seasons.get(s)
          if (!m) seasons.set(s, (m = new Map()))
          const acc = m.get(team_id)
          if (acc) { acc.days += days; acc.estimated ||= iv.estimated; if (iv.from < acc.arrived) acc.arrived = iv.from }
          else m.set(team_id, { team: team_id, days, estimated: iv.estimated, arrived: iv.from })
        }
      }
    }
    for (const [season, m] of seasons) {
      const accs = [...m.values()].filter((a) => a.days >= MIN_DAYS)
      if (!accs.length) continue
      const top = accs.reduce((a, b) => (b.days > a.days || (b.days === a.days && b.arrived > a.arrived) ? b : a))
      for (const a of accs) {
        rows.push({
          player_id: player, season: String(season), team_id: a.team, primary: String(a === top),
          days: String(a.days), estimated: String(a.estimated),
        })
      }
    }
  }
  return rows.sort((a, b) => cmp(a.player_id, b.player_id) || cmp(a.season, b.season) || cmp(a.team_id, b.team_id))
}

export const MEMBERSHIP_COLUMNS: (keyof Membership)[] = ['player_id', 'season', 'team_id', 'primary', 'days', 'estimated']
