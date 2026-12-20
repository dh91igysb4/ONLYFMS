// 안개 계곡(신규 지역, 기능 플래그 REGION_FLAGS.gorge) 시험.
// 플래그를 켠 세계는 vi.mock으로 regions.ts를 바꿔 본다(data.ts·maps가 모듈을 읽을 때 플래그를 본다).
// 플래그가 꺼진 지금 게임이 그대로인지는 gorgeOff.test.ts가 본다.
import { describe, expect, it, vi } from 'vitest'

vi.mock('./regions.ts', () => ({
  REGION_FLAGS: { gorge: true, cape: false, floe: false },
  regionOn: (id: string) => id === 'gorge',
}))

import { WEATHERS, conditionsAt, type Conditions, type Season, type Weather } from './clock.ts'
import { AREAS, CHALLENGES, DEFAULT_AREAS, GORGE_SPECIES, SPECIES, UNLOCKS, speciesAvailable, type AreaId } from './data.ts'
import { SPECIAL_IDS } from './gallery.ts'
import { HALL2_PEDESTALS } from './maps/hall2.ts'
import { MAPS } from './maps/index.ts'
import { riverMap } from './maps/river.ts'
import { ALL_AREAS_OPEN, TILE, interactionAt, isWalkable, tileAt, type Facing, type MapDef } from './map.ts'
import { neighboursOf, seamAt } from './neighbours.ts'
import { SPRITES } from './sprites.ts'
import { logic, rollCatch, type Action, type State } from './logic.ts'

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
const GORGE = MAPS.gorge!
const RIVER = MAPS.river!
const FACINGS: Facing[] = ['up', 'down', 'left', 'right']
const STEP: Record<Facing, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

/** 계절·시각·날씨를 고른 조건(날씨만 바꾼다) */
function cond(season: Season, h: number, weather: Weather): Conditions {
  const base = conditionsAt(Date.UTC(2026, 0, 1))
  return { ...base, season, gameMinute: h * 60, weather }
}

function bfs(map: MapDef, from: { tx: number; ty: number }, opened = ALL_AREAS_OPEN): Set<string> {
  const seen = new Set([`${from.tx},${from.ty}`])
  const queue = [from]
  for (let i = 0; i < queue.length; i++) {
    const { tx, ty } = queue[i]
    for (const f of FACINGS) {
      const [dx, dy] = STEP[f]
      const n = { tx: tx + dx, ty: ty + dy }
      const k = `${n.tx},${n.ty}`
      if (seen.has(k) || !isWalkable(map, n.tx, n.ty, opened)) continue
      seen.add(k)
      queue.push(n)
    }
  }
  return seen
}

describe('안개 계곡 데이터(플래그 켬)', () => {
  it('지역·해금·도전과제가 들어간다: 난파선 다음 자리, 카본(3단계) 이상 100,000 JWD, 안개 과제', () => {
    const ids = AREAS.map((a) => a.id)
    expect(ids.indexOf('gorge')).toBe(ids.indexOf('wreck') + 1)
    expect(AREAS.find((a) => a.id === 'gorge')).toEqual({ id: 'gorge', name: '안개 계곡', spots: ['pool', 'rapids'] })
    expect(UNLOCKS.gorge).toEqual({ price: 100000, name: '계곡 길 정비', minRod: 3 })
    expect(DEFAULT_AREAS).not.toContain('gorge')
    expect(CHALLENGES.find((c) => c.area === 'gorge')).toMatchObject({ id: 'gorge-fog', count: 5, filter: { weather: 'fog' } })
  })

  it('어종 13종(흔함 5·드묾 4·희귀 3·전설 1)이 SPECIES 맨 뒤에, id·이름이 기존과 겹치지 않는다', () => {
    expect(SPECIES.slice(-13)).toEqual(GORGE_SPECIES)
    const count = (r: string) => GORGE_SPECIES.filter((s) => s.rarity === r).length
    expect([count('common'), count('uncommon'), count('rare'), count('legend')]).toEqual([5, 4, 3, 1])
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(SPECIES.length)
    expect(new Set(SPECIES.map((s) => s.name)).size).toBe(SPECIES.length)
    for (const s of GORGE_SPECIES) {
      expect(s.area).toBe('gorge')
      for (const spot of s.spots ?? []) expect(['pool', 'rapids']).toContain(spot)
    }
  })

  it('제철: 봄 여울 어름치·가을 소 무태장어 ×3, 꾸구리(봄)·묵납자루(가을) ×2, 세줄종개는 늘 나오는 희귀, 달빛 어름치는 봄 안개', () => {
    const by = (id: string) => GORGE_SPECIES.find((s) => s.id === id)!
    expect(by('eoreumchi')).toMatchObject({ rarity: 'rare', basePrice: 1700, spots: ['rapids'], seasons: ['spring'], boost: 3 })
    expect(by('mottled-eel')).toMatchObject({ rarity: 'rare', basePrice: 1650, spots: ['pool'], seasons: ['autumn'], boost: 3 })
    expect(by('kkuguri')).toMatchObject({ seasons: ['spring'], boost: 2 })
    expect(by('dark-bitterling')).toMatchObject({ seasons: ['autumn'], boost: 2 })
    expect(by('striped-loach')).toMatchObject({ rarity: 'rare', basePrice: 900 })
    expect(by('striped-loach').seasons).toBeUndefined()
    expect(by('moon-eoreumchi')).toMatchObject({ rarity: 'legend', basePrice: 4500, seasons: ['spring'], weather: 'fog', legend: { power: 0.95 } })
    expect(by('moon-eoreumchi').hours).toBeUndefined()
  })

  it('두 자리 모두 모든 계절·시각·날씨에 흔함 4·드묾 2·희귀 1(카본) 이상', () => {
    for (const spot of ['pool', 'rapids'])
      for (const season of SEASONS)
        for (let h = 0; h < 24; h += 3)
          for (const weather of WEATHERS) {
            const c = cond(season, h, weather)
            const n = (r: string) => SPECIES.filter((s) => s.rarity === r && speciesAvailable(s, 'gorge', spot, c, 3)).length
            const at = `${spot} ${season} ${h}h ${weather}`
            expect(n('common'), at).toBeGreaterThanOrEqual(4)
            expect(n('uncommon'), at).toBeGreaterThanOrEqual(2)
            expect(n('rare'), at).toBeGreaterThanOrEqual(1)
          }
  })

  it('물고기 그림: 13종 모두 있고 기존 물고기 그림과 모양이 다르다', () => {
    const fish = Object.keys(SPRITES).filter((k) => k.startsWith('fish-'))
    const shapes = new Set(fish.map((k) => SPRITES[k].rows.join('\n')))
    expect(shapes.size).toBe(fish.length)
    for (const s of GORGE_SPECIES) expect(SPRITES[`fish-${s.id}`], s.id).toBeDefined()
  })

  it('전시관: 받침대가 없는 신규 지역 전설은 전시 대상이 아니다(기존 13종 그대로)', () => {
    expect(SPECIAL_IDS).toHaveLength(13)
    expect(SPECIAL_IDS).not.toContain('moon-eoreumchi')
    expect(HALL2_PEDESTALS['moon-eoreumchi']).toBeUndefined()
  })
})

describe('안개 계곡 맵(플래그 켬)', () => {
  it('강 동쪽 변: 북쪽 들판 길이 동쪽 끝(ty 6~7)까지 이어지고, 출구는 계곡, 길 끝은 낙석 문(계곡 길 정비)', () => {
    expect(RIVER.exits.find((e) => e.target === 'gorge')).toMatchObject({ edge: 'e', from: 6, to: 7 })
    expect(RIVER.gates.find((g) => g.area === 'gorge')).toMatchObject({ look: 'rubble', tiles: { tx: 46, ty: 6, w: 1, h: 2 } })
    const closed = new Set<AreaId>(DEFAULT_AREAS)
    // 잠긴 동안 문 칸은 못 걷고, 문 앞에서 오른쪽을 보면 gate 상호작용
    expect(isWalkable(RIVER, 46, 7, closed)).toBe(false)
    const front = { x: 45 * TILE + TILE / 2, y: 7 * TILE + TILE / 2 }
    expect(interactionAt(RIVER, front, 'right', closed)).toEqual({ kind: 'gate', area: 'gorge' })
    // 강의 남쪽 출구 도착점에서 문 앞까지 걸어 닿는다
    expect(bfs(RIVER, { tx: 24, ty: 31 }, closed).has('45,7')).toBe(true)
  })

  it('플래그가 꺼진 강 맵은 지금과 같다(동쪽 출구·문 없음, 동쪽 변은 나무)', () => {
    const off = riverMap(false)
    expect(off.exits.some((e) => e.target === 'gorge')).toBe(false)
    expect(off.gates.some((g) => g.area === 'gorge')).toBe(false)
    for (let ty = 0; ty < off.h; ty++) if (ty < 14 || ty > 19) expect(isWalkable(off, off.w - 1, ty, ALL_AREAS_OPEN), `ty ${ty}`).toBe(false)
  })

  it('계곡: 서쪽 출구 → 강, 도착점에서 순간이동기 앞·소·여울 낚시 자리에 모두 닿는다', () => {
    expect(GORGE.exits).toEqual([{ edge: 'w', from: 6, to: 7, target: 'river', entry: { tx: 45, ty: 7, facing: 'left' } }])
    const entry = RIVER.exits.find((e) => e.target === 'gorge')!.entry
    const reach = bfs(GORGE, entry)
    expect(reach.has(`${GORGE.teleporter!.front.tx},${GORGE.teleporter!.front.ty}`)).toBe(true)
    const spots = new Set<string>()
    for (const k of reach) {
      const [tx, ty] = k.split(',').map(Number)
      for (const f of FACINGS) {
        const i = interactionAt(GORGE, { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 }, f, ALL_AREAS_OPEN)
        if (i?.kind === 'fish') spots.add(i.spot)
      }
    }
    expect([...spots].sort()).toEqual(['pool', 'rapids'])
  })

  it('강과 계곡은 한 장처럼 이어진다(이웃 맵), 강 동쪽 길 끝에서 오른쪽으로 걸으면 계곡으로 넘어간다', () => {
    expect(neighboursOf(RIVER).map((n) => n.map.id)).toContain('gorge')
    expect(neighboursOf(GORGE).map((n) => n.map.id)).toContain('river')
    const opened = new Set<AreaId>([...DEFAULT_AREAS, 'gorge'])
    const edge = { x: RIVER.w * TILE - 1, y: 7 * TILE + TILE / 2 }
    expect(seamAt(RIVER, edge, { x: 1, y: 0 }, opened)?.target).toBe('gorge')
    // 여울 물은 동쪽 변까지 흐른다(그림이 이어지게)
    for (let ty = 15; ty <= 19; ty++) {
      expect(tileAt(RIVER, RIVER.w - 1, ty), `강 ty ${ty}`).toBe('river')
      expect(tileAt(GORGE, 0, ty), `계곡 ty ${ty}`).toBe('river')
    }
  })
})

describe('안개 계곡 서버 규칙(플래그 켬)', () => {
  const T0 = Date.UTC(2026, 3, 1)
  const base = (over: Partial<State> = {}): State => ({ ...(logic.init() as State), ...over })
  const unlock = { type: 'unlockArea', area: 'gorge', price: 100000 } as unknown as Action

  it('해금: 카본 미만 need_rod, 카본 이상 100,000 JWD를 내고 연다', () => {
    const ctx = (gold: number) => ({ now: T0, rng: () => 0.5, gold })
    expect(logic.apply(base({ rodTier: 2 }), unlock, ctx(200000))).toEqual({ error: 'need_rod' })
    expect(logic.apply(base({ rodTier: 3 }), unlock, ctx(99999))).toEqual({ error: 'not_enough_gold' })
    const r = logic.apply(base({ rodTier: 3 }), unlock, ctx(100000))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.areas).toContain('gorge')
    expect(r.gold).toBe(-100000)
  })

  it('계곡에서 던지면 계곡 어종만 나온다(소·여울, 사계절)', () => {
    for (const spot of ['pool', 'rapids'])
      for (const season of SEASONS)
        for (let i = 0; i < 40; i++) {
          let k = 0
          const seq = [0.99, i / 40, (i * 7) % 40 / 40, 0.5, 0.5]
          const c = rollCatch(() => seq[k++ % seq.length], {
            area: 'gorge', spot, rodTier: 3, cond: cond(season, 12, 'sun'), equipped: [], power: 0.8, sizeBonus: 0,
            legends: [],
          } as unknown as Parameters<typeof rollCatch>[1])
          expect(GORGE_SPECIES.map((s) => s.id), `${spot} ${season}`).toContain(c.species)
        }
  })
})
