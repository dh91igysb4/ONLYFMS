import { describe, expect, test } from 'vitest'
import { FARM_ART, animalPos, animalSprite, cropSprite, facilitySprite, farmScene } from './farmArt.ts'
import { FARM_BEDS, FARM_SITE_IDS, FARM_SITES, FARM_STORAGE } from './maps/farm.ts'
import { ANIMALS, CROPS, type AnimalId, type CropId } from './farm/data.ts'
import { newFarm } from './farm/state.ts'

describe('농장 그림', () => {
  test('작물 8종 × 4단계 그림이 16×16이고 다 자란 그림은 작물마다 다르다', () => {
    const ripe = new Set<string>()
    for (const c of Object.keys(CROPS) as CropId[]) {
      for (const st of [0, 1, 2, 3] as const) {
        const a = FARM_ART[cropSprite(c, st)]
        expect(a, `${c}-${st}`).toBeDefined()
        expect([a.w, a.h]).toEqual([16, 16])
      }
      ripe.add(FARM_ART[cropSprite(c, 3)].rows.join('\n'))
    }
    expect(ripe.size).toBe(8)
    expect(FARM_ART['farm-storage'].w).toBeGreaterThanOrEqual(32)
    expect(FARM_ART['farm-storage'].h).toBeGreaterThanOrEqual(32)
  })

  test('farmScene: 새 농장은 이랑 2개만 흙, 나머지 이랑 4개·시설 8곳은 표지판, 창고', () => {
    const s = farmScene(newFarm(), 0)
    expect(s.soil).toEqual(FARM_BEDS.slice(0, 2))
    expect(s.crops).toEqual([])
    const signs = s.props.filter((p) => p.sprite === 'farm-sign')
    expect(signs).toHaveLength(4 + FARM_SITE_IDS.length)
    expect(s.props).toContainEqual({ sprite: 'farm-storage', ...FARM_STORAGE })
  })

  test('farmScene: 밭 36칸이면 이랑 6개 흙·표지판은 안 지은 시설만', () => {
    const s = farmScene({ plots: Array(36).fill(null), built: ['field12', 'field18', 'stove'], animals: [] }, 0)
    expect(s.soil).toEqual(FARM_BEDS)
    expect(FARM_BEDS).toHaveLength(6)
    expect(s.props.filter((p) => p.sprite === 'farm-sign')).toHaveLength(FARM_SITE_IDS.length - 1)
  })

  test('farmScene: 지은 설비의 상태 — 다 된 작업이 있으면 done, 도는 중이면 busy, 비면 없음', () => {
    const MIN = 60_000
    const s = farmScene({
      plots: Array(12).fill(null), built: ['stove', 'oven', 'mill', 'dairy'], animals: [],
      queues: {
        stove: [{ recipe: 'soup', startAt: 0, doneAt: 40 * MIN }, { recipe: 'pickle', startAt: 40 * MIN, doneAt: 65 * MIN }],
        oven: [{ recipe: 'bread', startAt: 10 * MIN, doneAt: 60 * MIN }],
        // 지어지지 않은 설비의 대기열은 무시
        smoker: [{ recipe: 'smoked', startAt: 0, doneAt: MIN }],
      },
    }, 45 * MIN)
    expect(s.machines).toEqual([
      { id: 'stove', ...FARM_SITES.stove, state: 'done' },
      { id: 'oven', ...FARM_SITES.oven, state: 'busy' },
    ])
    expect(farmScene(newFarm(), 0).machines).toEqual([])
    expect([FARM_ART['farm-done'].w, FARM_ART['farm-done'].h]).toEqual([12, 12])
  })

  test('그림 줄 길이가 모두 같다(글자 하나 = 픽셀 하나)', () => {
    for (const [name, a] of Object.entries(FARM_ART)) {
      for (const r of a.rows) expect(r.length, name).toBe(a.w)
      for (const ch of new Set(a.rows.join(''))) if (ch !== '.') expect(a.palette[ch], `${name} ${ch}`).toBeDefined()
    }
  })

  test('시설 8곳 그림은 자리보다 크되 처마가 양옆으로 ¾칸 넘게 나오지 않고(위로는 2.5칸까지 솟는다), 우리는 앞 울타리 그림이 같은 크기, 가축은 실제 비례', () => {
    for (const id of FARM_SITE_IDS) {
      const a = FARM_ART[facilitySprite(id)]
      const r = FARM_SITES[id]
      expect(a.w, id).toBeGreaterThanOrEqual(r.w * 16)
      expect(a.w, id).toBeLessThanOrEqual(r.w * 16 + 24)
      expect(a.h, id).toBeGreaterThanOrEqual(r.h * 16)
      expect(a.h, id).toBeLessThanOrEqual(r.h * 16 + 40)
    }
    for (const id of ['coop', 'barn', 'pen'] as const) {
      const f = FARM_ART[`${facilitySprite(id)}-front`]
      expect([f.w, f.h]).toEqual([FARM_ART[facilitySprite(id)].w, FARM_ART[facilitySprite(id)].h])
    }
    // 가축은 실제 비례(1픽셀 ≈ 7 cm): 소 > 돼지 > 닭, 소는 닭보다 가로·세로 두 배 넘게 크다
    const size = (k: AnimalId) => [FARM_ART[animalSprite(k)].w, FARM_ART[animalSprite(k)].h]
    expect(Object.keys(ANIMALS).sort()).toEqual(['chicken', 'cow', 'pig'])
    expect(size('chicken')).toEqual([10, 11])
    expect(size('pig')).toEqual([24, 15])
    expect(size('cow')).toEqual([32, 22])
  })

  test('farmScene: 안 간 이랑·안 지은 자리는 말뚝 테두리, 지은 자리는 건물 그림(표지판·테두리 없음)', () => {
    const fresh = farmScene(newFarm(), 0)
    expect(fresh.footprints).toEqual([...FARM_BEDS.slice(2), ...FARM_SITE_IDS.map((id) => FARM_SITES[id])])
    const s = farmScene({ plots: Array(24).fill(null), built: ['field12', 'stove', 'coop'], animals: [] }, 0)
    expect(s.footprints).not.toContainEqual(FARM_SITES.coop)
    expect(s.footprints).not.toContainEqual(FARM_BEDS[3])
    expect(s.footprints).toContainEqual(FARM_BEDS[4])
    expect(s.props).toContainEqual({ sprite: facilitySprite('coop'), ...FARM_SITES.coop })
    // 우리 앞 울타리는 가축보다 뒤 기준선(z)으로 따로
    const front = s.props.find((p) => p.sprite === `${facilitySprite('coop')}-front`)
    expect(front?.z).toBeGreaterThan(0.01)
    expect(s.props).toContainEqual({ sprite: facilitySprite('stove'), ...FARM_SITES.stove })
    expect(s.props.some((p) => p.sprite === `${facilitySprite('stove')}-front`)).toBe(false)
    expect(s.props.filter((p) => p.sprite === 'farm-sign')).toHaveLength(2 + FARM_SITE_IDS.length - 2)
  })

  test('farmScene: 지은 우리의 가축만, 움직이는 범위는 그 우리 안', () => {
    const hen = (id: number) => ({ id, kind: 'chicken' as const, fedAt: null, cycles: 0, ready: 0 })
    const s = farmScene({ plots: Array(12).fill(null), built: ['stove', 'coop'], animals: [hen(1), hen(2), { ...hen(3), kind: 'cow' }] }, 0)
    expect(s.animals.map((a) => a.id)).toEqual([1, 2])
    const r = FARM_SITES.coop
    for (const a of s.animals) {
      expect(a.box.x0).toBeGreaterThanOrEqual(r.tx * 16)
      expect(a.box.x1 + 16).toBeLessThanOrEqual((r.tx + r.w) * 16)
      expect(a.box.y0).toBeGreaterThanOrEqual(r.ty * 16)
      expect(a.box.y1 + 16).toBeLessThanOrEqual((r.ty + r.h) * 16)
      expect(a.box.x1).toBeGreaterThan(a.box.x0 + 16)
      expect(a.base).toBe((r.ty + r.h) * 16)
    }
  })

  test('farmScene: 큰 가축도 그림 전체가 우리 안, 발은 같은 줄 범위, 소 두 마리는 가로 몫을 겹치지 않고 앞뒤로도 나눈다', () => {
    const cow = (id: number) => ({ id, kind: 'cow' as const, fedAt: null, cycles: 0, ready: 0 })
    const s = farmScene({ plots: Array(12).fill(null), built: ['barn'], animals: [cow(1), cow(2)] }, 0)
    const r = FARM_SITES.barn
    const { w, h } = FARM_ART[animalSprite('cow')]
    for (const a of s.animals) {
      expect(a.box.x0).toBeGreaterThanOrEqual(r.tx * 16)
      expect(a.box.x1 + w).toBeLessThanOrEqual((r.tx + r.w) * 16)
      expect(a.box.y0 + h).toBeGreaterThanOrEqual(r.ty * 16 + 36)
      expect(a.box.y1 + h).toBeLessThanOrEqual((r.ty + r.h) * 16 - 9)
    }
    const [a, b] = s.animals
    expect(a.box.x1).toBeLessThanOrEqual(b.box.x0)
    expect(a.box.y0).toBeLessThan(b.box.y0)
    expect(a.box.y1).toBeLessThan(b.box.y1)
  })

  test('animalPos: 늘 범위 안, 같은 입력이면 같은 자리, 시간이 지나면 몇 칸 돌아다닌다', () => {
    const box = { x0: 100, y0: 50, x1: 140, y1: 60 }
    const seen = new Set<string>()
    for (let t = 0; t < 60_000; t += 250) {
      const p = animalPos(3, box, t)
      expect(p.x).toBeGreaterThanOrEqual(box.x0)
      expect(p.x).toBeLessThanOrEqual(box.x1)
      expect(p.y).toBeGreaterThanOrEqual(box.y0)
      expect(p.y).toBeLessThanOrEqual(box.y1)
      expect(animalPos(3, box, t)).toEqual(p)
      seen.add(`${p.x},${p.y}`)
    }
    expect(seen.size).toBeGreaterThan(10)
    expect(animalPos(1, box, 5000)).not.toEqual(animalPos(2, box, 5000))
  })
})
