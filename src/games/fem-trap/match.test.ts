import { describe, expect, test } from 'vitest'
import { botRun } from './bot.ts'
import { ITEM_IDS, isBomb } from './items.ts'
import { getMap } from './maps.ts'
import { buildWorld, KEY_R, KEY_X } from './physics.ts'
import {
  DRY_ROUNDS, MAX_ROUNDS, PICK_MS, ROUND_MAX, apply, dryStreak, finalReport, genBox, initMatch, phaseDone, ranks, roundTotal, scoreRound, toPlace,
  type MatchEvent, type MatchState, type NewEvent,
} from './match.ts'

const T0 = 1_000_000
const mk = (seats = 3, extra: Partial<Parameters<typeof initMatch>[0]> = {}) => initMatch({ seats, map: 'quarry', goal: 50, seed: 1234, at: T0, ...extra })
function feed(st: MatchState, evs: NewEvent[]): MatchState {
  for (const e of evs) {
    const r = apply(st, { ...e, seq: st.seq + 1 } as MatchEvent)
    st = r.state
  }
  return st
}
const goalRun = () => botRun(buildWorld(getMap('quarry'), [])).rle
const deadRun = () => [KEY_R, 600]

describe('상자', () => {
  test('씨앗·라운드가 같으면 같은 상자, 인원 + 3개, 폭탄류는 합쳐 1개까지', () => {
    expect(genBox(7, 3, 6)).toEqual(genBox(7, 3, 6))
    expect(genBox(7, 3, 6)).not.toEqual(genBox(7, 4, 6))
    for (let r = 1; r < 200; r++) expect(genBox(99, r, 8).filter(isBomb).length).toBeLessThanOrEqual(1)
    expect(mk(4).box.length).toBe(7)
    expect(mk(5).box.length).toBe(8)
    expect(mk(1, { practice: true }).box.length).toBe(4)
  })
  test('폭탄 보장: 폭탄류가 꼭 하나, 자리는 씨앗에 따라 다르다', () => {
    const slots = new Set<number>()
    for (let r = 1; r < 200; r++) {
      const box = genBox(99, r, 6, true)
      expect(box.length).toBe(6)
      expect(box.filter(isBomb).length).toBe(1)
      slots.add(box.findIndex(isBomb))
    }
    expect(slots.size).toBe(6)
  })
  test(`${DRY_ROUNDS}라운드 연달아 아무도 골인하지 못하면 다음 상자에 폭탄류가 나온다`, () => {
    const dead = scoreRound([{ end: 'dead', t: 9, by: null }, { end: 'dead', t: 9, by: null }, null], 3)
    const goal = scoreRound([{ end: 'goal', t: 9, by: null }, { end: 'dead', t: 9, by: null }, null], 3)
    expect(dryStreak([dead, dead, dead])).toBe(3)
    expect(dryStreak([dead, goal, dead, dead])).toBe(2)
    expect(dryStreak([])).toBe(0)
    // 폭탄이 저절로는 안 나오는 씨앗·라운드를 골라 차이를 본다
    let seed = 1
    while (genBox(seed, 4, 6).some(isBomb)) seed++
    const base = { ...mk(3), seed, round: 3, phase: 'score' as const, seq: 0 }
    const next = (history: typeof base.history) => apply({ ...base, history }, { t: 'next', seq: 1, at: 0 }).state
    expect(next([dead, dead, dead]).box.filter((b) => isBomb(b.item)).length).toBe(1)
    expect(next([goal, dead, dead]).box.some((b) => isBomb(b.item))).toBe(false)
  })
  test('새 사물도 상자에서 나온다', () => {
    const seen = new Set<string>()
    for (let r = 1; r < 400; r++) for (const it of genBox(5, r, 8)) seen.add(it)
    expect([...seen].sort()).toEqual([...ITEM_IDS].sort())
  })
})

describe('사건', () => {
  test('번호가 틀리면 무시, 내용이 틀리면 번호만 쓴다', () => {
    const st = mk()
    expect(apply(st, { t: 'pick', seq: 5, seat: 0, slot: 0 })).toMatchObject({ ok: false, used: false })
    const bad = apply(st, { t: 'pick', seq: 1, seat: 9, slot: 0 })
    expect(bad).toMatchObject({ ok: false, used: true })
    expect(bad.state.seq).toBe(1)
    expect(bad.state.hand).toEqual(st.hand)
  })
  test('고르기: 먼저 집은 사람이 가진다, 같은 칸·두 번째 집기는 거절', () => {
    let st = feed(mk(), [{ t: 'pick', seat: 1, slot: 2 }])
    expect(st.hand[1]).toBe(st.box[2].item)
    const r = apply(st, { t: 'pick', seq: st.seq + 1, seat: 0, slot: 2 })
    expect(r.ok).toBe(false)
    st = r.state
    expect(apply(st, { t: 'pick', seq: st.seq + 1, seat: 1, slot: 0 }).ok).toBe(false)
  })
  test('고르기 마감: 못 집은 좌석은 씨앗 난수로 대신 집어 준다(결정적)', () => {
    const a = feed(mk(), [{ t: 'pick', seat: 0, slot: 0 }, { t: 'next', at: T0 + PICK_MS }])
    const b = feed(mk(), [{ t: 'pick', seat: 0, slot: 0 }, { t: 'next', at: T0 + PICK_MS }])
    expect(a.phase).toBe('place')
    expect(a.hand.every((h) => h !== null)).toBe(true)
    expect(a.box).toEqual(b.box)
    expect(new Set(a.box.filter((x) => x.by !== null).map((x) => x.by)).size).toBe(3)
  })
  test('배치: 맞는 자리만, 놓은 뒤에는 다시 못 놓음, 안 놓은 사물은 버림', () => {
    let st = mk(3)
    st = { ...st, box: [{ item: 'crate', by: null }, { item: 'crate', by: null }, { item: 'plank', by: null }] }
    st = feed(st, [{ t: 'pick', seat: 0, slot: 0 }, { t: 'pick', seat: 1, slot: 1 }, { t: 'pick', seat: 2, slot: 2 }, { t: 'next', at: T0 + 1 }])
    expect(apply(st, { t: 'place', seq: st.seq + 1, seat: 0, x: 0, y: 20, rot: 0 }).ok).toBe(false) // 땅
    expect(apply(st, { t: 'place', seq: st.seq + 1, seat: 0, x: 4, y: 14, rot: 0 }).ok).toBe(false) // 출발 금지 영역
    st = feed(st, [{ t: 'place', seat: 0, x: 10, y: 10, rot: 0 }])
    expect(st.placed).toEqual([{ id: 1, item: 'crate', x: 10, y: 10, rot: 0, by: 0 }])
    expect(apply(st, { t: 'place', seq: st.seq + 1, seat: 0, x: 12, y: 10, rot: 0 }).ok).toBe(false)
    expect(apply(st, { t: 'place', seq: st.seq + 1, seat: 1, x: 10, y: 10, rot: 0 }).ok).toBe(false) // 겹침
    expect(phaseDone(st, [0, 1])).toBe(false)
    expect(phaseDone(st, [0])).toBe(true)
    st = feed(st, [{ t: 'place', seat: 2, x: 20, y: 10, rot: 0 }])
    expect(st.placed.length).toBe(2)
    st = feed(st, [{ t: 'next', at: T0 + 2 }])
    expect(st.phase).toBe('run')
    expect(st.placed.length).toBe(2)
  })
  test('2인 판은 두 개씩 집고 차례로 놓는다(v13), 3명부터는 하나', () => {
    let st = mk(2)
    expect(st.box.length).toBe(7)
    expect(mk(3).box.length).toBe(6)
    st = { ...st, box: [{ item: 'crate', by: null }, { item: 'plank', by: null }, { item: 'crate', by: null }, { item: 'ice', by: null }, { item: 'crate', by: null }] }
    st = feed(st, [{ t: 'pick', seat: 0, slot: 0 }, { t: 'pick', seat: 0, slot: 1 }])
    expect([st.hand[0], st.hand2[0]]).toEqual(['crate', 'plank'])
    expect(apply(st, { t: 'pick', seq: st.seq + 1, seat: 0, slot: 2 }).ok).toBe(false)
    expect(phaseDone(st, [0, 1])).toBe(false)
    st = feed(st, [{ t: 'pick', seat: 1, slot: 3 }, { t: 'next', at: T0 }])
    // 마감: 두 번째를 못 집은 좌석은 남은 칸에서 대신 집어 준다
    expect(st.hand2[1]).not.toBeNull()
    expect(toPlace(st, 0)).toBe('crate')
    st = feed(st, [{ t: 'place', seat: 0, x: 10, y: 10, rot: 0 }])
    expect(st.done[0]).toBe(false)
    expect(toPlace(st, 0)).toBe('plank')
    st = feed(st, [{ t: 'place', seat: 0, x: 20, y: 8, rot: 0 }])
    expect(st.done[0]).toBe(true)
    expect(st.placed.map((p) => p.item)).toEqual(['crate', 'plank'])
    expect(phaseDone(st, [0])).toBe(true)
    expect(phaseDone(st, [0, 1])).toBe(false)
  })
  test('핸디캡(v13): 자기 점수만 그 비율만큼 줄인다, 10% 단위', () => {
    let st = feed(mk(3), [{ t: 'cap', seat: 0, pct: 30 }])
    expect(st.cap).toEqual([30, 0, 0])
    expect(apply(st, { t: 'cap', seq: st.seq + 1, seat: 1, pct: 35 }).ok).toBe(false)
    expect(apply(st, { t: 'cap', seq: st.seq + 1, seat: 1, pct: 100 }).ok).toBe(false)
    st = feed(st, [{ t: 'next', at: T0 }, { t: 'next', at: T0 }, { t: 'run', seat: 0, input: goalRun() }, { t: 'run', seat: 1, input: deadRun() }, { t: 'next', at: T0 }])
    // 골인 10 + 첫 2 + 혼자 6 = 18의 70% = 12(내림)
    expect(st.score).toEqual([12, 0, 0])
    expect(st.history[0].cap).toEqual([30, 0, 0])
  })
  test('폭탄: 3×3 범위의 사물을 지운다', () => {
    let st = mk(2)
    st = { ...st, placed: [{ id: 1, item: 'crate', x: 10, y: 10, rot: 0, by: 1 }, { id: 2, item: 'crate', x: 14, y: 10, rot: 0, by: 1 }], nextId: 3, box: [{ item: 'bomb', by: null }, { item: 'crate', by: null }, { item: 'crate', by: null }] }
    st = feed(st, [{ t: 'pick', seat: 0, slot: 0 }, { t: 'pick', seat: 1, slot: 1 }, { t: 'next', at: T0 }, { t: 'place', seat: 0, x: 11, y: 11, rot: 0 }])
    expect(st.placed.map((p) => p.id)).toEqual([2])
  })
  test('작은 폭탄은 1칸, 큰 폭탄은 5×5를 지운다', () => {
    const base = mk(2)
    const placed = [{ id: 1, item: 'crate' as const, x: 10, y: 10, rot: 0, by: 1 }, { id: 2, item: 'crate' as const, x: 11, y: 10, rot: 0, by: 1 }, { id: 3, item: 'crate' as const, x: 13, y: 12, rot: 0, by: 1 }]
    const boom = (item: 'tnt' | 'megabomb', x: number, y: number) => {
      let st: MatchState = { ...base, placed, nextId: 4, box: [{ item, by: null }, { item: 'crate', by: null }, { item: 'crate', by: null }] }
      st = feed(st, [{ t: 'pick', seat: 0, slot: 0 }, { t: 'pick', seat: 1, slot: 1 }, { t: 'next', at: T0 }, { t: 'place', seat: 0, x, y, rot: 0 }])
      return st.placed.map((p) => p.id)
    }
    expect(boom('tnt', 10, 10)).toEqual([2, 3])
    expect(boom('megabomb', 11, 11)).toEqual([])
    expect(boom('megabomb', 9, 9)).toEqual([3])
  })
  test('달리기: 입력을 재생해 결과를 정하고, 입력 없는 좌석은 실패', () => {
    let st = feed(mk(3), [{ t: 'next', at: T0 }, { t: 'next', at: T0 + 1 }])
    expect(st.phase).toBe('run')
    st = feed(st, [{ t: 'run', seat: 0, input: goalRun() }, { t: 'run', seat: 1, input: deadRun() }])
    expect(st.results[0]?.end).toBe('goal')
    expect(st.results[1]?.end).toBe('dead')
    expect(apply(st, { t: 'run', seq: st.seq + 1, seat: 0, input: goalRun() }).ok).toBe(false)
    st = feed(st, [{ t: 'next', at: T0 + 2 }])
    expect(st.phase).toBe('score')
    // 3명 중 1명 골인: 골인 10 + 첫 2 + 혼자 6
    expect(st.score).toEqual([18, 0, 0])
  })
  test('목표 점수에 닿으면 판 끝, 점수표를 낸다', () => {
    let st = mk(2, { goal: 30 })
    st = { ...st, score: [25, 0] }
    st = feed(st, [{ t: 'next', at: T0 }, { t: 'next', at: T0 }, { t: 'run', seat: 0, input: goalRun() }, { t: 'next', at: T0 }])
    expect(st.score).toEqual([35, 0])
    expect(finalReport(st)).toBeNull()
    st = feed(st, [{ t: 'next', at: T0 }])
    expect(st.phase).toBe('over')
    expect(finalReport(st)).toEqual({ scores: [35, 0], rounds: 1 })
  })
  test(`${MAX_ROUNDS}라운드면 끝, 연습은 끝없이`, () => {
    const st = { ...mk(2), round: MAX_ROUNDS, phase: 'score' as const }
    expect(feed(st, [{ t: 'next', at: T0 }]).phase).toBe('over')
    const p = { ...mk(1, { practice: true }), round: MAX_ROUNDS, phase: 'score' as const, score: [999] }
    expect(feed(p, [{ t: 'next', at: T0 }]).phase).toBe('pick')
  })
  test('같은 사건 열이면 같은 상태', () => {
    const evs: NewEvent[] = [
      { t: 'pick', seat: 2, slot: 1 }, { t: 'next', at: T0 + 5 }, { t: 'place', seat: 0, x: 15, y: 9, rot: 0 },
      { t: 'next', at: T0 + 9 }, { t: 'run', seat: 1, input: goalRun() }, { t: 'next', at: T0 + 50 },
    ]
    expect(feed(mk(3), evs)).toEqual(feed(mk(3), evs))
  })
})

describe('라운드 점수', () => {
  const g = (t: number) => ({ end: 'goal' as const, t, by: null })
  const d = (by: number | null) => ({ end: 'dead' as const, t: 10, by })
  test('모두 골인이나 모두 실패면 아무도 점수 없음(함정 포함)', () => {
    expect(scoreRound([g(5), g(6)], 2).void).toBe(true)
    const r = scoreRound([d(1), d(0), null], 3)
    expect(r.void).toBe(true)
    expect(r.trap).toEqual([0, 0, 0])
  })
  test('첫 골인(같으면 모두)·혼자 골인은 3명 이상만', () => {
    expect(scoreRound([g(5), d(null)], 2).goal).toEqual([10, 0])
    expect(scoreRound([g(5), d(null)], 2).solo).toEqual([0, 0])
    const r = scoreRound([g(5), g(5), d(null), g(9)], 4)
    expect(r.first).toEqual([2, 2, 0, 0])
    expect(r.solo).toEqual([0, 0, 0, 0])
    expect(scoreRound([d(null), g(5), d(null)], 3).solo).toEqual([0, 6, 0])
  })
  test('함정: 남을 죽이면 2점, 라운드당 6점까지, 자기 함정은 0', () => {
    const r = scoreRound([g(5), d(0), d(0), d(0), d(1)], 5)
    expect(r.trap).toEqual([6, 2, 0, 0, 0])
    expect(scoreRound([g(5), d(1), d(null)], 3).trap).toEqual([0, 0, 0])
  })
  test('사후 골인(v13): 골인 대신 6점, 첫·혼자 덤은 없고, 죽인 사람의 함정 점수는 남는다', () => {
    const p = (by: number | null) => ({ end: 'goal' as const, t: 3, by, post: true as const })
    const r = scoreRound([p(2), d(null), g(9)], 3)
    expect(r.post).toEqual([6, 0, 0])
    expect(r.goal).toEqual([0, 0, 10])
    expect(r.first).toEqual([0, 0, 2])
    expect(r.solo).toEqual([0, 0, 0])
    expect(r.trap).toEqual([0, 0, 2])
    // 사후 골인만 혼자: 혼자 골인 덤 없음, 모두 사후 골인이면 무효
    expect(scoreRound([p(1), d(null), d(null)], 3).solo).toEqual([0, 0, 0])
    expect(scoreRound([p(1), p(0)], 2).void).toBe(true)
  })
  test('역전(v13): 라운드 전 1등보다 20점 이상 뒤진 사람이 골인하면 8점', () => {
    const r = scoreRound([g(5), g(6), d(null)], 3, [30, 10, 5])
    expect(r.comeback).toEqual([0, 8, 0])
    expect(scoreRound([g(5), g(6), d(null)], 3, [30, 11, 5]).comeback).toEqual([0, 0, 0])
  })
  test('금화(v13): 가진 채 골인하면 하나에 6점, 3개까지', () => {
    const c = (n: number) => ({ end: 'goal' as const, t: 5, by: null, coins: Array.from({ length: n }, (_, i) => i + 1) })
    const r = scoreRound([c(1), c(5), d(null)], 3)
    expect(r.coin).toEqual([6, 18, 0])
    expect(roundTotal(r, 1)).toBe(10 + 2 + 18)
    expect(ROUND_MAX).toBe(50)
  })
  test('순위: 같은 점수는 같은 등수', () => {
    expect(ranks([10, 30, 10, 5])).toEqual([2, 1, 2, 4])
  })
})

describe('줍는 것(v13)', () => {
  const runRound = (placed: MatchState['placed'], inputs: number[][]) => {
    let st: MatchState = { ...mk(3), placed, nextId: 100 }
    st = feed(st, [{ t: 'next', at: T0 }, { t: 'next', at: T0 }])
    st = feed(st, inputs.map((input, seat) => ({ t: 'run' as const, seat, input })))
    return feed(st, [{ t: 'next', at: T0 }])
  }
  test('금화: 가진 채 골인하면 점수를 받고 사라진다, 가진 채 죽으면 죽은 자리로 옮겨진다', () => {
    const won = runRound([{ id: 50, item: 'coin', x: 10, y: 15, rot: 0, by: 1 }], [goalRun(), [KEY_X, 1], [KEY_X, 1]])
    expect(won.history[0].coin).toEqual([6, 0, 0])
    expect(won.placed).toEqual([])
    // 걸어가 주운 뒤 기권: 기권한 칸(10, 15)으로
    const lost = runRound([{ id: 50, item: 'coin', x: 9, y: 15, rot: 0, by: 1 }], [[KEY_X, 1], [KEY_R, 40, KEY_X, 1], [KEY_X, 1]])
    expect(lost.results[1]).toMatchObject({ coins: [50], drop: [10, 15] })
    expect(lost.placed).toEqual([{ id: 50, item: 'coin', x: 10, y: 15, rot: 0, by: 1 }])
  })
  test('로켓 배낭·모래시계는 누가 주우면 다음 라운드에 없다', () => {
    const st = runRound([{ id: 50, item: 'jetpack', x: 5, y: 15, rot: 0, by: 1 }, { id: 51, item: 'watch', x: 30, y: 2, rot: 0, by: 1 }], [goalRun(), [KEY_R, 20, KEY_X, 1], [KEY_X, 1]])
    expect(st.placed.map((p) => p.id)).toEqual([51])
  })
})

describe('무너지는 블록(v9)', () => {
  test('무너지는 다리 맵은 블록을 깔고 시작하고, 밟혀 부서진 블록은 다음 라운드에도 없다', () => {
    let st = mk(2, { map: 'bridge' })
    const n0 = getMap('bridge').bricks.length
    expect(n0).toBeGreaterThan(50)
    expect(st.placed.length).toBe(n0)
    expect(st.placed.every((p) => p.item === 'brick' && p.by === -1)).toBe(true)
    st = feed(st, [{ t: 'next', at: T0 }, { t: 'next', at: T0 }])
    expect(st.phase).toBe('run')
    const rle = botRun(buildWorld(getMap('bridge'), st.placed)).rle
    st = feed(st, [{ t: 'run', seat: 0, input: rle }, { t: 'run', seat: 1, input: [KEY_X, 1] }, { t: 'next', at: T0 }])
    expect(st.phase).toBe('score')
    expect(st.results[0]?.end).toBe('goal')
    // v12: 한 번 지나간 것으로는 부서지지 않고 밟힌 수만 남는다
    expect(st.placed.length).toBe(n0)
    expect(st.placed.some((p) => p.hits === 1)).toBe(true)
    // 같은 길을 세 라운드 지나가면 그 블록들이 부서져 다음 라운드에도 없다
    for (let r = 2; r <= 3; r++) {
      st = feed(st, [{ t: 'next', at: T0 }])
      while (st.phase !== 'run') st = feed(st, [{ t: 'next', at: T0 }])
      expect(st.round).toBe(r)
      st = feed(st, [{ t: 'run', seat: 0, input: rle }, { t: 'run', seat: 1, input: [KEY_X, 1] }, { t: 'next', at: T0 }])
      expect(st.phase).toBe('score')
    }
    expect(st.placed.length).toBeLessThan(n0)
    const left = st.placed.length
    st = feed(st, [{ t: 'next', at: T0 }])
    expect(st.round).toBe(4)
    expect(st.placed.length).toBe(left)
  })
})

