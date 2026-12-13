// 돌려 보는 맵(섬·농장)의 걷기 막음은 8방향 그림의 모델 발밑을 따른다(shore.ts rotFoot)
import { describe, expect, it } from 'vitest'
import { TILE } from './map.ts'
import { isleMap } from './isle.ts'
import { FARM_MAP } from './maps/farm.ts'
import { buildingSolid, footprintAt, shoreField } from './shore.ts'
import { ROT_ART, ROT_FOOT } from './rotArt.ts'

describe('모델 발밑 막음', () => {
  it('세우는 그림마다 발밑 사각형이 있다(우리 앞 장·작물·가축·칸으로 막는 울타리·난파선 옆판 제외)', () => {
    for (const name of Object.keys(ROT_ART)) {
      if (name.endsWith('-front') || name.startsWith('crop-') || name.startsWith('fence-') || name.startsWith('hull-') || name.startsWith('animal-')) continue
      const f = ROT_FOOT[name]
      expect(f, name).toBeDefined()
      expect(f[2] - f[0], name).toBeGreaterThanOrEqual(4)
      expect(f[3] - f[1], name).toBeGreaterThanOrEqual(4)
    }
  })

  it('농장 나무는 칸 가운데 줄기만 막는다(옛 그림은 칸 위쪽)', () => {
    const f = shoreField(FARM_MAP, 'high')
    const [x0, y0, x1, y1] = ROT_FOOT.tree
    expect(footprintAt(f, 35, 9)).toEqual({ tx: 8 + x0, ty: 8 + y0, w: x1 - x0, h: y1 - y0 })
  })

  it('섬 집은 모델 벽으로 막고 뒤는 사각형 끝까지 막는다', () => {
    const map = isleMap('crescent', 0, 1)
    const b = map.building!
    const f = shoreField(map, 'high')
    const x = b.tx * TILE
    const y = b.ty * TILE
    const [, , , y1] = ROT_FOOT[map.buildingSprite]
    const cy = (b.h * TILE) / 2
    expect(buildingSolid(f, x + 40, y)).toBe(true) // 뒤 끝
    const front = Math.min(cy + y1, b.h * TILE) // 앞 벽(사각형 밖은 문 줄·땅이라 자른다)
    expect(buildingSolid(f, x + 40, y + front - 1)).toBe(true)
    expect(buildingSolid(f, x + 40, y + front)).toBe(false)
    expect(buildingSolid(f, x + 3, y + 20)).toBe(false) // 옆 7px 안은 빈 땅
  })
})
