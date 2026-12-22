// 경제 상수 원본 (설계 docs/superpowers/specs/2026-11-23-wallet-design.md §4, §12, 활동 한도는 2026-12-03-valley-economy-design.md).
// 순수 모듈: React·외부 의존 없음 (Edge Function도 import할 수 있다).
// SQL이 쓰는 값은 _economy()에 사본이 있고, economy.test.ts가 마이그레이션의 마지막 정의와 비교한다.

/**
 * 기준 시간당 수입(설계 §4). 2단계 낚싯대·마을 물가 낚시의 기대값(20,515).
 * 이 값을 데이터로 지키는 검사는 낚시 다듬기 PR(#81)의 src/games/fishing/gold.test.ts(±25%)에 있다 — 그 PR이 머지되기 전 계보에는 없다
 */
export const REF = 20500

// ---------------------------------------------------------------- 활동 한도·진행 배율 (설계 2026-12-03-valley-economy-design.md §4~§5)

/** 실측 보정(설계 §5.1, §9.1). 시뮬레이션 수입 × 이 값 ≈ 실제 판매 수입. 관리자 계정이 섞인 표본이라 일반 유저가 늘면 다시 잰다 */
export const ECON_CALIBRATION = 0.65

/**
 * 진행 배율 곡선 [투자액, 하루 충전량 rate]. 투자액 = 낚시 장비·해금에 쓴 누적 JWD. 오름차순, 첫 점 투자 0, rate는 10 단위 정수.
 * `fishing/econCurve.test.ts`가 simulate(BUY_ORDER) × ECON_CALIBRATION에서 만든 값과 같은지 지킨다. SQL 사본 _economy()->'econ_curve'
 */
export const ECON_CURVE: readonly (readonly [invest: number, rate: number])[] = [
  [0, 8190],
  [1500, 14790],
  [2300, 15180],
  [7300, 20520],
  [15300, 23700],
  [16800, 25450],
  [31800, 37130],
  [36800, 38570],
  [41800, 41630],
  [81800, 51660],
  [131800, 61950],
  [132800, 61950],
  [134300, 61950],
  [136300, 61950],
  [166300, 62250],
  [298300, 65660],
  [746300, 71350],
  [1010300, 80820],
  [1090300, 82900],
  [1420300, 95800],
  [2412300, 109010],
  [2572300, 111490],
]

/** 투자액에 대한 하루 충전량: 곡선 구간 선형 보간을 내림한 정수. 첫 점 아래는 첫 rate, 마지막 점 위는 마지막 rate */
export function econRate(invest: number): number {
  const pts = ECON_CURVE
  const x = Number.isFinite(invest) ? invest : 0
  if (x <= pts[0][0]) return pts[0][1]
  const last = pts[pts.length - 1]
  if (x >= last[0]) return last[1]
  for (let i = 1; i < pts.length; i++) {
    const [x1, r1] = pts[i]
    if (x <= x1) {
      const [x0, r0] = pts[i - 1]
      return Math.floor((r0 * (x1 - x) + r1 * (x - x0)) / (x1 - x0))
    }
  }
  return last[1]
}

/** 남은 한도를 최대 며칠치까지 쌓아 두는가 */
export const BANK_DAYS = 3

/** 한도를 넘은 몫 가운데 지속형(world) 수입이 들어가는 비율(천분율). 미니게임(free)은 0 */
export const OVER_PER_MILLE_WORLD = 500

const DAY_MS = 86_400_000

/**
 * 지금 남은 한도. allowanceAtMs가 null(첫 계산)이면 하루 충전량 C 그대로,
 * 아니면 min(allowance + floor(C × 지난 ms / 하루), BANK_DAYS × C). 시계가 거꾸로 가면(Δ < 0) 0으로 본다.
 */
export function allowanceNow(allowance: number, allowanceAtMs: number | null, nowMs: number, invest: number, floor = 0): number {
  const c = rateWithFloor(econRate(invest), floor)
  if (allowanceAtMs === null) return c
  // BANK_DAYS일보다 긴 Δ는 어차피 상한에 걸리므로 잘라서 큰 곱셈의 정밀도 손실을 피한다
  const delta = Math.min(Math.max(nowMs - allowanceAtMs, 0), BANK_DAYS * DAY_MS)
  return Math.min(allowance + Math.floor((c * delta) / DAY_MS), BANK_DAYS * c)
}

/**
 * amount를 한도로 깎는다. 남은 한도까지는 전액, 넘은 몫은 world면 floor(넘은 몫 × 500 / 1000), free면 0.
 * 돌려주는 allowance는 쓰고 남은 한도.
 */
export function applyAllowance(amount: number, allowance: number, kind: 'world' | 'free'): { got: number; allowance: number } {
  const amt = Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0
  const left = Number.isFinite(allowance) && allowance > 0 ? Math.floor(allowance) : 0
  if (amt <= left) return { got: amt, allowance: left - amt }
  const over = amt - left
  return { got: left + (kind === 'world' ? Math.floor((over * OVER_PER_MILLE_WORLD) / 1000) : 0), allowance: 0 }
}

/**
 * 낚시 장비·해금 총액 목표(설계 §4.1, 참고값). 낚시 다듬기 PR(#81)은 총액이 아니라 "하루 1시간 + 사이트 상한으로 약 30일"을
 * 시뮬레이션으로 맞췄다(총액 1,186,300 = REF × 57.9, 고급 장비가 수입을 올리므로). 진행 속도 검사는 economyPace.test.ts와
 * 다듬기 PR의 fishing/gold.test.ts가 한다
 */
export const FISHING_SINK_TARGET = REF * 40 // 820,000

/** 판당 지급 상한(playCap)의 최대(보너스·하루 상한이 없어져 판당 상한만 남는다, 설계 §7). 각 게임 gold.test.ts가 검사한다 */
export const FREE_PLAY_CAP_MAX = 3000

/** 기준 플레이 한 판 금액의 상한. 각 게임 gold.test.ts가 검사한다 */
export const FREE_AVG_PLAY_MAX = 600

/**
 * 퀴즈형 미니게임의 시간당 지급 목표 배율 (2026-12-03 사용자 결정: Missing 11은 기존의 0.5배, 후알야는 0.35배).
 * 그 게임의 gold.test.ts가 기준 플레이 시간당 골드를 econRate(0) × 이 배율 ±20%로 검사한다. 다른 게임은 econRate(0) 그대로
 */
export const FREE_QUIZ_PAY_SCALE = 0.5
export const FREE_WYA_PAY_SCALE = 0.35
/** 네온 라이더 시간당 지급 목표 배율(2026-12-09 사용자 결정: 기존의 0.5배). neon-rider/gold.test.ts가 검사한다 */
export const FREE_RIDER_PAY_SCALE = 0.5
/** 나무 베기 시간당 지급 목표 배율(2026-12-14 사용자 결정: 기준의 0.75배로 공개). tree-chop/gold.test.ts가 검사한다 */
export const FREE_CHOP_PAY_SCALE = 0.75

/**
 * 자유 플레이 최소 간격(초). 모든 골드 게임이 같은 값을 쓴다(registry.test.ts·gold.test.ts가 검사).
 * 하루 총액은 활동 한도가 막으므로, 이 값은 동시에 낸 판·스크립트로 몇 초마다 올린 기록만 막는다.
 * 사람이 손으로 풀고 다음 판을 눌러 넘기 어려운 간격이라 빨리 맞힌(잘한) 판은 깎지 않는다(2026-12-03, 실측 p5 기준을 바꿈).
 */
export const FREE_MIN_PLAY_SEC = 3

/**
 * manifest `gold` = game_modes.gold_per_point·gold_play_cap·min_play_sec (registry.test.ts가 비교). minPlaySec보다 빨리 이어 낸 판은 주지 않는다.
 * optionScale(선택): 옵션 `option`을 manifest 기본값이 아닌 값으로 고르고 한 판은 판당 금액(playCap 뒤)에 pct%를 곱한다(내림).
 * DB game_modes.gold_scale_option·gold_scale_default(= 그 옵션의 manifest default)·gold_scale_pct와 같다.
 * scoreMidpoint(선택, gold_score_midpoint)는 보상 곡선이 최대치의 절반에 닿는 기준 점수다.
 */
export type FreeGold = { perPoint: number; playCap: number; minPlaySec: number; scoreMidpoint?: number; optionScale?: { option: string; pct: number } }

/**
 * floor(score × perPoint)를 SQL numeric과 똑같이. free_plays.score는 numeric(9,2), gold_per_point는 numeric(10,4)이라
 * 정수(점수 ×100, perPoint ×10,000)로 곱해 부동소수 오차(0.29 × 100 = 28.999…)를 피한다.
 */
function scoreGold(score: number, perPoint: number, midpoint?: number): number {
  if (midpoint) {
    // 짧은 저득점 판과 드문 초고득점의 영향을 줄인다. x = 점수 / 기준점, 배율 = 2x³ / (1 + x³).
    // 세제곱 뒤에도 SQL numeric의 div와 같이 마지막에 한 번만 내린다.
    const s = BigInt(Math.round(score * 100)) ** 3n
    const m = BigInt(midpoint)
    const rate = BigInt(Math.round(perPoint * 10000))
    return Number((2n * m * rate * s) / (10000n * (s + (100n * m) ** 3n)))
  }
  return Math.floor((Math.round(score * 100) * Math.round(perPoint * 10000)) / 1_000_000)
}

/**
 * 서버와 같은 순서로 이번 판 골드를 미리 계산한다: min(scoreGold, playCap) × econRate(invest) / econRate(0)
 * (진행 배율) → 직전 판과 간격이 minPlaySec 미만이면 0 → 남은 한도(allowance)까지만(넘은 몫 0).
 * scaled = 이 판이 optionScale 옵션을 기본값이 아닌 값으로 골랐는지(goldScaled로 구한다). 그러면 진행 배율 전에 pct%.
 * sinceLastPlaySec = 같은 사람의 직전 자유 플레이(게임 무관)와의 간격(초, 서버 시각 기준), 첫 판이면 null(지급).
 * floor = 금고 충전량 바닥(지갑 dailyCharge를 넘긴다, 0이면 곡선만). 분자만 max(econRate(invest), floor), 분모 econRate(0)은 그대로.
 * asked = 한도 전 금액, got = 실제 들어갈 금액. 모두 0 이상 정수.
 */
export function freeGold(
  score: number,
  g: FreeGold | undefined,
  invest: number,
  allowance: number,
  sinceLastPlaySec: number | null,
  scaled = false,
  floor = 0,
): { asked: number; got: number } {
  if (!g || !Number.isFinite(score) || score <= 0) return { asked: 0, got: 0 }
  if (sinceLastPlaySec !== null && sinceLastPlaySec < g.minPlaySec) return { asked: 0, got: 0 }
  let base = Math.min(scoreGold(score, g.perPoint, g.scoreMidpoint), g.playCap)
  if (scaled && g.optionScale) base = Math.floor((base * g.optionScale.pct) / 100)
  const r0 = econRate(0)
  const asked = r0 > 0 ? Math.floor((base * rateWithFloor(econRate(invest), floor)) / r0) : base
  return { asked, got: applyAllowance(asked, allowance, 'free').got }
}

/** 이 판의 옵션이 manifest gold.optionScale 배율을 받는지: 그 옵션 값이 기본값(없으면 기본값으로 본다)과 다르면 true */
export function goldScaled(g: FreeGold | undefined, options: Record<string, string>, defaults: Record<string, string>): boolean {
  if (!g?.optionScale) return false
  const key = g.optionScale.option
  const def = defaults[key]
  return (options[key] ?? def) !== def
}

/**
 * 기준 플레이의 시간당 골드(설계 §7.3): 3600 / intervalSec × floor(avgScore × perPoint).
 * intervalSec은 실측한 판 사이 간격(대기 포함)이다.
 */
export function hourlyGold(avgScore: number, intervalSec: number, perPoint: number): number {
  return (3600 / intervalSec) * scoreGold(avgScore, perPoint)
}

// ---------------------------------------------------------------- 데일리 상금·판돈·참가비 (설계 §8.1, §9, §10, 지갑 3단계)

/** 데일리 상금 비율(설계 §4.5, 2026-12-03 개정: 지급이 한도와 무관해지며 2배). 6등 이하는 마지막 값 */
export const DAILY_PRIZE_RATES = [0.6, 0.5, 0.4, 0.3, 0.24, 0.2] as const

/**
 * 옛 표(비율의 절반)를 10 단위 내림한 값의 2배: [12300, 10240, 8200, 6140, 4920, 4100]. SQL 사본 _economy()->'daily_prizes'
 * (REF × 비율을 바로 10 단위로 내리면 10250·6150이 되어 옛 표의 정확히 2배와 달라진다)
 */
export const DAILY_PRIZES: readonly number[] = DAILY_PRIZE_RATES.map((r) => 2 * Math.floor(Math.round(REF * (r / 2) * 100) / 1000) * 10)

/** k등(1부터, 행동을 한 사람끼리 다시 센 등수) 상금. 정수가 아니거나 1 미만이면 0 */
export function dailyPrize(rank: number): number {
  if (!Number.isInteger(rank) || rank < 1) return 0
  return DAILY_PRIZES[Math.min(rank, DAILY_PRIZES.length) - 1]
}

/** 데일리 게임이 n개일 때 모든 데일리 1등 합계가 2 × REF 이하인가(설계 §4.5: 넘으면 상금 표를 줄인다) */
export function dailyBudgetOk(n: number): boolean {
  return n * DAILY_PRIZES[0] <= 2 * REF
}

/** 대전 판돈 상한(설계 §9). 사람 사이에서 옮기는 돈이라 인플레이션과 무관 */
export const STAKE_MAX = REF * 2 // 41,000

/** 농장 하루 마진 상한이 하루 충전량(econRate)의 몇 %인가 (개인 농장 설계) */
export const FARM_MARGIN_PCT = 30

/** 농장 하루 마진 상한: floor(econRate × FARM_MARGIN_PCT / 100) */
export function farmMarginCap(econRate: number): number {
  return Math.floor((econRate * FARM_MARGIN_PCT) / 100)
}

/** 대회 참가비 상한(설계 §10) */
export const FEE_MAX = REF * 2 // 41,000

/** 마을 금고 단계: [누계 문턱, 충전량 바닥]. SQL 사본 _economy()->'vault_stages' (설계 village-vault) */
// DB 제약 vault_stage_range가 단계 0..5만 허용한다. 단계를 더하려면 그 제약을 넓히는 마이그레이션이 필요하다
export const VAULT_STAGES: readonly (readonly [need: number, floor: number])[] = [
  [600_000, 15_000],
  [1_800_000, 25_000],
  [3_800_000, 35_000],
  [7_000_000, 45_000],
  [12_000_000, 55_000],
]

/** 직접 기부 최소액 */
export const VAULT_MIN_GIFT = 1000

/** 금고 누계가 닿은 단계(0~5) */
export function vaultStage(total: number): number {
  let n = 0
  for (const [need] of VAULT_STAGES) if (total >= need) n++
  return n
}

/** 단계의 충전량 바닥(0단계면 0) */
export function vaultFloor(total: number): number {
  const n = vaultStage(total)
  return n === 0 ? 0 : VAULT_STAGES[n - 1][1]
}

/** 곡선 충전량에 금고 바닥을 건다 */
export function rateWithFloor(rate: number, floor: number): number {
  return Math.max(rate, floor)
}
