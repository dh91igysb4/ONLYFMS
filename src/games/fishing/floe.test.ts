// 유빙 바다(신규 지역, 기능 플래그 REGION_FLAGS.floe) 시험. 신규 지역 세 곳을 모두 켠 세계로 본다.
// 플래그를 켠 세계는 vi.mock으로 regions.ts를 바꿔 본다(data.ts·maps가 모듈을 읽을 때 플래그를 본다).
// 플래그가 꺼진 지금 게임이 그대로인지는 regionsOff.test.ts가 본다.
import { describe, expect, it, vi } from 'vitest'

vi.mock('./regions.ts', () => ({
  REGION_FLAGS: { gorge: true, cape: true, floe: true },
  regionOn: () => true,
}))

import { WEATHERS, conditionsAt, type Conditions, type Season, type Weather } from './clock.ts'
import { AREAS, CAPE_SPECIES, CHALLENGES, DEFAULT_AREAS, FLOE_SPECIES, GORGE_SPECIES, SPECIES, UNLOCKS, areaMinRod, speciesAvailable } from './data.ts'
import { SPECIAL_IDS } from './gallery.ts'
import { MAPS } from './maps/index.ts'
import { ALL_AREAS_OPEN, TILE, interactionAt, isWalkable, tileAt, type Facing, type MapDef } from './map.ts'
import { neighboursOf } from './neighbours.ts'
import { SPRITES } from './sprites.ts'
import { logic, rollCatch, type Action, type State } from './logic.ts'

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
const FLOE = MAPS.floe!
const CAPE = MAPS.cape!
const FACINGS: Facing[] = ['up', 'down', 'left', 'right']
const STEP: Record<Facing, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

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
const center = (tx: number, ty: number) => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 })

describe('유빙 바다 데이터(플래그 켬)', () => {
  it('지역·해금·도전과제: 갯바위 다음 자리, 백골(5단계) 이상 400,000 JWD 쇄빙선, 물골 과제', () => {
    const ids = AREAS.map((a) => a.id)
    expect(ids.indexOf('floe')).toBe(ids.indexOf('cape') + 1)
    expect(AREAS.find((a) => a.id === 'floe')).toEqual({ id: 'floe', name: '유빙 바다', spots: ['coast', 'pack'], minRod: 5 })
    expect(areaMinRod('floe')).toBe(5)
    expect(UNLOCKS.floe).toEqual({ price: 400000, name: '쇄빙선', minRod: 5 })
    expect(DEFAULT_AREAS).not.toContain('floe')
    expect(CHALLENGES.find((c) => c.area === 'floe')).toMatchObject({ id: 'floe-pack', count: 5, filter: { spot: 'pack' } })
  })

  it('어종 13종(흔함 5·드묾 4·희귀 3·전설 1, 모두 백골 이상)이 SPECIES 맨 뒤에(계곡·갯바위 다음), id·이름이 겹치지 않는다', () => {
    expect(SPECIES.slice(-13)).toEqual(FLOE_SPECIES)
    expect(SPECIES.slice(-27, -13)).toEqual(CAPE_SPECIES)
    expect(SPECIES.slice(-40, -27)).toEqual(GORGE_SPECIES)
    expect(SPECIES).toHaveLength(175 + 40)
    const count = (r: string) => FLOE_SPECIES.filter((s) => s.rarity === r).length
    expect([count('common'), count('uncommon'), count('rare'), count('legend')]).toEqual([5, 4, 3, 1])
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(SPECIES.length)
    expect(new Set(SPECIES.map((s) => s.name)).size).toBe(SPECIES.length)
    for (const s of FLOE_SPECIES) {
      expect(s.area).toBe('floe')
      expect(s.minRod, s.id).toBe(5)
      expect(s.hours, s.id).toBeUndefined()
      for (const spot of s.spots ?? []) expect(['coast', 'pack']).toContain(spot)
    }
  })

  it('제철: 겨울 대구 ×2·도루묵·킹크랩(물골 ×4)·대게(앞바다 눈·눈보라 ×4), 명태(물골 ×2)·은대구는 늘, 빙해 대왕게는 겨울 눈보라', () => {
    const by = (id: string) => FLOE_SPECIES.find((s) => s.id === id)!
    expect(by('pacific-cod')).toMatchObject({ rarity: 'uncommon', basePrice: 560, seasons: ['winter'], boost: 2 })
    expect(by('sandfish')).toMatchObject({ rarity: 'common', seasons: ['winter'] })
    expect(by('snow-crab')).toMatchObject({ rarity: 'rare', basePrice: 1700, spots: ['coast'], seasons: ['winter'], weather: 'wet', boost: 4 })
    expect(by('king-crab')).toMatchObject({ rarity: 'rare', basePrice: 1800, spots: ['pack'], seasons: ['winter'], boost: 4 })
    expect(by('pollock')).toMatchObject({ spots: ['pack'], boost: 2 })
    expect([by('sablefish').seasons, by('sablefish').weather, by('sablefish').basePrice]).toEqual([undefined, undefined, 850])
    expect(by('glacier-king')).toMatchObject({ rarity: 'legend', basePrice: 9500, spots: ['pack'], seasons: ['winter'], weather: 'blizzard', legend: { power: 0.95 } })
  })

  it('두 자리 모두 모든 계절·시각·날씨에 흔함 4·드묾 2·희귀 1(백골) 이상', () => {
    for (const spot of ['coast', 'pack'])
      for (const season of SEASONS)
        for (let h = 0; h < 24; h += 3)
          for (const weather of WEATHERS) {
            const c = cond(season, h, weather)
            const n = (r: string) => SPECIES.filter((s) => !s.legend && s.rarity === r && speciesAvailable(s, 'floe', spot, c, 5)).length
            const at = `${spot} ${season} ${h}h ${weather}`
            expect(n('common'), at).toBeGreaterThanOrEqual(4)
            expect(n('uncommon'), at).toBeGreaterThanOrEqual(2)
            expect(n('rare'), at).toBeGreaterThanOrEqual(1)
          }
  })

  it('물고기 그림: 13종 모두 있고 모든 물고기 그림의 모양이 서로 다르다', () => {
    const fish = Object.keys(SPRITES).filter((k) => k.startsWith('fish-'))
    expect(new Set(fish.map((k) => SPRITES[k].rows.join('\n'))).size).toBe(fish.length)
    for (const s of FLOE_SPECIES) expect(SPRITES[`fish-${s.id}`], s.id).toBeDefined()
  })

  it('전시관: 신규 지역 전설 3종은 전시 대상이 아니다(기존 13종 그대로)', () => {
    expect(SPECIAL_IDS).toHaveLength(13)
    for (const id of ['moon-eoreumchi', 'storm-kingfish', 'glacier-king']) expect(SPECIAL_IDS).not.toContain(id)
  })
})

describe('유빙 바다 맵(플래그 켬)', () => {
  it('갯바위 방파제 선착장 ↔ 유빙 바다 섬 선착장: 쇄빙선으로 오간다', () => {
    expect(CAPE.docks).toEqual([{ front: { tx: 44, ty: 30, facing: 'up' }, target: 'floe', entry: { tx: 38, ty: 29, facing: 'left' }, boat: { tx: 44, ty: 29 } }])
    expect(FLOE.docks).toEqual([{ front: { tx: 39, ty: 29, facing: 'right' }, target: 'cape', entry: { tx: 44, ty: 31, facing: 'down' }, boat: { tx: 40, ty: 29 } }])
    expect(interactionAt(CAPE, center(44, 30), 'up', ALL_AREAS_OPEN)).toEqual({ kind: 'dock', target: 'floe' })
    expect(interactionAt(FLOE, center(39, 29), 'right', ALL_AREAS_OPEN)).toEqual({ kind: 'dock', target: 'cape' })
    // 배 자리는 물, 내리는 칸은 걷는 칸
    expect(tileAt(CAPE, 44, 29)).toBe('water')
    expect(tileAt(FLOE, 40, 29)).toBe('water')
    expect(isWalkable(CAPE, 44, 31, ALL_AREAS_OPEN)).toBe(true)
    expect(isWalkable(FLOE, 38, 29, ALL_AREAS_OPEN)).toBe(true)
    // 갯바위 도착점(마을에서 들어온 자리)에서 선착장 앞까지 걸어 닿는다
    expect(bfs(CAPE, { tx: 2, ty: 20 }).has('44,30')).toBe(true)
  })

  it('유빙 바다: 출구 없이 배로만, 이웃 맵이 없고, 선착장에서 순간이동기 앞·앞바다·물골에 걸어 닿는다', () => {
    expect(FLOE.exits).toEqual([])
    expect(neighboursOf(FLOE)).toEqual([])
    expect(FLOE.snowy).toBe(true)
    const reach = bfs(FLOE, { tx: 38, ty: 29 })
    expect(reach.has(`${FLOE.teleporter!.front.tx},${FLOE.teleporter!.front.ty}`)).toBe(true)
    const spots = new Set<string>()
    for (const k of reach) {
      const [tx, ty] = k.split(',').map(Number)
      for (const f of FACINGS) {
        const i = interactionAt(FLOE, center(tx, ty), f, ALL_AREAS_OPEN)
        if (i?.kind === 'fish') spots.add(i.spot)
        expect(i?.kind, `${tx},${ty} ${f}`).not.toBe('drill')
      }
    }
    expect([...spots].sort()).toEqual(['coast', 'pack'])
    // 얼음판은 걷는 칸
    expect(isWalkable(FLOE, 20, 18, ALL_AREAS_OPEN)).toBe(true)
    expect(tileAt(FLOE, 20, 18)).toBe('ice')
  })
})

describe('유빙 바다 서버 규칙(플래그 켬)', () => {
  const T0 = Date.UTC(2026, 3, 1)
  const base = (over: Partial<State> = {}): State => ({ ...(logic.init() as State), ...over })
  const unlock = { type: 'unlockArea', area: 'floe', price: 400000 } as unknown as Action

  it('해금: 백골 미만 need_rod, 백골 이상 400,000 JWD를 내고 연다', () => {
    const ctx = (gold: number) => ({ now: T0, rng: () => 0.5, gold })
    expect(logic.apply(base({ rodTier: 4 }), unlock, ctx(1000000))).toEqual({ error: 'need_rod' })
    expect(logic.apply(base({ rodTier: 5 }), unlock, ctx(399999))).toEqual({ error: 'not_enough_gold' })
    const r = logic.apply(base({ rodTier: 5 }), unlock, ctx(400000))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.areas).toContain('floe')
    expect(r.gold).toBe(-400000)
  })

  it('유빙 바다에서 던지면 유빙 바다 어종만 나온다(앞바다·물골, 사계절)', () => {
    for (const spot of ['coast', 'pack'])
      for (const season of SEASONS)
        for (let i = 0; i < 40; i++) {
          let k = 0
          const seq = [0.99, i / 40, (i * 7) % 40 / 40, 0.5, 0.5]
          const c = rollCatch(() => seq[k++ % seq.length], {
            area: 'floe', spot, rodTier: 5, cond: cond(season, 12, 'sun'), equipped: [], power: 0.8, sizeBonus: 0,
            legends: [],
          } as unknown as Parameters<typeof rollCatch>[1])
          expect(FLOE_SPECIES.map((s) => s.id), `${spot} ${season}`).toContain(c.species)
        }
  })
})
