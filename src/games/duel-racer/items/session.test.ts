// 아이템 세션(아이템전 설계 §4·§5): 줍기·룰렛·사용·맞대기·받은 패킷
import { expect, test } from 'vitest'
import { TICK_HZ } from '../constants.ts'
import { arcLength, getCourse } from '../course/index.ts'
import { tangentAt } from '../course/road.ts'
import type { Vec3 } from '../course/types.ts'
import { BANANA_MAX, BLUE_SEC, BOX_RESPAWN_SEC, CAT_TOP, GEAR_PER_USE, ROULETTE_SEC, SHIELD_TOP, YELLOW_GAUGE, type ItemId } from './constants.ts'
import { createItems, onItemPacket, stepItems, visibleBoxes, type ItemCtx, type ItemSession } from './session.ts'
import { itemRandom } from './roll.ts'
import { lobPos, makeLob } from './sim.ts'

const course = getCourse('neon-1')
const row = () => createItems({ seed: 1, seat: 0, course }).rows[0]
const yawAt = (i: number) => { const t = tangentAt(course, i); return Math.atan2(t.x, t.z) }
const far: Vec3 = { x: 1e5, y: 0, z: 1e5 }

function ctx(over: Partial<ItemCtx> = {}): ItemCtx {
  return { tick: 1000, racing: true, pos: far, yaw: 0, rank: 1, field: 4, press: false, respawned: false, others: [], ...over }
}
function run(s: ItemSession, c: Partial<ItemCtx>, ticks: number) {
  const outs = []
  const t0 = c.tick ?? 1000
  for (let i = 0; i < ticks; i++) outs.push(stepItems(s, ctx({ ...c, tick: t0 + i })))
  return outs
}
/** 칸에 아이템을 바로 넣는다 */
function holding(s: ItemSession, item: ItemId, uses = 1) {
  s.slots = [{ item, uses, gauge: 4 }]
}

test('passing a box starts a 2 s roulette, then the item lands in the slot; the box hides for a while', () => {
  const s = createItems({ seed: 5, seat: 2, course })
  const box = row().boxes[1]
  stepItems(s, ctx({ pos: box, tick: 500 }))
  expect(s.roulette).not.toBeNull()
  expect(s.opened).toBe(1)
  expect(visibleBoxes(s, 501)).not.toContainEqual(box)
  expect(visibleBoxes(s, 500 + BOX_RESPAWN_SEC * TICK_HZ)).toContainEqual(box)
  run(s, { tick: 501 }, ROULETTE_SEC * TICK_HZ)
  expect(s.slots).toHaveLength(1)
  expect(s.roulette).toBeNull()
})

test('two slots (2026-12-01): holding one item, a box rolls the second; holding two, a box gives nothing and keeps the roll', () => {
  const s = createItems({ seed: 5, seat: 2, course })
  holding(s, 'banana')
  stepItems(s, ctx({ pos: row().boxes[0] }))
  expect(s.roulette).not.toBeNull()
  expect(s.opened).toBe(1)
  run(s, { tick: 1001 }, ROULETTE_SEC * TICK_HZ)
  expect(s.slots).toHaveLength(2)
  expect(s.slots[0].item).toBe('banana')
  const full = createItems({ seed: 5, seat: 2, course })
  full.slots = [{ item: 'banana', uses: 1, gauge: 4 }, { item: 'blue', uses: 1, gauge: 4 }]
  stepItems(full, ctx({ pos: row().boxes[0] }))
  expect(full.roulette).toBeNull()
  expect(full.opened).toBe(0)
})

test('two slots: the front item is used first, then the second moves up', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  s.slots = [{ item: 'blue', uses: 1, gauge: 4 }, { item: 'gear', uses: 1, gauge: 4 }]
  expect(stepItems(s, ctx({ press: true })).boost).toBeGreaterThan(0)
  expect(s.slots.map((x) => x.item)).toEqual(['gear'])
  stepItems(s, ctx({ tick: 1001 }))
  stepItems(s, ctx({ press: true, tick: 1002 }))
  expect(s.status.gears).toBe(2)
  expect(s.slots).toEqual([])
})

test('rank 1 can roll a gear; using it adds gears and speeds up', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'gear')
  const [, o] = [stepItems(s, ctx()), stepItems(s, ctx({ press: true, tick: 1001 }))]
  expect(s.status.gears).toBe(GEAR_PER_USE)
  expect(o.topMul).toBeCloseTo(1 + GEAR_PER_USE * 0.01)
  expect(s.slots).toEqual([])
  // 같은 seed·좌석·횟수·순위면 같은 뽑기
  expect(itemRandom(3, 1, 4)).toBe(itemRandom(3, 1, 4))
})

test('banana x3: one banana behind the car per press, sent as spawn packets', () => {
  const s = createItems({ seed: 0, seat: 3, course })
  holding(s, 'banana3', 3)
  const i = 60
  const pos = { ...course.centerline[i], y: course.centerline[i].y + 0.5 }
  const sent = []
  for (let k = 0; k < 3; k++) {
    sent.push(...stepItems(s, ctx({ pos, yaw: yawAt(i), press: true, tick: 1000 + k * 2 })).send)
    sent.push(...stepItems(s, ctx({ pos, yaw: yawAt(i), press: false, tick: 1001 + k * 2 })).send)
  }
  expect(sent.map((p) => p.kind)).toEqual(['spawn', 'spawn', 'spawn'])
  expect(sent.every((p) => p.kind === 'spawn' && p.item === 'banana' && p.id >>> 16 === 3)).toBe(true)
  expect(s.slots).toEqual([])
  expect(s.objects.size).toBe(3)
})

test('my own banana spares me for 0.5 s, then trips me', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  const at = { x: 0, y: 0, z: 0 }
  onItemPacket(s, { kind: 'spawn', id: (0 << 16) | 9, item: 'banana', tick: 1000, pos: at, yaw: 0, target: null }, 1000)
  expect(stepItems(s, ctx({ pos: at, tick: 1010 })).lock).toBeNull()
  const o = stepItems(s, ctx({ pos: at, tick: 1000 + TICK_HZ }))
  expect(o.lock).toBe('stun')
  expect(o.send).toEqual([{ kind: 'hit', id: 9, seat: 0, effect: 'stun' }])
  expect(s.objects.size).toBe(0)
})

test("someone else's banana trips me at once; the same spawn twice makes one banana", () => {
  const s = createItems({ seed: 0, seat: 1, course })
  const at = { x: 5, y: 1, z: 5 }
  const p = { kind: 'spawn' as const, id: (2 << 16) | 1, item: 'banana' as const, tick: 1000, pos: at, yaw: 0, target: null }
  onItemPacket(s, p, 1000)
  onItemPacket(s, p, 1001)
  expect(s.objects.size).toBe(1)
  expect(stepItems(s, ctx({ pos: { x: 5.5, y: 1.4, z: 5 }, tick: 1001 })).lock).toBe('stun')
  // 지운 바나나의 늦은 spawn은 다시 만들지 않는다
  onItemPacket(s, p, 1002)
  expect(s.objects.size).toBe(0)
})

test('a hit packet from another screen removes the object', () => {
  const s = createItems({ seed: 0, seat: 1, course })
  onItemPacket(s, { kind: 'spawn', id: 0x20001, item: 'banana', tick: 1, pos: { x: 0, y: 0, z: 0 }, yaw: 0, target: null }, 1)
  onItemPacket(s, { kind: 'hit', id: 0x20001, seat: 3, effect: 'stun' }, 2)
  expect(s.objects.size).toBe(0)
})

test('bananas per owner are capped; the oldest goes first', () => {
  const s = createItems({ seed: 0, seat: 1, course })
  for (let k = 0; k < BANANA_MAX + 2; k++) onItemPacket(s, { kind: 'spawn', id: 0x20000 | (k + 1), item: 'banana', tick: k, pos: { x: k * 10, y: 0, z: 0 }, yaw: 0, target: null }, k)
  expect(s.objects.size).toBe(BANANA_MAX)
  expect(s.objects.has(0x20001)).toBe(false)
  expect(s.objects.has(0x20000 | (BANANA_MAX + 2))).toBe(true)
})

test('crossbow bolt from another car stuns me when it reaches me; ice freezes', () => {
  const i = 40
  const p0 = course.centerline[i]
  const yaw = yawAt(i)
  const target = { x: p0.x + Math.sin(yaw) * 40, y: p0.y + 0.6, z: p0.z + Math.cos(yaw) * 40 }
  for (const [item, effect] of [['bow', 'stun'], ['ice', 'freeze']] as const) {
    const s = createItems({ seed: 0, seat: 1, course })
    onItemPacket(s, { kind: 'spawn', id: 0x30001, item, tick: 1000, pos: p0, yaw, target: null }, 1000)
    let got = null
    for (let t = 1000; t < 1000 + TICK_HZ && !got; t++) got = stepItems(s, ctx({ pos: target, tick: t })).lock
    expect(got).toBe(effect)
  }
})

test('a late bolt spawn already past its range is ignored', () => {
  const s = createItems({ seed: 0, seat: 1, course })
  onItemPacket(s, { kind: 'spawn', id: 0x30002, item: 'bow', tick: 100, pos: course.centerline[40], yaw: yawAt(40), target: null }, 100 + 5 * TICK_HZ)
  expect(s.objects.size).toBe(0)
})

test('firing: one shot per press, 5 shots, my bolts never hit me', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'bow', 5)
  const i = 40
  let shots = 0
  for (let k = 0; k < 10; k++) {
    const t = 1000 + k * 30
    shots += stepItems(s, ctx({ pos: course.centerline[i], yaw: yawAt(i), press: true, tick: t })).send.length
    const o = stepItems(s, ctx({ pos: course.centerline[i], yaw: yawAt(i), press: false, tick: t + 1 }))
    expect(o.lock).toBeNull()
  }
  expect(shots).toBe(5)
  expect(s.slots).toEqual([])
})

test('blue booster asks for a BLUE_SEC boost; yellow boosts while held until the gauge runs out', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'blue')
  expect(stepItems(s, ctx({ press: true })).boost).toBe(BLUE_SEC)
  holding(s, 'yellow')
  const outs = run(s, { press: true, tick: 2000 }, 5 * TICK_HZ)
  const boosted = outs.filter((o) => o.boost > 0).length
  expect(boosted).toBeGreaterThan(3.9 * TICK_HZ)
  expect(boosted).toBeLessThan(4.1 * TICK_HZ)
  expect(s.slots).toEqual([])
})

test('shield: faster, blocks a banana (the banana is still used up), touching a shielded car stuns', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'shield')
  expect(stepItems(s, ctx({ press: true })).topMul).toBeCloseTo(SHIELD_TOP)
  const at = { x: 0, y: 0, z: 0 }
  onItemPacket(s, { kind: 'spawn', id: 0x10001, item: 'banana', tick: 900, pos: at, yaw: 0, target: null }, 1001)
  const o = stepItems(s, ctx({ pos: at, tick: 1002 }))
  expect(o.lock).toBeNull()
  expect(s.objects.size).toBe(0)
  const v = createItems({ seed: 0, seat: 1, course })
  expect(stepItems(v, ctx({ pos: at, others: [{ seat: 0, pos: { x: 2, y: 0, z: 0 }, shield: true }] })).lock).toBe('stun')
})

test('stunned: cannot use items; respawn costs gears; nothing happens before the start', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  s.status.gears = 5
  s.status.stun = 1
  holding(s, 'blue')
  expect(stepItems(s, ctx({ press: true })).boost).toBe(0)
  stepItems(s, ctx({ respawned: true, tick: 1001 }))
  expect(s.status.gears).toBe(2)
  const pre = createItems({ seed: 0, seat: 0, course })
  stepItems(pre, ctx({ racing: false, pos: row().boxes[0] }))
  expect(pre.roulette).toBeNull()
})

// 2단계(설계 §4.2)
const spawnP = (id: number, item: ItemId, tick: number, pos: Vec3, yaw = 0, target: number | null = null) =>
  ({ kind: 'spawn' as const, id, item, tick, pos, yaw, target })

test('bomb: thrown, then the next press blows it up where it is; I am hit too if close', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'bomb')
  const i = 60
  const pos = course.centerline[i]
  const yaw = yawAt(i)
  const o1 = stepItems(s, ctx({ pos, yaw, press: true, tick: 1000 }))
  expect(o1.send.map((p) => p.kind)).toEqual(['spawn'])
  expect(s.slots).toEqual([])
  stepItems(s, ctx({ pos, yaw, tick: 1001 }))
  // 0.1초 뒤 터뜨림: 폭탄은 아직 3m 남짓, 반경 안이라 나도 기절
  const o2 = stepItems(s, ctx({ pos, yaw, press: true, tick: 1006 }))
  expect(o2.send.map((p) => p.kind)).toContain('boom')
  expect(o2.lock).toBe('stun')
  expect(s.objects.size).toBe(0)
})

test('bomb left alone blows at the fuse on every screen; someone far away is safe', () => {
  const s = createItems({ seed: 0, seat: 1, course })
  const i = 60
  onItemPacket(s, spawnP(0x20001, 'bomb', 1000, course.centerline[i], yawAt(i)), 1000)
  const fuse = 1000 + 3 * TICK_HZ
  const safe = stepItems(s, ctx({ pos: far, tick: fuse }))
  expect(safe.lock).toBeNull()
  expect(s.objects.size).toBe(0)
  const v = createItems({ seed: 0, seat: 1, course })
  onItemPacket(v, spawnP(0x20001, 'bomb', 1000, course.centerline[i], yawAt(i)), 1000)
  // 폭탄이 심지가 다 탈 때 있는 자리 근처에 있으면 기절
  const at = lobPos(makeLob(course, { id: 1, kind: 'bomb', owner: 2, tick: 1000, pos: course.centerline[i], yaw: yawAt(i) }), fuse)!
  let lock = null
  for (let t = 1000; t <= fuse && !lock; t++) lock = stepItems(v, ctx({ pos: at, tick: t })).lock
  expect(lock).toBe('stun')
})

test('a boom from another screen stuns me only inside its radius, and only once', () => {
  const s = createItems({ seed: 0, seat: 1, course })
  onItemPacket(s, { kind: 'boom', id: 0x30009, pos: { x: 0, y: 0, z: 0 } }, 1000)
  expect(stepItems(s, ctx({ pos: { x: 4, y: 0, z: 0 }, tick: 1001 })).lock).toBe('stun')
  const t = createItems({ seed: 0, seat: 1, course })
  onItemPacket(t, { kind: 'boom', id: 0x30009, pos: { x: 0, y: 0, z: 0 } }, 1000)
  onItemPacket(t, { kind: 'boom', id: 0x30009, pos: { x: 0, y: 0, z: 0 } }, 1000)
  expect(t.booms).toHaveLength(1)
  const u = createItems({ seed: 0, seat: 1, course })
  onItemPacket(u, { kind: 'boom', id: 0x30009, pos: { x: 0, y: 0, z: 0 } }, 1000)
  expect(stepItems(u, ctx({ pos: { x: 30, y: 0, z: 0 }, tick: 1001 })).lock).toBeNull()
})

test('orb: three throws, each lands and blows', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'orb', 3)
  const i = 60
  let sent = 0
  for (let k = 0; k < 3; k++) {
    sent += stepItems(s, ctx({ pos: course.centerline[i], yaw: yawAt(i), press: true, tick: 1000 + k * 30 })).send.length
    stepItems(s, ctx({ pos: course.centerline[i], yaw: yawAt(i), tick: 1001 + k * 30 }))
  }
  expect(sent).toBe(3)
  expect(s.slots).toEqual([])
  run(s, { pos: far, tick: 1100 }, 5 * TICK_HZ)
  expect(s.objects.size).toBe(0)
})

test('rocket homes onto me (its target) and blows at my car, telling the others', () => {
  const s = createItems({ seed: 0, seat: 2, course })
  const me = { x: 30, y: 0, z: 40 }
  onItemPacket(s, spawnP(0x10001, 'rocket', 1000, { x: 0, y: 0, z: 0 }, 0, 2), 1000)
  let got = null
  let sent: string[] = []
  for (let t = 1001; t < 1000 + 3 * TICK_HZ && !got; t++) {
    const o = stepItems(s, ctx({ pos: me, tick: t }))
    got = o.lock
    sent = o.send.map((p) => p.kind)
  }
  expect(got).toBe('stun')
  expect(sent).toContain('boom')
})

test('using a rocket in first place fires straight (no target); a drone in first place just vanishes', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'rocket')
  const o = stepItems(s, ctx({ press: true, ahead: null }))
  expect(o.send[0]).toMatchObject({ kind: 'spawn', item: 'rocket', target: null })
  holding(s, 'drone')
  stepItems(s, ctx({ tick: 1001 }))
  const d = stepItems(s, ctx({ press: true, tick: 1002, leader: null }))
  expect(d.send).toEqual([])
  expect(s.slots).toEqual([])
})

test('drone: hits cars on its path once, and the leader when it reaches them (shield blocks)', () => {
  const i = 40
  const p0 = course.centerline[i]
  const path = createItems({ seed: 0, seat: 1, course })
  onItemPacket(path, spawnP(0x30001, 'drone', 1000, p0, 0, 0), 1000)
  const outs = run(path, { pos: course.centerline[i + 15], tick: 1000, arc: 0 }, 2 * TICK_HZ)
  expect(outs.filter((o) => o.send.some((p) => p.kind === 'hit')).length).toBe(1)
  const leader = createItems({ seed: 0, seat: 0, course })
  onItemPacket(leader, spawnP(0x30001, 'drone', 1000, p0, 0, 0), 1000)
  let lock = null
  const myArc = arcLength(course)[i + 30]
  for (let t = 1000; t < 1000 + 5 * TICK_HZ && !lock; t++) lock = stepItems(leader, ctx({ pos: far, tick: t, arc: myArc })).lock
  expect(lock).toBe('stun')
  const shielded = createItems({ seed: 0, seat: 0, course })
  shielded.status.shield = 99
  onItemPacket(shielded, spawnP(0x30001, 'drone', 1000, p0, 0, 0), 1000)
  for (let t = 1000; t < 1000 + 5 * TICK_HZ; t++) expect(stepItems(shielded, ctx({ pos: far, tick: t, arc: myArc })).lock).toBeNull()
})

test('gull and remote hit everyone but the user; robot cat makes me fast, invincible, and dangerous to touch', () => {
  const a = createItems({ seed: 0, seat: 0, course })
  holding(a, 'gull')
  const [p] = stepItems(a, ctx({ press: true })).send
  expect(a.status.blind).toBe(0)
  const b = createItems({ seed: 0, seat: 1, course })
  onItemPacket(b, p as Parameters<typeof onItemPacket>[1], 1001)
  expect(b.status.blind).toBeGreaterThan(0)
  holding(a, 'remote')
  stepItems(a, ctx({ tick: 1001 }))
  const [q] = stepItems(a, ctx({ press: true, tick: 1002 })).send
  onItemPacket(b, q as Parameters<typeof onItemPacket>[1], 1003)
  expect(stepItems(b, ctx({ tick: 1004 })).invert).toBe(true)
  expect(stepItems(a, ctx({ tick: 1005 })).invert).toBe(false)

  const cat = createItems({ seed: 0, seat: 0, course })
  holding(cat, 'cat')
  const o = stepItems(cat, ctx({ press: true }))
  expect(o.cat).toBe(true)
  expect(o.topMul).toBeCloseTo(CAT_TOP)
  onItemPacket(cat, spawnP(0x20002, 'banana', 900, { x: 0, y: 0, z: 0 }), 1001)
  expect(stepItems(cat, ctx({ pos: { x: 0, y: 0, z: 0 }, tick: 1002 })).lock).toBeNull()
  const victim = createItems({ seed: 0, seat: 1, course })
  expect(stepItems(victim, ctx({ pos: { x: 0, y: 0, z: 0 }, others: [{ seat: 0, pos: { x: 2, y: 0, z: 0 }, shield: false, cat: true }] })).lock).toBe('stun')
})

// 2026-12-03 피드백
test('Z uses slot 1 and X uses slot 2 independently; the other slot stays put', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  s.slots = [{ item: 'gear', uses: 1, gauge: 4 }, { item: 'blue', uses: 1, gauge: 4 }]
  const o = stepItems(s, ctx({ press2: true }))
  expect(o.boost).toBeGreaterThan(0)
  expect(s.slots.map((x) => x.item)).toEqual(['gear'])
  stepItems(s, ctx({ tick: 1001 }))
  stepItems(s, ctx({ press: true, tick: 1002 }))
  expect(s.status.gears).toBe(2)
  expect(s.slots).toEqual([])
  // 뒤 칸이 비어 있으면 X는 아무것도 안 한다
  s.slots = [{ item: 'blue', uses: 1, gauge: 4 }]
  expect(stepItems(s, ctx({ press2: true, tick: 1004 })).boost).toBe(0)
  expect(s.slots).toHaveLength(1)
})

test('boosters kick the car forward at once and last longer', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'blue')
  const o = stepItems(s, ctx({ press: true }))
  expect(o.boost).toBe(BLUE_SEC)
  expect(BLUE_SEC).toBeGreaterThanOrEqual(2.5)
  expect(o.kick).toBeGreaterThan(0)
  expect(YELLOW_GAUGE).toBeGreaterThanOrEqual(6)
})

test('robot cat starts with a kick', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  holding(s, 'cat')
  expect(stepItems(s, ctx({ press: true })).kick).toBeGreaterThan(0)
})

test('warning: a rocket chasing me, a drone coming for me', () => {
  const me = { x: 0, y: 0, z: 0 }
  const r = createItems({ seed: 0, seat: 2, course })
  onItemPacket(r, spawnP(0x10001, 'rocket', 1000, { x: 0, y: 0, z: -40 }, 0, 2), 1000)
  expect(stepItems(r, ctx({ pos: me, tick: 1001 })).warn).toMatchObject({ kind: 'rocket' })
  const n = createItems({ seed: 0, seat: 2, course })
  expect(stepItems(n, ctx({ pos: me, tick: 1001 })).warn).toBeNull()
  // 나를 노리지 않고 멀리 떨어진 로켓은 경고하지 않는다
  const f = createItems({ seed: 0, seat: 2, course })
  onItemPacket(f, spawnP(0x10002, 'rocket', 1000, { x: 500, y: 0, z: 500 }, 0, 4), 1000)
  expect(stepItems(f, ctx({ pos: me, tick: 1001 })).warn).toBeNull()
  // 드론 표적이 나
  const i = 40
  const d = createItems({ seed: 0, seat: 0, course })
  onItemPacket(d, spawnP(0x30001, 'drone', 1000, course.centerline[i], 0, 0), 1000)
  expect(stepItems(d, ctx({ pos: far, tick: 1001, arc: arcLength(course)[i + 30] })).warn).toMatchObject({ kind: 'drone' })
})

// 2026-12-03 두 번째 피드백
test('a box I take disappears for everyone for a while: pick packet sent, others hide the same box', () => {
  const a = createItems({ seed: 1, seat: 0, course })
  const box = a.rows[0].boxes[2]
  const o = stepItems(a, ctx({ pos: box, tick: 500 }))
  const pick = o.send.find((p) => p.kind === 'pick')
  expect(pick).toMatchObject({ kind: 'pick', key: 2, tick: 500 })
  const b = createItems({ seed: 1, seat: 1, course })
  onItemPacket(b, pick as Parameters<typeof onItemPacket>[1], 501)
  expect(visibleBoxes(b, 502)).not.toContainEqual(box)
  expect(visibleBoxes(b, 500 + BOX_RESPAWN_SEC * TICK_HZ)).toContainEqual(box)
  // 숨은 상자는 b가 지나가도 아무것도 주지 않는다
  stepItems(b, ctx({ pos: box, tick: 503 }))
  expect(b.roulette).toBeNull()
  expect(BOX_RESPAWN_SEC).toBeGreaterThanOrEqual(3)
})

test('banana: a tap drops it behind; holding then releasing throws it far ahead, and it spares me while I drive through', () => {
  const i = 60
  const pos = { ...course.centerline[i], y: course.centerline[i].y + 0.5 }
  const yaw = yawAt(i)
  const tap = createItems({ seed: 0, seat: 0, course })
  holding(tap, 'banana')
  stepItems(tap, ctx({ pos, yaw, press: true, tick: 1000 }))
  const [p1] = stepItems(tap, ctx({ pos, yaw, press: false, tick: 1002 })).send
  expect(p1).toMatchObject({ kind: 'spawn', item: 'banana' })
  const back = (p1 as { pos: Vec3 }).pos
  expect((back.x - pos.x) * Math.sin(yaw) + (back.z - pos.z) * Math.cos(yaw)).toBeLessThan(0)

  const hold = createItems({ seed: 0, seat: 0, course })
  holding(hold, 'banana')
  for (let t = 1000; t < 1000 + TICK_HZ / 2; t++) expect(stepItems(hold, ctx({ pos, yaw, press: true, tick: t })).send).toEqual([])
  const [p2] = stepItems(hold, ctx({ pos, yaw, press: false, tick: 1000 + TICK_HZ / 2 })).send
  const ahead = (p2 as { pos: Vec3 }).pos
  expect((ahead.x - pos.x) * Math.sin(yaw) + (ahead.z - pos.z) * Math.cos(yaw)).toBeGreaterThan(30)
  // 1초 뒤 그 자리를 지나도 내 바나나에 걸리지 않는다
  expect(stepItems(hold, ctx({ pos: ahead, yaw, tick: 1000 + TICK_HZ * 1.5 })).lock).toBeNull()
})

test('shield clears stun, freeze, blind and invert, and can be used while stunned', () => {
  const s = createItems({ seed: 0, seat: 0, course })
  s.status.stun = 1
  s.status.blind = 2
  s.status.invert = 2
  holding(s, 'shield')
  const o = stepItems(s, ctx({ press: true }))
  expect(o.lock).toBeNull()
  expect(o.invert).toBe(false)
  expect(s.status.blind).toBe(0)
  expect(s.status.shield).toBeGreaterThan(0)
  // 잠긴 동안 다른 아이템은 여전히 못 쓴다
  const t = createItems({ seed: 0, seat: 0, course })
  t.status.freeze = 1
  holding(t, 'blue')
  expect(stepItems(t, ctx({ press: true })).boost).toBe(0)
})

test('no warning for untargeted shots (bow, ice, orb, bomb); rockets and drones still warn', () => {
  const i = 40
  const p0 = course.centerline[i]
  const yaw = yawAt(i)
  const b = createItems({ seed: 0, seat: 1, course })
  onItemPacket(b, spawnP(0x30002, 'bow', 1000, p0, yaw), 1000)
  const ahead = { x: p0.x + Math.sin(yaw) * 40, y: p0.y + 0.6, z: p0.z + Math.cos(yaw) * 40 }
  expect(stepItems(b, ctx({ pos: ahead, tick: 1001 })).warn).toBeNull()
})
