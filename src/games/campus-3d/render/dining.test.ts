import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { addDetBoxes, addMeshFaces, World } from './collide.ts'
import { type DetItem, heightAt, lowerDiningShell, parseMesh, parseTerrain, siteDetails } from './data.ts'

const read = (name: string) => readFileSync('public/campus3d/' + name)
const binary = (name: string) => Uint8Array.from(gunzipSync(read(name))).buffer
const terrain = parseTerrain(binary('terrain.bin.gz'), 2)
const at = { x:488, y:388, z:-18 }
const items: DetItem[] = JSON.parse(read('b-dining.det.json').toString())

it('식당 2층을 학습관 마당에 맞추고 기존 건물 자료는 유지한다', () => {
  const buf = binary('b-dining.bin.gz')
  const corrected = lowerDiningShell(buf)
  expect(buf).toEqual(binary('b-dining.bin.gz'))
  const heights = (bytes: ArrayBuffer) => parseMesh(bytes, at, 1).positions.filter((_,i) => i % 3 === 1)
  const expected = heights(buf).map(y => y < 3 ? Math.round((y + 18) * 13 / 21) - 18 : y - 8)
  expect(heights(corrected)).toEqual(expected)
  expect(expected).toContain(-5)
})

it('상세 모델을 쓸 때만 지붕과 덕트를 낮추고 남쪽 난간을 교체한다', () => {
  const base = siteDetails('dining', items, terrain)
  const details = siteDetails('dining', items, terrain, true, true)
  const roof = (arr: DetItem[]) => arr.find(o => o.t === 'roof' && o.p[7] === 44)
  expect(roof(base)?.p.slice(4,6)).toEqual([37,53])
  expect(roof(details)?.p.slice(4,6)).toEqual([29,45])
  const duct = details.find(o => o.t === 'box' && o.p[1] === 149.75)
  if (duct?.t !== 'box') throw new Error('식당 남쪽 배기 덕트가 없습니다.')
  expect(duct.p[2] + duct.p[5] / 2).toBe(37)
  expect(duct.p[2] - duct.p[5] / 2).toBeCloseTo(2*13/21)
  const rail = (o: DetItem) => o.t === 'bar' && o.m === 4 && o.p[1] >= 126 && o.p[2] >= 32 && o.p[4] >= 126
  expect(base.some(rail)).toBe(true)
  expect(details.some(rail)).toBe(false)
  expect(items).toEqual(JSON.parse(read('b-dining.det.json').toString()))
})

it('식당 남쪽 계단을 따라 올라가 낮아진 차양 아래에서 되돌아간다', () => {
  const m = .21875
  const w = new World(1344*m,1120*m,(x,z) => heightAt(terrain,x/m,z/m)*m)
  addMeshFaces(w,lowerDiningShell(binary('b-dining.bin.gz')),at,m)
  addDetBoxes(w,siteDetails('dining',items,terrain,true,true),at,m)
  w.finish()
  const visitor = w.spawn(540*m,586*m,0)!
  for (const dir of [-1,1]) {
    for (let i=0; i<230; i++) w.step(visitor,0,dir*.2*m,false,1/60)
    expect(visitor.z/m).toBeCloseTo(dir<0 ? 540 : 586,2)
    expect(visitor.feet/m).toBeCloseTo(dir<0 ? -18 : -28.25,1)
  }
})
