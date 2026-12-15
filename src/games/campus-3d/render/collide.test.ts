import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { HEIGHT, JUMP_V, GRAV, R, World, addDetBoxes, addMeshFaces, type Body } from './collide.ts'
import { heightAt, parseTerrain, type DetItem, type Scene } from './data.ts'

const flat = () => 0
const body = (x: number, z: number, feet = 0): Body => ({ x, z, feet, vy: 0, grounded: true })

/** dt 1/60초로 n걸음, 걸음마다 (dx, dz)/초 */
function walk(w: World, b: Body, vx: number, vz: number, n: number, jumpAt = -1): void {
  for (let i = 0; i < n; i++) w.step(b, vx / 60, vz / 60, i === jumpAt, 1 / 60)
}

describe('캠퍼스 걷기 몸 판정', () => {
  it('벽 앞에서 멈추고 벽을 따라 미끄러진다', () => {
    const w = new World(100, 100, flat)
    w.addBox(50, 60, 0, 10, 40, 60)
    w.finish()
    const b = body(45, 50)
    walk(w, b, 4, 2, 120)
    expect(b.x).toBeLessThanOrEqual(50 - R + 1e-6)
    expect(b.x).toBeGreaterThan(49)
    expect(b.z).toBeGreaterThan(53) // 옆으로는 계속 간다
  })

  it('계단 한 단(0.22 m)은 올라서고 1 m 턱은 못 오른다', () => {
    const w = new World(100, 100, flat)
    w.addBox(50, 52, 0, 0.22, 40, 60)
    w.addBox(52, 54, 0, 1.22, 40, 60)
    w.finish()
    const b = body(45, 50)
    walk(w, b, 4, 0, 180)
    expect(b.feet).toBeCloseTo(0.22, 5)
    expect(b.x).toBeLessThan(52)
  })

  it('점프로 0.5 m 상자에 오르고 내려온다', () => {
    const w = new World(100, 100, flat)
    w.addBox(50, 54, 0, 0.5, 40, 60)
    w.finish()
    const b = body(49, 50)
    walk(w, b, 0, 0, 1, 0) // 제자리 점프
    expect(b.grounded).toBe(false)
    walk(w, b, 3, 0, 60)
    expect(b.grounded).toBe(true)
    expect(b.feet).toBeCloseTo(0.5, 5)
    walk(w, b, 3, 0, 120)
    expect(b.x).toBeGreaterThan(54)
    walk(w, b, 0, 0, 60)
    expect(b.feet).toBeCloseTo(0, 5)
  })

  it('점프 높이는 0.6 m, 천장에 머리를 박으면 멈춘다', () => {
    expect((JUMP_V * JUMP_V) / (2 * GRAV)).toBeCloseTo(0.6, 6)
    const w = new World(100, 100, flat)
    w.addBox(40, 60, HEIGHT + 0.2, HEIGHT + 1, 40, 60)
    w.finish()
    const b = body(50, 50)
    let top = 0
    w.step(b, 0, 0, true, 1 / 60)
    for (let i = 0; i < 120; i++) {
      w.step(b, 0, 0, false, 1 / 60)
      top = Math.max(top, b.feet)
    }
    expect(top).toBeLessThanOrEqual(0.2 + 1e-6)
    expect(b.feet).toBe(0)
  })

  it('가파른 땅(절벽)은 못 오르고 완만한 비탈은 오른다', () => {
    const cliff = new World(100, 100, (x) => (x > 50 ? 4 : 0))
    cliff.finish()
    const b = body(45, 50)
    walk(cliff, b, 4, 0, 180)
    expect(b.x).toBeLessThan(50.1)
    const ramp = new World(100, 100, (x) => Math.max(0, (x - 50) * 0.5))
    ramp.finish()
    const c = body(45, 50)
    walk(ramp, c, 4, 0, 180)
    expect(c.x).toBeGreaterThan(55)
    expect(c.feet).toBeCloseTo((c.x - 50) * 0.5, 5)
  })

  it('높은 곳에서 걸어 나가면 떨어진다', () => {
    const w = new World(100, 100, flat)
    w.addBox(40, 50, 0, 3, 40, 60)
    w.finish()
    const b = body(45, 50, 3)
    walk(w, b, 4, 0, 120)
    expect(b.x).toBeGreaterThan(50)
    walk(w, b, 0, 0, 120)
    expect(b.feet).toBe(0)
    expect(b.grounded).toBe(true)
  })

  it('건물 덩이 안을 알고, 그 밖 가까운 땅에 내려선다', () => {
    const w = new World(100, 100, flat)
    w.addBox(40, 60, 0, 10, 40, 60)
    // 아치 통로 천장(아래를 보는 면만 있는 곳은 밖이다)
    w.addBox(70, 80, 4, 5, 40, 60)
    w.finish()
    expect(w.inside(50, 1, 50)).toBe(true)
    expect(w.inside(75, 1, 50)).toBe(false)
    expect(w.inside(20, 1, 20)).toBe(false)
    const s = w.spawn(50, 50)!
    expect(s).not.toBeNull()
    expect(w.inside(s.x, 1, s.z)).toBe(false)
    expect(w.blocked(s.x, s.z, s.feet, 0.5)).toBe(false)
    expect(Math.min(Math.abs(s.x - 40), Math.abs(s.x - 60), Math.abs(s.z - 40), Math.abs(s.z - 60))).toBeLessThan(1.5)
  })

  it('빠르게 달려도 얇은 벽(1복셀)을 뚫지 않는다', () => {
    const w = new World(100, 100, flat)
    w.addBox(50, 50.22, 0, 3, 0, 100)
    w.finish()
    const b = body(45, 50)
    for (let i = 0; i < 60; i++) w.step(b, 0.9, 0, false, 0.1)
    expect(b.x).toBeLessThan(50)
  })

  it('면은 그려지는 앞쪽(법선 쪽)에서만 막는다: 뒤쪽에서는 지나가고 앞쪽에서는 막힌다', () => {
    const w = new World(100, 100, flat)
    w.addFace(1, 50, 50, 0, 3, 0, 100) // X 50, −X를 본다(서쪽에서 보인다)
    w.finish()
    const west = body(45, 50)
    walk(w, west, 3, 0, 120)
    expect(west.x).toBeCloseTo(50 - R, 1)
    const east = body(55, 50)
    walk(w, east, -3, 0, 180)
    expect(east.x).toBeLessThan(50 - 1)
  })

  it('덩이 안(면 뒤쪽)에서 면을 지나 밖으로 나올 수 있다', () => {
    const w = new World(100, 100, flat)
    w.addBox(40, 60, 0, 0.66, 40, 60)
    w.finish()
    const b = body(50, 59.9)
    walk(w, b, 0, 3, 60)
    expect(b.z).toBeGreaterThan(60)
  })

  it('건물 밑면이 발 높이에 깔린 자리(건물 안)에는 내려서지 않는다', () => {
    const w = new World(100, 100, flat)
    w.addBox(40, 60, 0, 10, 40, 60)
    w.finish()
    const s = w.spawn(50, 50)!
    expect(s.x < 40 - R + 0.01 || s.x > 60 + R - 0.01 || s.z < 40 - R + 0.01 || s.z > 60 + R - 0.01).toBe(true)
  })
})

const DIR = resolve(__dirname, '../../../../public/campus3d')
const bin = (f: string) => {
  const b = gunzipSync(readFileSync(resolve(DIR, f)))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

describe.skipIf(!existsSync(resolve(DIR, 'scene.json')))('실제 캠퍼스 자료로 걷기', () => {
  const scene = JSON.parse(readFileSync(resolve(DIR, 'scene.json'), 'utf8')) as Scene
  const m = scene.voxM
  const terrain = parseTerrain(bin('terrain.bin.gz'), scene.step)
  const W = scene.size[0] * m, H = scene.size[1] * m
  const ground = (x: number, z: number) => heightAt(terrain, x / m, z / m) * m
  const world = new World(W, H, ground)
  for (const b of scene.buildings) {
    addMeshFaces(world, bin(`b-${b.art}.bin.gz`), b, m)
    if (b.det) addDetBoxes(world, JSON.parse(readFileSync(resolve(DIR, `b-${b.art}.det.json`), 'utf8')) as DetItem[], b, m)
  }
  world.finish()

  it('어디서 내려와도 건물 밖에 서고, 오래 돌아다녀도 땅 밑·건물 안으로 빠지지 않는다', () => {
    let seed = 7
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32)
    for (let k = 0; k < 40; k++) {
      const b = world.spawn(rnd() * W, rnd() * H)
      expect(b).not.toBeNull()
      if (!b) continue
      expect(world.inside(b.x, b.feet + 1, b.z)).toBe(false)
      let yaw = rnd() * Math.PI * 2
      for (let i = 0; i < 600; i++) {
        if (i % 60 === 0) yaw += (rnd() - 0.5) * 2
        world.step(b, Math.sin(yaw) * 0.15, -Math.cos(yaw) * 0.15, i % 90 === 0, 1 / 60)
        expect(b.feet).toBeGreaterThanOrEqual(ground(b.x, b.z) - 1e-6)
        expect(world.inside(b.x, b.feet + 1, b.z)).toBe(false)
      }
    }
  })

  // 본관 현관(2026-12-15 사용자 "이게 건물 입구냐"): 길에서 북쪽으로 걸으면 계단을 올라 마당(문 바닥 −26복셀)을 지나
  // 건물 앞면(y 645.2) 안쪽 들어간 곳의 문 유리(서쪽 칸 y 639.2, 동쪽 칸 y 643.2)에 닿는다
  it.each([
    ['곧은 계단', 723],
    ['둥근 서쪽 끝', 703],
  ])('본관 앞 길에서 %s으로 올라 현관 문까지 막힘 없이 간다', (_name, x) => {
    const b = world.spawn(x * m, 690 * m)!
    expect(b).not.toBeNull()
    for (let i = 0; i < 60 * 20; i++) world.step(b, 0, -0.05, false, 1 / 60)
    expect(b.z).toBeLessThan(645.2 * m)              // 앞면 안쪽(문 칸)까지 들어왔다
    expect(b.z).toBeGreaterThan(639.2 * m)           // 문 벽을 뚫지 않았다
    expect(b.feet).toBeCloseTo(-26 * m, 1)
  })

  // 2026-12-15 사용자 "각 건물의 입구 및 지형을 실제 건물로 작동이 가능하도록": 문마다 앞 땅에서 문 쪽으로 곧게 걸어 문 면 바로 앞까지
  // 막힘 없이 가고, 거기 발 높이가 문 앞에 서는 높이(문 앞 디딤·층계참 윗면)인지 본다. [이름, 문 면 가운데 x, y(복셀), 바깥 법선 nx, ny,
  // 출발 거리(복셀), 문 앞 발 높이(복셀), 문 벽이 판정 없는 det(둥근 유리)라 지나가도 되는가]. 학술정보관 현관은 동쪽 면(사용자 사진),
  // 바닥 = 앞 주차장 높이 −28.3. 우정2관 문 앞 디딤 한 단(+2), 창조관 서쪽 현관 세 단 위 층계참, 학습관 기와 현관은 마당에서 세 단 위
  it.each([
    ['학술정보관 동쪽 현관', 535.0, 667.6, 1, 0, 40, -28.3, false],
    ['우정2관 서쪽 문', 821.5, 163.2, 0, 1, 30, 2, false],
    ['우정2관 동쪽 문', 995.0, 163.2, 0, 1, 30, 2, false],
    ['연구센터 남쪽 현관', 224.0, 1100.0, 0, 1, 15, -79, false],
    ['학습관 동쪽 기와 현관', 687.2, 350.0, 1, 0, 30, 12, false],
    ['식당 남쪽 문(층계참 + 계단)', 542.0, 536.0, 0, 1, 50, -18, false],
    ['자치관 남쪽 문', 592.0, 369.0, 0, 1, 30, -13, false],
    ['우정1관 서쪽 둥근 계단 위 문', 734.4 - 7.65 * Math.SQRT1_2, 266.0 + 7.65 * Math.SQRT1_2, -Math.SQRT1_2, Math.SQRT1_2, 32, 21, true],
    ['아름관 계단실 문', 699.0, 235.0, 0, 1, 20, 27, false],
    ['창조관 서쪽 현관', 1096.0, 206.0, -1, 0, 40, -10.4, false],
    ['창조관 북쪽 작은 문', 1096.0, 66.5, -1, 0, 30, -13, false],
    ['그린클럽 현관', 1286.8, 261.2, 0, 1, 30, -13, false],
  ] as const)('%s: 앞 땅에서 문 앞까지 막힘 없이 가고 발이 문 앞 높이다', (_name, dx, dy, nx, ny, d, fz, through) => {
    const b = world.spawn((dx + nx * d) * m, (dy + ny * d) * m, 3)!
    expect(b).not.toBeNull()
    for (let i = 0; i < 60 * 25; i++) world.step(b, -nx * 0.05, -ny * 0.05, false, 1 / 60)
    const front = ((b.x / m - dx) * nx + (b.z / m - dy) * ny) * m      // 문 면 앞 거리(m)
    expect(front).toBeLessThan(R + 0.35)                                  // 문 면 바로 앞까지 왔다
    if (!through) expect(front).toBeGreaterThan(-0.05)                    // 면을 뚫지 않았다
    expect(Math.abs(b.feet - fz * m)).toBeLessThan(0.12)
  })

  // 2026-12-15 사용자: 학습관 남쪽 끝의 파란 땅(1층 바닥 높이 마당)과 같은 바닥 높이 구름다리로 학습관 1층에서 본관 2층(−5복셀)으로 간다
  it('학습관 1층 마당에서 구름다리를 건너 본관 2층 뒷벽까지 같은 높이로 간다', () => {
    const b = world.spawn(665.2 * m, 515 * m, 1)!
    expect(b).not.toBeNull()
    expect(Math.abs(b.feet + 5 * m)).toBeLessThan(0.12)
    let lo = b.feet, hi = b.feet
    for (let i = 0; i < 60 * 25; i++) {
      world.step(b, 0, 0.05, false, 1 / 60)
      lo = Math.min(lo, b.feet); hi = Math.max(hi, b.feet)
    }
    expect(b.z).toBeGreaterThan((559.2 * m) - R - 0.35)                  // 본관 뒷벽(y 559.2) 바로 앞까지 건넜다
    expect(b.z).toBeLessThan(559.2 * m)
    expect(Math.abs(b.x - 665.2 * m)).toBeLessThan(0.3)                   // 다리 옆 유리에 밀려 비껴가지 않았다
    expect(hi - lo).toBeLessThan(0.12)                                    // 다리 위에서 떨어지거나 오르지 않았다
    expect(Math.abs(b.feet + 5 * m)).toBeLessThan(0.12)
  })
  // 2026-12-16 사용자(빨간 선): 구름다리 밑 본관 뒤 길을 동쪽으로 걷다가 학습관 마당 동쪽 끝에서 북쪽 계단(5)을 올라 벽돌 아래 마당(−3)으로 간다.
  // 다리 밑 길은 본관 벽부터 학습관 마당 옹벽(y 536)까지 평평한 −28.3, 계단은 길 높이에서 시작한다
  it('구름다리 밑 뒤 길에서 계단 5를 올라 아래 마당까지 막힘 없이 간다', () => {
    const b = world.spawn(630 * m, 540 * m, 1)!
    expect(b).not.toBeNull()
    expect(Math.abs(b.feet + 28.3 * m)).toBeLessThan(0.12)                 // 다리 밑 길 북쪽 끝(옹벽 바로 앞)도 길 높이
    for (let i = 0; i < 60 * 20 && b.x < 706 * m; i++) {
      world.step(b, 0.05, 0, false, 1 / 60)
      if (b.x < 690 * m) expect(Math.abs(b.feet + 28.3 * m)).toBeLessThan(0.12)   // 다리 밑을 지나는 동안 평평하다(x 692부터 계단 아래 끝)
    }
    expect(b.x).toBeGreaterThan(705 * m)
    let prev = b.feet
    for (let i = 0; i < 60 * 30 && b.z > 480 * m; i++) {
      world.step(b, 0, -0.05, false, 1 / 60)
      expect(b.feet).toBeGreaterThanOrEqual(prev - 1e-6)                    // 오르기만 한다(계단 중간에 턱·구덩이 없음)
      prev = b.feet
    }
    expect(b.z).toBeLessThan(481 * m)                                       // 계단 위 아래 마당까지 왔다
    expect(Math.abs(b.feet + 3 * m)).toBeLessThan(0.12)
  })
})
