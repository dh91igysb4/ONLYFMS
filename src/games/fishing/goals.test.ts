// 데일리 과제·업적(설계 2026-11-28-fishing-daily-achievements-design.md): 통계·사건·데일리·업적·logic 연결(v31).
import { describe, expect, it } from 'vitest'
import { conditionsAt } from './clock.ts'
import { DEFAULT_AREAS, FISHING_AREAS, MIN_FIGHT_MS, RODS, SPECIES, type AreaId } from './data.ts'
import { logic, newIsle, type Action, type State } from './logic.ts'
import { newMine, type MineFloor, type MineObj } from './mine/state.ts'
import { applyStats, kstDayOf, migrateStats, newStats, type GoalEvent } from './stats.ts'
import { chopSeed, treeOfDay } from './chop.ts'
import { steadyChopLog } from './testFixtures.ts'
import { goalEvents } from './goalEvents.ts'
import { SEASON_DEX, newSeasonDex } from './seasonDex.ts'
import { WEATHERS } from './clock.ts'
import {
  CANDIDATES, INCOME_REF, TIERS, allDoneReward, baseReward, dailyRng, ensureDaily, grantReward, migrateDaily, newDaily, progressDaily, rainOnDay,
  rerollDaily, stageOf, target, taskText, weekStart, weeklyReward, type DailyTask,
} from './daily.ts'
import { ACHIEVEMENTS, DONE_ACHV, achvScore, achvValue, grantAchievements, hasTitle, migrateAchv, newAchv, reachedTier } from './achievements.ts'
import { bestSpot, hourlyIncome } from './econSim.ts'
import { newEcon } from './research.ts'
import { newGallery } from './gallery.ts'
import { SPOT_NAMES } from './spotNames.ts'

const T = Date.UTC(2026, 10, 28, 3) // KST 2026-11-28 12:00
const DAY = 86_400_000
const base = (over: Partial<State> = {}): State => ({ ...logic.init(), ...over })
const ok = (r: ReturnType<typeof logic.apply>) => { if ('error' in r) throw new Error(r.error); return r }
const hooked = (species: string, sizeCm: number, area: AreaId, spot: string, over: Partial<State> = {}, at = T): State =>
  base({ ...over, pending: { species, sizeCm, biteDelayMs: 3000, startedAt: at, hookedAt: at + 3000, area, spot, cond: conditionsAt(at), power: 0.5 } })
const catchAt = (s: State, perfect = false, at = T) => ok(logic.apply(s, { type: 'resolve', success: true, perfect }, { now: at + 3000 + MIN_FIGHT_MS, rng: () => 0.5, gold: 0 }))
const catchEv = (over: Partial<Extract<GoalEvent, { k: 'catch' }>> = {}): GoalEvent => ({
  k: 'catch', species: 'anchovy', sizeCm: 10, perfect: false, area: 'village', spot: 'shore', cond: conditionsAt(T), research: false, potion: false, bagFull: false, bagCap: 20, ...over,
})

describe('통계(stats.ts)', () => {
  it('포획·퍼펙트 연속·자리·대물/최대/최소·계절·하루', () => {
    const big = SPECIES.find((x) => x.id === 'mackerel')!
    let s = applyStats(newStats(), [catchEv({ perfect: true }), catchEv({ perfect: true }), catchEv({ species: 'mackerel', sizeCm: big.maxCm })], T)
    expect([s.catches, s.perfects, s.perfectRun, s.perfectBest]).toEqual([3, 2, 0, 2])
    expect(s.bySpot).toEqual({ 'village:shore': 3 })
    expect(s.big).toEqual(['mackerel'])
    expect(s.max).toEqual(['mackerel'])
    expect(s.tiny).toEqual([]) // 멸치 10cm는 하위 1%가 아니다
    expect(applyStats(newStats(), [catchEv({ sizeCm: SPECIES.find((x) => x.id === 'anchovy')!.minCm })], T).tiny).toEqual(['anchovy'])
    expect(s.seasons).toEqual([conditionsAt(T).season])
    expect(s.day).toMatchObject({ day: '2026-11-28', catches: 3 })
    s = applyStats(s, [{ k: 'miss' }, catchEv()], T + DAY)
    expect(s.day).toMatchObject({ day: '2026-11-29', catches: 1 })
    expect(s.dayBest).toBe(3)
  })
  it('감쇠 없이 150마리 판 날은 한 번만 센다', () => {
    let s = applyStats(newStats(), [{ k: 'sell', n: 100, income: 1000, soldBefore: 0 }], T)
    s = applyStats(s, [{ k: 'sell', n: 60, income: 500, soldBefore: 100 }], T)
    s = applyStats(s, [{ k: 'sell', n: 60, income: 500, soldBefore: 160 }], T)
    expect(s.cleanDays).toBe(1)
    expect(s.day).toMatchObject({ sold: 220, income: 2000 })
  })
  it('숨은 업적 조건', () => {
    const night = { ...conditionsAt(T), gameMinute: 30, season: 'winter' as const, weather: 'rain' as const }
    const s = applyStats(newStats(), [
      catchEv({ species: 'dragon-king', perfect: true }),
      catchEv({ species: 'grouper', cond: { ...conditionsAt(T), gameMinute: 20 } }),
      catchEv({ spot: 'ice', area: 'summit', species: 'arctic-char', perfect: true, cond: night }),
      catchEv({ bagFull: true, bagCap: 60 }),
    ], T)
    expect(s.hidden.sort()).toEqual(['h-dragon-perfect', 'h-full-bag', 'h-midnight', 'h-snow-night'].sort())
    expect(applyStats(newStats(), [{ k: 'trash', n: 100 }], T).hidden).toEqual(['h-trash'])
  })
  it('v30 소급: 총 포획 = 도감 count 합, 대물·최대 = 도감 maxCm, 연구 재포획 = 기증 + 전시×2', () => {
    const mk = SPECIES.find((x) => x.id === 'mackerel')!
    const m = migrateStats(undefined, { anchovy: { count: 5, maxCm: 9 }, mackerel: { count: 2, maxCm: mk.maxCm } }, { donated: { grouper: 1 }, exhibits: ['imugi'] })
    expect([m.catches, m.big, m.max, m.researchCatches]).toEqual([7, ['mackerel'], ['mackerel'], 3])
    const again = migrateStats(JSON.parse(JSON.stringify(m)), {}, { donated: {}, exhibits: [] })
    expect(again).toEqual(m)
  })
})

describe('사건(goalEvents.ts)', () => {
  it('잡기는 던질 때 지역·자리·조건, 놓치면 miss, 팔기·쓰레기통·어분 증가', () => {
    const s = hooked('anchovy', 10, 'village', 'shore', { econ: { ...newEcon(), meal: 0 } })
    const r = catchAt(s, true)
    const ev = goalEvents(s, r.state, { type: 'resolve' }, r.result, T)
    expect(ev[0]).toMatchObject({ k: 'catch', species: 'anchovy', area: 'village', spot: 'shore', perfect: true })
    expect(goalEvents(s, { ...s, pending: null }, { type: 'resolve' }, { caught: null }, T)).toEqual([{ k: 'miss' }])
    const bag = [{ id: 1, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }]
    expect(goalEvents(base({ bag }), base(), { type: 'sell' }, { earned: 30 }, T)).toEqual([{ k: 'sell', n: 1, income: 30, soldBefore: 0 }])
    expect(goalEvents(base({ bag }), base(), { type: 'discard', at: 'trash' }, {}, T)).toEqual([{ k: 'trash', n: 1 }])
    expect(goalEvents(base(), base({ econ: { ...newEcon(), meal: 3 } }), { type: 'grind' }, {}, T)).toEqual([{ k: 'meal', n: 3 }])
  })
})

describe('숲 벌목·폐광 캐기 사건(자원 역할 나누기 2026-12-07 §4.3, 폐광 탐험 2026-12-08 §5)', () => {
  const ROWS = ['WWWWWWW', 'W_____W', 'W_____W', 'W_____W', 'W_____W', 'W_____W', 'WWWWWWW']
  const FILL: MineObj[] = [[1, 5, 'rock', 1], [2, 5, 'rock', 1], [4, 5, 'rock', 1], [5, 5, 'rock', 1], [5, 1, 'rock', 1]]
  const room = (objs: MineObj[]): MineFloor => ({ floor: 3, tpl: 0, rows: ROWS, up: { tx: 1, ty: 1, facing: 'up' }, lift: null, objs: [...objs, ...FILL], hidden: null, exit: null })
  const withIsle = (objs: MineObj[] = [], bombs = 0): State =>
    base({ isle: { ...newIsle('crescent') }, areas: [...DEFAULT_AREAS, 'cave'], mine: { ...newMine(T), deepest: 3, bombs, here: room(objs) } })
  const act = (s: State, a: Record<string, unknown>) => ok(logic.apply(s, a as never, { now: T, rng: () => 0.99, gold: 0 }))
  it('chop은 chop, 곡괭이로 물체를 깨면 dig 사건, 업적 자원 캐기(gathers)는 둘 다 세고 옛 횟수에 이어 센다', () => {
    const s0 = withIsle([[3, 3, 'rock', 1]])
    const day = kstDayOf(T)
    const chopA = { type: 'chop', id: treeOfDay(day).id, log: steadyChopLog(chopSeed(day), 285, 40) }
    const c = act(s0, chopA)
    expect(goalEvents(s0, c.state, chopA, c.result, T)).toEqual([{ k: 'chop', cuts: 40, base: 14 }])
    const hit = { type: 'mineHit', tx: 3, ty: 3, at: { tx: 3, ty: 4 } }
    const d = act(c.state, hit)
    expect(goalEvents(c.state, d.state, hit, d.result, T)).toEqual([{ k: 'dig' }])
    // v51: 벌목 한 판은 기본 나무 수만큼 센다
    expect(applyStats({ ...newStats(), gathers: 40 }, [{ k: 'chop', cuts: 40, base: 14 }, { k: 'dig' }, { k: 'chop', cuts: 3, base: 1 }], T).gathers).toBe(56)
    expect(achvValue({ ...d.state, stats: applyStats(newStats(), [{ k: 'chop', cuts: 6, base: 2 }, { k: 'dig' }], T) }, 'a-gather')).toBe(3)
    expect(c.state.stats.gathers - s0.stats.gathers).toBe(14)
    expect(d.state.stats.gathers - c.state.stats.gathers).toBe(1)
  })
  it('깨지지 않은 곡괭이질·잡초는 세지 않고, 폭탄은 깬 잡초 아닌 물체 수만큼', () => {
    const s = withIsle([[3, 3, 'iron', 2], [2, 3, 'weed', 1]])
    const half = act(s, { type: 'mineHit', tx: 3, ty: 3, at: { tx: 3, ty: 4 } })
    expect(half.state.stats.gathers - s.stats.gathers).toBe(0)
    const weed = act(s, { type: 'mineHit', tx: 2, ty: 3, at: { tx: 2, ty: 4 } })
    expect(weed.state.stats.gathers - s.stats.gathers).toBe(0)
    // 폭탄 대상 (3,3)은 빈 바닥, 범위 안에 잡초 아닌 물체 3개 + 잡초 1개
    const b0 = withIsle([[3, 1, 'rock', 1], [3, 2, 'iron', 2], [4, 3, 'crystal', 3], [2, 3, 'weed', 1]], 1)
    const bomb = { type: 'mineBomb', tx: 3, ty: 3, at: { tx: 3, ty: 4 } }
    const b = act(b0, bomb)
    expect(goalEvents(b0, b.state, bomb, b.result, T)).toEqual([{ k: 'dig' }, { k: 'dig' }, { k: 'dig' }])
    expect(b.state.stats.gathers - b0.stats.gathers).toBe(3)
  })
  it('d-gather는 숲 벌목에서 N번 베기: chop의 벤 횟수만 센다, 섬을 고른 사람에게만 나온다', () => {
    const mk = (): State => base({ isle: newIsle('crescent'), daily: { ...newDaily(), day: '2026-11-28', tasks: [{ id: 'd-gather', tier: 'easy', target: 50, progress: 0, done: false, reward: { meal: 3 } }] } })
    let o = progressDaily(mk(), [{ k: 'dig' }, { k: 'chop', cuts: 30, base: 10 }], T)
    expect(o.state.daily.tasks[0].progress).toBe(30)
    o = progressDaily(o.state, [{ k: 'chop', cuts: 25, base: 8 }], T)
    expect(o.state.daily.tasks[0].done).toBe(true)
    expect(taskText({ id: 'd-gather', target: 40 })).toBe('숲 벌목에서 40번 베기')
    let seen = false
    for (let i = 0; i < 400 && !seen; i++) seen = ensureDaily(base({ isle: newIsle('crescent') }), T, dailyRng(`g${i}`)).daily.tasks.some((t) => t.id === 'd-gather')
    expect(seen).toBe(true)
  })
})

describe('데일리(daily.ts)', () => {
  const draw = (s: State, seed = 'a') => ensureDaily(s, T, dailyRng(seed))
  it('첫 행동이 벌목이거나 벌목 뒤 교체하면 오늘의 벌목은 제외하고, 다음 KST 날짜에는 다시 뽑힌다', () => {
    const s = base({ isle: newIsle('crescent') })
    const day = kstDayOf(T)
    const chop: Action = { type: 'chop', id: treeOfDay(day).id, log: steadyChopLog(chopSeed(day), 285, 40) }
    const act = (state: State, action: Action, seed: string) => ok(logic.apply(state, action, { now: T, gold: 0, rng: dailyRng(seed) })).state
    const before = draw(s, 'g7')
    expect(before.daily.tasks[0].id).toBe('d-gather')
    expect(act(before, chop, 'g7').daily.tasks[0]).toMatchObject({ id: 'd-gather', progress: 40, done: true })
    const after = act(s, chop, 'g7')
    expect(after.daily.tasks[0].id).not.toBe('d-gather')
    expect(ensureDaily(after, T + DAY, dailyRng('g7')).daily.tasks[0].id).toBe('d-gather')
    const other = draw(s, 'g8')
    const reroll: Action = { type: 'dailyReroll', index: 0 }
    expect(act(other, reroll, 'r0').daily.tasks[0].id).toBe('d-gather')
    const changed = act(act(other, chop, 'g7'), reroll, 'r0')
    expect(changed.daily.tasks[0].id).not.toBe('d-gather')
    expect(changed.daily.rerolled).toBe(true)
  })
  it('d-variety는 지정 자리에서만 세고, 신화 전시 뒤 새 지역에서도 제작용 재료를 실제로 받는다', () => {
    const state = base({ areas: [...DEFAULT_AREAS, 'gorge', 'cape', 'floe'], rodTier: 6, gallery: { ...newGallery(), exhibits: ['imugi'] } })
    const wanted = { gorge: 'river', cape: 'village', floe: 'summit', forest: 'forest' }
    const tested = new Set<string>()
    for (let i = 0; i < 500 && tested.size < Object.keys(wanted).length; i++) {
      const s = draw(state, `v${i}`)
      const t = s.daily.tasks[1]
      if (t.id !== 'd-variety' || !t.area || !t.spot || !(t.area in wanted) || tested.has(t.area)) continue
      tested.add(t.area)
      const mats = { [wanted[t.area as keyof typeof wanted]]: 5 }
      expect(t.reward).toEqual({ meal: 5, mats })
      const area = FISHING_AREAS.find((a) => a.id === t.area)!
      expect(taskText(t)).toContain(`${area.name} ${SPOT_NAMES[t.spot]}`)
      const other = area.spots.find((x) => x !== t.spot)!
      const elsewhere = progressDaily(s, [catchEv({ area: t.area, spot: other })], T)
      expect(elsewhere.state.daily.tasks[1].progress).toBe(0)
      const fish = SPECIES.filter((x) => x.area === t.area && !x.legend && (!x.spots || x.spots.includes(t.spot!))).slice(0, t.target)
      const catches = fish.map(({ id }) => catchEv({ area: t.area, spot: t.spot, species: id }))
      const won = progressDaily(s, catches, T)
      expect(won.done).toContain(t.id)
      expect(won.state.gallery.mats).toEqual(mats)
      expect(progressDaily(won.state, catches, T).state.gallery.mats).toEqual(mats)
    }
    expect(tested).toEqual(new Set(Object.keys(wanted)))
    for (const { spots } of FISHING_AREAS) for (const spot of spots) expect(SPOT_NAMES[spot], spot).toBeTruthy()
    expect(taskText({ id: 'd-variety', area: 'river', spot: 'river', target: 3 })).toBe('마을 강에서 서로 다른 3종')
  })
  it('쉬움·보통·어려움 하나씩, 같은 id 없음, 하루 안에는 그대로, 다음 날 새로', () => {
    for (let i = 0; i < 30; i++) {
      const d = draw(base(), `s${i}`).daily
      expect(d.tasks.map((t) => t.tier)).toEqual(TIERS)
      expect(new Set(d.tasks.map((t) => t.id)).size).toBe(3)
      expect(d.day).toBe('2026-11-28')
    }
    const s = draw(base())
    expect(ensureDaily(s, T + 3600_000, dailyRng('other'))).toBe(s)
    expect(ensureDaily(s, T + DAY, dailyRng('b')).daily.day).toBe('2026-11-29')
  })
  it('할 수 없는 과제는 안 나온다: 새 계정(대나무·기본 지역·섬 없음·허가증 없음)', () => {
    const banned = ['d-gather', 'd-potion', 'd-extract', 'd-tide', 'd-rare', 'd-perfect-rare', 'd-deep', 'd-two-areas', 'd-research']
    for (let i = 0; i < 200; i++) for (const t of draw(base(), `n${i}`).daily.tasks) expect(banned, t.id).not.toContain(t.id)
  })
  it('d-area·d-species는 연 지역, d-species는 오늘 계절·낚싯대로 잡히는 흔함·드묾', () => {
    const season = conditionsAt(T).season
    for (let i = 0; i < 300; i++) {
      for (const t of draw(base(), `p${i}`).daily.tasks) {
        if (t.id === 'd-area') expect(['village', 'river', 'forest']).toContain(t.area)
        if (t.id === 'd-species') {
          const sp = SPECIES.find((x) => x.id === t.species)!
          expect(['common', 'uncommon']).toContain(sp.rarity)
          expect(sp.minRod).toBe(1)
          expect(!sp.seasons || sp.seasons.includes(season)).toBe(true)
        }
      }
    }
  })
  it('목표 N은 낚싯대 1 → 6 선형, d-income은 INCOME_REF × 0.5', () => {
    expect([1, 6].map((r) => target([15, 25], r))).toEqual([15, 25])
    expect(target([3, 5], 3.5)).toBe(4)
    // 설계 §0 표를 잰 단계 설정(econSim.bestSpot, 감쇠 전 시간당 수입)과 ±5%
    const all: AreaId[] = ['village', 'river', 'forest', 'lake', 'cave', 'island', 'tideflat', 'swamp', 'summit', 'wreck']
    const stages: [number, number][] = [
      [1, bestSpot(all.slice(0, 3), 1, 1, []).income],
      [2, hourlyIncome('village', 'shore', { rodTier: 2, bagTier: 1, equipped: [] })],
      [3, bestSpot(all.slice(0, 5), 3, 3, ['cork']).income],
      [4, bestSpot(all.slice(0, 7), 4, 4, ['cork', 'curious']).income],
      [5, bestSpot(all, 5, 5, ['cork', 'curious']).income],
      [6, bestSpot(all, 6, 5, ['cork', 'curious', 'barbed']).income],
    ]
    for (const [rod, inc] of stages) expect(Math.abs(INCOME_REF[rod] - inc) / inc, `낚싯대 ${rod}`).toBeLessThan(0.05)
  })
  it('진행: 후보마다 맞는 사건만 센다, 완료 순간 보상', () => {
    const mk = (t: Partial<DailyTask>): State => base({ daily: { ...newDaily(), day: '2026-11-28', tasks: [{ id: 'd-any', tier: 'easy', target: 2, progress: 0, done: false, reward: { meal: 3 }, ...t }] } })
    let o = progressDaily(mk({}), [catchEv(), { k: 'miss' }], T)
    expect(o.state.daily.tasks[0].progress).toBe(1)
    o = progressDaily(o.state, [catchEv()], T)
    expect([o.done, o.state.daily.tasks[0].done, o.state.econ.meal]).toEqual([['d-any'], true, 3])
    // 끝난 과제는 더 세지 않는다
    expect(progressDaily(o.state, [catchEv()], T).done).toEqual([])
    const run = progressDaily(mk({ id: 'd-perfect-run', tier: 'hard', target: 3 }), [catchEv({ perfect: true }), catchEv({ perfect: true }), { k: 'miss' }, catchEv({ perfect: true })], T)
    expect(run.state.daily.tasks[0]).toMatchObject({ progress: 2, run: 1, done: false })
    const v = progressDaily(mk({ id: 'd-variety', tier: 'normal', target: 2, area: 'village', spot: 'shore' }), [catchEv(), catchEv(), catchEv({ species: 'goby' }), catchEv({ species: 'koi', spot: 'pier' })], T)
    expect(v.state.daily.tasks[0]).toMatchObject({ progress: 2, done: true })
    const two = progressDaily(mk({ id: 'd-two-areas', tier: 'hard', target: 2 }), [...Array(5)].flatMap(() => [catchEv(), catchEv({ area: 'river', spot: 'river' })]), T)
    expect(two.state.daily.tasks[0].done).toBe(true)
    const inc = progressDaily(mk({ id: 'd-income', tier: 'hard', target: 1000 }), [{ k: 'sell', n: 3, income: 1200, soldBefore: 0 }], T)
    expect(inc.state.daily.tasks[0].done).toBe(true)
    // 다른 날짜의 과제는 진행하지 않는다
    expect(progressDaily(mk({}), [catchEv(), catchEv()], T + DAY).done).toEqual([])
  })
  it('셋 다 완료 보너스, 주간 5일째 한 번만', () => {
    const t = (id: string, tier: DailyTask['tier']): DailyTask => ({ id, tier, target: 1, progress: 0, done: false, reward: {} })
    let s = base({ daily: { ...newDaily(), day: '2026-11-28', tasks: [t('d-any', 'easy'), t('d-perfect', 'normal'), t('d-perfect-run', 'hard')], week: { start: '2026-11-23', days: 4, claimed: false } } })
    const o = progressDaily(s, [catchEv({ perfect: true })], T)
    expect([o.allDone, o.weekly]).toEqual([true, true])
    expect(o.state.daily.week).toEqual({ start: '2026-11-23', days: 5, claimed: true })
    expect(o.state.stats).toMatchObject({ dailyDays: 1, weeklies: 1 })
    expect(o.state.econ.baits.attractor).toBe(10) // P0 주간: 집어 미끼 10(섬 없으면 + 어분 10)
    s = { ...o.state, daily: { ...o.state.daily, allDone: false, tasks: o.state.daily.tasks.map((x) => ({ ...x, done: false, progress: 0 })) } }
    expect(progressDaily(s, [catchEv({ perfect: true })], T).weekly).toBe(false)
  })
  it('보상 표: 진행 단계별, 상한 넘는 재료는 버린다', () => {
    expect(stageOf(base())).toBe(0)
    expect(stageOf(base({ econ: { ...newEcon(), license: true } }))).toBe(1)
    expect(stageOf(base({ gallery: { ...newGallery(), exhibits: ['imugi'] } }))).toBe(2)
    expect(baseReward('hard', 2, 'cave')).toEqual({ baits: { legend: 1 }, mats: { cave: 5 } })
    expect(allDoneReward(2, base())).toEqual({ baits: { mythic: 1 }, meal: 5 })
    expect(weeklyReward(1, base())).toEqual({ baits: { legend: 3 } })
    const g = grantReward(base({ gallery: { ...newGallery(), mats: { cave: 9998 } } }), { mats: { cave: 5 } })
    expect([g.state.gallery.mats.cave, g.got]).toEqual([9999, { mats: { cave: 1 } }])
  })
  it('리롤: 하루 한 번, 끝난 과제는 안 된다, 같은 난이도·새 후보', () => {
    const s = draw(base())
    const r = rerollDaily(s, 0, T, dailyRng('r'))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.daily.tasks[0].tier).toBe('easy')
    expect(s.daily.tasks.map((t) => t.id)).not.toContain(r.state.daily.tasks[0].id)
    expect(rerollDaily(r.state, 1, T, dailyRng('r'))).toEqual({ error: 'rerolled' })
    const done = { ...s, daily: { ...s.daily, tasks: s.daily.tasks.map((t, i) => (i === 1 ? { ...t, done: true } : t)) } }
    expect(rerollDaily(done, 1, T, dailyRng('r'))).toEqual({ error: 'task_done' })
    expect(rerollDaily(s, 0, T + DAY, dailyRng('r'))).toEqual({ error: 'daily_stale' })
  })
  it('비 오는 게임 날 확인·주 시작(월요일)·문구·migrate', () => {
    expect(typeof rainOnDay('2026-11-28')).toBe('boolean')
    expect(weekStart('2026-11-28')).toBe('2026-11-23')
    expect(weekStart('2026-11-23')).toBe('2026-11-23')
    for (const c of CANDIDATES) expect(taskText({ id: c.id, target: 3, area: 'cave', spot: 'cave3', species: 'anchovy' }), c.id).not.toBe(c.id)
    const s = draw(base())
    expect(migrateDaily(JSON.parse(JSON.stringify(s.daily)))).toEqual(s.daily)
    expect(migrateDaily({ day: 'x', tasks: [] })).toEqual(newDaily())
    expect(migrateDaily({ ...s.daily, tasks: [{ id: 'zzz' }] }).tasks).toEqual([])
  })
})

describe('업적(achievements.ts)', () => {
  it('표: 단계 오름차순, 골드·점수 길이, 단계형 35·숨은 9, 골드 합계 2,180,000', () => {
    expect(ACHIEVEMENTS.filter((d) => d.cat !== 'hidden')).toHaveLength(35)
    expect(ACHIEVEMENTS.filter((d) => d.cat === 'hidden')).toHaveLength(9)
    for (const d of ACHIEVEMENTS) {
      expect(d.gold.length, d.id).toBe(d.tiers.length)
      expect(d.score.length, d.id).toBe(d.tiers.length)
      for (let i = 1; i < d.tiers.length; i++) expect(d.tiers[i]).toBeGreaterThan(d.tiers[i - 1])
    }
    expect(new Set(ACHIEVEMENTS.map((d) => d.id)).size).toBe(ACHIEVEMENTS.length)
    expect(ACHIEVEMENTS.reduce((a, d) => a + d.gold.reduce((x, y) => x + y, 0), 0)).toBe(2_180_000)
  })
  it('새로 넘은 단계마다 골드, 같은 단계는 두 번 안 준다', () => {
    const s = base({ totalEarned: 1_500_000 })
    const g = grantAchievements(s)
    expect(g.got.filter((x) => x.id === 'a-earned')).toEqual([{ id: 'a-earned', tier: 1, gold: 2000 }, { id: 'a-earned', tier: 2, gold: 15000 }])
    expect(grantAchievements(g.state).got).toEqual([])
    expect(reachedTier(ACHIEVEMENTS.find((d) => d.id === 'a-earned')!, 10_000_000)).toBe(3)
  })
  it('진행값: 도감·전설/신화·지역·장비·섬·전시관', () => {
    const s = base({ legends: ['grouper', 'imugi'], rodTier: 6, bagTier: 5, shoesTier: 4, tackles: ['cork', 'trap', 'barbed', 'spinner', 'curious'], areas: ['village', 'river', 'forest', 'lake', 'cave', 'hall'] })
    expect([achvValue(s, 'a-legend'), achvValue(s, 'a-mythic'), achvValue(s, 'a-areas'), achvValue(s, 'a-gear')]).toEqual([1, 1, 5, 3])
    expect(achvValue(base({ rodTier: 4 }), 'a-gear')).toBe(1)
    expect(achvValue(base({ gallery: { ...newGallery(), projects: ['sea-bg', 'sea-floor', 'sea-light', 'forest-bg', 'lighthouse'] } }), 'a-theme')).toBe(1)
    expect(achvValue(base({ gallery: { ...newGallery(), projects: ['lighthouse', 'spring'] } }), 'a-facility')).toBe(2)
  })
  it('칭호는 마지막 단계에서, 점수 합계, migrate는 가진 칭호만', () => {
    const a = { tiers: { 'a-mythic': 3, 'a-dex': 1, 'h-tiny': 1 }, title: null }
    expect([hasTitle(a, 'a-mythic'), hasTitle(a, 'a-dex'), hasTitle(a, 'h-tiny')]).toEqual([true, false, true])
    expect(achvScore(a)).toEqual({ score: 10 + 25 + 50 + 10 + 40, count: 5 })
    expect(migrateAchv({ ...a, title: 'a-dex' })).toEqual({ ...a, title: null })
    expect(migrateAchv({ ...a, title: 'a-mythic', tiers: { ...a.tiers, zzz: 3, 'a-dex': 9 } })).toEqual({ tiers: { 'a-mythic': 3, 'a-dex': 3, 'h-tiny': 1 }, title: 'a-mythic' })
    expect(migrateAchv(null)).toEqual(newAchv())
  })
})

describe('logic 연결(v31)', () => {
  it('dailyOpen: 오늘 과제가 없으면 뽑고(서버 난수), 행동 자체는 아무것도 바꾸지 않는다', () => {
    const r = ok(logic.apply(base({ achv: DONE_ACHV }), { type: 'dailyOpen' }, { now: T, rng: () => 0.3, gold: 0 }))
    expect(r.state.daily.tasks).toHaveLength(3)
    expect(r.gold ?? 0).toBe(0)
    expect(r.rewardGold).toBeUndefined()
  })
  it('업적 골드는 행동 gold와 따로 rewardGold로 내고(활동 한도 밖) result.goals에 알린다', () => {
    const s = base({ totalEarned: 99_990, bag: [{ id: 1, origin: 'normal', species: 'anchovy', sizeCm: 15, perfect: true }], achv: { ...DONE_ACHV, tiers: { ...DONE_ACHV.tiers, 'a-earned': 0 } } })
    const r = ok(logic.apply(s, { type: 'sell' }, { now: T, rng: () => 0.5, gold: 0 }))
    const earned = (r.result as { earned: number }).earned
    expect(r.gold).toBe(earned)
    expect(r.rewardGold).toBe(2000)
    expect((r.result as { goals: { achv: unknown[] } }).goals.achv).toEqual([{ id: 'a-earned', tier: 1, gold: 2000 }])
  })
  it('업적 골드는 같은 행동의 지출과 상계되지 않는다(지출은 gold, 보상은 rewardGold)', () => {
    // 낚싯대를 사면서 업적 단계를 채우는 상황: 누적 판매 10만 업적이 아직 안 받은 채 남아 있다
    const s = base({ totalEarned: 100_000, achv: { ...DONE_ACHV, tiers: { ...DONE_ACHV.tiers, 'a-earned': 0 } } })
    const rod = RODS.find((x) => x.tier === s.rodTier + 1)!
    const r = ok(logic.apply(s, { type: 'buyRod', tier: rod.tier, price: rod.price }, { now: T, rng: () => 0.5, gold: rod.price }))
    expect(r.gold).toBe(-rod.price)
    expect(r.rewardGold).toBe(2000)
  })
  it('잡으면 통계·데일리가 같이 움직인다', () => {
    const day = ok(logic.apply(base({ achv: DONE_ACHV }), { type: 'dailyOpen' }, { now: T, rng: () => 0.3, gold: 0 })).state
    const s = { ...hooked('anchovy', 10, 'village', 'shore'), daily: day.daily, achv: DONE_ACHV }
    const r = catchAt(s, true)
    expect(r.state.stats).toMatchObject({ catches: 1, perfects: 1 })
    expect(r.state.daily.tasks.some((t) => t.progress > 0)).toBe(true)
  })
  it('setTitle: 가진 칭호만, null로 끄기, avatar에 칭호', () => {
    const s = base({ achv: { tiers: { 'a-mythic': 3 }, title: null } })
    expect(logic.apply(s, { type: 'setTitle', id: 'a-dex' }, { now: T, rng: () => 0.5, gold: 0 })).toEqual({ error: 'no_title' })
    const r = ok(logic.apply(s, { type: 'setTitle', id: 'a-mythic' }, { now: T, rng: () => 0.5, gold: 0 }))
    expect(r.state.achv.title).toBe('a-mythic')
    expect(JSON.parse(logic.avatar!(r.state))).toMatchObject({ title: '용을 낚은 자' })
    expect(ok(logic.apply(r.state, { type: 'setTitle', id: null }, { now: T, rng: () => 0.5, gold: 0 })).state.achv.title).toBeNull()
  })
  it('후원 칭호는 직접 기부 누계가 넘어야 고른다', () => {
    const s = base()
    const c = (donated?: number) => ({ now: T, rng: () => 0.5, gold: 0, ...(donated === undefined ? {} : { donated }) })
    expect(logic.apply(s, { type: 'setTitle', id: 'patron-2' }, c(299_999))).toEqual({ error: 'need_vault_gift' })
    expect(logic.apply(s, { type: 'setTitle', id: 'patron-1' }, c())).toEqual({ error: 'need_vault_gift' })
    const r = ok(logic.apply(s, { type: 'setTitle', id: 'patron-2' }, c(300_000)))
    expect(r.state.achv.title).toBe('patron-2')
    expect(JSON.parse(logic.avatar!(r.state))).toMatchObject({ title: '마을의 기둥' })
  })
  it('후원 칭호는 migrate 뒤에도 남는다', () => {
    const s = base({ achv: { tiers: {}, title: 'patron-1' } })
    expect(logic.migrate(JSON.parse(JSON.stringify(s)), logic.version).achv.title).toBe('patron-1')
  })
  it('records: 업적 점수(한 단계라도 받았을 때)', () => {
    expect(logic.records(base()).some((r) => r.key === 'achv')).toBe(false)
    expect(logic.records(base({ achv: { tiers: { 'a-dex': 1 }, title: null } })).find((r) => r.key === 'achv')).toEqual({ key: 'achv', value: 10, detail: '1단계' })
  })
  it('v30 세이브 → 통계 소급, 다음 행동에 업적 단계를 한꺼번에 지급', () => {
    const raw = { ...base(), dex: { anchovy: { count: 30, maxCm: 9 } }, totalEarned: 200_000, legends: [] }
    const { stats: _s, daily: _d, achv: _a, ...v30 } = raw
    const m = logic.migrate(JSON.parse(JSON.stringify(v30)), 30)
    expect(m.stats.catches).toBe(30)
    expect(m.achv).toEqual(newAchv())
    const r = ok(logic.apply(m, { type: 'dailyOpen' }, { now: T, rng: () => 0.5, gold: 0 }))
    expect(r.gold ?? 0).toBe(0)
    expect(r.rewardGold).toBe(2000) // 누적 수입 10만 동
    expect(r.state.achv.tiers['a-earned']).toBe(1)
  })
})

describe('계절 도감·제철 낚기·날씨 업적(v54)', () => {
  const season = conditionsAt(T).season
  const list = SEASON_DEX[season]
  const other = SEASON_DEX.winter.find((id) => !list.includes(id))!
  const sp = (id: string) => SPECIES.find((x) => x.id === id)!
  it('d-season: 오늘 계절 제철 어종만 센다, 낚을 수 있는 제철 어종이 3종 이상일 때만 나온다', () => {
    expect(season).toBe('spring')
    const cand = CANDIDATES.find((c) => c.id === 'd-season')!
    expect(cand.tier).toBe('normal')
    const all = FISHING_AREAS.map((a) => a.id)
    const c = (rod: number, areas: AreaId[]) => ({ rod, areas, season, rainToday: false, chopped: false, stage: stageOf(base()) })
    expect(cand.ok(base(), c(6, all))).toBe(true)
    expect(cand.ok(base(), c(6, []))).toBe(false)
    const mk = base({ daily: { ...newDaily(), day: '2026-11-28', tasks: [{ id: 'd-season', tier: 'normal', target: 2, progress: 0, done: false, reward: { meal: 5 } }] } })
    const o1 = progressDaily(mk, [catchEv({ species: list[0] }), catchEv({ species: 'goby' }), catchEv({ species: other }), { k: 'miss' }], T)
    expect(o1.state.daily.tasks[0]).toMatchObject({ progress: 1, done: false })
    const o = progressDaily(o1.state, [catchEv({ species: list[1] })], T)
    expect(o.state.daily.tasks[0]).toMatchObject({ progress: 2, done: true })
    expect(taskText({ id: 'd-season', target: 4 })).toBe('제철 어종 4마리(계절 도감 어종)')
  })
  it('통계 weathers는 날씨 순서로 쌓이고 a-weathers 진행값이 된다, 뇌우 속 전설은 숨은 업적', () => {
    const w = (weather: (typeof WEATHERS)[number], species = 'goby') => catchEv({ species, cond: { ...conditionsAt(T), gameMinute: 600, weather } })
    let st = applyStats(newStats(), [w('rain'), w('sun'), w('rain'), w('thunder')], T)
    expect(st.weathers).toEqual(['sun', 'rain', 'thunder'])
    expect(st.hidden).toEqual([])
    st = applyStats(st, [w('thunder', 'grouper')], T)
    expect(st.hidden).toEqual(['h-thunder-legend'])
    expect(achvValue(base({ stats: st }), 'a-weathers')).toBe(3)
    const def = ACHIEVEMENTS.find((d) => d.id === 'a-weathers')!
    expect([def.tiers, def.gold, def.title]).toEqual([[4, 7, 10], [2000, 6000, 20000], '일기예보관'])
    expect(migrateStats({ ...st, weathers: ['thunder', 'x', 'sun', 3] }, {}, newGallery()).weathers).toEqual(['sun', 'thunder'])
    expect(migrateStats({ ...st, weathers: undefined }, {}, newGallery()).weathers).toEqual([])
    expect(migrateStats({ ...st, hidden: ['h-thunder-legend', 'h-x'] }, {}, newGallery()).hidden).toEqual(['h-thunder-legend'])
  })
  it('잡으면 계절 도감이 채워지고 결과에 알린다, 마지막 한 종에서 완성·칭호·꾸미기', () => {
    const first = list[0]
    const r = catchAt(hooked(first, sp(first).minCm, sp(first).area, 'x', { achv: DONE_ACHV }))
    expect(r.state.seasonDex.caught).toEqual([first])
    expect((r.result as { goals: { season: unknown } }).goals.season).toEqual({ added: 1, n: 1, of: list.length })
    const last = list[list.length - 1]
    const almost = { ...newSeasonDex(), week: r.state.seasonDex.week, caught: list.slice(0, -1) }
    const r2 = catchAt(hooked(last, sp(last).minCm, sp(last).area, 'x', { achv: DONE_ACHV, seasonDex: almost }))
    expect(r2.state.seasonDex.clears).toEqual({ spring: 1 })
    expect((r2.result as { goals: { season: unknown } }).goals.season).toEqual({ added: 1, n: list.length, of: list.length, cleared: 'spring' })
    // 칭호: 완성 전에는 고를 수 없다
    expect(logic.apply(base(), { type: 'setTitle', id: 'season-spring' }, { now: T, rng: () => 0.5, gold: 0 })).toEqual({ error: 'need_season_dex' })
    const t = ok(logic.apply(r2.state, { type: 'setTitle', id: 'season-spring' }, { now: T, rng: () => 0.5, gold: 0 }))
    expect(t.state.achv.title).toBe('season-spring')
    expect(JSON.parse(logic.avatar!(t.state))).toMatchObject({ title: '봄의 낚시꾼' })
    expect(logic.migrate(JSON.parse(JSON.stringify(t.state)), logic.version).achv.title).toBe('season-spring')
    expect(hasTitle(t.state.achv, 'season-spring')).toBe(false) // 업적 칭호가 아니다(계절 도감이 정한다)
  })
  it('제철이 아닌 어종·놓침은 계절 도감 결과를 붙이지 않는다', () => {
    const r = catchAt(hooked('goby', 10, 'village', 'shore', { achv: DONE_ACHV }))
    expect(r.state.seasonDex).toEqual(newSeasonDex())
    expect((r.result as { goals?: { season?: unknown } }).goals?.season).toBeUndefined()
  })
})

