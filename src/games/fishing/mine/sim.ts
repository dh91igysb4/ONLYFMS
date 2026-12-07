// 폐광 하루 수급 시뮬레이션(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md §4.6). 순수 모듈.
// 시험(supply.test.ts)만 쓴다. 서버·화면은 import하지 않는다. 층·내용물·출구는 실제 genFloor·rollYield·rollExit로 만들고
// 곡괭이질은 actions.ts hit과 같은 규칙(한 번에 내구도 −곡괭이 단계, 체력 1, 잡초는 깨지 않는다)으로 센다.
//
// 흉내 내는 사람(고정 규칙):
// - 갈 수 있는 맨 아래 층 reach = 1단계 10, 2단계 25, 3·4단계 40. 하루 시작에 liftFloors(reach) 중 무작위 층으로 들어간다.
// - 한 층에서 광석(철·수정·금광석·보석)을 도착 칸에서 맨해튼 거리 가까운 순으로 모두 먼저 깨고, 그다음 나머지(돌·단단한 바위)를
//   같은 순서로 깬다. 잡초는 깨지 않는다.
// - 사다리·구멍이 나오면(reach 이하로 가는 것만) 그 층 광석을 다 깬 뒤 내려간다. reach 층(그리고 나온 출구가 reach를 넘는 층)에서는
//   광석을 다 깨면 무작위 엘리베이터 층으로 다시 들어간다. 나머지까지 다 깼는데 출구가 없을 때도 같다.
// - 체력이 모자라 물체를 못 깨면 그날은 끝(남은 체력은 그 물체에 쓰고 버린다). 가방 상한·걷기·자리는 보지 않는다.
// - 폭탄(simDay의 bombs, 기본 0): 체력이 다 떨어진 뒤 그날 마지막 층에서 bombs개를 하나씩 터뜨린다. 매번 빈 바닥 칸(물체·나온 출구가
//   없는 바닥, actions.ts bomb과 같은 조건) 가운데 범위(dx²+dy² ≤ BOMB_R2) 안 잡초 아닌 물체가 가장 많은 칸에(같으면 도착 칸에서
//   맨해튼 거리가 가까운 칸, 그다음 ty·tx가 작은 칸). 범위 안 물체는 잡초까지 모두 깨지고 내용물·출구는 평소처럼 굴린다. 층은 옮기지 않는다.
import { BOMB_R2, ENERGY_DAY, GEMS, MINE_FLOORS, liftFloors, rollYield, type ObjKind } from './data.ts'
import { genFloor, rollExit } from './gen.ts'
import type { MineFloor } from './state.ts'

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

function addYield(out: SimDay, got: ReturnType<typeof rollYield>) {
  if (got && 'mat' in got) out[got.mat as 'stone' | 'iron' | 'crystal' | 'goldOre'] += got.n
  else if (got) {
    out.gems++
    out.gemValue += GEMS[got.gem].price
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
export function simDay(pick: number, rng: () => number, bombs = 0): SimDay {
  const reach = reachOf(pick)
  const lifts = liftFloors(reach)
  const liftPick = () => lifts[Math.min(lifts.length - 1, Math.floor(rng() * lifts.length))]
  const out = empty()
  let energy = ENERGY_DAY
  let next = liftPick()
  let mf: MineFloor | null = null
  while (energy > 0) {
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
        addYield(out, rollYield(o[2], mf.floor, rng))
        const exit = rollExit(mf, { tx: o[0], ty: o[1] }, rng)
        mf = { ...mf, objs: mf.objs.filter((x) => x !== o), exit: mf.exit ?? exit }
      }
      if (tired) break
    }
    if (tired) break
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
export function simAvg(pick: number, days: number, seed: number, bombs = 0): SimDay {
  const rng = mulberry32(seed)
  const sum = empty()
  for (let d = 0; d < days; d++) {
    const r = simDay(pick, rng, bombs)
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
    const got = rollYield(o[2], floor, rng)
    if (got && 'mat' in got) items += got.n
  }
  return { items, broke }
}
