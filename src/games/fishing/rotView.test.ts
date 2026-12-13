import { describe, expect, it } from 'vitest'
import { ROT_FOOT_MAPS, ROT_K, ROT_MAPS, groundMatrix, inFront, makeProj, project, rotateInput, rotProj, screenDir8, screenFacing, unproject, viewOf } from './rotView.ts'
import { ROT_ART } from './rotArt.ts'

const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 6)

describe('회전 투영', () => {
  it('0°는 세로만 ROT_K배로 누른다', () => {
    const p = makeProj(0, { x: 100, y: 100 }, { x: 50, y: 60 })
    const s = project(p, 116, 132)
    near(s.x, 66)
    near(s.y, 60 + 32 * ROT_K)
  })

  it('각도가 커지면 땅이 화면에서 시계 방향으로 돈다(동쪽 점이 아래로)', () => {
    const p = makeProj(90, { x: 0, y: 0 }, { x: 0, y: 0 })
    const s = project(p, 10, 0)
    near(s.x, 0)
    near(s.y, 10 * ROT_K)
  })

  it('unproject는 project의 역', () => {
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315, 22.5]) {
      const p = makeProj(deg, { x: 37, y: -12 }, { x: 160, y: 90 })
      const s = project(p, 75, 41)
      const w = unproject(p, s.x, s.y)
      near(w.x, 75)
      near(w.y, 41)
    }
  })

  it('캔버스 변환은 project와 같다', () => {
    const p = makeProj(135, { x: 300, y: 200 }, { x: 160, y: 90 })
    const [a, b, c, d, e, f] = groundMatrix(p)
    const s = project(p, 333, 222)
    near(a * 333 + c * 222 + e, s.x)
    near(b * 333 + d * 222 + f, s.y)
  })
})

describe('입력 돌리기', () => {
  it('화면 위로 미는 입력은 화면에서 위로 간다', () => {
    for (const deg of [0, 45, 90, 180, 270, 315]) {
      const p = makeProj(deg, { x: 0, y: 0 }, { x: 0, y: 0 })
      const w = rotateInput({ x: 0, y: -1 }, deg)
      const s = project(p, w.x, w.y)
      near(s.x, 0)
      expect(s.y).toBeLessThan(0)
      near(Math.hypot(w.x, w.y), 1)
    }
  })

  it('보이는 쪽은 화면 기준 네 방향', () => {
    expect(screenFacing('down', 0)).toBe('down')
    expect(screenFacing('right', 90)).toBe('down')
    expect(screenFacing('down', 90)).toBe('left')
    expect(screenFacing('up', 180)).toBe('down')
    // 대각선은 위·아래
    expect(screenFacing('right', 45)).toBe('down')
  })
})

describe('각도', () => {
  it('그림 방향은 가장 가까운 45° 단위', () => {
    expect(viewOf(0)).toBe(0)
    expect(viewOf(44)).toBe(1)
    expect(viewOf(-45)).toBe(7)
    expect(viewOf(360 + 90)).toBe(2)
  })
})

describe('깊이', () => {
  const house = { x: 0, y: 0, w: 80, h: 48 }
  it('0°에서 집 아래(앞) 사람은 앞, 위(뒤) 사람은 뒤', () => {
    const p = makeProj(0, { x: 40, y: 24 }, { x: 0, y: 0 })
    expect(inFront(p, { x: 40, y: 60 }, house)).toBe(true)
    expect(inFront(p, { x: 40, y: -10 }, house)).toBe(false)
  })

  it('180°면 반대', () => {
    const p = makeProj(180, { x: 40, y: 24 }, { x: 0, y: 0 })
    expect(inFront(p, { x: 40, y: 60 }, house)).toBe(false)
    expect(inFront(p, { x: 40, y: -10 }, house)).toBe(true)
  })

  it('사각형 안(우리 안 가축)은 늘 앞', () => {
    const p = makeProj(45, { x: 0, y: 0 }, { x: 0, y: 0 })
    expect(inFront(p, { x: 10, y: 10 }, house)).toBe(true)
  })
})

describe('그림 묶음', () => {
  it('모든 그림이 8방향', () => {
    for (const [name, a] of Object.entries(ROT_ART)) {
      expect(a.views.length, name).toBe(8)
      for (const f of a.views) expect(f[2] > 0 && f[3] > 0, name).toBe(true)
    }
  })
})

describe('headingView', () => {
  it('걷는 방향과 카메라 방향을 더한다', async () => {
    const { headingView } = await import('./rotView.ts')
    expect(headingView(0, 1, 0)).toBe(0)
    expect(headingView(0, 0, 1)).toBe(2) // 아래(카메라 쪽)로 걷기
    expect(headingView(0, -1, 0)).toBe(4)
    expect(headingView(3, 0, -1)).toBe(1)
    expect(headingView(7, 1, 1)).toBe(0)
    expect(headingView(2, 0, 0, true)).toBe(6)
    expect(headingView(2, 0, 0)).toBe(2)
  })
})

describe('사람 8방향(screenDir8)', () => {
  it('걸은 쪽이 바라보는 쪽과 45° 안이면 대각, 아니면 바라보는 쪽', () => {
    expect(screenDir8('down', undefined, 0)).toBe(2)
    expect(screenDir8('right', 1, 0)).toBe(1) // 오른쪽 아래로 걸음 → 앞대각
    expect(screenDir8('up', 1, 0)).toBe(6) // 걸은 뒤 위로 돌아섬 → 위
    expect(screenDir8('down', 2, 45)).toBe(3) // 카메라를 45° 돌리면 아래가 왼쪽 아래로
    expect(screenDir8('left', 5, 90)).toBe(7)
  })
})

describe('rotProj 맵 끝 당기기', () => {
  const map = [{ x: 0, y: 0, w: 768, h: 576 }]
  it('맵 가운데에서는 캐릭터가 기준점이다', () => {
    const p = rotProj({ x: 384, y: 288 }, 0, 320, 240, map)
    expect([p.px, p.py]).toEqual([384, 288])
  })
  it('0°에서 맵 위·왼쪽 끝 밖은 화면에 들어오지 않는다', () => {
    const p = rotProj({ x: 20, y: 20 }, 0, 320, 240, map)
    const tl = project(p, 0, 0)
    const br = project(p, 768, 576)
    expect(tl.x).toBeLessThanOrEqual(0.5)
    expect(tl.y).toBeLessThanOrEqual(0.5)
    expect(br.x).toBeGreaterThanOrEqual(319.5)
    expect(br.y).toBeGreaterThanOrEqual(239.5)
  })
  it('90°·180°에서도 아래·오른쪽 끝 밖이 들어오지 않는다', () => {
    for (const deg of [90, 180, 270]) {
      const p = rotProj({ x: 760, y: 570 }, deg, 320, 240, map)
      const xs = [project(p, 0, 0), project(p, 768, 0), project(p, 0, 576), project(p, 768, 576)]
      expect(Math.min(...xs.map((q) => q.x))).toBeLessThanOrEqual(0.5)
      expect(Math.max(...xs.map((q) => q.x))).toBeGreaterThanOrEqual(319.5)
      expect(Math.min(...xs.map((q) => q.y))).toBeLessThanOrEqual(0.5)
      expect(Math.max(...xs.map((q) => q.y))).toBeGreaterThanOrEqual(239.5)
    }
  })
})

describe('rotProj 반 픽셀 맞춤', () => {
  it('대각선에서도 땅 변환의 옮김이 정수다(땅과 세운 그림이 같이 움직인다)', () => {
    for (const deg of [45, 135, 225, 315]) {
      for (const x of [100, 101.3, 250.7]) {
        const p = rotProj({ x, y: 200 }, deg, 320, 240, [{ x: 0, y: 0, w: 768, h: 576 }])
        const [, , , , e, f] = groundMatrix(p)
        expect(Math.abs(e - Math.round(e))).toBeLessThan(1e-9)
        expect(Math.abs(f - Math.round(f))).toBeLessThan(1e-9)
        expect(Math.abs(p.cx - 160)).toBeLessThanOrEqual(0.5)
      }
    }
  })
})

describe('돌려 보는 맵', () => {
  it('실외·동굴·폐광은 모두 돌리고 마을회관·집 안은 아직 아니다', () => {
    for (const id of ['isle', 'farm', 'village', 'island', 'wreck', 'river', 'forest', 'lake', 'summit', 'tideflat', 'swamp', 'cave', 'mine']) expect(ROT_MAPS.has(id)).toBe(true)
    for (const id of ['hall', 'hall2', 'home']) expect(ROT_MAPS.has(id)).toBe(false)
  })
  it('모델 발밑으로 막는 맵은 돌려 보는 맵 가운데 처음 다섯뿐이다(나머지는 칸 그대로 막는다)', () => {
    expect([...ROT_FOOT_MAPS].sort()).toEqual(['farm', 'island', 'isle', 'village', 'wreck'])
    for (const id of ROT_FOOT_MAPS) expect(ROT_MAPS.has(id)).toBe(true)
  })
})
