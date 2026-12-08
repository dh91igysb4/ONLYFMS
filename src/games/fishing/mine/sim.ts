// 폐광 하루 수급 시뮬레이션(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md §4.6). 순수 모듈.
// 시험(supply.gate.test.ts)만 쓴다. 서버·화면은 import하지 않는다. 층·내용물·출구는 실제 genFloor·rollYield·rollExit로 만들고
// 곡괭이질은 actions.ts hit과 같은 규칙(한 번에 내구도 −곡괭이 단계, 체력 1, 잡초는 깨지 않는다)으로 센다.
//
// 흉내 내는 사람(고정 규칙):
// - 갈 수 있는 맨 아래 층 reach = 1단계 10, 2단계 25, 3·4단계 40. 하루 시작에 liftFloors(reach) 중 무작위 층으로 들어간다.
//   엘리베이터로 들어갈 때마다 체력 ENTER_ENERGY(v44), 사다리·구멍으로 내려가기는 공짜.
// - 한 층에서 광석(철·수정·금광석·보석)을 도착 칸에서 맨해튼 거리 가까운 순으로 모두 먼저 깨고, 그다음 나머지(돌·단단한 바위)를
//   같은 순서로 깬다. 잡초는 깨지 않는다.
// - 사다리·구멍이 나오면(reach 이하로 가는 것만) 그 층 광석을 다 깬 뒤 내려간다. reach 층(그리고 나온 출구가 reach를 넘는 층)에서는
//   광석을 다 깨면 무작위 엘리베이터 층으로 다시 들어간다. 나머지까지 다 깼는데 출구가 없을 때도 같다.
// - 체력이 모자라 물체를 못 깨면 그날은 끝(남은 체력은 그 물체에 쓰고 버린다). 가방 상한·걷기·자리는 보지 않는다.
// - 폭탄(simDay의 bombs, 기본 0): 체력이 다 떨어진 뒤 그날 마지막 층에서 bombs개를 하나씩 터뜨린다. 매번 빈 바닥 칸(물체·나온 출구가
//   없는 바닥, actions.ts bomb과 같은 조건) 가운데 범위(dx²+dy² ≤ BOMB_R2) 안 잡초 아닌 물체가 가장 많은 칸에(같으면 도착 칸에서
//   맨해튼 거리가 가까운 칸, 그다음 ty·tx가 작은 칸). 범위 안 물체는 잡초까지 모두 깨지고 내용물·출구는 평소처럼 굴린다. 층은 옮기지 않는다.
import {
  BOMB_R2, DROP_KINDS, ENERGY_DAY, ENTER_ENERGY, GEMS, GEM_IDS, MINE_FLOORS, YIELDS, bandOf, dailyFor, gemDropPct, gemWeights, liftFloors, rockDrops, rollYield,
  type DailyTarget, type ObjKind, type Yield,
} from './data.ts'
import { genFloor, rollExit } from './gen.ts'
import type { MineExit, MineFloor } from './state.ts'

export type SimDay = { stone: number; iron: number; crystal: number; goldOre: number; gems: number; gemValue: number; floors: number; bombs: number }

const ORE: ReadonlySet<ObjKind> = new Set<ObjKind>(['iron', 'crystal', 'goldOre', 'gem'])

/** 곡괭이 단계로 갈 수 있는 맨 아래 층: 1단계 10, 2단계 25, 3단계 이상 40 */
export const reachOf = (pick: number): number => (pick <= 1 ? 10 : pick === 2 ? 25 : MINE_FLOORS)

/** 시드 난수(mulberry32), [0,1) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const empty = (): SimDay => ({ stone: 0, iron: 0, crystal: 0, goldOre: 0, gems: 0, gemValue: 0, floors: 0, bombs: 0 })

function addYield(out: SimDay, got: Yield) {
  for (const d of got) {
    if ('mat' in d) out[d.mat as 'stone' | 'iron' | 'crystal' | 'goldOre'] += d.n
    else {
      out.gems++
      out.gemValue += GEMS[d.gem].price
    }
  }
}

/** 빈 바닥 칸: 바닥 글자 '_'이고 물체·나온 출구가 없다(actions.ts bomb의 대상 조건) */
export function emptyCells(mf: MineFloor): [number, number][] {
  const taken = new Set(mf.objs.map((o) => `${o[0]},${o[1]}`))
  if (mf.exit) taken.add(`${mf.exit.tx},${mf.exit.ty}`)
  const out: [number, number][] = []
  mf.rows.forEach((r, ty) => [...r].forEach((ch, tx) => { if (ch === '_' && !taken.has(`${tx},${ty}`)) out.push([tx, ty]) }))
  return out
}

const inBlast = (o: MineFloor['objs'][number], cx: number, cy: number) => (o[0] - cx) ** 2 + (o[1] - cy) ** 2 <= BOMB_R2

/** 범위 안 잡초 아닌 물체가 가장 많은 빈 바닥 칸(같으면 도착 칸에 가까운 칸, ty, tx). 빈 칸이 없거나 맞힐 물체가 없으면 null */
export function bestBombCell(mf: MineFloor): [number, number] | null {
  const less = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false }
  let best: { cell: [number, number]; key: number[] } | null = null
  for (const [tx, ty] of emptyCells(mf)) {
    const n = mf.objs.filter((o) => o[2] !== 'weed' && inBlast(o, tx, ty)).length
    if (n === 0) continue
    const key = [-n, Math.abs(tx - mf.up.tx) + Math.abs(ty - mf.up.ty), ty, tx]
    if (!best || less(key, best.key)) best = { cell: [tx, ty], key }
  }
  return best && best.cell
}

/** (cx,cy)에 폭탄 하나: 범위 안 물체를 모두 깨고 내용물은 out에, 잡초 아닌 물체마다 출구를 굴린다(actions.ts bomb과 같은 순서) */
function blast(mf: MineFloor, cx: number, cy: number, rng: () => number, out: SimDay): MineFloor {
  let cur = mf
  for (const o of mf.objs.filter((x) => inBlast(x, cx, cy))) {
    addYield(out, rollYield(o[2], mf.floor, rng))
    cur = { ...cur, objs: cur.objs.filter((x) => x !== o) }
    if (o[2] !== 'weed') {
      const e = rollExit(cur, { tx: o[0], ty: o[1] }, rng)
      if (e) cur = { ...cur, exit: e }
    }
  }
  return cur
}

/** 체력 하루치(ENERGY_DAY)를 다 쓰는 하루. bombs개 폭탄을 체력이 떨어진 뒤 마지막 층에 쓴다(머리 주석) */
export function simDay(pick: number, rng: () => number, bombs = 0, energyDay = ENERGY_DAY): SimDay {
  const reach = reachOf(pick)
  const lifts = liftFloors(reach)
  const liftPick = () => lifts[Math.min(lifts.length - 1, Math.floor(rng() * lifts.length))]
  const out = empty()
  let energy = energyDay
  let next = liftPick()
  let mf: MineFloor | null = null
  let entered = true // 엘리베이터로 들어가는 층은 체력 ENTER_ENERGY, 사다리·구멍은 공짜
  while (energy > 0) {
    if (entered) {
      if (energy < ENTER_ENERGY) break
      energy -= ENTER_ENERGY
    }
    mf = genFloor(next, rng)
    out.floors++
    const { up } = mf
    const dist = (o: MineFloor['objs'][number]) => Math.abs(o[0] - up.tx) + Math.abs(o[1] - up.ty)
    const byDist = (a: MineFloor['objs'][number], b: MineFloor['objs'][number]) => dist(a) - dist(b) || a[1] - b[1] || a[0] - b[0]
    const ores = mf.objs.filter((o) => ORE.has(o[2])).sort(byDist)
    const rest = mf.objs.filter((o) => o[2] === 'rock' || o[2] === 'hard').sort(byDist)
    const usable = () => mf!.exit !== null && mf!.exit.to <= reach
    const atBottom = mf.floor >= reach
    let tired = false
    for (const [phase, list] of [['ore', ores], ['rest', rest]] as const) {
      if (phase === 'rest' && (atBottom || usable())) break
      for (const o of list) {
        if (phase === 'rest' && usable()) break
        const hits = Math.ceil(o[3] / pick)
        if (energy < hits) {
          energy = 0
          tired = true
          break
        }
        energy -= hits
        addYield(out, rollYield(o[2], mf.floor, rng, pick))
        const exit = rollExit(mf, { tx: o[0], ty: o[1] }, rng)
        mf = { ...mf, objs: mf.objs.filter((x) => x !== o), exit: mf.exit ?? exit }
      }
      if (tired) break
    }
    if (tired) break
    entered = !usable()
    next = usable() ? mf.exit!.to : liftPick()
  }
  for (let b = 0; b < bombs && mf; b++) {
    const cell = bestBombCell(mf)
    if (!cell) break
    mf = blast(mf, cell[0], cell[1], rng, out)
    out.bombs++
  }
  return out
}

/** days일 평균(시드 고정). bombs는 하루에 쓰는 폭탄 수 */
export function simAvg(pick: number, days: number, seed: number, bombs = 0, energyDay = ENERGY_DAY): SimDay {
  const rng = mulberry32(seed)
  const sum = empty()
  for (let d = 0; d < days; d++) {
    const r = simDay(pick, rng, bombs, energyDay)
    for (const k of Object.keys(sum) as (keyof SimDay)[]) sum[k] += r[k]
  }
  for (const k of Object.keys(sum) as (keyof SimDay)[]) sum[k] /= days
  return sum
}

/**
 * 폭탄 하나: floor 층을 만들고 바닥 칸의 무게중심에 가장 가까운 빈 바닥 칸(물체·출구 없음, actions.ts bomb의 대상 조건)에 터뜨린다
 * (범위 dx²+dy² ≤ BOMB_R2).
 * 범위 안 물체마다 rollYield. 재료 개수(돌·철·수정·금광석 합)와 깬 물체 수를 돌려준다(보석은 세지 않는다).
 */
export function simBomb(floor: number, rng: () => number): { items: number; broke: number } {
  const mf = genFloor(floor, rng)
  const cells: [number, number][] = []
  mf.rows.forEach((r, ty) => [...r].forEach((ch, tx) => { if (ch === '_') cells.push([tx, ty]) }))
  const cx = cells.reduce((a, c) => a + c[0], 0) / cells.length
  const cy = cells.reduce((a, c) => a + c[1], 0) / cells.length
  const [bx, by] = emptyCells(mf).reduce((m, c) => ((c[0] - cx) ** 2 + (c[1] - cy) ** 2 < (m[0] - cx) ** 2 + (m[1] - cy) ** 2 ? c : m))
  let items = 0
  let broke = 0
  for (const o of mf.objs) {
    if (!inBlast(o, bx, by)) continue
    broke++
    for (const d of rollYield(o[2], floor, rng)) if ('mat' in d) items += d.n
  }
  return { items, broke }
}

// ---------------------------------------------------------------- 똑똑한 사람(최종 검토 결정 2026-12-08, 설계 §8)
// mineEnter는 체력이 1만 들고(ENTER_ENERGY, v44) 언제나 새 층이며 광석 종류가 보이므로, 광석만 골라 캐고 바로 다시 들어가는 사람이 가장 많이 가져간다.
// 수급 시험은 이 사람을 기준으로 맞춘다(위의 단순한 사람은 위쪽 한도만 본다). 노리는 것(targets)이 광석(ore)일 때 규칙:
// - 하루 내내 갈 수 있는 맨 아래 구간의 엘리베이터 층 opts.lift(시험이 가장 많이 가져가는 층을 고른다)로 들어간다(들어갈 때마다 체력
//   opts.enterCost, 기본 ENTER_ENERGY. 사다리·구멍으로 내려가기는 공짜).
// - 한 층에서: 걸어 다닐 수 있는 빈 칸(도착 칸에서 이어진 빈 바닥) 어디서든, 물체 칸을 지나가는 값 = 그 물체를 깨는 곡괭이질 수
//   (ceil(내구도/곡괭이), 잡초 0, 빈 칸 0)로 광석(철·수정·금광석·보석)까지의 가장 싼 길(데이크스트라)을 찾는다. 길 값(광석 자체 제외)이
//   opts.threshold 이하인 광석 가운데 총값(길 + 광석)이 가장 싼 것을 길의 물체부터 차례로 깬다(내용물·출구는 actions.ts hit과 같은 순서).
//   나온 출구 칸은 지나갈 수 없다. 길 값이 threshold를 넘는 광석만 남으면 그 층을 떠난다.
// - targets가 all이면 잡초가 아닌 물체를 모두 같은 방식으로 노린다(바위가 광석만큼 값지면 이쪽이 낫다).
// - 떠날 때 나온 출구가 reach 이하이고 opts.lift보다 얕지 않으면(깊을수록 가난하지 않다) 그 출구로, 아니면 opts.lift로 다시 들어간다.
// - 체력이 모자라 다음 물체를 못 깨면 그날은 끝. 가방 상한은 보지 않는다.
// - 폭탄(bombs): 체력을 다 쓴 뒤 폭탄마다 opts.lift에 새로 들어가(체력 안 듦) 걸어 다닐 수 있는 빈 칸 가운데 범위 안 물체의 기대 값
//   (expectedValue, 목표 대비)이 가장 큰 칸에 터뜨린다.
/** targets: 'ore'는 광석만 노린다(바위는 길에 있을 때만 깬다), 'all'은 잡초가 아닌 물체를 모두 노린다(가장 싼 것부터 다 깬다) */
/** targets에 물체 종류 하나를 주면 그 종류만 노린다(한 광석 몰이). enterCost는 엘리베이터 입장 체력(기본 ENTER_ENERGY, 비교 측정용) */
export type RationalOpts = { targets: 'ore' | 'all' | ObjKind; threshold: number; lift: number; energy?: number; enterCost?: number }

const ORE_KINDS: ReadonlySet<ObjKind> = ORE

/** 목표 대비 하루 몫: 0이 아닌 목표마다 얻은 양 ÷ 목표의 합(돌·철·수정·금광석·보석 값). 똑똑한 사람이 키우는 값 */
export function haulOf(d: SimDay, want: DailyTarget): number {
  let s = 0
  for (const k of ['stone', 'iron', 'crystal', 'goldOre', 'gemValue'] as const) if (want[k] > 0) s += d[k] / want[k]
  return s
}

/** 물체 하나를 깰 때 나오는 것의 기대 양(재료 개수·보석 수·보석 값). pick은 곡괭이 단계(폭탄은 생략) */
export function expectedDrops(kind: ObjKind, floor: number, pick?: number): Omit<SimDay, 'floors' | 'bombs'> {
  const e = { stone: 0, iron: 0, crystal: 0, goldOre: 0, gems: 0, gemValue: 0 }
  const gemPrice = () => {
    const w = gemWeights(floor)
    const ids = GEM_IDS.filter((g) => (w[g] ?? 0) > 0)
    if (ids.length === 0) return GEMS.amethyst.price
    const tot = ids.reduce((a, g) => a + w[g]!, 0)
    return ids.reduce((a, g) => a + (w[g]! / tot) * GEMS[g].price, 0)
  }
  if (kind === 'weed') return e
  if (kind === 'gem') return { ...e, gems: 1, gemValue: gemPrice() }
  const y = YIELDS[bandOf(floor)][kind]
  const mat = kind === 'rock' || kind === 'hard' ? 'stone' : kind
  e[mat] += (y.pct / 100) * ((y.min + y.max) / 2)
  if (kind === 'rock' || kind === 'hard') {
    const t = rockDrops(floor)
    for (const k of DROP_KINDS) e[k] += (t[k] ?? 0) / 100
  }
  const g = gemDropPct(kind, floor, pick) / 100
  e.gems += g
  e.gemValue += g * gemPrice()
  return e
}

/** 물체 하나의 기대 값(목표 대비, haulOf와 같은 잣대) */
export const expectedValue = (kind: ObjKind, floor: number, want: DailyTarget): number =>
  haulOf({ ...expectedDrops(kind, floor), floors: 0, bombs: 0 }, want)

/** 층 칸 격자: 바닥 여부와 물체(종류·내구도) */
type Grid = { W: number; H: number; floor: Uint8Array; kind: (ObjKind | null)[]; hp: Int16Array }
function gridOf(mf: MineFloor): Grid {
  const H = mf.rows.length
  const W = Math.max(...mf.rows.map((r) => r.length))
  const floor = new Uint8Array(W * H)
  mf.rows.forEach((r, ty) => { for (let tx = 0; tx < r.length; tx++) if (r[tx] === '_') floor[ty * W + tx] = 1 })
  const kind: (ObjKind | null)[] = new Array(W * H).fill(null)
  const hp = new Int16Array(W * H)
  for (const o of mf.objs) {
    kind[o[1] * W + o[0]] = o[2]
    hp[o[1] * W + o[0]] = o[3]
  }
  return { W, H, floor, kind, hp }
}

/** 도착 칸에서 이어진 빈 바닥 칸(물체·출구 없음) */
function walkable(g: Grid, up: { tx: number; ty: number }, exitCell: number): Uint8Array {
  const open = new Uint8Array(g.W * g.H)
  const start = up.ty * g.W + up.tx
  const q = [start]
  open[start] = 1
  for (let i = 0; i < q.length; i++) {
    const c = q[i]
    const x = c % g.W
    for (const n of [c - g.W, c + g.W, x > 0 ? c - 1 : -1, x < g.W - 1 ? c + 1 : -1]) {
      if (n < 0 || n >= g.W * g.H || open[n] || !g.floor[n] || g.kind[n] !== null || n === exitCell) continue
      open[n] = 1
      q.push(n)
    }
  }
  return open
}

/** 이진 힙(값이 작은 것부터) */
class Heap {
  private d: number[] = []
  private v: number[] = []
  get size() { return this.d.length }
  push(dist: number, val: number) {
    const d = this.d
    const v = this.v
    let i = d.length
    d.push(dist)
    v.push(val)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (d[p] < dist || (d[p] === dist && v[p] <= val)) break
      d[i] = d[p]
      v[i] = v[p]
      i = p
    }
    d[i] = dist
    v[i] = val
  }
  pop(): [number, number] {
    const d = this.d
    const v = this.v
    const top: [number, number] = [d[0], v[0]]
    const ld = d.pop()!
    const lv = v.pop()!
    if (d.length > 0) {
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        if (l >= d.length) break
        const r = l + 1
        const c = r < d.length && (d[r] < d[l] || (d[r] === d[l] && v[r] < v[l])) ? r : l
        if (ld < d[c] || (ld === d[c] && lv <= v[c])) break
        d[i] = d[c]
        v[i] = v[c]
        i = c
      }
      d[i] = ld
      v[i] = lv
    }
    return top
  }
}

/** 한 층을 똑똑한 사람처럼 캔다. 남은 체력·지쳤는지·나온 출구를 돌려준다(out에 더한다) */
function mineRational(mf0: MineFloor, pick: number, energy: number, opts: RationalOpts, rng: () => number, out: SimDay): { energy: number; tired: boolean; exit: MineExit | null } {
  const g = gridOf(mf0)
  const N = g.W * g.H
  let mf: MineFloor = mf0
  let exitCell = -1
  const hits = (c: number) => (g.kind[c] === null || g.kind[c] === 'weed' ? 0 : Math.ceil(g.hp[c] / pick))
  const wanted = (k: ObjKind | null) => k !== null && (opts.targets === 'all' ? k !== 'weed' : opts.targets === 'ore' ? ORE_KINDS.has(k) : k === opts.targets)
  const threshold = opts.threshold
  const dist = new Float64Array(N)
  const prev = new Int32Array(N)
  for (;;) {
    const open = walkable(g, mf.up, exitCell)
    dist.fill(Infinity)
    prev.fill(-1)
    const heap = new Heap()
    for (let c = 0; c < N; c++) if (open[c]) { dist[c] = 0; heap.push(0, c) }
    // 길 값(광석 자체 제외)이 threshold 이하인 광석 가운데 총값이 가장 싼 것(광석 칸은 지나갈 수도 있다)
    let best = -1
    while (heap.size > 0) {
      const [d, c] = heap.pop()
      if (d > dist[c]) continue
      if (best >= 0 && d > dist[best]) break
      const k = g.kind[c]
      if (best < 0 && wanted(k) && d - hits(c) <= threshold) best = c
      const x = c % g.W
      for (const n of [c - g.W, c + g.W, x > 0 ? c - 1 : -1, x < g.W - 1 ? c + 1 : -1]) {
        if (n < 0 || n >= N || !g.floor[n] || n === exitCell) continue
        const nd = d + hits(n)
        if (nd < dist[n]) {
          dist[n] = nd
          prev[n] = c
          heap.push(nd, n)
        }
      }
    }
    if (best < 0) return { energy, tired: false, exit: mf.exit }
    const path: number[] = []
    for (let c = best; c >= 0 && !open[c]; c = prev[c]) path.push(c)
    path.reverse()
    for (const c of path) {
      const k = g.kind[c]
      if (k === null) continue
      const h = hits(c)
      if (energy < h) return { energy: 0, tired: true, exit: mf.exit }
      energy -= h
      const tx = c % g.W
      const ty = (c - tx) / g.W
      addYield(out, rollYield(k, mf.floor, rng, pick))
      g.kind[c] = null
      mf = { ...mf, objs: mf.objs.filter((o) => o[0] !== tx || o[1] !== ty) }
      if (k !== 'weed' && !mf.exit) {
        const e = rollExit(mf, { tx, ty }, rng)
        if (e) {
          mf = { ...mf, exit: e }
          exitCell = c
          break // 출구 칸은 지나갈 수 없다: 길을 다시 찾는다
        }
      }
    }
  }
}

/** 걸어 다닐 수 있는 빈 칸 가운데 범위 안 물체의 기대 값이 가장 큰 칸(같으면 ty, tx가 작은 칸). 맞힐 것이 없으면 null */
function bestReachableBomb(mf: MineFloor, want: DailyTarget): [number, number] | null {
  const g = gridOf(mf)
  const open = walkable(g, mf.up, -1)
  let best: [number, number] | null = null
  let bestV = 0
  for (let c = 0; c < g.W * g.H; c++) {
    if (!open[c]) continue
    const cx = c % g.W
    const cy = (c - cx) / g.W
    let v = 0
    for (const o of mf.objs) if (inBlast(o, cx, cy)) v += expectedValue(o[2], mf.floor, want)
    if (v > bestV) {
      bestV = v
      best = [cx, cy]
    }
  }
  return best
}

/** 똑똑한 사람의 하루(머리 주석). bombs개 폭탄은 체력을 다 쓴 뒤 폭탄마다 새 층에 */
export function simDayRational(pick: number, rng: () => number, opts: RationalOpts, bombs = 0): SimDay {
  const reach = reachOf(pick)
  const want = dailyFor(pick)
  const out = empty()
  let energy = opts.energy ?? ENERGY_DAY
  let next = opts.lift
  let entered = true // 하루 첫 층은 엘리베이터로 들어간다
  for (let guard = 0; energy > 0 && guard < 20_000; guard++) {
    if (entered) {
      const c = opts.enterCost ?? ENTER_ENERGY
      if (energy < c) break
      energy -= c
    }
    const mf = genFloor(next, rng)
    out.floors++
    const r = mineRational(mf, pick, energy, opts, rng, out)
    energy = r.energy
    if (r.tired) break
    const follow = !!r.exit && r.exit.to <= reach && r.exit.to >= opts.lift
    next = follow ? r.exit!.to : opts.lift
    entered = !follow
  }
  for (let b = 0; b < bombs; b++) {
    let mf = genFloor(opts.lift, rng)
    const cell = bestReachableBomb(mf, want)
    if (!cell) continue
    mf = blast(mf, cell[0], cell[1], rng, out)
    out.bombs++
  }
  return out
}

/** 똑똑한 사람의 days일 평균(시드 고정) */
export function simAvgRational(pick: number, days: number, seed: number, opts: RationalOpts, bombs = 0): SimDay {
  const rng = mulberry32(seed)
  const sum = empty()
  for (let d = 0; d < days; d++) {
    const r = simDayRational(pick, rng, opts, bombs)
    for (const k of Object.keys(sum) as (keyof SimDay)[]) sum[k] += r[k]
  }
  for (const k of Object.keys(sum) as (keyof SimDay)[]) sum[k] /= days
  return sum
}

/** 똑똑한 사람이 고르는 엘리베이터 층 후보: 갈 수 있는 맨 아래 구간의 엘리베이터 층(1층 포함) */
export function rationalLifts(pick: number): number[] {
  const reach = reachOf(pick)
  const lo = reach <= 10 ? 1 : reach <= 25 ? 11 : 26
  return liftFloors(reach).filter((f) => f >= lo)
}

/** 문턱 후보(길 값, 곡괭이질 수). 0은 "바로 옆 광석만 캐고 다시 들어가기" */
export const RATIONAL_THRESHOLDS: readonly number[] = [0, 1, 2, 4, 6, 10, 1000]

/** 똑똑한 사람(광석 노리기)의 설정 후보: 엘리베이터 층 × 문턱 */
export function rationalCandidates(pick: number, lifts = rationalLifts(pick), thresholds = RATIONAL_THRESHOLDS): RationalOpts[] {
  return lifts.flatMap((lift) => thresholds.map((threshold): RationalOpts => ({ targets: 'ore', threshold, lift })))
}

/** 다 깨는 사람(잡초가 아닌 물체를 가장 싼 것부터 모두): 시험이 보석 수입의 위쪽 한도만 본다 */
export const sweepOpts = (lift: number): RationalOpts => ({ targets: 'all', threshold: 0, lift })

/**
 * 가장 많이 가져가는 똑똑한 사람: 후보(rationalCandidates) 가운데 haulOf가 가장 큰 설정을 pickDays일(시드 seed)로 고르고
 * 그 설정의 days일(시드 seed + 1) 평균을 돌려준다(고르는 표본과 재는 표본을 나눈다)
 */
export function bestRational(pick: number, pickDays: number, days: number, seed: number, cands = rationalCandidates(pick)): { opts: RationalOpts; avg: SimDay; pickHaul: number } {
  const want = dailyFor(pick)
  let best: { opts: RationalOpts; h: number } | null = null
  for (const opts of cands) {
    const h = haulOf(simAvgRational(pick, pickDays, seed, opts), want)
    if (!best || h > best.h) best = { opts, h }
  }
  return { opts: best!.opts, avg: simAvgRational(pick, days, seed + 1, best!.opts), pickHaul: best!.h }
}
