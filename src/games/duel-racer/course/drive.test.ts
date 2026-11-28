// 모든 운영 코스를 자동 운전으로 끝까지 달릴 수 있어야 한다
// (점프대 착지·건물 모서리·급굽이). 기록이 코스 설계 범위(60~110초) 안이어야 한다.
import { beforeAll, expect, test } from 'vitest'
import { COURSE_IDS, TICK_HZ } from '../constants.ts'
import { loadRapier, type Rapier } from '../physics/rapier.ts'
import { createRace, disposeRace } from '../race.ts'
import { drive } from './autopilot.ts'

let R: Rapier
beforeAll(async () => { R = await loadRapier() })

for (const id of COURSE_IDS) {
  test(`autopilot finishes ${id} within 60–110 s`, () => {
    const race = createRace(R, id)
    const r = drive(race, 130)
    disposeRace(race)
    console.info(id, r.finishTicks === null ? 'DNF' : (r.finishTicks / TICK_HZ).toFixed(1) + 's')
    expect(r.finishTicks).not.toBeNull()
    expect(r.finishTicks! / TICK_HZ).toBeGreaterThan(60)
    expect(r.finishTicks! / TICK_HZ).toBeLessThan(110)
  }, 120_000)
}
