// 시험용 자동 운전: 중심선 앞쪽 점을 보고 조향하고, 급한 굽이에서는 늦춘다. 코스가 끝까지 달릴 수 있는지 재는 데 쓴다.
// 게임 화면·서버에는 쓰지 않는다(로봇고양이는 2026-12-03부터 레일 items/rail.ts).
import { TICK_HZ, TOP_SPEED } from '../constants.ts'
import type { Controls } from '../physics/controls.ts'
import { NO_CONTROLS } from '../physics/controls.ts'
import { advance, snapshot, type Race } from '../race.ts'
import { sideAt } from './road.ts'

const TICK_MS = 1000 / TICK_HZ
const BEND_PTS = 18

/** 한 틱 조작: 속도에 비례한 앞쪽 점을 향해 조향, 앞 굽이가 급하면 브레이크 */
export function autopilot(race: Race): Controls {
  const c = race.course
  const s = snapshot(race)
  const n = c.centerline.length
  const i = race.progressIndex
  const speed = Math.abs(s.car.speed)
  const look = Math.max(4, Math.round((speed * 0.55) / 4))
  const ti = Math.min(n - 1, i + look)
  let target = c.centerline[ti]
  // 지름길 점프대(골라 타는 길)는 피한다: 가까이 있으면 그 반대쪽 차선을 노린다
  for (const b of c.boxes) {
    if (b.kind !== 'shortcut' || b.rot.pitch === 0) continue
    const d = Math.hypot(b.center.x - s.car.pos.x, b.center.z - s.car.pos.z)
    if (d > 60) continue
    const sd = sideAt(c, ti)
    const p = c.centerline[ti]
    const side = (b.center.x - p.x) * sd.x + (b.center.z - p.z) * sd.z
    const off = -Math.sign(side || 1) * Math.min(4, c.width[ti] / 2 - 2)
    target = { x: target.x + sd.x * off, y: target.y, z: target.z + sd.z * off }
  }
  const q = s.car.quat
  const fx = 2 * (q.x * q.z + q.w * q.y)
  const fz = 1 - 2 * (q.x * q.x + q.y * q.y)
  // 도로 위 장애물: 앞 80m 안에 있으면 막히지 않은 차로 가운데 가장 가운데 쪽을 노린다
  const sd = sideAt(c, ti)
  const p0 = c.centerline[ti]
  const blocked: number[] = []
  for (const b of c.boxes) {
    if (b.kind !== 'barrier') continue
    const bx = b.center.x - s.car.pos.x
    const bz = b.center.z - s.car.pos.z
    const ahead = bx * fx + bz * fz
    if (ahead < -3 || ahead > 80) continue
    blocked.push((b.center.x - p0.x) * sd.x + (b.center.z - p0.z) * sd.z)
  }
  if (blocked.length > 0) {
    const lane = c.width[ti] / 4
    const free = [0.5, -0.5, 1.5, -1.5].map((k) => k * lane).filter((o) => blocked.every((bo) => Math.abs(bo - o) > lane * 0.9))
    if (free.length > 0) target = { x: p0.x + sd.x * free[0], y: p0.y, z: p0.z + sd.z * free[0] }
  }
  const dx = target.x - s.car.pos.x
  const dz = target.z - s.car.pos.z
  // 왼쪽은 +x(앞 +z 기준). 목표가 왼쪽이면 cross < 0 → err < 0 → 왼쪽 조향(steer 음수). steer +1이 오른쪽
  const cross = fx * dz - fz * dx
  const dot = fx * dx + fz * dz
  const err = Math.atan2(cross, dot)
  const steer = Math.max(-1, Math.min(1, err * 2.2))
  // 앞 굽이 정도: 앞으로 BEND_PTS점(약 4m 간격) 동안 방향이 바뀐 양의 합(S자도 더해진다)
  let bend = 0
  let prev: number | null = null
  for (let k = 1; k <= BEND_PTS; k += 2) {
    const a = c.centerline[Math.min(n - 1, i + k)]
    const b = c.centerline[Math.min(n - 1, i + k + 2)]
    if (a === b) break
    const h = Math.atan2(b.x - a.x, b.z - a.z)
    if (prev !== null) {
      let d = Math.abs(h - prev)
      if (d > Math.PI) d = 2 * Math.PI - d
      bend += d
    }
    prev = h
  }
  // 굽이 속도 한계(최고속 50m/s 기준 값을 지금 최고속에 맞춘다)
  const k = TOP_SPEED / 50
  const limit = (bend > 1.6 ? 14 : bend > 1.0 ? 19 : bend > 0.6 ? 26 : bend > 0.3 ? 36 : 99) * k
  const brake = speed > limit ? 1 : 0
  return { ...NO_CONTROLS, throttle: brake ? 0 : 1, brake, steer }
}

/** 출발부터 maxSeconds까지 자동 운전. 도착 틱(카운트다운 뺀)과 복귀 횟수 */
export function drive(race: Race, maxSeconds: number): { finishTicks: number | null; resets: number } {
  let resets = 0
  let lastCp = race.lastCheckpoint
  // 장애물에 코를 박고 멈추면 사람처럼 잠깐 후진하며 반대로 꺾는다
  let slow = 0
  let backing = 0
  for (let t = 0; t < (maxSeconds + 4) * TICK_HZ && race.finishTicks === null; t++) {
    const before = race.stuck
    const started = snapshot(race).countdown === null
    const sp = Math.abs(snapshot(race).car.speed)
    slow = started && sp < 1.5 && backing === 0 ? slow + 1 : 0
    if (slow > TICK_HZ * 1.2) { backing = TICK_HZ; slow = 0 }
    let ctl = race.elapsed < 1 ? NO_CONTROLS : autopilot(race)
    if (backing > 0) { backing--; ctl = { ...ctl, throttle: 0, brake: 1, steer: -ctl.steer || 1 } }
    advance(race, TICK_MS, ctl)
    if (race.stuck < before && before > 0) resets++
    lastCp = race.lastCheckpoint
  }
  void lastCp
  return { finishTicks: race.finishTicks, resets }
}
