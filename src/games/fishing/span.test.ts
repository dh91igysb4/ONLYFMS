import { describe, expect, it } from 'vitest'
import { anchorFor, spanAnchors, spanCovers, spanTiles } from './span.ts'

describe('여러 칸 계산 (span)', () => {
  it('spanTiles·spanCovers', () => {
    expect(spanTiles(3, 4, [2, 1])).toEqual([{ tx: 3, ty: 4 }, { tx: 4, ty: 4 }])
    expect(spanCovers(3, 4, [2, 2], 4, 5)).toBe(true)
    expect(spanCovers(3, 4, [2, 2], 5, 5)).toBe(false)
  })
  it('anchorFor: 앞 칸을 덮고 캐릭터 반대쪽으로 뻗는다, 안 되면 옆으로 민 자리', () => {
    const any = () => true
    expect(anchorFor([1, 2], { tx: 5, ty: 5 }, 'up', any)).toEqual({ tx: 5, ty: 4 })
    expect(anchorFor([1, 2], { tx: 5, ty: 5 }, 'down', any)).toEqual({ tx: 5, ty: 5 })
    expect(anchorFor([2, 1], { tx: 5, ty: 5 }, 'left', any)).toEqual({ tx: 4, ty: 5 })
    expect(anchorFor([2, 1], { tx: 5, ty: 5 }, 'right', any)).toEqual({ tx: 5, ty: 5 })
    expect(anchorFor([2, 2], { tx: 5, ty: 5 }, 'up', (tx) => tx === 4)).toEqual({ tx: 4, ty: 4 })
    expect(anchorFor([2, 2], { tx: 5, ty: 5 }, 'up', () => false)).toBeNull()
  })
  it('spanAnchors: 그 칸을 덮는 모든 왼쪽 위 칸, 제자리가 먼저', () => {
    expect(spanAnchors(5, 5, [2, 2])).toEqual([{ tx: 5, ty: 5 }, { tx: 4, ty: 5 }, { tx: 5, ty: 4 }, { tx: 4, ty: 4 }])
  })
})
