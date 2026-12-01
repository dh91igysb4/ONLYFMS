import { describe, expect, test } from 'vitest'
import { HINT_PENALTY, judge, logic, MAX_TRIES, normalizeWord, selectPool, type Action, type Puzzle, type State } from './logic.ts'
import { MATCHES, type Match, type Player, type SlotCode } from './data.ts'

const ctx = { now: 0, startedAt: 0, deadline: null }
const round2 = (n: number) => Math.round(n * 100) / 100
const SLOTS: SlotCode[] = ['GK', 'RB', 'RCB', 'LCB', 'LB', 'CDM', 'CM', 'CAM', 'RW', 'LW', 'CF']
const NAMES = ['NEUER', 'KANE', 'VAN DIJK', "O'SHEA", 'WERNER', 'MULLER', 'ABBA', 'ZIDANE', 'HENRY', 'PIRES', 'VIEIRA']
const players: Player[] = NAMES.map((shirtName, i) => ({
  slot: SLOTS[i], shirt: i + 1, shirtName, nameKo: `선수${i}`, captain: i === 0, goals: 0,
  hint: i % 2 === 0 ? { kind: 'club', name: `CLUB-${i}` } : { kind: 'nation', iso: 'gb-eng', name: `NATION-${i}` },
}))
const P: Puzzle = {
  key: 'm999-home',
  match: {
    id: 'm999', date: '2000-01-01', comp: '월드컵', stage: '결승', homeGoals: 1, awayGoals: 0, note: '',
    homeName: '가', awayName: '나', homeKit: ['#fff', '#000'], awayKit: ['#000', '#fff'],
  },
  side: 'home', formation: '4-4-2', players,
}
const idx = (n: string) => NAMES.indexOf(n)
const g = (slot: number, word: string): Action => ({ type: 'guess', slot, word })
const h = (slot: number): Action => ({ type: 'hint', slot })

function run(...actions: (Action | { type: 'give_up' })[]): State {
  let s = logic.initState(P, ctx)
  for (const a of actions) {
    const r = logic.apply(P, s, a, ctx)
    if ('error' in r) throw new Error(r.error)
    s = r.state
  }
  return s
}
const err = (s: State, a: Action | { type: 'give_up' }) => {
  const r = logic.apply(P, s, a, ctx)
  return 'error' in r ? r.error : null
}
const wrongTry = (slot: number) => g(slot, 'Q'.repeat(players[slot].shirtName.replace(/[^A-Z]/g, '').length))

describe('missing-11 judge', () => {
  test('judge 기본', () => {
    expect(judge('WERNER', 'WERNER')).toEqual(['g', 'g', 'g', 'g', 'g', 'g'])
    // W-E-R-N-E-R vs H-A-V-E-R-T: E는 정답에 있지만 자리 다름(y), R도 자리 다름(y)
    expect(judge('WERNER', 'HAVERT')).toEqual(['x', 'x', 'x', 'y', 'y', 'x'])
  })
  test('겹치는 글자는 정답 개수만큼만 색칠', () => {
    expect(judge('KANE', 'KKKK')).toEqual(['g', 'x', 'x', 'x'])
    expect(judge('ABBA', 'BBBB')).toEqual(['x', 'g', 'g', 'x'])
  })
})

describe('missing-11 입력', () => {
  test('입력 정규화와 글자 수 거절', () => {
    expect(normalizeWord('müller')).toBe('MULLER')
    const s = run()
    const e = err(s, g(idx('KANE'), 'kan'))
    expect(e).toMatch(/4글자를 넣어 주세요/)
    const r = logic.apply(P, s, g(idx('KANE'), 'kan'), ctx)
    expect('error' in r).toBe(true)
    expect(s.cells[idx('KANE')].tries).toEqual([])
  })
  test('기호는 고정, 입력 글자에서 빠짐', () => {
    const v = idx('VAN DIJK')
    expect(logic.publicState(run()).cells[v].mask).toBe('... ....')
    expect(logic.publicState(run()).cells[idx("O'SHEA")].mask).toBe(".'....")
    expect(run(g(v, 'vandijk')).cells[v].status).toBe('solved')
    expect(run(g(v, 'van dijk')).cells[v].status).toBe('solved')
  })
  test('6번 틀리면 failed, 맞히면 solved', () => {
    const k = idx('KANE')
    let acts: Action[] = Array.from({ length: MAX_TRIES - 1 }, () => g(k, 'ABCD'))
    expect(run(...acts).cells[k].status).toBe('open')
    expect(run(...acts, g(k, 'ABCD')).cells[k].status).toBe('failed')
    expect(run(...acts, g(k, 'kane')).cells[k].status).toBe('solved')
    expect(run(g(k, 'kane')).cells[k].tries[0].colors).toEqual(['g', 'g', 'g', 'g'])
  })
})

describe('missing-11 힌트', () => {
  test('칸마다 한 번, 다른 칸은 가려짐', () => {
    const k = idx('KANE')
    const s = run(h(k))
    const pub = logic.publicState(s)
    expect(pub.cells[k].hint).toEqual(players[k].hint)
    expect(pub.cells.filter((_, i) => i !== k).every((c) => c.hint === null)).toBe(true)
    expect(pub.hintsUsed).toBe(1)
    expect(err(s, h(k))).toMatch(/이미 힌트/)
    expect(err(run(), h(11))).not.toBeNull()
    expect(HINT_PENALTY).toBe(0.5)
  })
})

describe('missing-11 거절', () => {
  test('끝난 칸·끝난 판은 거절', () => {
    const k = idx('KANE')
    const solved = run(g(k, 'KANE'))
    expect(err(solved, g(k, 'KANE'))).toMatch(/이미 맞힌/)
    expect(err(solved, h(k))).not.toBeNull()
    const failed = run(...Array.from({ length: MAX_TRIES }, () => g(k, 'ABCD')))
    expect(err(failed, g(k, 'KANE'))).not.toBeNull()
    expect(err(failed, h(k))).not.toBeNull()
    const gone = run({ type: 'give_up' })
    expect(err(gone, g(idx('HENRY'), 'HENRY'))).not.toBeNull()
    expect(err(gone, h(idx('HENRY')))).not.toBeNull()
    expect(err(gone, { type: 'give_up' })).not.toBeNull()
  })
  test('알 수 없는 행동과 잘못된 입력', () => {
    expect(err(run(), { type: 'zzz' } as never)).not.toBeNull()
    expect(err(run(), g(-1, 'KANE'))).not.toBeNull()
    expect(err(run(), { type: 'guess', slot: 0, word: 5 } as never)).not.toBeNull()
  })
})

describe('missing-11 점수', () => {
  test('11명 중 4명 맞힘·힌트 1', () => {
    const s = run(g(idx('KANE'), 'KANE'), g(idx('WERNER'), 'WERNER'), g(idx('ABBA'), 'ABBA'), g(idx('HENRY'), 'HENRY'), h(idx('PIRES')))
    expect(logic.score(s, ctx)).toBe(round2((10 * 4) / 11 - 0.5))
    expect(logic.score(s, ctx)).toBe(3.14)
  })
  test('점수는 0 아래로 안 내려감', () => {
    expect(logic.score(run(h(0), h(1), h(2)), ctx)).toBe(0)
  })
  test('11명 모두 맞히면 10점', () => {
    expect(logic.score(run(...NAMES.map((n, i) => g(i, n))), ctx)).toBe(10)
  })
})

describe('missing-11 판 진행', () => {
  test('판 끝 조건', () => {
    expect(logic.isFinished(run(), ctx)).toBe(false)
    expect(logic.isFinished(run({ type: 'give_up' }), ctx)).toBe(true)
    const acts: Action[] = NAMES.map((n, i) => (i === 3 ? wrongTry(i) : g(i, n)))
    const nearly = run(...acts)
    expect(logic.isFinished(nearly, ctx)).toBe(false)
    const all = run(...NAMES.map((n, i) => g(i, n)))
    expect(logic.isFinished(all, ctx)).toBe(true)
    const withFail = run(...NAMES.flatMap((n, i) => (i === 3 ? Array.from({ length: MAX_TRIES }, () => wrongTry(i)) : [g(i, n)])))
    expect(logic.isFinished(withFail, ctx)).toBe(true)
  })
  test('actionCount = 전체 시도 수', () => {
    expect(logic.actionCount(run(g(0, 'ABCDE'), g(0, 'ABCDE'), g(1, 'KANE'), h(2)))).toBe(3)
  })
  test('publicState에 정답이 없다', () => {
    const k = idx('KANE')
    const s = run(g(k, 'KANE'), g(idx('WERNER'), 'ABCDEF'), h(idx('ZIDANE')))
    const json = JSON.stringify(logic.publicState(s))
    expect(json).toContain('KANE') // 맞힌 칸
    for (const n of ['NEUER', 'MULLER', 'HENRY', 'PIRES', 'VIEIRA', 'ABBA', 'VAN DIJK', "O'SHEA"]) expect(json).not.toContain(n)
    expect(json).not.toContain('WERNER') // 추측에 쓴 글자(ABCDEF)는 있어도 정답은 없다
    for (const i of [0, 1, 3, 5]) expect(json).not.toContain(`CLUB-${i}`)
    expect(json).not.toContain('NATION-3')
    expect(json).not.toContain('NATION-1')
    expect(json).not.toMatch(/Q\d/)
    expect(json).not.toContain('선수')
    expect(logic.publicState(s).cells[idx('ZIDANE')].hint).toEqual(players[idx('ZIDANE')].hint)
  })
  test('reveal은 11명의 이름', () => {
    const r = logic.reveal(P) as { players: { shirtName: string; nameKo: string }[] }
    expect(r.players).toHaveLength(11)
    expect(r.players[2]).toEqual({ shirtName: 'VAN DIJK', nameKo: '선수2' })
  })
})

describe('missing-11 pickPuzzle', () => {
  test.skipIf(MATCHES.length === 0)('옵션과 키', () => {
    for (const r of [0, 0.3, 0.7, 0.99]) {
      const p = logic.pickPuzzle(() => r, { competition: 'intl' })
      expect(['월드컵', '유로']).toContain(p.match.comp)
      expect(p.key).toMatch(/^m\d{3}-(home|away)$/)
      expect(logic.puzzleKey(p)).toBe(p.key)
      expect(p.players).toHaveLength(11)
      expect('home' in p.match).toBe(false)
    }
    const all = logic.pickPuzzle(() => 0.5, {})
    expect(all.key).toMatch(/^m\d{3}-(home|away)$/)
    // 빈 풀이면 전체로
    expect(logic.pickPuzzle(() => 0.5, { competition: 'nope' }).players).toHaveLength(11)
  })
  test.skipIf(MATCHES.length === 0)('home/away 모두 나올 수 있다', () => {
    const sides = new Set(Array.from({ length: 50 }, (_, i) => logic.pickPuzzle(() => i / 50, {}).side))
    expect(sides.size).toBe(2)
  })
  test.skipIf(MATCHES.length === 0)('excluded(playable false) 쪽은 절대 뽑히지 않고 반대쪽은 뽑힌다', () => {
    const bad = MATCHES.flatMap((m) => (['home', 'away'] as const).filter((s) => !m[s].playable).map((s) => `${m.id}-${s}`))
    const good = MATCHES.flatMap((m) => (['home', 'away'] as const).filter((s) => m[s].playable).map((s) => `${m.id}-${s}`))
    expect(bad).toContain('m154-away')
    expect(good).toContain('m154-home')
    const seen = new Set<string>()
    for (let i = 0; i < 4000; i++) {
      for (const options of [{} as Record<string, string>, { competition: 'league' }]) seen.add(logic.pickPuzzle(() => i / 4000, options).key)
    }
    for (const k of bad) expect(seen.has(k)).toBe(false)
    expect(seen.has('m154-home')).toBe(true)
    // rng 한 번만 쓰는 균등 선택: 모든 playable 쌍이 나온다
    expect(seen.size).toBe(good.length)
  })
})

describe('missing-11 난이도 옵션', () => {
  test('logic.version 3', () => expect(logic.version).toBe(3))

  const keysOf = (pred: (m: Match, s: 'home' | 'away') => boolean) =>
    MATCHES.flatMap((m) => (['home', 'away'] as const).filter((s) => m[s].playable && pred(m, s)).map((s) => `${m.id}-${s}`))
  const sweep = (options: Record<string, string>) => {
    const seen = new Set<string>()
    for (let i = 0; i < 4000; i++) seen.add(logic.pickPuzzle(() => i / 4000, options).key)
    return seen
  }

  test.skipIf(MATCHES.length === 0)('tier hard: hard 팀만, hard 팀 전부 도달', () => {
    const hard = keysOf((m, s) => m[s].tier === 'hard')
    expect(hard.length).toBeGreaterThan(100)
    expect([...sweep({ tier: 'hard' })].sort()).toEqual([...hard].sort())
  })

  test.skipIf(MATCHES.length === 0)('대회 + 난이도를 함께 거른다', () => {
    const want = keysOf((m, s) => (m.comp === '월드컵' || m.comp === '유로') && m[s].tier === 'easy')
    expect([...sweep({ competition: 'intl', tier: 'easy' })].sort()).toEqual([...want].sort())
  })

  test.skipIf(MATCHES.length === 0)('이상한 난이도 값은 전체', () => {
    expect(sweep({ tier: 'x' }).size).toBe(keysOf(() => true).length)
  })

  const team = (tier: 'easy' | 'normal' | 'hard', playable = true) => ({ ...MATCHES[0].home, tier, playable })
  const fake = (id: string, comp: Match['comp'], home: 'easy' | 'normal' | 'hard', away: 'easy' | 'normal' | 'hard'): Match =>
    ({ ...MATCHES[0], id, comp, home: team(home), away: team(away) })

  test.skipIf(MATCHES.length === 0)('조합이 비면 대회만, 대회도 비면 전체 playable', () => {
    const ms = [fake('a', '월드컵', 'easy', 'easy'), fake('b', 'EPL', 'hard', 'normal')]
    const keys = (o: Record<string, string>) => selectPool(ms, o).map(({ m, side }) => `${m.id}-${side}`).sort()
    expect(keys({ competition: 'intl', tier: 'hard' })).toEqual(['a-away', 'a-home'])
    expect(keys({ competition: 'europe', tier: 'hard' })).toEqual(['b-home'])
    expect(keys({ competition: 'europe', tier: 'normal' })).toEqual(['b-away'])
    expect(keys({ competition: 'league', tier: 'easy' })).toEqual(['b-away', 'b-home'])
  })
})


describe('missing-11 옵션 표시', () => {
  test('옵션 이름이 숨겨지므로 대회·난이도의 "전체" 글자가 서로 달라야 한다', async () => {
    const { manifest } = await import('./manifest.ts')
    const labels = (manifest.options ?? []).map((o) => o.choices.find((c) => c.value === o.default)?.label)
    expect(new Set(labels).size).toBe(labels.length)
  })
})
