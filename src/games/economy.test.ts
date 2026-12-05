import { expect, test } from 'vitest'
import {
  allowanceNow,
  applyAllowance,
  BANK_DAYS,
  DAILY_PRIZE_RATES,
  DAILY_PRIZES,
  dailyBudgetOk,
  dailyPrize,
  ECON_CALIBRATION,
  ECON_CURVE,
  econRate,
  FARM_MARGIN_PCT,
  farmMarginCap,
  FEE_MAX,
  FISHING_SINK_TARGET,
  FREE_AVG_PLAY_MAX,
  FREE_PLAY_CAP_MAX,
  freeGold,
  goldScaled,
  hourlyGold,
  OVER_PER_MILLE_WORLD,
  rateWithFloor,
  REF,
  STAKE_MAX,
  VAULT_STAGES,
  vaultFloor,
  vaultStage,
} from './economy.ts'
import { games } from './index.ts'

test('경제 상수 (설계 §4)', () => {
  expect(REF).toBe(20500)
  expect(ECON_CALIBRATION).toBe(0.65)
  expect(BANK_DAYS).toBe(3)
  expect(OVER_PER_MILLE_WORLD).toBe(500)
})

/** 마이그레이션을 이름순으로 읽어 가장 마지막 _economy() 정의의 JSON 리터럴을 꺼낸다 */
function lastEconomy(files: Record<string, string>): unknown {
  let body: string | null = null
  const re = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?_economy\s*\(\s*\)[\s\S]*?\$\$([\s\S]*?)\$\$/gi
  for (const name of Object.keys(files).sort()) {
    for (const m of files[name].matchAll(re)) body = m[1]
  }
  if (body === null) return null
  const lit = body.match(/'(\{[\s\S]*?\})'/)
  return lit ? JSON.parse(lit[1]) : null
}

test('SQL 사본 _economy()가 economy.ts와 같다 (설계 §12)', () => {
  const sqlFiles = import.meta.glob('../../supabase/migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>
  const eco = lastEconomy(sqlFiles)
  expect(eco, '_economy()가 마이그레이션에 없다').not.toBeNull()
  expect(eco).toEqual({
    daily_prizes: DAILY_PRIZES,
    stake_max: STAKE_MAX,
    fee_max: FEE_MAX,
    econ_curve: ECON_CURVE,
    bank_days: BANK_DAYS,
    over_per_mille_world: OVER_PER_MILLE_WORLD,
    vault_stages: VAULT_STAGES,
  })
})

// DB 테스트(30_valley_review_fixes)는 빈 DB에 마이그레이션을 다 적용한 뒤 돌아서 "그 전에 있던 지갑"을 만들 수 없다.
// 그래서 같은 문장을 옛 모양 지갑에 다시 돌려 보고, 여기서는 그 문장이 마이그레이션에 그대로 있는지 본다(설계 §4.4)
test('기존 지갑 전환 문장: 배포 때 하루치(allowance_at = 지금 − 1일)', () => {
  const sqlFiles = import.meta.glob('../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const stmt = "update public.wallets set allowance = 0, allowance_at = now() - interval '1 day' where allowance_at is null;"
  const hits = Object.entries(sqlFiles).filter(([, sql]) => sql.includes(stmt)).map(([name]) => name)
  expect(hits).toEqual(['../../supabase/migrations/20261203101640_valley_review_fixes.sql'])
})

test('lastEconomy: 이름순 마지막 정의를 쓴다', () => {
  const files = {
    'b.sql': `create or replace function public._economy() returns jsonb language sql immutable as $$ select '{"a": 2}'::jsonb $$;`,
    'a.sql': `create or replace function public._economy() returns jsonb language sql immutable as $$ select '{"a": 1}'::jsonb $$;`,
  }
  expect(lastEconomy(files)).toEqual({ a: 2 })
  expect(lastEconomy({ 'a.sql': 'select 1;' })).toBeNull()
  expect(lastEconomy({ ...files, 'c.sql': `create function public._economy() returns jsonb language sql as $$ select '{"a": 3}'::jsonb $$;` })).toEqual({ a: 3 })
})

test('자유 플레이 상수', () => {
  expect(FREE_PLAY_CAP_MAX).toBe(3000)
  expect(FREE_AVG_PLAY_MAX).toBe(600)
  expect(FISHING_SINK_TARGET).toBe(820000)
})

test('진행 배율 곡선: econRate 구간 선형 보간 내림', () => {
  expect(ECON_CURVE[0][0]).toBe(0)
  for (const [, r] of ECON_CURVE) expect(r % 10).toBe(0)
  for (let i = 1; i < ECON_CURVE.length; i++) expect(ECON_CURVE[i][0]).toBeGreaterThan(ECON_CURVE[i - 1][0])
  expect(econRate(0)).toBe(ECON_CURVE[0][1])
  expect(econRate(-5)).toBe(ECON_CURVE[0][1])
  const [[x0, r0], [x1, r1]] = [ECON_CURVE[0], ECON_CURVE[1]]
  expect(econRate((x0 + x1) / 2)).toBe(Math.floor((r0 + r1) / 2))
  const last = ECON_CURVE[ECON_CURVE.length - 1]
  expect(econRate(last[0] * 10)).toBe(last[1])
  expect(econRate(last[0])).toBe(last[1])
})

const DAY = 86_400_000

test('allowanceNow: 첫 계산·충전·이월 상한·시계 역행', () => {
  const t = 1_000_000
  expect(allowanceNow(0, null, t, 0)).toBe(econRate(0))
  expect(allowanceNow(0, t, t + 30 * DAY, 0)).toBe(3 * econRate(0))
  expect(allowanceNow(100, t, t - 1000, 0)).toBe(100)
  expect(allowanceNow(0, t, t + DAY / 2, 0)).toBe(Math.floor(econRate(0) / 2))
})

test('allowanceNow: 금고 바닥이 곡선보다 높으면 바닥으로 충전·상한', () => {
  const t = 1_000_000
  expect(allowanceNow(0, null, t, 0, 55_000)).toBe(55_000)
  expect(allowanceNow(0, t, t + DAY / 2, 0, 55_000)).toBe(27_500)
  expect(allowanceNow(0, t, t + 30 * DAY, 0, 55_000)).toBe(3 * 55_000)
  // 바닥이 곡선보다 낮으면 곡선, 0이면(모름) 곡선
  const last = ECON_CURVE[ECON_CURVE.length - 1]
  expect(allowanceNow(0, null, t, last[0], 55_000)).toBe(last[1])
  expect(allowanceNow(0, null, t, 0, 0)).toBe(econRate(0))
})

test('applyAllowance: 넘은 몫은 world 50%, free 0', () => {
  expect(applyAllowance(1000, 400, 'world')).toEqual({ got: 700, allowance: 0 })
  expect(applyAllowance(1000, 400, 'free')).toEqual({ got: 400, allowance: 0 })
  expect(applyAllowance(300, 400, 'free')).toEqual({ got: 300, allowance: 100 })
})

test('freeGold: 진행 배율·최소 한 판 시간·남은 한도', () => {
  const g = { perPoint: 64, playCap: 1860, minPlaySec: 10 }
  // 7.5 × 64 = 480, 투자 0이면 배율 1
  expect(freeGold(7.5, g, 0, 100_000, null)).toEqual({ asked: 480, got: 480 })
  // 첫 판(null)은 지급, 간격이 minPlaySec 미만이면 0
  expect(freeGold(7.5, g, 0, 100_000, g.minPlaySec).asked).toBe(480)
  expect(freeGold(7.5, g, 0, 100_000, g.minPlaySec - 1)).toEqual({ asked: 0, got: 0 })
  // 판당 상한
  expect(freeGold(100, g, 0, 100_000, null).asked).toBe(1860)
  // 진행 배율
  const last = ECON_CURVE[ECON_CURVE.length - 1]
  expect(freeGold(7.5, g, last[0], 100_000, null).asked).toBe(Math.floor((480 * last[1]) / econRate(0)))
  // 남은 한도까지만
  expect(freeGold(7.5, g, 0, 100, null)).toEqual({ asked: 480, got: 100 })
  expect(freeGold(-1, g, 0, 100, null)).toEqual({ asked: 0, got: 0 })
  expect(freeGold(Number.NaN, g, 0, 100, null)).toEqual({ asked: 0, got: 0 })
  expect(freeGold(7.5, undefined, 0, 100, null)).toEqual({ asked: 0, got: 0 })
  // 금고 바닥: 분자만 max(곡선, 바닥), 분모 econRate(0)은 그대로
  expect(freeGold(7.5, g, 0, 100_000, null, false, 55_000).asked).toBe(Math.floor((480 * 55_000) / econRate(0)))
  expect(freeGold(7.5, g, last[0], 100_000, null, false, 55_000).asked).toBe(Math.floor((480 * last[1]) / econRate(0)))
  expect(freeGold(7.5, g, 0, 100_000, null, false, 0).asked).toBe(480)
  // 부동소수: 0.62 × 921 = 571.02 → 571, 0.29 × 100 → 29
  expect(freeGold(921, { perPoint: 0.62, playCap: 2860, minPlaySec: 0 }, 0, 1e6, null).asked).toBe(571)
  expect(freeGold(100, { perPoint: 0.29, playCap: 99999, minPlaySec: 0 }, 0, 1e6, null).asked).toBe(29)
})

test('hourlyGold: 3600 / intervalSec × floor(avgScore × perPoint)', () => {
  expect(hourlyGold(5.81, 65, 64)).toBeCloseTo((3600 / 65) * 371, 6)
  expect(hourlyGold(0, 60, 64)).toBe(0)
})

// ---------------------------------------------------------------- 데일리 상금·판돈·참가비 (설계 §8.1, §9, §10, 지갑 3단계)

test('데일리 상금 표: 옛 표(비율 절반)의 2배 (설계 §4, §8.1)', () => {
  expect(DAILY_PRIZE_RATES).toEqual([0.6, 0.5, 0.4, 0.3, 0.24, 0.2])
  expect(DAILY_PRIZES).toEqual([12300, 10240, 8200, 6140, 4920, 4100])
})

test('dailyPrize: 등수별 상금, 6등 이하는 마지막 값', () => {
  expect(dailyPrize(1)).toBe(12300)
  expect(dailyPrize(2)).toBe(10240)
  expect(dailyPrize(6)).toBe(4100)
  expect(dailyPrize(7)).toBe(4100)
  expect(dailyPrize(100)).toBe(4100)
  expect(dailyPrize(0)).toBe(0)
  expect(dailyPrize(-1)).toBe(0)
  expect(dailyPrize(1.5)).toBe(0)
  expect(dailyPrize(Number.NaN)).toBe(0)
})

test('판돈·참가비 상한 REF × 2 (설계 §9, §10)', () => {
  expect(STAKE_MAX).toBe(41000)
  expect(FEE_MAX).toBe(41000)
})

test('dailyBudgetOk: 모든 데일리 1등 합계 ≤ 2 × REF (설계 §8.1)', () => {
  expect(dailyBudgetOk(1)).toBe(true)
  expect(dailyBudgetOk(3)).toBe(true) // 36,900
  expect(dailyBudgetOk(4)).toBe(false) // 49,200
})

test('데일리 게임 수 × 1등 상금 ≤ REF (등록부 기준, 숨김 포함)', () => {
  const n = games.filter((g) => g.manifest.modes.daily).length
  expect(n).toBeGreaterThan(0)
  expect(dailyBudgetOk(n), `데일리 게임 ${n}개: 데일리 게임이 늘었다 — 설계 §8.1대로 상금 표를 줄인다`).toBe(true)
})

test('optionScale: 옵션을 기본값이 아닌 값으로 고른 판은 판당 금액(playCap 뒤)에 pct%, 진행 배율은 그 뒤', () => {
  const g = { perPoint: 10, playCap: 50, minPlaySec: 3, optionScale: { option: 'league', pct: 40 } }
  const defaults = { league: 'all', tier: 'easy' }
  expect(goldScaled(g, { league: 'all', tier: 'hard' }, defaults)).toBe(false)
  expect(goldScaled(g, { tier: 'hard' }, defaults)).toBe(false) // 키가 없으면 기본값
  expect(goldScaled(g, { league: 'laliga' }, defaults)).toBe(true)
  expect(goldScaled({ perPoint: 10, playCap: 50, minPlaySec: 3 }, { league: 'laliga' }, defaults)).toBe(false)
  // 9점 → min(90, 50) = 50 → 40% = 20
  expect(freeGold(9, g, 0, 1e6, null, true).asked).toBe(20)
  expect(freeGold(9, g, 0, 1e6, null, false).asked).toBe(50)
  // 3점 → 30 → floor(12) = 12
  expect(freeGold(3, g, 0, 1e6, null, true).asked).toBe(12)
})

test('농장 하루 마진 상한 (개인 농장 설계)', () => {
  expect(FARM_MARGIN_PCT).toBe(30)
  expect(farmMarginCap(21792)).toBe(6537)
  expect(farmMarginCap(econRate(0))).toBe(Math.floor(econRate(0) * 0.3))
})

test('금고 단계: 문턱에 닿는 순간 그 단계', () => {
  expect([0, 599_999, 600_000, 1_799_999, 1_800_000, 3_800_000, 7_000_000, 11_999_999, 12_000_000, 99_000_000].map(vaultStage))
    .toEqual([0, 0, 1, 1, 2, 3, 4, 4, 5, 5])
  expect([0, 600_000, 1_800_000, 3_800_000, 7_000_000, 12_000_000].map(vaultFloor)).toEqual([0, 15_000, 25_000, 35_000, 45_000, 55_000])
})

test('바닥은 곡선 값이 낮을 때만 건다', () => {
  expect(rateWithFloor(econRate(0), 55_000)).toBe(55_000)
  expect(rateWithFloor(94_100, 55_000)).toBe(94_100)
  expect(rateWithFloor(econRate(0), 0)).toBe(econRate(0))
})

test('가장 높은 바닥은 투자 30만의 충전량보다 낮다(중간 그룹을 넘지 않는다)', () => {
  expect(VAULT_STAGES.at(-1)![1]).toBeLessThan(econRate(300_000))
})
