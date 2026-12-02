// 레이스 세션 (레이싱 설계 §5.4, §6.3): 고정 60Hz 틱, 카운트다운, 진행도·체크포인트, 복귀, 도착.
// 기록은 출발 뒤 물리 틱 수다. advance는 받은 시간을 모두 틱으로 돌린다. 연습 화면(RacerGame)은 프레임당 250ms까지만
// 넘겨서 탭을 숨기면 레이스가 멈춘다. 2단계 대국 화면은 서버 시각 기준 경과로 따라잡아야 한다(설계 §6.3, 2단계 차단 사항).
import { CAR_HALF, FALL_Y, STUCK_SECONDS, TICK_HZ, type CarSpec } from './constants.ts'
import { arcLength, getCourse, progressAt } from './course/index.ts'
import { tangentAt } from './course/road.ts'
import type { Course, Vec3 } from './course/types.ts'
import { STUN_STOP_SEC } from './items/constants.ts'
import { NITRO_START, stepNitro, type Nitro } from './nitro.ts'
import { carState, createCar, resetCar, stepCar, type Car, type CarState } from './physics/car.ts'
import { NO_CONTROLS, type Controls } from './physics/controls.ts'
import type { Rapier } from './physics/rapier.ts'
import { createWorld, type PhysWorld } from './physics/world.ts'

/** 3·2·1 (틱) */
export const COUNTDOWN_TICKS = 5 * TICK_HZ
const DT = 1 / TICK_HZ
const STUCK_TICKS = STUCK_SECONDS * TICK_HZ
/**
 * 코스를 벗어난 채 이만큼 지나면 진행한 자리로 돌아온다(s, 마리오카트식 2026-11-29). 벗어남:
 * 도로 가장자리에서 OFF_MARGIN m 넘게 나감, 도로 높이보다 떨어짐, 진행 순서를 건너뛴 다른 구간 도로(지름길 아님)
 */
export const OFF_COURSE_SECONDS = 0.5
/** 복귀하면 이만큼 그 자리에 묶인다(마리오카트처럼, 2026-11-30: R 복귀가 너무 유리했다). 자동 복귀도 같다 (s) */
export const RESPAWN_HOLD_SECONDS = 2
const HOLD_TICKS = Math.round(RESPAWN_HOLD_SECONDS * TICK_HZ)
const OFF_TICKS = Math.round(OFF_COURSE_SECONDS * TICK_HZ)
/** 기절 감속: 틱마다 곱해 STUN_STOP_SEC 뒤 2%가 남는다 */
const STUN_DAMP = Math.exp(Math.log(0.02) / (STUN_STOP_SEC * TICK_HZ))
/** 장애물에 부딪히면 수평 속도를 이만큼만 남기고(2026-12-03), 옆으로 BUMP_PUSH m/s 비켜 준다. BUMP_HOLD_SEC 동안 다시 세지 않는다 */
export const BUMP_KEEP = 0.65
const BUMP_PUSH = 3
const BUMP_HOLD_SEC = 0.6

/** 차 자리가 장애물 상자(+ 차 크기 여유) 안인지: 상자 yaw 기준 수평으로 잰다 */
export function insideBarrier(b: { center: Vec3; half: Vec3; rot: { yaw: number } }, p: Vec3, margin: number): boolean {
  const dx = p.x - b.center.x
  const dz = p.z - b.center.z
  const c = Math.cos(b.rot.yaw)
  const sn = Math.sin(b.rot.yaw)
  const lx = dx * c - dz * sn
  const lz = dx * sn + dz * c
  return Math.abs(lx) <= b.half.x + margin && Math.abs(lz) <= b.half.z + margin && Math.abs(p.y - b.center.y) <= b.half.y + 1.5
}

function bumpBarriers(race: Race): void {
  if (race.bumpHold > 0) { race.bumpHold--; return }
  const body = race.car.body
  const t = body.translation()
  for (const b of race.course.boxes) {
    if (b.kind !== 'barrier' || !insideBarrier(b, t, CAR_HALF.z * 0.6)) continue
    const v = body.linvel()
    // 상자 중심에서 먼 쪽으로 비켜 준다
    const ax = t.x - b.center.x
    const az = t.z - b.center.z
    const al = Math.hypot(ax, az) || 1
    body.setLinvel({ x: v.x * BUMP_KEEP + (ax / al) * BUMP_PUSH, y: v.y, z: v.z * BUMP_KEEP + (az / al) * BUMP_PUSH }, true)
    race.bumpHold = Math.round(BUMP_HOLD_SEC * TICK_HZ)
    return
  }
}
/** 가장자리 밖 이만큼(m)까지는 잔디로 느려질 뿐 돌아가지 않는다 */
const OFF_MARGIN = 8
/** 도로 높이보다 이만큼(m) 아래로 떨어지면(벽 없는 고가에서 떨어짐) 벗어남 */
const OFF_DROP = 1.5
/** 복귀는 진행한 자리에서 이만큼 점 뒤(약 8m) */
const RESPAWN_BACK = 2

export type Pose = { pos: { x: number; y: number; z: number }; quat: { x: number; y: number; z: number; w: number } }

export type RaceSnapshot = {
  /** 출발 뒤 틱. 카운트다운 중 음수, 도착 뒤 finishTicks에서 멈춘다 */
  tick: number
  countdown: number | null
  car: CarState
  /** 직전 틱의 자세(그리기 보간용). 복귀 직후에는 새 자세와 같다 */
  prev: Pose
  nitro: Nitro
  /** 0..1 */
  progress: number
  finishTicks: number | null
  /** 코스를 벗어나 곧 돌아갈 참이다 */
  offCourse: boolean
  /** 복귀해 묶여 있는 남은 시간(s). 묶여 있지 않으면 null */
  respawn: number | null
}

export type Race = {
  pw: PhysWorld
  course: Course
  car: Car
  /** 만든 뒤 흐른 틱(카운트다운 포함) */
  elapsed: number
  /** 틱 단위 누적기 */
  acc: number
  nitro: Nitro
  progressIndex: number
  lastCheckpoint: number
  stuck: number
  resetRequested: boolean
  finishTicks: number | null
  /** 직전 틱 자세 */
  prevPose: Pose
  /** 코스를 벗어난 틱 수 */
  offTicks: number
  /** 복귀해 묶여 있는 남은 틱 */
  hold: number
  /** 아이템전: 니트로가 없다(게이지·충전·분사 모두, 아이템전 설계 §2) */
  noNitro: boolean
  /** 아이템전 잠금: 조작 무시. 기절은 STUN_STOP_SEC 안에 멈춘다(아이템전 설계 §4.1) */
  lock: 'stun' | 'freeze' | null
  /** 장애물에 부딪힌 뒤 다시 부딪힘으로 치지 않는 남은 틱 */
  bumpHold: number
}

function poseAt(c: Course, i: number) {
  const p = c.centerline[i]
  const t = tangentAt(c, i)
  return { pos: { x: p.x, y: p.y + 1.2, z: p.z }, yaw: Math.atan2(t.x, t.z) }
}

export function createRace(R: Rapier, course: string | Course, spec?: CarSpec): Race {
  const c = typeof course === 'string' ? getCourse(course) : course
  const pw = createWorld(R, c)
  const car = createCar(pw, c.start, 0, spec)
  const s0 = carState(car)
  return {
    prevPose: { pos: s0.pos, quat: s0.quat },
    pw, course: c, car, elapsed: 0, acc: 0, nitro: NITRO_START,
    progressIndex: 0, lastCheckpoint: 0, stuck: 0, resetRequested: false, finishTicks: null, offTicks: 0, hold: 0, noNitro: false, lock: null, bumpHold: 0,
  }
}

export function requestReset(race: Race): void {
  race.resetRequested = true
}

/** 진행한 자리 조금 뒤 도로 위로, 멈춘 채 돌아온다 */
function respawn(race: Race): void {
  const i = Math.max(0, race.progressIndex - RESPAWN_BACK)
  resetCar(race.car, poseAt(race.course, i))
  race.progressIndex = i
  race.stuck = 0
  race.offTicks = 0
  const s = carState(race.car)
  race.prevPose = { pos: s.pos, quat: s.quat }
  // 출발 뒤에만 묶는다(카운트다운 중 떨어진 차는 바로 다시 선다)
  if (race.elapsed >= COUNTDOWN_TICKS && race.finishTicks === null) race.hold = HOLD_TICKS
}

function finite(s: CarState): boolean {
  return [s.pos.x, s.pos.y, s.pos.z, s.vel.x, s.vel.y, s.vel.z, s.quat.w].every(Number.isFinite)
}

function step(race: Race, input: Controls): void {
  const started = race.elapsed >= COUNTDOWN_TICKS
  const done = race.finishTicks !== null
  if (race.resetRequested && started && !done) {
    race.resetRequested = false
    // 묶여 있는 동안 또 누르면 무시한다
    if (race.hold === 0) respawn(race)
  }
  // 복귀 뒤 묶임: 그 자리에 세워 두고 입력을 받지 않는다
  if (race.hold > 0) {
    race.hold--
    const p = carState(race.car)
    resetCar(race.car, { pos: p.pos, yaw: Math.atan2(2 * (p.quat.x * p.quat.z + p.quat.w * p.quat.y), 1 - 2 * (p.quat.x * p.quat.x + p.quat.y * p.quat.y)) })
  }
  const held = race.hold > 0
  // 카운트다운 중·복귀 묶임에는 묶어 두고, 도착 뒤에는 서서히 멈춘다
  const c: Controls = !started || held || (race.lock && !done) ? NO_CONTROLS : done ? { ...NO_CONTROLS, brake: 0.5 } : input
  const before = carState(race.car)
  race.prevPose = { pos: before.pos, quat: before.quat }
  // 니트로는 출발 뒤부터만 쓰고 차오른다(자동 충전 대기는 출발 순간부터 센다)
  if (started && !done && !race.noNitro) race.nitro = stepNitro(race.nitro, c.nitro, DT)
  else if (race.nitro.burning) race.nitro = { ...race.nitro, burning: false }
  stepCar(race.car, c, race.nitro.burning, DT)
  if (race.lock === 'stun' && started && !done) {
    // 기절: 수평 속도를 STUN_STOP_SEC 안에 거의 0으로
    const v = race.car.body.linvel()
    race.car.body.setLinvel({ x: v.x * STUN_DAMP, y: v.y, z: v.z * STUN_DAMP }, true)
  }
  race.pw.world.step()
  race.elapsed++
  if (started) bumpBarriers(race)

  let s = carState(race.car)
  if (!finite(s) || s.pos.y < FALL_Y) {
    respawn(race)
    s = carState(race.car)
  }
  if (!started || done) return

  const cr = race.course
  const p = progressAt(cr, s.pos, race.progressIndex)
  // 전체 검색 결과(코스의 먼 곳)는 선언된 지름길(course.skips) 안에서, 그 도로 위에 접지했을 때만 받는다.
  // 풀밭을 가로질러 다른 구간에 들어가거나 떨어지며 옆을 지나도 진행도가 앞으로 뛰지 않는다(2026-11-29).
  const inSkip = (cr.skips ?? []).some(([a, b]) => race.progressIndex >= a && race.progressIndex <= b && p.index >= a && p.index <= b)
  const trusted = !p.global || (inSkip && s.grounded && p.dist <= cr.width[p.index])
  // 코스 벗어남: 믿지 못할 먼 구간, 가장자리 밖 OFF_MARGIN 넘게, 도로 높이 아래로 떨어짐. 지름길 발판 위는 괜찮다
  const road = cr.centerline[p.index]
  const off = !onPad(cr, s.pos) && (
    !trusted ||
    p.dist > cr.width[p.index] / 2 + OFF_MARGIN ||
    (!s.grounded && p.dist > cr.width[p.index] / 2 && s.pos.y < road.y - OFF_DROP)
  )
  race.offTicks = off ? race.offTicks + 1 : 0
  if (race.offTicks >= OFF_TICKS) {
    respawn(race)
    return
  }
  if (trusted) {
    race.progressIndex = p.index
    for (const cp of race.course.checkpoints) if (cp <= p.index && cp > race.lastCheckpoint) race.lastCheckpoint = cp
    if (p.index >= race.course.finish) {
      race.finishTicks = race.elapsed - COUNTDOWN_TICKS
      return
    }
  }
  // 뒤집힌 채 멈춤
  const still = Math.hypot(s.vel.x, s.vel.y, s.vel.z) < 2
  race.stuck = s.up.y < 0.5 && still ? race.stuck + 1 : 0
  if (race.stuck >= STUCK_TICKS) respawn(race)
}

/** ms만큼 시간을 흘린다. 1/60초마다 한 틱. */
export function advance(race: Race, ms: number, controls: Controls): void {
  race.acc += (ms * TICK_HZ) / 1000
  while (race.acc >= 1 - 1e-6) {
    race.acc -= 1
    step(race, controls)
  }
}

export function snapshot(race: Race): RaceSnapshot {
  const rem = COUNTDOWN_TICKS - race.elapsed
  const s = arcLength(race.course)
  const progress = race.finishTicks !== null ? 1 : Math.min(1, s[race.progressIndex] / s[race.course.finish])
  return {
    tick: race.finishTicks ?? race.elapsed - COUNTDOWN_TICKS,
    countdown: rem > 0 ? Math.ceil(rem / TICK_HZ) : null,
    car: carState(race.car),
    prev: race.prevPose,
    nitro: race.nitro,
    progress,
    finishTicks: race.finishTicks,
    offCourse: race.offTicks > 0,
    respawn: race.hold > 0 ? race.hold / TICK_HZ : null,
  }
}

/** 지름길 점프대·착지대(코스 상자) 위인지: 그 위는 도로에서 멀어도 코스다 */
function onPad(c: Course, pos: { x: number; y: number; z: number }): boolean {
  for (const b of c.boxes) {
    if (b.kind !== 'shortcut' && b.kind !== 'platform') continue
    const dx = pos.x - b.center.x
    const dz = pos.z - b.center.z
    const cy = Math.cos(b.rot.yaw)
    const sy = Math.sin(b.rot.yaw)
    const lx = dx * cy - dz * sy
    const lz = dx * sy + dz * cy
    if (Math.abs(lx) <= b.half.x + 2 && Math.abs(lz) <= b.half.z + 2 && pos.y > b.center.y - 3) return true
  }
  return false
}

export function disposeRace(race: Race): void {
  race.pw.world.free()
}
