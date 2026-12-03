# 펨타듀 밸리 경제 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 모든 활동 수입에 하나의 쌓이는 활동 한도를 두고, 밸리 투자액에 따라 한도와 미니게임 시간당 수입을 낚시 곡선대로 함께 올린다.

**Architecture:** 한도는 `wallets`에 저장하고 `_gold_move` 한 곳에서 충전·차감한다. 투자액은 지속형 게임이 `WorldLogic.econInvest`로 계산해 `world` 함수가 `game_records`(`econ_invest`)에 쓰고, SQL이 그 합을 낚시 곡선 표(`econ_curve`)에 대입한다. 표의 원본은 `src/games/economy.ts`, SQL 사본은 `_economy()`다.

**Tech Stack:** TypeScript(Vite·Vitest·React), Supabase Postgres(plpgsql, pgTAP 테스트 `npm run db:test`), Deno Edge Function(`world`, `npm run fn:test`).

**Spec:** `docs/superpowers/specs/2026-12-03-valley-economy-design.md`

## Global Constraints

- 작업 브랜치는 최신 `origin/main`에서 만든다(`git fetch && git switch -c feat/valley-economy origin/main`). 로컬 `feat/duel-racer`에는 `missing-11`이 없다.
- 골드는 `_gold_move`로만 바꾼다. `wallets`·`gold_ledger`를 직접 update/insert하지 않는다(테스트 픽스처 제외).
- 플랫폼 코드에 게임 id 분기 금지. 게임마다 다른 점은 manifest·`WorldLogic`으로 푼다.
- 새 마이그레이션은 `npx supabase@2 migration new <이름>`으로만 만든다.
- Deno가 번들하는 코드(`src/games/**`의 manifest·logic·economy, `supabase/functions/**`)의 import는 상대 경로 + `.ts` 확장자, `npm:`·`node:`만.
- 화면 문구는 한국어, 화폐 단위는 `JWD`. 색은 `theme.css`·`palettes.ts` 토큰만.
- 커밋 메시지 `type: 내용`. 푸시 전 `npm test && npm run typecheck && npm run build`, DB 변경은 `npm run db:test`, 함수 변경은 `npm run fn:test`.
- 수치 원본(스펙 값): `BANK_DAYS = 3`, 넘은 몫 `world` 50%·`free` 0, 1시간 = 하루 충전량, `ECON_CALIBRATION = 0.65`, 데일리 상금 `[12300, 10240, 8200, 6140, 4920, 4100]`, 예산 1등 합계 ≤ `2 × REF`, 최소 한 판 시간 = 실측 간격 하위 5%(표본 30판 미만이면 중앙값의 절반), `playCap` = 기준 한 판의 5배(10 단위).
- 낚시 판정 로직은 바꾸지 않는다(`logic.version` 그대로).

## Review Focus

1. 오래 쉬다 온 사람(30일 공백): 남은 한도는 3일치에서 멈춰야 하고, 30일치가 쌓이면 안 된다.
2. 배포 뒤 처음 지갑이 생기는 사람(`wallets` 행 없음, `allowance_at` null): 첫 지급에서 하루치 한도로 시작해야 하고, 0이나 무한대로 시작하면 안 된다.
3. 하루 첫 자유 플레이(직전 판 없음): 최소 한 판 시간 검사로 막히면 안 된다.
4. 한도가 0일 때 받는 데일리 상금·판돈 정산·관리자 조정·낚시 구매(음수): 그대로 전액 처리돼야 한다.
5. `econ_invest`가 줄어드는 세이브(세이브 초기화·옛 버전 migrate): 저장된 투자액은 줄면 안 된다.

---

### Task 1: 경제 상수와 순수 함수 (TS 원본)

**Files:**
- Modify: `src/games/economy.ts`
- Modify: `src/games/economy.test.ts`
- Create: `src/games/fishing/econCurve.test.ts`

**Interfaces:**
- Produces (모두 `src/games/economy.ts`):
  - `ECON_CALIBRATION = 0.65`
  - `ECON_CURVE: readonly (readonly [invest: number, rate: number])[]`: 투자액 오름차순, 첫 점 투자 0. rate는 10 단위 정수.
  - `econRate(invest: number): number`: 구간 선형 보간을 내림한 정수. 첫 점 아래는 첫 rate, 마지막 점 위는 마지막 rate.
  - `BANK_DAYS = 3`, `OVER_PER_MILLE_WORLD = 500`
  - `allowanceNow(allowance: number, allowanceAtMs: number | null, nowMs: number, invest: number): number`: `C = econRate(invest)`. `allowanceAtMs`가 null이면 `C`. 아니면 `min(allowance + floor(C × Δms / 86_400_000), BANK_DAYS × C)`. Δ < 0이면 0으로 본다.
  - `applyAllowance(amount: number, allowance: number, kind: 'world' | 'free'): { got: number; allowance: number }`: 남은 한도까지는 전액. 넘은 몫은 `world`면 `floor(넘은 몫 × 500 / 1000)`, `free`면 0.
  - `type FreeGold = { perPoint: number; playCap: number; minPlaySec: number }`
  - `freeGold(score: number, g: FreeGold | undefined, invest: number, allowance: number, sinceLastPlaySec: number | null): { asked: number; got: number }`: `asked = floor(min(scoreGold, playCap) × econRate(invest) / econRate(0))`. `sinceLastPlaySec`가 null이 아니고 `< g.minPlaySec`이면 `asked = 0`. `got = applyAllowance(asked, allowance, 'free').got`.
  - `hourlyGold(avgScore: number, intervalSec: number, perPoint: number): number` = `(3600 / intervalSec) × scoreGold(avgScore, perPoint)`. 판 사이 대기 `FREE_GAP_SEC`는 실측 간격에 이미 들어 있으므로 없앤다.
  - `FREE_AVG_PLAY_MAX = 600`, `FREE_PLAY_CAP_MAX = 3000`
  - `DAILY_PRIZE_RATES = [0.6, 0.5, 0.4, 0.3, 0.24, 0.2]`. `dailyBudgetOk(n)`은 `n × DAILY_PRIZES[0] <= 2 × REF`.
- 지운다: `softCap`, `SOFT_CAP_*`, `DAILY_SOFT_CAP*`, `FREE_REF`, `FREE_DAILY_CAP`, `FREE_GAP_SEC`, `FREE_BONUS_MAX_PCT`, `clampBonusPct`, `withBonus`. 사용처는 Task 6·7·8이 고친다. 이 태스크에서는 `npm run typecheck`가 그 파일들에서 실패해도 된다. `npm test -- src/games/economy src/games/fishing/econCurve`만 통과하면 된다.

- [ ] **Step 1: `econCurve.test.ts` 작성**
  - 테스트 1: `ECON_CURVE`가 `simulate(BUY_ORDER)`(`./econSim.ts`)에서 만든 곡선과 같다.
    - 첫 점은 `[0, round10(bestSpot(['village','river','forest'], 1, 1, []).income × ECON_CALIBRATION)]`.
    - 마일스톤마다 누적 `purchasePrice` 합과 `round10(incomeAfter × ECON_CALIBRATION)`.
    - 같은 투자액 점은 마지막 값을 남긴다.
  - 테스트 2: 실측 보정을 확인한다. `OBSERVED` 상수(설계 §9.1의 3계정: 백골·산정 71,000 / 명장·늪지 72,000 / 명장·산정 100,000)마다, 그 계정의 장비·지역으로 `bestSpot(...).income × ECON_CALIBRATION`이 실측의 ±25% 안이다. 계정 장비는 rod 5·bag 3·지역 12개 / rod 4·bag 3·지역 11개(산정 없음) / rod 4·bag 3·지역 12개. 찌는 `TACKLES` 전부 보유로 가정한다.
- [ ] **Step 2: 실행해 실패 확인**: `npx vitest run src/games/fishing/econCurve.test.ts` → FAIL(`ECON_CURVE` 없음).
- [ ] **Step 3: `economy.test.ts`에 테스트 추가**
  - `econRate(0) === ECON_CURVE[0][1]`
  - 두 점 사이 중간 투자액은 두 rate의 평균을 내림한 값
  - 마지막 점 투자액 × 10은 마지막 rate
  - `allowanceNow(0, null, t, 0) === econRate(0)`
  - `allowanceNow(0, t, t + 30 × 86_400_000, 0) === 3 × econRate(0)` (Review Focus 1)
  - `allowanceNow(100, t, t − 1000, 0) === 100`
  - `applyAllowance(1000, 400, 'world')`는 `{ got: 700, allowance: 0 }`
  - `applyAllowance(1000, 400, 'free')`는 `{ got: 400, allowance: 0 }`
  - `applyAllowance(300, 400, 'free')`는 `{ got: 300, allowance: 100 }`
  - `freeGold(..., sinceLastPlaySec: null)`는 지급된다 (Review Focus 3)
  - `freeGold(..., sinceLastPlaySec: minPlaySec − 1)`은 `asked 0`
  - `DAILY_PRIZES`는 `[12300, 10240, 8200, 6140, 4920, 4100]`
  - `dailyBudgetOk(3) === true`, `dailyBudgetOk(4) === false`
  - 지운 상수는 import 목록에서 뺀다.
- [ ] **Step 4: `economy.ts` 구현**: 위 Interfaces대로. `ECON_CURVE` 값은 Step 1 테스트 1이 출력하는 곡선을 붙여 넣는다(설계 §5.1 참고값과 대략 맞아야 한다: 0→약 1.5만, 최고→약 11만).
- [ ] **Step 5: 통과 확인**: `npx vitest run src/games/economy.test.ts src/games/fishing/econCurve.test.ts` → PASS. 테스트 2가 실패하면 계수를 고치지 말고 멈춰서 실측값과 시뮬레이션 값을 보고한다(설계 §5.1: 보정은 확정 단계).
- [ ] **Step 6: Commit**: `git commit -m "feat: 활동 한도·진행 배율 경제 상수와 순수 함수"`

### Task 2: DB — 활동 한도와 `_gold_move`

**Files:**
- Create: `supabase/migrations/<ts>_valley_allowance.sql` (`npx supabase@2 migration new valley_allowance`)
- Create: `supabase/tests/28_valley_allowance.test.sql`

**Interfaces:**
- Consumes: Task 1의 `ECON_CURVE`, `BANK_DAYS`, `OVER_PER_MILLE_WORLD`, `DAILY_PRIZES` 값.
- Produces:
  - `wallets.allowance bigint not null default 0`, `wallets.allowance_at timestamptz` (null 허용). 기존 행도 `allowance_at`을 null로 둔다. 그러면 첫 지급 때 그 시점 투자액(백필 뒤)의 하루치로 시작한다(설계 §4.4 "배포 시점 하루치").
  - `_economy()`: 기존 키에 `econ_curve`(배열의 배열), `bank_days`, `over_per_mille_world`를 더하고, `daily_prizes`는 2배 표로 바꾼다.
  - `_econ_invest(p_user uuid) returns bigint`: 숨김이 아닌 게임의 `game_records` 키 `econ_invest` 값 합(음수는 0).
  - `_econ_rate(p_invest bigint) returns bigint`: `econRate`와 같은 식(정수, 내림).
  - `_allowance_now(p_user uuid, p_now timestamptz) returns bigint`: 쓰지 않고 계산만 한다(`allowanceNow`와 같은 식).
  - `_gold_move(...)`: 시그니처 그대로. `p_delta > 0`이고 reason이 `free` 또는 `world`일 때만, 잠금 뒤 `_allowance_now`로 충전하고 `applyAllowance` 규칙으로 차감한다. 그다음 `wallets.allowance`·`allowance_at = now()`를 갱신하고, 줄었으면 `raw_delta`를 기록한다. 그 밖의 reason과 음수는 한도를 건드리지 않는다. 사이트 하루 상한 블록은 지운다.
  - `gold_ledger.reason` 체크 제약에 `farm`을 더한다(최신 정의 `20261129131806_multi_rooms.sql`의 목록 + `farm`).

- [ ] **Step 1: pgTAP 테스트 작성** (`21_free_bonus.test.sql` 형식, fixture는 superuser)
  - 30일 전 `allowance_at`에서 `world` 지급 → 3C까지만 전액
  - `allowance_at` null 지갑 → 첫 지급이 C까지 전액 (Review Focus 2)
  - 한도 400에서 `world` 1000 → 장부 delta 700, `raw_delta` 1000
  - 한도 400에서 `free` 1000 → delta 400. 그다음 `free` 지급 → 장부 행 없음(0이면 기록하지 않음)
  - 한도 0에서 `daily_prize`·`duel_payout`·`admin`·`farm` → 전액, `allowance` 그대로 (Review Focus 4)
  - 같은 `(reason, ref)` 두 번 → 한 번만
  - `econ_invest` 기록을 넣으면 C와 3C 상한이 커진다
  - `_economy()->'daily_prizes'` = 새 표
  - `farm` reason 행 insert 허용
- [ ] **Step 2: 실행해 실패 확인**: `npm run db:test` → 새 파일 FAIL.
- [ ] **Step 3: 마이그레이션 작성**: 위 Interfaces대로. `_economy()`는 `create or replace`로 키 전체를 다시 쓴다.
- [ ] **Step 4: 통과 확인**: `npm run db:test` → 전부 PASS(기존 `21_free_bonus` 등에서 깨지는 단언은 Task 3이 고치므로, 이 태스크에서는 `_gold_move`·지갑 관련 기존 파일만 맞춘다).
- [ ] **Step 5: Commit**: `feat: 쌓이는 활동 한도(_gold_move)·farm 장부 이유·상금 2배`

### Task 3: DB — 자유 플레이 지급·`my_wallet`

**Files:**
- Create: `supabase/migrations/<ts>_valley_free_gold.sql`
- Modify: `supabase/tests/21_free_bonus.test.sql` (자유 플레이 지급 단언을 새 규칙으로 바꾸고, 파일 이름은 그대로)
- Create: `supabase/tests/29_valley_free_gold.test.sql`

**Interfaces:**
- Consumes: Task 2의 `_econ_invest`, `_econ_rate`, `_allowance_now`, `_gold_move`.
- Produces:
  - `game_modes.min_play_sec integer not null default 0`
  - `_free_plays_gold()` 트리거 순서:
    1. `v_amt = least(floor(score × gold_per_point), gold_play_cap)`
    2. 지갑 잠금
    3. 같은 사람의 직전 `free_plays`(게임 무관, 이 행 제외) `played_at`과의 간격이 `min_play_sec` 미만이면 지급 없음
    4. `v_amt = v_amt × _econ_rate(_econ_invest) / _econ_rate(0)`(내림)
    5. `_gold_move(..., 'free', client_id, game_id)`

    게임별 하루 상한과 `_free_bonus_pct`는 쓰지 않는다.
  - `my_wallet()` 새 키:
    - `allowance` (`_allowance_now`)
    - `allowance_max` (3C)
    - `daily_charge` (C)
    - `econ_invest`
    - `econ_rate` (`round(C / R(0), 2)` numeric)
    - `last_free_at` (최근 `free_plays.played_at`, 없으면 null)

    `earned_today`·`today`·`free_bonus_pct`는 옛 화면 호환으로 남기고, `free_bonus_pct`는 0을 돌려준다.
  - `user_free_bonus(handle)`는 지우고 `user_econ_rate(p_handle text) returns numeric`을 만든다. 권한은 지운 함수와 같게 `authenticated`.

- [ ] **Step 1: 테스트 작성**
  - 하루 첫 판은 지급된다 (Review Focus 3)
  - `min_play_sec` 30인 게임에서, 다른 게임 판 10초 뒤에 들어온 판은 장부 행 없음, `free_plays` 행은 남음
  - `econ_invest`가 곡선 두 번째 점이면 판당 금액 × (R(I)/R(0))
  - 한도를 넘은 판은 0
  - 숨김 게임·`free = false`는 지급 없음(기존 단언 유지)
  - `my_wallet()` 새 키 값
  - `user_econ_rate`
- [ ] **Step 2: 실패 확인**: `npm run db:test`
- [ ] **Step 3: 마이그레이션 구현**
- [ ] **Step 4: 통과 확인**: `npm run db:test` → 전부 PASS.
- [ ] **Step 5: Commit**: `feat: 자유 플레이 진행 배율·최소 한 판 시간, my_wallet 활동 한도`

### Task 4: `WorldLogic` 계약과 `world` 함수

**Files:**
- Modify: `src/games/types.ts`
- Modify: `supabase/functions/world/handler.ts`
- Modify: `supabase/functions/world/handler.test.ts`
- Modify: `src/games/registry.test.ts` (예약 키 검사)

**Interfaces:**
- Produces:
  - `WorldLogic.econInvest?(state: State): number` (0 이상 정수)
  - `apply` 반환에 `baseGold?: number` (0 이상 정수)
  - `export const ECON_INVEST_RECORD_KEY = 'econ_invest'`
  - `freeBonus?`와 `FREE_BONUS_RECORD_KEY`는 지운다(낚시 구현은 Task 5가 지운다). `previewData` 주석의 예약 키 목록도 바꾼다.
- handler:
  - **(a)** `econInvest`가 있으면 요청마다 계산한다. 저장값보다 클 때만 upsert한다(`greatest`) (Review Focus 5). 음수나 정수가 아니면 throw.
  - **(b)** `r.baseGold > 0`이면 `goldMove(tx, uid, baseGold, 'farm', `${action.id}:farm`, gameId)`. 지갑이 없는 게임이면 throw.
  - **(c)** `gold_capped` 판정은 `world` 증감에만 적용한다(지금 그대로).
  - `freeBonus` 블록은 지운다.

- [ ] **Step 1: `handler.test.ts`에 테스트 추가**
  - `econInvest` 기록 생성
  - 더 작은 값이 오면 유지
  - 더 큰 값이 오면 갱신
  - `baseGold` → reason `farm` 장부 행, 한도는 그대로
  - 지갑 없는 게임의 `baseGold`는 500
- [ ] **Step 2: 실패 확인**: `npm run fn:test`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인**: `npm run fn:test` PASS, `npx vitest run src/games/registry.test.ts` PASS.
- [ ] **Step 5: Commit**: `feat: world 함수 투자액 기록·농사 기본 수입 경로`

### Task 5: 낚시 투자액과 백필

**Files:**
- Create: `src/games/fishing/invest.ts`, `src/games/fishing/invest.test.ts`
- Modify: `src/games/fishing/logic.ts` (`econInvest` 연결, `freeBonus` 제거), `logic.test.ts`, `data.test.ts`
- Create: `scripts/econ-backfill.ts`, `scripts/econ-backfill.sh`, `scripts/econ-backfill.test.ts`
- Modify: `package.json` (`"econ:backfill": "bash scripts/econ-backfill.sh"`)

**Interfaces:**
- Consumes: Task 4의 `econInvest` 계약.
- Produces:
  - `econInvest(state: State): number` (`invest.ts`). 아래 항목의 합이다.
    - 낚싯대 2..`rodTier` 가격, 가방 2..`bagTier` 가격, 보유 찌 가격, `state.areas`에 있는 `UNLOCKS` 가격(`data.ts`)
    - 섬: 구역 1..`cleared`의 `clearCost`, 도구 단계마다 `toolCost`, 집 1..`house`의 `houseCost`. 각각 `gold + MAT_VALUE` 환산
    - 완료한 `CHALLENGES`마다 `freeBonusPct × CHALLENGE_VALUE_PER_PCT`
  - `MAT_VALUE: Mats` (재료 하나의 JWD 환산)
  - `CHALLENGE_VALUE_PER_PCT: number`
  - 수치는 설계 §5.2 규칙으로 정하고 출처를 주석에 남긴다.
    - 재료: 섬에서 그 재료 하나를 모으는 데 걸리는 시간 × `econRate(0)`
    - 도전과제: 열 개 합이 낚시 곡선에서 보너스 400%에 해당하던 몫과 비슷하게
  - `backfillSql(rows: { user_id: string; state: unknown; logic_version: number }[]): string`: `logic.migrate` → `econInvest`. `game_records`에 `on conflict do update set value = greatest(...)` SQL을 만든다. 세이브는 쓰지 않는다.

- [ ] **Step 1: 테스트 작성**
  - `invest.test.ts`:
    - 새 세이브 0
    - rod 4·bag 3·찌 5개·지역 해금 전부 = 해당 가격 합
    - 섬 cleared 2·house 1 = `clearCost(1..2)` + `houseCost(1)` (재료 환산 포함)
    - 도전과제 하나 완료 시 `pct × CHALLENGE_VALUE_PER_PCT`
  - `econ-backfill.test.ts`:
    - 두 행 입력 → 두 upsert 문
    - 옛 버전 state도 migrate 후 계산
- [ ] **Step 2: 실패 확인**: `npx vitest run src/games/fishing/invest.test.ts scripts/econ-backfill.test.ts`
- [ ] **Step 3: 구현**
  - `econ-backfill.sh`는 `ttt:load.sh`처럼 `DATABASE_URL`을 검사한다.
  - 흐름: `psql -At -c "select json_agg(json_build_object('user_id',user_id,'state',state,'logic_version',logic_version)) from world_saves where game_id='fishing'"` → `node scripts/econ-backfill.ts` → `psql -v ON_ERROR_STOP=1 -1`
- [ ] **Step 4: 통과 확인**: 위 테스트 PASS, `npm test` 중 `fishing/*` PASS.
- [ ] **Step 5: 로컬 DB 백필 확인**: `scripts/db-up.sh`의 `TEST_DB_URL`로 `DATABASE_URL=... npm run econ:backfill` → 오류 없이 끝남.
- [ ] **Step 6: Commit**: `feat: 낚시 투자액(econInvest)과 백필 스크립트`

### Task 6: 미니게임 지급 다시 맞추기

**Files:**
- Modify: `src/games/<id>/manifest.ts`, `src/games/<id>/gold.test.ts` (ball-run, career-quiz, neon-rider, sneak-exam, toothbrush, who-are-ya, missing-11 — missing-11은 `gold.test.ts`가 없으면 만든다)
- Create: `supabase/migrations/<ts>_valley_free_rates.sql`
- Modify: `src/games/registry.test.ts`, `src/games/types.ts`(manifest `gold` 주석)

**Interfaces:**
- Consumes: Task 1의 `FreeGold`, `hourlyGold`, `econRate`, `FREE_AVG_PLAY_MAX`, `FREE_PLAY_CAP_MAX`. Task 3의 `game_modes.min_play_sec`.
- Produces:
  - 마이그레이션 고정 형식(게임마다 한 줄): `update public.game_modes set gold_per_point = X, gold_play_cap = Y, min_play_sec = Z where game_id = '…';`
  - `registry.test.ts`의 정규식은 옛 형식(`gold_daily_cap`)과 새 형식을 모두 읽는다. 비교 대상은 `{ perPoint, playCap, minPlaySec }`이고, 옛 형식 줄은 `minPlaySec`를 바꾸지 않는다.

- [ ] **Step 1: 실측값 뽑기.** 운영 DB에서 아래 쿼리로 게임별 값을 뽑아 각 `gold.test.ts` 머리 주석에 날짜와 함께 남긴다.

```sql
with fp as (select f.*, extract(epoch from f.played_at - lag(f.played_at) over (partition by f.user_id, f.game_id order by f.played_at)) gap from free_plays f),
b as (select * from fp where gap is not null and gap <= 600)
select game_id, count(*) n,
  percentile_cont(0.5) within group (order by gap) med_gap,
  percentile_cont(0.05) within group (order by gap) p5_gap,
  avg(score) avg_score,
  (select percentile_cont(0.5) within group (order by m) from (select avg(score) m from free_plays x where x.game_id=b.game_id group by user_id) s) median_of_user_means
from b group by game_id;
```

  - 기준 한 판 시간 = `med_gap`
  - 기준 점수 = `avg_score`. 다만 한 사람이 그 게임 판의 50%를 넘게 했으면 `median_of_user_means`를 쓴다.
  - `minPlaySec` = `floor(p5_gap)`. `n < 30`이면 `floor(med_gap / 2)`.
- [ ] **Step 2: 각 `gold.test.ts`를 새 기준으로 작성**
  - `hourlyGold(AVG_SCORE, INTERVAL_SEC, g.perPoint)`가 `econRate(0)` ±20%
  - `floor(AVG_SCORE × perPoint) < FREE_AVG_PLAY_MAX`
  - `playCap = min(round10(5 × 기준 한 판), FREE_PLAY_CAP_MAX)`
  - `g.minPlaySec === MIN_PLAY_SEC`
- [ ] **Step 3: 실패 확인**: `npx vitest run src/games/*/gold.test.ts src/games/registry.test.ts`
- [ ] **Step 4: manifest `gold`와 마이그레이션 줄 작성**: `perPoint = econRate(0) × INTERVAL_SEC / 3600 / AVG_SCORE`, 소수 4자리.
- [ ] **Step 5: 통과 확인**: 위 테스트, `npm run db:test` PASS.
- [ ] **Step 6: Commit**: `feat: 미니게임 지급을 실측 한 판 시간과 진행 배율 기준으로`

### Task 7: 화면

**Files:**
- Modify: `src/platform/wallet/api.ts`(+test), `src/lib/walletStore.ts`(+test), `src/platform/wallet/WalletBadge.tsx`(+test), `src/platform/games/PlayRunner.tsx`, `src/platform/games/PlayRunner.gold.test.tsx`, `src/platform/profile/ProfilePage.tsx`(+test), `src/platform/world/WorldPage.tsx`(+test), `src/games/fishing/Menus.tsx`(도전과제 보너스 문구)

**Interfaces:**
- Consumes: Task 3의 `my_wallet` 키, `user_econ_rate`. Task 1의 `freeGold`, `allowanceNow`.
- Produces:
  - `MyWallet`·`WalletSnapshot`에 `allowance`, `allowanceMax`, `dailyCharge`, `econInvest`, `econRate`, `allowanceAt: number`(받은 시각 ms), `lastFreeAt: number | null`을 더한다. `freeBonusPct`·`earnedToday`는 지운다.
  - `setWallet`·`setBalance` 시그니처도 이에 맞춘다.
- 문구(설계 §8.1):
  - 배지 보조 줄: `남은 한도 {allowance} / {allowanceMax}`. `format.ts`의 만 단위 표기를 쓴다.
  - 배지를 누르면 설명: "활동 한도는 하루치씩 계속 충전되고 최대 3일치까지 쌓여요. 미니게임은 한도까지, 낚시는 넘은 뒤에도 절반이 들어와요."
  - `gold_capped` 알림: "활동 한도를 넘어 절반만 들어왔어요"
  - 자유 플레이 결과:
    - 한도 소진: "활동 한도를 다 써서 이번 판은 JWD가 없어요"
    - 너무 빠른 판: "너무 빨리 끝난 판은 JWD가 없어요"
    - 배율이 1보다 크면 "(진행 배율 ×{econRate})"
  - 프로필 요약: "진행 배율 ×N.N"
  - 낚시 메뉴의 "자유 플레이 보너스 +N%" 문구는 "밸리 진행에 반영돼요"로 바꾼다.
- 미리 계산: `PlayRunner`는 `allowanceNow(w.allowance, w.allowanceAt, Date.now(), w.econInvest)`와 `sinceLastPlaySec = (Date.now() − lastFreeAt)/1000`으로 `freeGold`를 부른다.

- [ ] **Step 1: 각 테스트 파일에 위 문구·값 단언을 추가하거나 바꾸기** (`fetchMyWallet`의 새 키 매핑, 배지 표시, `PlayRunner`의 세 가지 결과 문구, 프로필 배율, `WorldPage` 알림 문구)
- [ ] **Step 2: 실패 확인**: `npx vitest run src/platform src/lib`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인**: `npm test && npm run typecheck && npm run build` PASS(이 태스크 끝에서 Task 1이 지운 상수의 사용처가 모두 사라져야 한다).
- [ ] **Step 5: Commit**: `feat: 활동 한도·진행 배율 화면`

### Task 8: 진행 속도 다시 재기

**Files:**
- Modify: `src/games/fishing/econSim.ts` (`DayPlan`에 `allowance?: true`)
- Modify: `src/games/fishing/gold.test.ts`, `src/games/economyPace.test.ts`

**Interfaces:**
- Consumes: Task 1의 `allowanceNow`, `applyAllowance`, `econRate`. Task 5의 `econInvest` 규칙. 시뮬레이션은 누적 구매액을 투자액으로 쓴다.
- `DayPlan.allowance === true`이면 판매 수입마다 `applyAllowance(..., 'world')`를 적용한다. 하루 경계에서 `allowanceNow`로 하루치를 충전한다(시뮬레이션은 매일 같은 시각에 접속한다고 가정).

- [ ] **Step 1: `gold.test.ts`의 날짜 기록 테스트를 `allowance: true`로 바꾸기**
  - 하루 1시간 완료일이 지금 기록 30.4일의 ±5% 안 (설계 실패 조건 1)
  - 2·3·5·10시간 기록은 새 값으로 갱신하고, 1시간보다 빨라야 한다
- [ ] **Step 2: `economyPace.test.ts`의 사이트 상한 단언을 활동 한도 기준으로 바꾸기**: "미니게임만 하루 1시간 = 그날 충전량 ±20%"
- [ ] **Step 3: 실패 확인 → 구현 → 통과 확인**: `npx vitest run src/games/fishing/gold.test.ts src/games/economyPace.test.ts`. 1시간 기준이 ±5%를 벗어나면 `ECON_CALIBRATION`을 바꾸지 말고 멈춰서 보고한다.
- [ ] **Step 4: Commit**: `test: 활동 한도 기준 낚시 진행 속도 기록`

### Task 9: 문서와 배포 절차

**Files:**
- Modify: `CLAUDE.md` (지갑·경제 항목: 사이트 하루 상한 → 활동 한도, `free_bonus` → `econ_invest`, 자유 플레이 골드 고정 형식 줄, 게임 추가 절차의 골드 규칙)
- Modify: `docs/deploy-checklist.md` (새 절 "밸리 경제 개편 배포")

- [ ] **Step 1: 배포 절 작성.** 순서:
  1. 데일리 정산이 끝난 KST 새벽
  2. `npx supabase@2 db push`(Task 2·3·6 마이그레이션)
  3. 바로 `DATABASE_URL=… npm run econ:backfill`
  4. `npx supabase@2 functions deploy world --no-verify-jwt`
  5. Vercel 머지·배포
  6. 수동 확인
     - 내 지갑 `my_wallet()`의 `allowance`·`econ_rate`
     - 자유 플레이 한 판 지급
     - 너무 빠른 판 0
     - 낚시 판매 후 한도 감소
- [ ] **Step 2: 농장·섬 일정 하네스 재실행 메모.** 인수인계 묶음 `run.mjs`는 낚시 수입이 한도를 받게 됐으므로 병행 시나리오 결과가 바뀐다. 이 저장소 밖 작업이라 체크리스트에 "농장 설계 전에 다시 돌림" 한 줄만 남긴다.
- [ ] **Step 3: 전체 확인**: `npm test && npm run typecheck && npm run build && npm run db:test && npm run fn:test` → 모두 PASS.
- [ ] **Step 4: Commit**: `docs: 밸리 경제 개편 규칙·배포 절차`
