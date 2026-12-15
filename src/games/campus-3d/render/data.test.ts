import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { droneToThree, heightAt, parseMesh, parseTerrain, rodrigues, type DetItem } from './data.ts'

function meshBuf(quads: number[][]): ArrayBuffer {
  const buf = new ArrayBuffer(4 + quads.length * 16)
  const dv = new DataView(buf)
  dv.setUint32(0, quads.length, true)
  quads.forEach((q, i) => {
    const o = 4 + i * 16
    for (let k = 0; k < 6; k++) dv.setInt16(o + k * 2, q[k], true)
    for (let k = 0; k < 4; k++) dv.setUint8(o + 12 + k, q[6 + k])
  })
  return buf
}

describe('campus-3d 자료', () => {
  it('사각형마다 네 꼭짓점·두 삼각형, 감기 방향이 법선 쪽', () => {
    // 윗면(+z, 번호 4)과 동쪽 면(+x, 번호 0), 남쪽 면(+y, 번호 2)
    const m = parseMesh(meshBuf([[0, 0, 3, 2, 4, 3, 4, 255, 0, 0], [2, 0, 0, 2, 4, 3, 0, 0, 255, 0], [0, 4, 0, 2, 4, 3, 2, 0, 0, 255]]), { x: 10, y: 20, z: 1 }, 0.5)
    expect(m.positions.length).toBe(36)
    expect(m.index.length).toBe(18)
    // 첫 꼭짓점: (10, 20, 1+3) 복셀 → three (5, 2, 10)
    expect([...m.positions.slice(0, 3)]).toEqual([5, 2, 10])
    expect(m.colors[0]).toBeCloseTo(1)
    for (let q = 0; q < 3; q++) {
      const i = m.index.slice(q * 6, q * 6 + 3)
      const p = (v: number) => [...m.positions.slice(v * 3, v * 3 + 3)]
      const [a, b, c] = [p(i[0]), p(i[1]), p(i[2])]
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const n = [...m.normals.slice(i[0] * 3, i[0] * 3 + 3)]
      expect(cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2]).toBeGreaterThan(0)
    }
    expect([...m.normals.slice(0, 3)]).toEqual([0, 1, 0])
    expect([...m.normals.slice(12, 15)]).toEqual([1, 0, 0])
    expect([...m.normals.slice(24, 27)]).toEqual([0, 0, 1])
  })

  it('재질 번호(법선 바이트 위 다섯 비트)마다 삼각형을 모으고, uv는 면을 따라 잰 m', () => {
    // 재질 2(유리) 윗면, 재질 0 동쪽 면, 재질 2 남쪽 면
    const m = parseMesh(meshBuf([[0, 0, 3, 2, 4, 3, 4 | (2 << 3), 9, 9, 9], [2, 0, 0, 2, 4, 3, 0, 9, 9, 9], [0, 4, 0, 2, 4, 3, 2 | (2 << 3), 9, 9, 9]]), { x: 0, y: 0, z: 0 }, 0.5)
    expect(m.groups).toEqual([{ start: 0, count: 6, mat: 0 }, { start: 6, count: 12, mat: 2 }])
    // 첫 구간은 동쪽 면(사각형 1, 꼭짓점 4~7)
    expect(Math.min(...m.index.slice(0, 6))).toBe(4)
    // 법선은 재질 비트와 무관
    expect([...m.normals.slice(0, 3)]).toEqual([0, 1, 0])
    // 윗면 uv = (동서, 남북) m: 꼭짓점 (0,0)~(2,4) 복셀 × 0.5
    expect([...m.uvs.slice(0, 8)]).toEqual([0, 0, 1, 0, 1, 2, 0, 2])
  })

  it('땅 높이 보간', () => {
    const buf = new ArrayBuffer(8 + 4 * 2)
    const dv = new DataView(buf)
    dv.setUint32(0, 2, true)
    dv.setUint32(4, 2, true)
    ;[0, 8, 16, 24].forEach((v, i) => dv.setInt16(8 + i * 2, v, true))
    const t = parseTerrain(buf, 2)
    expect(heightAt(t, 0, 0)).toBe(0)
    expect(heightAt(t, 2, 2)).toBe(6)
    expect(heightAt(t, 1, 1)).toBe(3)
    expect(heightAt(t, 99, -5)).toBe(2)
  })

  it('로드리게스: z축 90°', () => {
    const R = rodrigues([0, 0, Math.PI / 2])
    expect(R.map((v) => Math.round(v * 1e9) / 1e9 + 0)).toEqual([0, -1, 0, 1, 0, 0, 0, 0, 1])
  })

  it('드론 23초 카메라: 운동장 위 약 90 m, 아래로 약 49°', () => {
    const d = { name: '', rvec: [-0.686515535, -0.247793336, -0.516768814], tvec: [-885.445856, 14.5767349, 464.810919], f: 1238.62816, w: 1920, h: 1080 }
    const c = droneToThree(d, 3.5 / 16)
    expect(c.position[1]).toBeGreaterThan(70)
    expect(c.position[1]).toBeLessThan(110)
    const pitch = (Math.asin(c.back[1]) * 180) / Math.PI // 앞 = −back, 아래로 내려다봄이면 back.y > 0
    expect(pitch).toBeGreaterThan(40)
    expect(pitch).toBeLessThan(58)
    // 오른손 축: 오른쪽 × 위 = 뒤
    const [r, u, b] = [c.right, c.up, c.back]
    expect(r[1] * u[2] - r[2] * u[1]).toBeCloseTo(b[0])
    expect(c.fovY).toBeCloseTo(47.1, 0)
  })

  it('그림 판(det img)의 그림 파일이 public/campus3d에 있다', () => {
    const dir = resolve(process.cwd(), 'public/campus3d')
    const srcs = readdirSync(dir)
      .filter((f) => f.endsWith('.det.json'))
      .flatMap((f) => (JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as DetItem[]).filter((it) => it.t === 'img'))
      .map((it) => (it as { src: string }).src)
    expect(srcs.length).toBeGreaterThan(0)
    for (const s of srcs) expect(existsSync(resolve(dir, s))).toBe(true)
  })
})
