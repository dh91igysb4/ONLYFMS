// 등대 갯바위(신규 지역, 기능 플래그 REGION_FLAGS.cape) 시험. 계곡과 갯바위를 켠 세계로 본다(유빙 바다·쇄빙선은 floe.test.ts).
// 플래그를 켠 세계는 vi.mock으로 regions.ts를 바꿔 본다(data.ts·maps가 모듈을 읽을 때 플래그를 본다).
// 세 지역을 모두 끄는 구성은 regionsOff.test.ts에서 확인한다.
import { describe, expect, it, vi } from 'vitest'

vi.mock('./regions.ts', () => ({
  REGION_FLAGS: { gorge: true, cape: true, floe: false },
  regionOn: (id: string) => id !== 'floe',
}))

import { WEATHERS, conditionsAt, tideAt, type Conditions, type Season, type Weather } from './clock.ts'
import { AREAS, CAPE_SPECIES, CHALLENGES, DEFAULT_AREAS, GORGE_SPECIES, SPECIES, UNLOCKS, speciesAvailable, spotOpen, type AreaId } from './data.ts'
import { SPECIAL_IDS } from './gallery.ts'
import { HALL2_PEDESTALS } from './maps/hall2.ts'
import { MAPS } from './maps/index.ts'
import { CAPE_LIGHTHOUSE } from './maps/cape.ts'
import { villageMap } from './maps/village.ts'
import { ALL_AREAS_OPEN, TILE, doorSpot, interactionAt, interactionNear, isWalkable, tileAt, type Facing, type MapDef } from './map.ts'
import { neighboursOf, seamAt } from './neighbours.ts'
import { SPRITES } from './sprites.ts'
import { logic, rollCatch, type Action, type State } from './logic.ts'

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
const CAPE = MAPS.cape!
const VILLAGE = MAPS.village!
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

describe('등대 갯바위 데이터(플래그 켬)', () => {
  it('지역·해금·도전과제: 계곡 다음 자리, 조수 웅덩이는 물때 자리, 명장(4단계) 이상 200,000 JWD', () => {
    const ids = AREAS.map((a) => a.id)
    expect(ids.indexOf('cape')).toBe(ids.indexOf('gorge') + 1)
    expect(AREAS.find((a) => a.id === 'cape')).toEqual({ id: 'cape', name: '등대 갯바위', spots: ['rock', 'reef'], tideSpots: ['reef'] })
    expect(UNLOCKS.cape).toEqual({ price: 200000, name: '갯바위 장화', minRod: 4 })
    expect(DEFAULT_AREAS).not.toContain('cape')
    expect(CHALLENGES.find((c) => c.area === 'cape')).toMatchObject({ id: 'cape-reef', count: 5, filter: { spot: 'reef' } })
  })

  it('조수 웅덩이는 썰물에만 열리고 갯바위는 늘 열린다', () => {
    let low = 0
    for (let m = 0; m < 1440; m += 10) {
      expect(spotOpen('cape', 'rock', m)).toBe(true)
      expect(spotOpen('cape', 'reef', m)).toBe(tideAt(m) === 'low')
      if (tideAt(m) === 'low') low++
    }
    expect(low).toBeGreaterThan(0)
  })

  it('어종 14종(흔함 5·드묾 5·희귀 3·전설 1)이 계곡 어종 뒤 SPECIES 맨 뒤에, id·이름이 겹치지 않는다', () => {
    expect(SPECIES.slice(-14)).toEqual(CAPE_SPECIES)
    expect(SPECIES.slice(-27, -14)).toEqual(GORGE_SPECIES)
    const count = (r: string) => CAPE_SPECIES.filter((s) => s.rarity === r).length
    expect([count('common'), count('uncommon'), count('rare'), count('legend')]).toEqual([5, 5, 3, 1])
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(SPECIES.length)
    expect(new Set(SPECIES.map((s) => s.name)).size).toBe(SPECIES.length)
    for (const s of CAPE_SPECIES) {
      expect(s.area).toBe('cape')
      expect(s.hours, s.id).toBeUndefined()
      for (const spot of s.spots ?? []) expect(['rock', 'reef']).toContain(spot)
    }
  })

  it('제철: 여름 벵에돔 ×3·부시리 ×3·혹돔(비·눈) ×4, 무늬오징어(가을)·갑오징어(봄) ×2, 능성어는 늘 나오는 희귀, 폭풍왕 부시리는 여름 뇌우', () => {
    const by = (id: string) => CAPE_SPECIES.find((s) => s.id === id)!
    expect(by('opaleye')).toMatchObject({ rarity: 'uncommon', basePrice: 440, spots: ['rock'], seasons: ['summer'], boost: 3 })
    expect(by('kingfish')).toMatchObject({ rarity: 'rare', basePrice: 1700, seasons: ['summer'], boost: 3 })
    expect(by('bulgyhead')).toMatchObject({ rarity: 'rare', basePrice: 1900, spots: ['rock'], seasons: ['summer'], weather: 'wet', boost: 4 })
    expect(by('bigfin-squid')).toMatchObject({ seasons: ['autumn'], boost: 2 })
    expect(by('cuttlefish')).toMatchObject({ spots: ['reef'], seasons: ['spring'], boost: 2 })
    expect(by('sevenband')).toMatchObject({ rarity: 'rare', basePrice: 850 })
    expect([by('sevenband').seasons, by('sevenband').weather]).toEqual([undefined, undefined])
    expect(by('storm-kingfish')).toMatchObject({ rarity: 'legend', basePrice: 7000, spots: ['rock'], seasons: ['summer'], weather: 'thunder', legend: { power: 0.95 } })
  })

  it('두 자리 모두 열린 모든 순간에 흔함 4·드묾 2·희귀 1(명장) 이상', () => {
    for (const spot of ['rock', 'reef'])
      for (const season of SEASONS)
        for (let h = 0; h < 24; h++)
          for (const weather of WEATHERS) {
            const c = cond(season, h, weather)
            if (!spotOpen('cape', spot, c.gameMinute)) continue
            const n = (r: string) => SPECIES.filter((s) => !s.legend && s.rarity === r && speciesAvailable(s, 'cape', spot, c, 4)).length
            const at = `${spot} ${season} ${h}h ${weather}`
            expect(n('common'), at).toBeGreaterThanOrEqual(4)
            expect(n('uncommon'), at).toBeGreaterThanOrEqual(2)
            expect(n('rare'), at).toBeGreaterThanOrEqual(1)
          }
  })

  it('물고기 그림: 14종 모두 있고 모든 물고기 그림의 모양이 서로 다르다', () => {
    const fish = Object.keys(SPRITES).filter((k) => k.startsWith('fish-'))
    expect(new Set(fish.map((k) => SPRITES[k].rows.join('\n'))).size).toBe(fish.length)
    for (const s of CAPE_SPECIES) expect(SPRITES[`fish-${s.id}`], s.id).toBeDefined()
  })

  it('활성화된 지역의 전설에 전시 받침대가 있다', () => {
    expect(SPECIAL_IDS).toHaveLength(15)
    expect(SPECIAL_IDS).toContain('storm-kingfish')
    expect(HALL2_PEDESTALS['storm-kingfish']).toBeDefined()
  })
})

describe('등대 갯바위 맵(플래그 켬)', () => {
  it('마을 동쪽 변: 모래사장 끝(ty 19~21)이 열리고 출구는 갯바위, 그 앞은 바위 문(갯바위 장화)', () => {
    expect(VILLAGE.exits.find((e) => e.target === 'cape')).toMatchObject({ edge: 'e', from: 19, to: 21 })
    expect(VILLAGE.gates.find((g) => g.area === 'cape')).toMatchObject({ look: 'rubble', tiles: { tx: 46, ty: 19, w: 1, h: 3 } })
    const closed = new Set<AreaId>(DEFAULT_AREAS)
    for (let ty = 19; ty <= 21; ty++) expect(isWalkable(VILLAGE, 46, ty, closed)).toBe(false)
    const front = { x: 45 * TILE + TILE / 2, y: 20 * TILE + TILE / 2 }
    expect(interactionAt(VILLAGE, front, 'right', closed)).toEqual({ kind: 'gate', area: 'cape' })
    // 회관 문 앞(시작 자리)에서 문 앞까지 걸어 닿는다
    expect(bfs(VILLAGE, doorSpot(VILLAGE)!, closed).has('45,20')).toBe(true)
  })

  it('마을 맵은 동쪽 변 세 칸과 출구·문만 다르다', () => {
    const off = villageMap(false)
    for (let ty = 0; ty < off.h; ty++) {
      if (ty >= 19 && ty <= 21) expect(VILLAGE.rows[ty], `ty ${ty}`).toBe(off.rows[ty].slice(0, 47) + '.')
      else expect(VILLAGE.rows[ty], `ty ${ty}`).toBe(off.rows[ty])
    }
    expect(VILLAGE.docks).toEqual(off.docks)
    expect(VILLAGE.teleporter).toEqual(off.teleporter)
  })

  it('갯바위: 서쪽 출구 → 마을, 도착점에서 순간이동기 앞·갯바위·조수 웅덩이·방파제 끝에 닿는다', () => {
    expect(CAPE.exits).toEqual([{ edge: 'w', from: 19, to: 21, target: 'village', entry: { tx: 45, ty: 20, facing: 'left' } }])
    const entry = VILLAGE.exits.find((e) => e.target === 'cape')!.entry
    const reach = bfs(CAPE, entry)
    expect(reach.has(`${CAPE.teleporter!.front.tx},${CAPE.teleporter!.front.ty}`)).toBe(true)
    expect(reach.has(`${CAPE_LIGHTHOUSE.tx - 1},${CAPE_LIGHTHOUSE.ty}`)).toBe(true)
    expect(tileAt(CAPE, CAPE_LIGHTHOUSE.tx - 1, CAPE_LIGHTHOUSE.ty)).toBe('pier')
    expect(isWalkable(CAPE, CAPE_LIGHTHOUSE.tx, CAPE_LIGHTHOUSE.ty, ALL_AREAS_OPEN)).toBe(false)
    expect(CAPE.tidal).toBe(true)
    const low = { tide: 'low' as const, holes: new Set<string>() }
    const spots = new Set<string>()
    for (const k of reach) {
      const [tx, ty] = k.split(',').map(Number)
      for (const f of FACINGS) {
        const pos = { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 }
        const i = interactionAt(CAPE, pos, f, ALL_AREAS_OPEN, low)
        if (i?.kind !== 'fish') continue
        spots.add(i.spot)
        const high = interactionAt(CAPE, pos, f, ALL_AREAS_OPEN)
        expect(high).toEqual(i.spot === 'reef' ? { kind: 'tideClosed', spot: 'reef' } : i)
      }
    }
    expect([...spots].sort()).toEqual(['reef', 'rock'])
  })

  it('물때 안내는 낚시와 같이 앞 칸만 보고 옆이나 뒤로 자동 회전하지 않는다', () => {
    const pos = { x: 23.5 * TILE, y: 22.5 * TILE }
    expect(interactionNear(CAPE, pos, 'down', ALL_AREAS_OPEN).at).toEqual({ kind: 'tideClosed', spot: 'reef' })
    expect(interactionNear(CAPE, pos, 'left', ALL_AREAS_OPEN).at).toBeNull()
  })

  it('갯바위 바닥(crag)은 걷는 칸이고 곶의 대부분을 덮는다', () => {
    let crag = 0
    for (let ty = 0; ty < CAPE.h; ty++) for (let tx = 0; tx < CAPE.w; tx++) {
      if (tileAt(CAPE, tx, ty) !== 'crag') continue
      crag++
      expect(isWalkable(CAPE, tx, ty, ALL_AREAS_OPEN), `${tx},${ty}`).toBe(true)
    }
    expect(crag).toBeGreaterThan(120)
    expect(SPRITES['tile-crag']).toBeDefined()
  })

  it('마을과 갯바위는 한 장처럼 이어진다(이웃 맵), 모래사장 끝에서 오른쪽으로 걸으면 갯바위로 넘어간다', () => {
    expect(neighboursOf(VILLAGE).map((n) => n.map.id)).toContain('cape')
    expect(neighboursOf(CAPE).map((n) => n.map.id)).toContain('village')
    const opened = new Set<AreaId>([...DEFAULT_AREAS, 'cape'])
    const edge = { x: VILLAGE.w * TILE - 1, y: 20 * TILE + TILE / 2 }
    expect(seamAt(VILLAGE, edge, { x: 1, y: 0 }, opened)?.target).toBe('cape')
    // 앞바다는 맞닿은 변에서 이어진다(그림이 이어지게)
    for (let ty = 26; ty < VILLAGE.h; ty++) {
      expect(tileAt(VILLAGE, VILLAGE.w - 1, ty), `마을 ty ${ty}`).toBe('water')
      expect(tileAt(CAPE, 0, ty), `갯바위 ty ${ty}`).toBe('water')
    }
  })
})

describe('등대 갯바위 서버 규칙(플래그 켬)', () => {
  const T0 = Date.UTC(2026, 3, 1)
  const base = (over: Partial<State> = {}): State => ({ ...(logic.init() as State), ...over })
  const unlock = { type: 'unlockArea', area: 'cape', price: 200000 } as unknown as Action

  it('해금: 명장 미만 need_rod, 명장 이상 200,000 JWD를 내고 연다', () => {
    const ctx = (gold: number) => ({ now: T0, rng: () => 0.5, gold })
    expect(logic.apply(base({ rodTier: 3 }), unlock, ctx(500000))).toEqual({ error: 'need_rod' })
    expect(logic.apply(base({ rodTier: 4 }), unlock, ctx(199999))).toEqual({ error: 'not_enough_gold' })
    const r = logic.apply(base({ rodTier: 4 }), unlock, ctx(200000))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.areas).toContain('cape')
    expect(r.gold).toBe(-200000)
  })

  it('갯바위에서 던지면 갯바위 어종만 나온다(갯바위·조수 웅덩이, 사계절)', () => {
    for (const spot of ['rock', 'reef'])
      for (const season of SEASONS)
        for (let i = 0; i < 40; i++) {
          let k = 0
          const seq = [0.99, i / 40, (i * 7) % 40 / 40, 0.5, 0.5]
          const c = rollCatch(() => seq[k++ % seq.length], {
            area: 'cape', spot, rodTier: 4, cond: cond(season, 3, 'sun'), equipped: [], power: 0.8, sizeBonus: 0,
            legends: [],
          } as unknown as Parameters<typeof rollCatch>[1])
          expect(CAPE_SPECIES.map((s) => s.id), `${spot} ${season}`).toContain(c.species)
        }
  })
})
