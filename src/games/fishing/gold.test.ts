// 낚시 경제 고정 검사. 데이터·가격이 바뀌어 진행 속도가 목표에서 벗어나면 실패한다.
// 목표(사용자 결정 2026-11-25, 설계 2026-11-25-fishing-sell-decay-design.md): 하루 1시간 하는 사람이 낚시 장비·해금을 다 사는 데 약 30일(지금 기록은 지역 가격 보정 v27 뒤 약 24일).
// 밸리 경제 개편(설계 2026-12-03-valley-economy-design.md §2 실패 조건 1, §8.2)부터 수입이 활동 한도를 받는다. 한도 기준 기록은 맨 아래 describe.
// 낚시 수입은 사이트 하루 상한을 받지 않고, 판매 마릿수 감쇠(SELL_DECAY: 하루 150마리 100% → 150마리 50% → 150마리 20% → 5%)를 받는다.
// 기존 장비·해금 13개는 그대로, 그 뒤 품목은 장비 ×1.6·지역 해금 ×2.2(갯벌 제외)로 올렸다.
// 기록 값(하루 1·2·3·5·10시간 = 24.3 / 17.2 / 16.0 / 14.8 / 12.2일, 한도 없음)은 econSim 가정(성공률 80%, 사면 바로 산다)에 기댄다.
import { describe, expect, it } from 'vitest'
import { ECON_CALIBRATION, REF } from '../economy.ts'
import { AREAS, BAGS, CHALLENGES, DEFAULT_AREAS, RODS, SELL_DECAY, SPECIES, TACKLES, UNLOCKS, type AreaId, type TackleId } from './data.ts'
import { BUY_ORDER, buffsAt, decayedIncome, hourlyIncome, openFraction, simulate, totalSinks } from './econSim.ts'
import { decayedSale, sellPrice } from './logic.ts'
import { M1_FIXTURE, TMP_DEEP, TMP_FLAT, TMP_MYTH, withTempData } from './testFixtures.ts'

const plain = simulate()
/** 하루 1시간 + 판매 마릿수 감쇠 */
const daily = simulate(BUY_ORDER, { hoursPerDay: 1 })
const at = (ms: typeof plain, label: string) => ms.find((m) => m.label === label)!

describe('REF (지갑 설계 §4)', () => {
  it('2단계 낚싯대·마을 물가·20칸 기대 수입이 REF ±25% (계산값 21,494, 어종 확장 v19)', () => {
    const v = hourlyIncome('village', 'shore', { rodTier: 2, bagTier: 1, equipped: [] })
    expect(Math.abs(v - 21_494) / 21_494).toBeLessThan(0.01)
    expect(Math.abs(v - REF) / REF).toBeLessThan(0.25)
  })
})

describe('장비 가격', () => {
  it('기존 장비·해금 가격은 그대로다', () => {
    expect(RODS.filter((r) => r.tier <= 4).map((r) => r.price)).toEqual([0, 1500, 8000, 40000])
    expect(BAGS.filter((b) => b.tier <= 3).map((b) => b.price)).toEqual([0, 800, 5000])
    expect(TACKLES.map((t) => [t.id, t.price])).toEqual([['cork', 1000], ['trap', 1500], ['barbed', 2000], ['spinner', 1500], ['curious', 5000]])
    expect(UNLOCKS.lake!.price).toBe(5000)
    expect(UNLOCKS.cave!.price).toBe(15000)
    expect(UNLOCKS.island!.price).toBe(50000)
  })
  it('고급 장비: 5·6단계 낚싯대, 50·60칸 가방. 단계가 오를수록 비싸고 효과는 조금씩만 는다', () => {
    expect(RODS.map((r) => r.tier)).toEqual([1, 2, 3, 4, 5, 6])
    expect(BAGS.map((b) => b.size)).toEqual([20, 30, 40, 50, 60])
    for (let i = 1; i < RODS.length; i++) {
      expect(RODS[i].price).toBeGreaterThan(RODS[i - 1].price)
      expect(RODS[i].barBonus).toBeGreaterThan(RODS[i - 1].barBonus)
      expect(RODS[i].biteScale).toBeLessThanOrEqual(RODS[i - 1].biteScale)
    }
    // 바는 미니게임 균형을 깨지 않게 거의 늘리지 않는다(4단계 0.45에서 +0.05까지)
    expect(RODS[5].barBonus).toBeLessThanOrEqual(0.5)
  })
  it('고급 낚싯대가 필요한 곳: 난파선 어종·신화를 뺀 모든 어종은 4단계 이하, 난파선 어종은 5 이상, 용왕 6', () => {
    for (const s of SPECIES) if (s.rarity !== 'mythic' && s.area !== 'wreck') expect(s.minRod, s.id).toBeLessThanOrEqual(4)
    for (const s of SPECIES) if (s.area === 'wreck') expect(s.minRod, s.id).toBeGreaterThanOrEqual(5)
    expect(SPECIES.filter((s) => s.rarity === 'mythic').map((s) => [s.id, s.minRod])).toEqual([['imugi', 5], ['white-dragon', 5], ['dragon-king', 6]])
  })
  it('후반 가격(v15): 장비 ×1.6, 지역 해금 ×2.2, 갯벌은 그대로', () => {
    expect(RODS.filter((r) => r.tier >= 5).map((r) => r.price)).toEqual([448_000, 992_000])
    expect(BAGS.filter((b) => b.tier >= 4).map((b) => b.price)).toEqual([80_000, 160_000])
    expect(['tideflat', 'swamp', 'summit', 'wreck'].map((a) => UNLOCKS[a as AreaId]!.price)).toEqual([30_000, 132_000, 264_000, 330_000])
  })
  it('총액(낚싯대·가방·찌·해금, 순간이동 제외)', () => {
    expect(totalSinks()).toBe(2_572_300)
  })
})

describe('진행 시뮬레이션 (감쇠 없음)', () => {
  it('BUY_ORDER는 모든 품목을 한 번씩 산다', () => {
    expect(plain).toHaveLength(RODS.length - 1 + BAGS.length - 1 + TACKLES.length + Object.keys(UNLOCKS).length)
    expect(plain.reduce((a, m) => a + m.price, 0)).toBe(totalSinks())
  })
  it('첫 업그레이드는 1시간 안', () => {
    expect(plain[0].atHours).toBeLessThan(1)
  })
  it('기존 장비·해금은 지금 속도 그대로(4시간 안에 다 산다)', () => {
    expect(at(plain, '가시 바늘').atHours).toBeLessThan(4)
  })
  it('감쇠가 없으면 전부 다 사기까지 약 22.1시간(±20%, 몰아서 하는 경우의 참고값, 어종 확장 v19)', () => {
    const h = plain[plain.length - 1].atHours
    expect(h).toBeGreaterThan(22.1 * 0.8)
    expect(h).toBeLessThan(22.1 * 1.2)
  })
  it('기존 품목 13개(유리섬유 … 가시 바늘)의 구매 시각(기록 값, 지역 가격 보정 v27에서 다시 잼)', () => {
    expect(plain.slice(0, 13).map((m) => +m.atHours.toFixed(2))).toEqual([0.12, 0.16, 0.37, 0.63, 0.67, 1.05, 1.14, 1.23, 1.85, 2.48, 2.49, 2.51, 2.53])
    expect(daily.slice(0, 13).map((m) => +m.atDay.toFixed(2))).toEqual([0.12, 0.16, 0.37, 0.63, 0.67, 1.14, 1.23, 1.31, 2.02, 2.65, 2.66, 2.68, 2.7])
    expect(plain[12].label).toBe('가시 바늘')
    expect(plain.slice(13, 15).map((m) => m.label)).toEqual(['갯벌 해금', '늪지 해금'])
  })
  it('고급 장비는 살 때마다 시간당 수입이 오른다(새 지역 해금은 오르거나 같다 — 버는 곳이 아니라 갈 곳이 늘어서)', () => {
    const i = plain.findIndex((m) => m.label === '가시 바늘')
    for (let k = i + 1; k < plain.length; k++) {
      if (plain[k].label.endsWith('해금')) expect(plain[k].incomeAfter, plain[k].label).toBeGreaterThanOrEqual(plain[k - 1].incomeAfter)
      else expect(plain[k].incomeAfter, plain[k].label).toBeGreaterThan(plain[k - 1].incomeAfter)
    }
  })
})

describe('하루 1시간 + 판매 마릿수 감쇠', () => {
  it('전부 다 사기까지 약 25일(21~31일 안, 어종 확장 v19 목표)', () => {
    const d = daily[daily.length - 1].atDay
    expect(d).toBeGreaterThan(21)
    expect(d).toBeLessThan(31)
  })
  it('3주 안에 다 사지 못한다, 기존 장비는 일주일 안', () => {
    expect(daily[daily.length - 1].atDay).toBeGreaterThan(21)
    expect(at(daily, '가시 바늘').atDay).toBeLessThan(7)
  })
})

describe('하루 여러 시간 + 판매 마릿수 감쇠 (기록, ±5%)', () => {
  const memo = new Map<number, number>()
  const daysFor = (h: number) => {
    if (!memo.has(h)) memo.set(h, simulate(BUY_ORDER, { hoursPerDay: h }).at(-1)!.atDay)
    return memo.get(h)!
  }
  const near = (v: number, want: number) => expect(Math.abs(v - want) / want, `${v} vs ${want}`).toBeLessThan(0.05)
  // 지역 가격 보정(v27, 경제 설계 r4: 섬·갯벌·산정 일반 50종 인상)으로 다시 잼. 그 전 25.1 / 17.7 / 16.3 / 15.1 / 13.0일
  it('하루 1·2·3·5·10시간 = 24.3 / 17.2 / 16.0 / 14.8 / 12.2일', () => {
    near(daysFor(1), 24.26)
    near(daysFor(2), 17.18)
    near(daysFor(3), 16.04)
    near(daysFor(5), 14.77)
    near(daysFor(10), 12.2)
  })
  it('오래 할수록 빠르지만 하루 10시간도 12일 넘게 걸린다(어종 확장 v19 전에는 2주)', () => {
    expect(daysFor(1)).toBeGreaterThan(daysFor(3))
    expect(daysFor(3)).toBeGreaterThan(daysFor(10))
    expect(daysFor(10)).toBeGreaterThan(12)
  })
})

describe('시뮬레이션 감쇠 = 실제 판매 감쇠(logic.decayedSale)', () => {
  it('정수 마릿수에서 decayedIncome(반올림 없음)과 decayedSale(물고기마다 반올림)이 마리당 0.5 JWD 안에서 같다', () => {
    const f = { id: 901, origin: 'normal' as const, species: 'mackerel', sizeCm: 40, perfect: false }
    const per = sellPrice(f)
    for (const before of [0, 100, 149, 150, 299, 300, 449, 450, 800]) {
      for (const n of [1, 3, 40]) {
        const want = decayedSale(Array.from({ length: n }, () => f), [], before).earned
        const got = decayedIncome(n, per, before)
        expect(Math.abs(got - want), `before ${before} n ${n}`).toBeLessThanOrEqual(n * 0.5)
      }
    }
  })
  it('SELL_DECAY 모양: 150마리마다 100 → 50 → 20 → 5%', () => {
    expect(SELL_DECAY).toEqual([[150, 100], [300, 50], [450, 20], [Infinity, 5]])
  })
})

// ---------------------------------------------------------------- 낚시 5부 M1: 물때 자리·지역 최소 낚싯대·신화 버프

describe('시뮬레이션 확장 (합성 지역)', () => {
  withTempData(M1_FIXTURE)
  const gear = { rodTier: 4 as const, bagTier: 3 as const, equipped: [] }

  it('물때 자리는 열린 비율(8/24)만 그 자리, 나머지는 같은 지역 첫 늘 열린 자리로 섞는다', () => {
    expect(openFraction(TMP_FLAT, 'gully')).toBeCloseTo(8 / 24, 6)
    expect(openFraction(TMP_FLAT, 'bank')).toBe(1)
    const mixed = hourlyIncome(TMP_FLAT, 'gully', gear)
    const bank = hourlyIncome(TMP_FLAT, 'bank', gear)
    expect(mixed).toBeGreaterThan(bank) // 갯골에는 더 비싼 짱뚱이가 있다
    // 갯골만 열린 시간에 섞이므로, 늘 갯골에 있는 것보다는 적게 번다: mixed = bank + 1/3 × (갯골 - bank)
    const gullyGain = (mixed - bank) / (8 / 24)
    expect(gullyGain).toBeGreaterThan(0)
    expect(mixed).toBeLessThan(bank + gullyGain * 0.5)
  })
  it('지역 최소 낚싯대보다 낮으면 수입 0', () => {
    expect(hourlyIncome(TMP_DEEP, 'abyss', gear)).toBe(0)
    expect(hourlyIncome(TMP_DEEP, 'abyss', { ...gear, rodTier: 5 })).toBeGreaterThan(0)
  })
  it('이무기의 비늘은 입질만큼, 용왕의 여의주는 판매가(×1.08)만큼 수입을 올린다; 백룡의 숨결은 그대로', () => {
    const base = hourlyIncome('village', 'shore', gear)
    expect(hourlyIncome('village', 'shore', { ...gear, buffs: ['dragon-pearl'] }) / base).toBeCloseTo(1.08, 6)
    expect(hourlyIncome('village', 'shore', { ...gear, buffs: ['imugi-scale'] })).toBeGreaterThan(base)
    expect(hourlyIncome('village', 'shore', { ...gear, buffs: ['dragon-breath'] })).toBe(base)
  })
  it('buffsAt: 신화 지역이 열리고 낚싯대가 신화 minRod 이상이면 얻었다고 본다(백룡의 숨결 제외)', () => {
    const base: AreaId[] = ['village', 'river', 'forest']
    expect(buffsAt(base, 6)).toEqual([])
    expect(buffsAt([...base, TMP_MYTH], 4)).toEqual([])
    expect(buffsAt([...base, TMP_MYTH], 5)).toEqual(['imugi-scale', 'dragon-pearl'])
  })
  it('기존 여섯 지역에는 신화가 없어 버프 없이 그대로(buffsAt 빈 목록)', () => {
    expect(buffsAt(['village', 'river', 'forest', 'lake', 'cave', 'island'], 6)).toEqual([])
  })
})

// ---------------------------------------------------------------- 낚시 5부 M2: 갯벌·늪지
describe('갯벌·늪지 수입 (40칸, 회전+호기심, 얻을 수 있는 신화 버프 포함)', () => {
  const gear = (rodTier: 4 | 5 | 6) => ({ rodTier, bagTier: 3 as const, equipped: ['spinner', 'curious'] as TackleId[], buffs: buffsAt(['cave', 'tideflat', 'swamp'], rodTier) })
  // 어종 확장(v19)부터 해금 비용 순서(동굴 15,000 < 갯벌 30,000 < 늪지 132,000)와 같다. 그 전에는 갯골 < 용암, 수렁 ≤ 용암이었다
  it.each([4, 5, 6] as const)('낚싯대 %i: 동굴 용암 < 갯벌 갯골(물때 섞음) < 늪지 수렁', (rod) => {
    const lava = hourlyIncome('cave', 'cave3', gear(rod))
    const creek = hourlyIncome('tideflat', 'creek', gear(rod))
    expect(lava).toBeLessThan(creek)
    expect(creek).toBeLessThan(hourlyIncome('swamp', 'bog', gear(rod)))
  })
  // 갯벌은 지역 가격 보정(v27)으로 ×1.08: 그 전 87,600
  it('기록 값(±5%): 낚싯대 4에서 갯골 94,800 · 수렁 107,800(지역 가격 보정 v27)', () => {
    const near = (v: number, want: number) => expect(Math.abs(v - want) / want).toBeLessThan(0.05)
    near(hourlyIncome('tideflat', 'creek', gear(4)), 94_800)
    near(hourlyIncome('swamp', 'bog', gear(4)), 107_800)
  })
  it('이무기의 비늘은 늪지와 백골 낚싯대가 있어야 얻었다고 본다', () => {
    expect(buffsAt(['swamp'], 4)).toEqual([])
    expect(buffsAt(['tideflat'], 6)).toEqual([])
    expect(buffsAt(['swamp'], 5)).toEqual(['imugi-scale'])
  })
})


// ---------------------------------------------------------------- 낚시 5부 M3: 산정 호수·난파선 (최종 고정)
describe('산정 호수·난파선 수입과 최종 진행 (40칸, 회전+호기심, 얻을 수 있는 신화 버프 포함)', () => {
  const ALL: AreaId[] = ['village', 'river', 'forest', 'lake', 'cave', 'island', 'tideflat', 'swamp', 'summit', 'wreck']
  const gear = (rodTier: 4 | 5 | 6) => ({ rodTier, bagTier: 3 as const, equipped: ['spinner', 'curious'] as TackleId[], buffs: buffsAt(ALL, rodTier) })
  // 지역 가격 보정(v27, 경제 설계 r4)으로 산정 일반 ×4/3·고급 ×1.3·희귀 1,500G: 얼음 구멍 1.1 → 약 1.6배(난파선 심해와 거의 같다). 그 전 상한 1.4
  it('낚싯대 5: 산정 얼음 구멍 ≈ 동굴 용암 × 1.0~1.7, 난파선 심해 ≈ × 1.3~1.9, 심해 ≥ 얼음 구멍', () => {
    const lava = hourlyIncome('cave', 'cave3', gear(5))
    const ice = hourlyIncome('summit', 'ice', gear(5)) / lava
    const abyss = hourlyIncome('wreck', 'abyss', gear(5)) / lava
    expect(ice).toBeGreaterThanOrEqual(1.0)
    expect(ice).toBeLessThanOrEqual(1.7)
    expect(abyss).toBeGreaterThanOrEqual(ice)
    expect(abyss).toBeGreaterThanOrEqual(1.3)
    expect(abyss).toBeLessThanOrEqual(1.9)
  })
  it('난파선은 낚싯대 4로는 수입 0(들어갈 수 없다), 신화 버프 셋 중 시뮬레이션에 넣는 것은 비늘·여의주뿐', () => {
    expect(hourlyIncome('wreck', 'abyss', gear(4))).toBe(0)
    expect(buffsAt(ALL, 4)).toEqual([])
    expect(buffsAt(ALL, 5)).toEqual(['imugi-scale'])
    expect(buffsAt(ALL, 6)).toEqual(['imugi-scale', 'dragon-pearl'])
  })
  it('구매 순서: 기존 13개 → 갯벌 → 늪지 → 백골 → 산정 → 50칸 → 난파선 → 용왕 → 60칸', () => {
    expect(plain.slice(13).map((m) => m.label)).toEqual(['갯벌 해금', '늪지 해금', '백골 낚싯대', '산정 호수 해금', '가방 50칸', '난파선 앞바다 해금', '용왕의 낚싯대', '가방 60칸'])
  })
})

// ---------------------------------------------------------------- 도전과제 보너스가 낚시 수입 곡선을 따른다 (지갑 설계 §7.5)
// 사용자 요구(2026-11-24): 미니게임 JWD도 낚시처럼 자란다 — 도전과제 열 개를 다 깨면 ×5, 지역 가중.
// 비교: 지역 해금 시점마다 (1) 낚시 시간당 수입 / 처음 수입, (2) 그때까지 열린 지역의 과제를 다 깼다고 본 배율.
// 낚시는 끝에 약 ×13.7까지 자라고 보너스는 ×5에서 멈추므로 곱셈 성장을 로그로 정규화해 비교한다:
//   f = ln(낚시 비율) / ln(낚시 최종 비율), m = ln(배율) / ln(5). 해금 시점마다 |m − f| ≤ 0.15 (지금 최대 0.12, 낚시 데이터가 조금 바뀌어도 깨지지 않게 여유).
// 사용자 초안(마을·강·숲 20, 호수·동굴 40, 섬·갯벌·늪지 40, 산정·난파선 70)은 최대 차이 0.18(산 호수에서 앞섬)이라
// 호수 20 / 동굴 60, 산정 60 / 난파선 80으로 옮겨 0.12로 맞췄다(합 400 그대로).
describe('도전과제 보너스 = 낚시 수입 곡선 (로그 정규화)', () => {
  // 처음(대나무·20칸·기본 지역)의 가장 좋은 자리 수입. simulate는 구매 뒤 값만 주므로 따로 잰다(약 12,600)
  const start = Math.max(...DEFAULT_AREAS.flatMap((a) => AREAS.find((x) => x.id === a)!.spots.map((spot) => hourlyIncome(a, spot, { rodTier: 1, bagTier: 1, equipped: [] }))))
  const final = plain[plain.length - 1].incomeAfter
  const pctOf = (area: AreaId) => CHALLENGES.find((c) => c.area === area)?.freeBonusPct ?? 0
  const unlocks = plain.filter((m) => m.label.endsWith(' 해금'))
  const areaOfLabel = (label: string) => (Object.entries(UNLOCKS) as [AreaId, { name: string }][]).find(([id]) => label === `${AREAS.find((a) => a.id === id)!.name} 해금`)?.[0]

  it('해금 지점 일곱 곳을 모두 찾는다(지역 이름 = 라벨), 처음 수입 약 12,600(어종 확장 v19)', () => {
    expect(Math.abs(start - 12_586) / 12_586).toBeLessThan(0.01)
    expect(unlocks.map((m) => areaOfLabel(m.label))).toEqual(['lake', 'cave', 'island', 'tideflat', 'swamp', 'summit', 'wreck'])
  })
  it('해금 지점마다 |ln(배율)/ln 5 − ln(낚시 비율)/ln(최종 비율)| ≤ 0.15, 다 깨면 ×5', () => {
    let pct = DEFAULT_AREAS.reduce((a, id) => a + pctOf(id), 0)
    expect(pct).toBe(60)
    const rows: [string, number, number][] = []
    for (const m of unlocks) {
      pct += pctOf(areaOfLabel(m.label)!)
      const f = Math.log(m.incomeAfter / start) / Math.log(final / start)
      const g = Math.log((100 + pct) / 100) / Math.log(5)
      rows.push([m.label, +f.toFixed(3), +g.toFixed(3)])
    }
    expect(pct).toBe(400)
    for (const [label, f, g] of rows) expect(Math.abs(g - f), `${label}: 배율 ${g} vs 낚시 ${f}`).toBeLessThanOrEqual(0.15)
  })
  it('낚시 성장과 같은 방향: 동굴(낚시가 가장 크게 뛰는 곳)이 산 호수보다, 난파선이 산정보다 크다', () => {
    expect(pctOf('cave')).toBeGreaterThan(pctOf('lake'))
    expect(pctOf('wreck')).toBeGreaterThan(pctOf('summit'))
    expect(pctOf('village') + pctOf('river') + pctOf('forest')).toBe(60)
  })
})

// ---------------------------------------------------------------- 활동 한도 기준 진행 속도 (밸리 경제 개편 설계 §2 실패 조건 1, §8.2)
// 실제 플레이어의 수입 ≈ 시뮬레이션 × ECON_CALIBRATION(한도 곡선이 실측 수입에 맞춰져 있다)이라 "실측 모형"은 incomeScale = ECON_CALIBRATION이다.
// 하루 1시간 하는 사람은 한도에 거의 걸리지 않아야 한다: 실측 모형 한도 있음 ≤ 한도 없음 × 1.05.
// 이상 모형(incomeScale 1)은 곡선의 기준(econSim 그대로)이라 한도가 더 자주 걸린다. 오래 하는 사람은 한도가 의도대로 늦춘다.
describe('활동 한도 기준 하루 여러 시간 (기록, ±5%)', () => {
  const HOURS = [1, 2, 3, 5, 10] as const
  const memo = new Map<string, number>()
  const days = (h: number, scale: number, allowance: boolean) => {
    const key = `${h}|${scale}|${allowance}`
    if (!memo.has(key)) memo.set(key, simulate(BUY_ORDER, { hoursPerDay: h, incomeScale: scale, ...(allowance ? { allowance: true as const } : {}) }).at(-1)!.atDay)
    return memo.get(key)!
  }
  const near = (v: number, want: number) => expect(Math.abs(v - want) / want, `${v} vs ${want}`).toBeLessThan(0.05)

  it('이상 모형 + 한도: 하루 1·2·3·5·10시간 = 28.3 / 23.0 / 21.4 / 20.4 / 18.1일', () => {
    const want = [28.3, 23.0, 21.44, 20.35, 18.08]
    HOURS.forEach((h, i) => near(days(h, 1, true), want[i]))
  })
  it('실측 모형 + 한도: 하루 1·2·3·5·10시간 = 37.6 / 29.6 / 28.3 / 27.1 / 25.0일', () => {
    const want = [37.55, 29.57, 28.28, 27.12, 25.01]
    HOURS.forEach((h, i) => near(days(h, ECON_CALIBRATION, true), want[i]))
  })
  it('실측 모형 + 한도 없음: 하루 1·2·3·5·10시간 = 37.3 / 26.4 / 24.4 / 23.0 / 19.1일 (비교 기준)', () => {
    const want = [37.33, 26.37, 24.41, 23.0, 19.12]
    HOURS.forEach((h, i) => near(days(h, ECON_CALIBRATION, false), want[i]))
  })
  it('실측 모형 하루 1시간: 한도 있음 완료일 ≤ 한도 없음 × 1.05 (실패 조건 1)', () => {
    expect(days(1, ECON_CALIBRATION, true)).toBeLessThanOrEqual(days(1, ECON_CALIBRATION, false) * 1.05)
  })
  it('2시간 이상은 한도가 늦춘다(의도), 그래도 하루 1시간보다는 빨리 끝난다', () => {
    for (const scale of [1, ECON_CALIBRATION]) {
      for (const h of [2, 3, 5, 10]) {
        expect(days(h, scale, true), `${h}h scale ${scale}`).toBeGreaterThan(days(h, scale, false))
        expect(days(h, scale, true), `${h}h scale ${scale}`).toBeLessThanOrEqual(days(1, scale, true))
      }
    }
  })
})
