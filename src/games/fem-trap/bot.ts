// 시험용 길 찾기: 맵을 자동 입력으로 골인할 수 있는지 본다(설계 §9 "기본 맵을 자동 입력으로 골인").
// 짧은 입력 묶음(8걸음 동안 같은 키)을 골에 가까운 순서로 넓혀 가는 탐색. physics만 쓰는 순수 함수.
import { C, InputRecorder, KEY_J, KEY_L, KEY_R, spawn, step, type Body, type World } from './physics.ts'

const MACRO = 8
const ACTIONS = [KEY_R, KEY_R | KEY_J, 0, KEY_J, KEY_L, KEY_L | KEY_J]

type Node = { b: Body; path: number[]; f: number }

function clone(b: Body): Body {
  return { ...b, crumble: { ...b.crumble }, hitAt: Object.fromEntries(Object.entries(b.hitAt).map(([k, v]) => [k, [...v]])), mine: [...b.mine], on: [...b.on], trig: { ...b.trig }, inside: b.inside ? { ...b.inside } : null, end: b.end ? { ...b.end } : null, ev: undefined }
}

const keyOf = (b: Body) =>
  `${b.x >> 10}|${b.y >> 10}|${b.vx >> 8}|${b.vy >> 9}|${b.ground ? 1 : 0}|${b.touch}|${b.prevJ ? 1 : 0}|${b.lock > 0 ? 1 : 0}`

/** 작은 우선순위 큐(f가 작은 것부터) */
class Heap {
  private a: Node[] = []
  get size() { return this.a.length }
  push(n: Node) {
    const a = this.a
    a.push(n)
    let i = a.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (a[p].f <= a[i].f) break
      ;[a[p], a[i]] = [a[i], a[p]]
      i = p
    }
  }
  pop(): Node | undefined {
    const a = this.a
    if (a.length === 0) return undefined
    const top = a[0]
    const last = a.pop()!
    if (a.length > 0) {
      a[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < a.length && a[l].f < a[m].f) m = l
        if (r < a.length && a[r].f < a[m].f) m = r
        if (m === i) break
        ;[a[m], a[i]] = [a[i], a[m]]
        i = m
      }
    }
    return top
  }
}

/** 골까지 가는 입력(묶음 번호 목록)을 찾는다. 못 찾으면 null */
export function solve(w: World, limit = 120_000): number[] | null {
  const gx = (w.map.goal.x + 1) * C
  const gy = (w.map.goal.y + 2) * C
  const h = (b: Body) => (Math.abs(b.x - gx) + Math.abs(b.y - gy) * 1.5) / C
  const seen = new Set<string>()
  const q = new Heap()
  const s = spawn(w.map)
  q.push({ b: s, path: [], f: h(s) })
  let n = 0
  while (q.size > 0 && n++ < limit) {
    const cur = q.pop()!
    for (let a = 0; a < ACTIONS.length; a++) {
      const b = clone(cur.b)
      for (let i = 0; i < MACRO && !b.end; i++) step(w, b, ACTIONS[a])
      if (b.end?.kind === 'goal') return [...cur.path, a]
      if (b.end) continue
      const k = keyOf(b)
      if (seen.has(k)) continue
      seen.add(k)
      const path = [...cur.path, a]
      q.push({ b, path, f: h(b) + path.length * 0.08 })
    }
  }
  return null
}

/** 자동 입력으로 끝까지 달린 기록과 마지막 몸(골을 못 찾으면 오른쪽으로 달리기만) */
export function botRun(w: World): { rle: number[]; body: Body } {
  const plan = solve(w) ?? Array.from({ length: 200 }, () => 0)
  const b = spawn(w.map)
  const rec = new InputRecorder()
  for (const a of plan) {
    for (let i = 0; i < MACRO && !b.end; i++) { rec.push(ACTIONS[a]); step(w, b, ACTIONS[a]) }
    if (b.end) break
  }
  return { rle: rec.rle, body: b }
}
