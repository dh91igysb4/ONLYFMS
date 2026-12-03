import { describe, expect, test } from 'vitest'
import { FARM_ART, cropSprite, farmScene } from './farmArt.ts'
import { FARM_BEDS, FARM_BIN, FARM_SITE_IDS, FARM_STORAGE } from './maps/farm.ts'
import { CROPS, type CropId } from './farm/data.ts'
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
    expect([FARM_ART['farm-storage'].w, FARM_ART['farm-storage'].h]).toEqual([32, 32])
  })

  test('farmScene: 새 농장은 이랑 1개만 흙, 나머지 이랑·시설 8곳은 표지판, 출하함·창고', () => {
    const s = farmScene(newFarm(), 0)
    expect(s.soil).toEqual([FARM_BEDS[0]])
    expect(s.crops).toEqual([])
    const signs = s.props.filter((p) => p.sprite === 'farm-sign')
    expect(signs).toHaveLength(2 + FARM_SITE_IDS.length)
    expect(s.props).toContainEqual({ sprite: 'farm-bin', tx: FARM_BIN.tx, ty: FARM_BIN.ty })
    expect(s.props).toContainEqual({ sprite: 'farm-storage', tx: FARM_STORAGE.tx, ty: FARM_STORAGE.ty })
  })

  test('farmScene: 밭 18칸이면 이랑 3개 흙·표지판은 안 지은 시설만', () => {
    const s = farmScene({ plots: Array(18).fill(null), built: ['field12', 'field18', 'stove'] }, 0)
    expect(s.soil).toEqual(FARM_BEDS)
    expect(s.props.filter((p) => p.sprite === 'farm-sign')).toHaveLength(FARM_SITE_IDS.length - 1)
  })
})
