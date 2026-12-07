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
import { BOMB_R2, ENERGY_DAY, GEMS, MINE_FLOORS, liftFloors, rollYield, type ObjKind } from './data.ts'
import { genFloor, rollExit } from './gen.ts'
import type { MineFloor } from './state.ts'

export type SimDay = { stone: number; iron: number; crystal: number; goldOre: number; gems: number; gemValue: number; floors: number }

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

const empty = (): SimDay => ({ stone: 0, iron: 0, crystal: 0, goldOre: 0, gems: 0, gemValue: 0, floors: 0 })

/** 체력 하루치(ENERGY_DAY)를 다 쓰는 하루 */
export function simDay(pick: number, rng: () => number): SimDay {
  const reach = reachOf(pick)
  const lifts = liftFloors(reach)
  const liftPick = () => lifts[Math.min(lifts.length - 1, Math.floor(rng() * lifts.length))]
  const out = empty()
  let energy = ENERGY_DAY
  let next = liftPick()
  while (energy > 0) {
    let mf: MineFloor = genFloor(next, rng)
    out.floors++
    const { up } = mf
    const dist = (o: MineFloor['objs'][number]) => Math.abs(o[0] - up.tx) + Math.abs(o[1] - up.ty)
    const byDist = (a: MineFloor['objs'][number], b: MineFloor['objs'][number]) => dist(a) - dist(b) || a[1] - b[1] || a[0] - b[0]
    const ores = mf.objs.filter((o) => ORE.has(o[2])).sort(byDist)
    const rest = mf.objs.filter((o) => o[2] === 'rock' || o[2] === 'hard').sort(byDist)
    const usable = () => mf.exit !== null && mf.exit.to <= reach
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
        const got = rollYield(o[2], mf.floor, rng)
        if (got && 'mat' in got) out[got.mat as 'stone' | 'iron' | 'crystal' | 'goldOre'] += got.n
        else if (got) {
          out.gems++
          out.gemValue += GEMS[got.gem].price
        }
        const exit = rollExit(mf, { tx: o[0], ty: o[1] }, rng)
        mf = { ...mf, objs: mf.objs.filter((x) => x !== o), exit: mf.exit ?? exit }
      }
      if (tired) break
    }
    if (tired) break
    next = usable() ? mf.exit!.to : liftPick()
  }
  return out
}

/** days일 평균(시드 고정) */
export function simAvg(pick: number, days: number, seed: number): SimDay {
  const rng = mulberry32(seed)
  const sum = empty()
  for (let d = 0; d < days; d++) {
    const r = simDay(pick, rng)
    for (const k of Object.keys(sum) as (keyof SimDay)[]) sum[k] += r[k]
  }
  for (const k of Object.keys(sum) as (keyof SimDay)[]) sum[k] /= days
  return sum
}

/**
 * 폭탄 하나: floor 층을 만들고 바닥 칸의 무게중심에 가장 가까운 바닥 칸에 터뜨린다(actions.ts bomb과 같은 범위 dx²+dy² ≤ BOMB_R2).
 * 범위 안 물체마다 rollYield. 재료 개수(돌·철·수정·금광석 합)와 깬 물체 수를 돌려준다(보석은 세지 않는다).
 */
export function simBomb(floor: number, rng: () => number): { items: number; broke: number } {
  const mf = genFloor(floor, rng)
  const cells: [number, number][] = []
  mf.rows.forEach((r, ty) => [...r].forEach((ch, tx) => { if (ch === '_') cells.push([tx, ty]) }))
  const cx = cells.reduce((a, c) => a + c[0], 0) / cells.length
  const cy = cells.reduce((a, c) => a + c[1], 0) / cells.length
  const [bx, by] = cells.reduce((m, c) => ((c[0] - cx) ** 2 + (c[1] - cy) ** 2 < (m[0] - cx) ** 2 + (m[1] - cy) ** 2 ? c : m))
  let items = 0
  let broke = 0
  for (const o of mf.objs) {
    if ((o[0] - bx) ** 2 + (o[1] - by) ** 2 > BOMB_R2) continue
    broke++
    const got = rollYield(o[2], floor, rng)
    if (got && 'mat' in got) items += got.n
  }
  return { items, broke }
}
