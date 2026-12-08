// 맵 도달 검사(시험 전용 도구). 서버·화면은 쓰지 않는다.
// 실제 걷기 물리(TurnSim)로 "서 있는 자리"에서 걷기·달려 점프를 여러 가지 해 보고 내려앉은 자리를 이어 그래프를 만든다.
import type { MapDef } from './maps.ts'
import { grounded, KEY_J, KEY_L, KEY_R, TurnSim, unitBlocked, UNIT_HW } from './physics.ts'

const STEP_X = 10

/** 위가 비어 있어 설 수 있는 자리들(x는 STEP_X 간격) */
export function standPoints(map: MapDef): [number, number][] {
  const out: [number, number][] = []
  for (const r of map.rects) {
    for (let x = r.x + UNIT_HW; x <= r.x + r.w - UNIT_HW; x += STEP_X) {
      const xx = Math.round(x)
      if (!unitBlocked(map, xx, r.y) && grounded(map, xx, r.y) && r.y < map.water) out.push([xx, r.y])
    }
  }
  return out
}

const key = (x: number, y: number) => `${Math.round(x / STEP_X)}:${Math.round(y)}`

/** 한 자리에서 한 턴에 갈 수 있는 자리들 */
function moves(map: MapDef, x: number, y: number): [number, number][] {
  const out: [number, number][] = []
  const plans: number[][] = []
  for (const dir of [KEY_L, KEY_R]) {
    for (const k of [5, 10, 15, 25, 40, 60, 90, 140]) plans.push(Array(k).fill(dir))
    for (let run = 0; run <= 60; run += 6) {
      for (const air of [6, 14, 24, 40, 60]) {
        // 달리다 점프하고(꼭대기까지 24걸음 점프 키를 누른다) air걸음 동안 같은 쪽을 누른 뒤 손을 뗀다
        const jump = Array.from({ length: air }, (_, n) => (n < 24 ? dir | KEY_J : dir))
        plans.push([...Array(run).fill(dir), dir | KEY_J, ...jump])
      }
    }
  }
  plans.push(Array(24).fill(KEY_J))
  for (const plan of plans) {
    const sim = new TurnSim(map, [[{ x, y, hp: 100, f: 1 }], []], 0, 0)
    for (const b of plan) sim.stepWalk(b)
    sim.finishWalk()
    const u = sim.units[0][0]
    if (u.hp <= 0) continue
    out.push([u.x, u.y])
  }
  return out
}

/** 처음 자리들에서 갈 수 있는 자리 집합과, 거기서 처음 자리로 돌아올 수 있는지 */
export function reach(map: MapDef, starts: [number, number][]) {
  const points = standPoints(map)
  const all = new Map(points.map(([x, y]) => [key(x, y), [x, y] as [number, number]]))
  const edges = new Map<string, Set<string>>()
  for (const [k, [x, y]] of all) {
    const set = new Set<string>()
    for (const [nx, ny] of moves(map, x, y)) {
      const nk = key(nx, ny)
      if (all.has(nk)) set.add(nk)
    }
    edges.set(k, set)
  }
  const bfs = (from: string[], next: (k: string) => Iterable<string>) => {
    const seen = new Set(from)
    const q = [...from]
    while (q.length) {
      const k = q.shift() as string
      for (const n of next(k)) if (!seen.has(n)) { seen.add(n); q.push(n) }
    }
    return seen
  }
  const startKeys = starts.map(([x, y]) => key(x, y))
  const fwd = bfs(startKeys, (k) => edges.get(k) ?? [])
  const rev = new Map<string, string[]>()
  for (const [k, set] of edges) for (const n of set) rev.set(n, [...(rev.get(n) ?? []), k])
  const back = bfs(startKeys, (k) => rev.get(k) ?? [])
  const unreachable = [...all.keys()].filter((k) => !fwd.has(k)).map((k) => all.get(k) as [number, number])
  const stuck = [...fwd].filter((k) => !back.has(k)).map((k) => all.get(k) as [number, number])
  return { unreachable, stuck }
}
