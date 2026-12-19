// 계절 도감(2026-12-19, 기획 문서 https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP 「기획안」 '다 깬 사람이 주기적으로 들어올 이유').
// 계절(실제 1주)마다 그 계절 제철 어종을 그 주 안에 모두 낚으면 계절 칭호와 계절 꾸미기를 얻는다(사용자 결정: 보상은 칭호·꾸미기, 골드 없음).
// 같은 계절이 돌아오면(4주 뒤) 처음부터 다시 연다. 순수 모듈(world 함수 번들 공용).
import { seasonOfWeek, seasonWeek, type Season } from './clock.ts'
import { SPECIES } from './data.ts'
import type { DecoId } from './deco.ts'
import type { GoalEvent } from './stats.ts'

export const SEASON_LIST: readonly Season[] = ['spring', 'summer', 'autumn', 'winter']

/** 그 계절 제철 어종: 전설·신화가 아니고, 계절 조건에 그 계절이 있되 네 계절 모두는 아닌 어종(데이터 순서) */
export function seasonDexOf(season: Season): string[] {
  return SPECIES.filter((s) => !s.legend && s.rarity !== 'legend' && s.rarity !== 'mythic' && !!s.seasons && s.seasons.length < 4 && s.seasons.includes(season)).map((s) => s.id)
}
export const SEASON_DEX: Readonly<Record<Season, readonly string[]>> = {
  spring: seasonDexOf('spring'),
  summer: seasonDexOf('summer'),
  autumn: seasonDexOf('autumn'),
  winter: seasonDexOf('winter'),
}

/** 세이브: 지금 진행 중인 계절 주(week)와 그 주에 낚은 제철 어종, 계절마다 완성한 횟수 */
export type SeasonDex = { week: number; caught: string[]; clears: Partial<Record<Season, number>> }
export const newSeasonDex = (): SeasonDex => ({ week: -1, caught: [], clears: {} })

/** 지금 주의 진행. 저장된 주가 지난 주면 빈 진행이다 */
export function seasonDexNow(d: SeasonDex | undefined, now: number): { week: number; season: Season; caught: string[]; done: boolean } {
  const week = seasonWeek(now)
  const season = seasonOfWeek(week)
  const caught = d && d.week === week ? d.caught : []
  return { week, season, caught, done: caught.length >= SEASON_DEX[season].length }
}

/**
 * 사건으로 계절 도감을 채운다. 던질 때 계절이 지금 주의 계절과 같은 포획만 센다(월요일 0시를 넘겨 끝난 낚시는 세지 않는다).
 * 이번 주에 다 채우는 순간 그 계절 완성 횟수를 1 올리고 cleared로 알린다.
 */
export function progressSeasonDex(d: SeasonDex, events: readonly GoalEvent[], now: number): { dex: SeasonDex; added: string[]; cleared: Season | null } {
  const cur = seasonDexNow(d, now)
  const list = SEASON_DEX[cur.season]
  const added: string[] = []
  for (const e of events) {
    if (e.k !== 'catch' || e.cond.season !== cur.season || !list.includes(e.species)) continue
    if (cur.caught.includes(e.species) || added.includes(e.species)) continue
    added.push(e.species)
  }
  if (added.length === 0) return { dex: d, added, cleared: null }
  const caught = [...cur.caught, ...added]
  const cleared = !cur.done && caught.length >= list.length ? cur.season : null
  const clears = cleared ? { ...d.clears, [cleared]: (d.clears[cleared] ?? 0) + 1 } : d.clears
  return { dex: { week: cur.week, caught, clears }, added, cleared }
}

/** 계절 칭호(계절 도감을 한 번이라도 완성하면) */
export const SEASON_TITLES: readonly { id: string; season: Season; title: string }[] = [
  { id: 'season-spring', season: 'spring', title: '봄의 낚시꾼' },
  { id: 'season-summer', season: 'summer', title: '여름의 낚시꾼' },
  { id: 'season-autumn', season: 'autumn', title: '가을의 낚시꾼' },
  { id: 'season-winter', season: 'winter', title: '겨울의 낚시꾼' },
]
export const isSeasonTitle = (id: string): boolean => SEASON_TITLES.some((t) => t.id === id)
export const seasonTitleOk = (d: SeasonDex | undefined, id: string): boolean => {
  const t = SEASON_TITLES.find((x) => x.id === id)
  return !!t && (d?.clears[t.season] ?? 0) > 0
}
export const seasonTitleText = (id: string): string | null => SEASON_TITLES.find((t) => t.id === id)?.title ?? null

/** 계절 꾸미기: 그 계절 도감을 한 번 완성하면 작업대에서 만들 수 있다 */
export const SEASON_DECOS: Readonly<Record<Season, DecoId>> = { spring: 'cherryTree', summer: 'parasol', autumn: 'mapleTree', winter: 'snowman' }
export const seasonOfDeco = (id: string): Season | null => SEASON_LIST.find((s) => SEASON_DECOS[s] === id) ?? null
/** 그 꾸미기를 만들 수 있는가(계절 꾸미기가 아니면 늘 true) */
export const seasonDecoOk = (d: SeasonDex | undefined, id: string): boolean => {
  const s = seasonOfDeco(id)
  return !s || (d?.clears[s] ?? 0) > 0
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const nat = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
/** 세이브에서 읽기(v54): 그 주 계절의 도감 어종만, 완성 횟수는 0 이상 정수만 */
export function migrateSeasonDex(raw: unknown): SeasonDex {
  if (!isObj(raw) || typeof raw.week !== 'number' || !Number.isInteger(raw.week)) return newSeasonDex()
  const list = SEASON_DEX[seasonOfWeek(raw.week)]
  const caught = Array.isArray(raw.caught) ? [...new Set(raw.caught.filter((x): x is string => typeof x === 'string' && list.includes(x)))] : []
  const clears: Partial<Record<Season, number>> = {}
  if (isObj(raw.clears)) for (const s of SEASON_LIST) if (nat(raw.clears[s]) > 0) clears[s] = nat(raw.clears[s])
  return { week: raw.week, caught, clears }
}
