# 마을 금고와 공용 시설 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사이트 공용 금고에 직접 기부와 활동 한도 초과분이 쌓이고, 누계가 문턱에 닿을 때마다 마을 등대가 한 단계 자라며 모두의 하루 충전량 바닥이 오른다. 기여자는 순위판·이름 새김·동상·칭호·한정 꾸미기를 받는다.

**Architecture:** 금고는 SQL(테이블 3개 + 함수)에 있고 골드는 `_gold_move`로만 움직인다. 충전량을 읽는 모든 곳을 새 함수 `_econ_rate_of(user)`(곡선 값과 금고 바닥 중 큰 값)로 바꾼다. 화면은 플랫폼 데이터 계층 `src/platform/vault/`(RPC 2개)을 낚시 게임이 불러 쓰고(명예의 전당과 같은 방식), 칭호·꾸미기는 `world` 함수가 `ctx.donated`로 넘긴 내 직접 기부 누계로 그때그때 판정한다.

**Tech Stack:** Postgres(Supabase 마이그레이션, pgTAP 방식 `supabase/tests`), Deno Edge Function `world`, TypeScript·React·Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-village-vault-design.md`

**브랜치·PR:** main 위에서 시작한다(철광석 PR #228이 먼저 머지됐으면 그 위).
- PR ① `feat/vault-1-db` (Task 1~4): 경제 상수·DB·RPC·`world` 연결·플랫폼 데이터 계층. 화면 없음. 배포하면 금고가 조용히 쌓이기 시작한다.
- PR ② `feat/vault-2-village` (Task 5~8, ① 위): 낚시 로직(칭호·꾸미기)·등대와 동상·패널·기록·문서.

## Global Constraints

- 골드는 `_gold_move`로만 바꾼다. `wallets`·`gold_ledger`를 직접 쓰지 않는다. 잠금 순서: 세이브·대국·대회 → 지갑 → **금고**(늘 마지막).
- 단계(누계 문턱 → 바닥): 600,000 → 15,000 · 1,800,000 → 25,000 · 3,800,000 → 35,000 · 7,000,000 → 45,000 · 12,000,000 → 55,000. 원본 `src/games/economy.ts` `VAULT_STAGES`, SQL 사본 `_economy()` 키 `vault_stages`(`[[600000,15000],…]`), `economy.test.ts`가 비교.
- 내 충전량 = max(`_econ_rate(_econ_invest(user))`, 완성 단계의 바닥). 기준값 `_econ_rate(0)`(미니게임 배율의 분모)은 그대로.
- 자동 적립: `world`는 넘은 몫 중 지급되지 않는 50%, `free`는 넘은 몫 전부. 받는 사람의 지급액·장부는 지금과 같다.
- 직접 기부: 한 번에 1,000 JWD 이상 정수, 잔액까지, 되돌릴 수 없음, 상한 없음. 승인 사용자만(`_require_approved`).
- 직접 기부 누계 문턱: 칭호 50,000 「마을 후원자」 · 300,000 「마을의 기둥」 · 1,000,000 「펨타듀의 은인」; 꾸미기 100,000 「기념 등불」(섬 꾸미기) · 500,000 「후원자 조끼」(옷). 자동 적립은 이 문턱에 넣지 않는다.
- 순위판·이름 새김·동상은 직접 기부 + 자동 적립 합계 순. 동률이면 그 합계에 먼저 닿은 사람.
- 기부액은 `econ_invest`에 넣지 않는다. 금고에서 돈을 꺼내는 길은 없다.
- 금고 단계 변화로 `logic.version`을 올리지 않는다. 낚시 로직을 바꾸는 Task 5에서만 한 번 올린다(그때 main의 값 + 1).
- 플랫폼 코드에 게임별 분기 금지. 화면 문구 한국어, 화폐 `JWD`, 색은 토큰만(낚시 캔버스 안·`--px-*` 글상자 예외).
- DB 변경은 마이그레이션 파일로만(`supabase/migrations/YYYYMMDDHHMMSS_<이름>.sql`, UTC 시각. `npx supabase@2 migration new`가 멈추면 같은 형식으로 손으로 만든다). 새 테이블은 RLS를 켜고 정책을 두지 않는다(RPC로만 읽고 쓴다).
- 커밋 `type: 내용`, 꼬리말 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` · `Claude-Session: https://claude.ai/code/session_01T7oyVtqX26kZTYjNkn9zqs`. 푸시 전 `npm test && npm run typecheck && npm run build`, DB를 바꾼 작업은 `npm run db:test`·`npm run fn:test`도.

## Review Focus

1. **같은 기부 요청이 두 번 온다**(두 번 누름·응답 잃고 재시도, 같은 `p_ref`): 지갑에서 한 번만 빠지고 금고에도 한 번만 든다 → Task 3.
2. **장부 행이 없는 초과 지급이 다시 온다**(`free`가 한도를 다 넘어 지급 0이면 `_gold_move`는 장부를 안 쓴다 → 같은 `(reason, ref)`로 재호출되면 중복 확인이 못 막는다): 금고에는 한 번만 든다 → Task 2.
3. **한 번의 기부가 여러 단계를 넘는다**: 넘은 단계마다 기록이 생기고 마지막 기부자는 같은 사람, 바닥은 가장 높은 단계 값 → Task 2.
4. **잘못된 기부 금액**: 999, 0, 음수, 잔액 초과, 승인 안 된 사용자 → 거절되고 지갑·금고·기록이 그대로 → Task 3.
5. **금고 값을 못 받은 화면**(RPC 실패·응답 모양 틀림): 패널은 "불러오지 못했어요"와 다시 시도, 등대는 0단계 그림, 동상은 빈 받침대로 그리고 게임은 멈추지 않는다 → Task 4(해석)·Task 7(화면).

---

## PR ① `feat/vault-1-db`

### Task 1: 경제 상수와 `_economy()` 사본

**Files:**
- Modify: `src/games/economy.ts`
- Modify: `src/games/economy.test.ts`
- Create: `supabase/migrations/<ts>_vault_stages.sql` (`_economy()`를 `create or replace`로 다시 정의: 지금 마지막 정의의 키를 모두 그대로 두고 `vault_stages`만 더한다)

**Interfaces:**
- Produces (`economy.ts`):
  - `VAULT_STAGES: readonly (readonly [need: number, floor: number])[] = [[600_000, 15_000], [1_800_000, 25_000], [3_800_000, 35_000], [7_000_000, 45_000], [12_000_000, 55_000]]` (need는 누계 문턱)
  - `vaultStage(total: number): number` (0~5)
  - `vaultFloor(total: number): number` (0단계면 0)
  - `rateWithFloor(rate: number, floor: number): number` (= `Math.max(rate, floor)`)
  - `VAULT_MIN_GIFT = 1000`

- [ ] **Step 1: 실패하는 시험** (`economy.test.ts`)
```ts
it('금고 단계: 문턱에 닿는 순간 그 단계', () => {
  expect([0, 599_999, 600_000, 1_799_999, 1_800_000, 3_800_000, 7_000_000, 11_999_999, 12_000_000, 99_000_000].map(vaultStage))
    .toEqual([0, 0, 1, 1, 2, 3, 4, 4, 5, 5])
  expect([0, 600_000, 1_800_000, 3_800_000, 7_000_000, 12_000_000].map(vaultFloor)).toEqual([0, 15_000, 25_000, 35_000, 45_000, 55_000])
})
it('바닥은 곡선 값이 낮을 때만 건다', () => {
  expect(rateWithFloor(econRate(0), 55_000)).toBe(55_000)
  expect(rateWithFloor(94_100, 55_000)).toBe(94_100)
  expect(rateWithFloor(econRate(0), 0)).toBe(econRate(0))
})
it('가장 높은 바닥은 투자 30만의 충전량보다 낮다(중간 그룹을 넘지 않는다)', () => {
  expect(VAULT_STAGES.at(-1)![1]).toBeLessThan(econRate(300_000))
})
```
그리고 기존 `_economy()` 비교 시험의 기대 객체에 `vault_stages: VAULT_STAGES`를 더한다.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/economy.test.ts` → FAIL.
- [ ] **Step 3: 구현** — 위 Interfaces와 마이그레이션.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/economy.test.ts && npm run typecheck` → PASS.
- [ ] **Step 5: 커밋** — `feat: 금고 단계 상수와 _economy 사본`

### Task 2: 금고 테이블 · 적립 · 충전량 바닥

**Files:**
- Create: `supabase/migrations/<ts>_village_vault.sql`
- Create: `supabase/tests/32_village_vault.test.sql` (번호는 그때 마지막 + 1, 기존 `28_valley_allowance.test.sql` 형식)

**Interfaces:**
- Consumes: Task 1 `_economy() -> 'vault_stages'`.
- Produces (SQL):
  - `public.vault` — 한 줄 테이블: `id boolean primary key default true check (id)`, `total bigint not null default 0 check (total >= 0)`, `stage int not null default 0`, `updated_at timestamptz`. 마이그레이션이 한 줄을 넣는다.
  - `public.vault_log` — `id bigserial pk`, `user_id uuid not null`, `amount bigint not null check (amount > 0)`, `kind text check (kind in ('gift','auto'))`, `reason text not null`, `ref text not null`, `created_at timestamptz default now()`, `unique (user_id, kind, reason, ref)`.
  - `public.vault_stages_done` — `stage int primary key`, `done_at timestamptz`, `closer uuid null`, `names jsonb not null`(`[{user_id, handle, gift, auto}]`, 합계 내림차순).
  - `_vault_add(p_user uuid, p_amount bigint, p_kind text, p_reason text, p_ref text) returns boolean` — `vault_log`에 `on conflict do nothing`으로 넣고, 안 들어갔으면 false. 들어갔으면 `vault` 행을 `for update`로 잠가 `total`을 더하고, 새 `total`이 넘은 단계마다(낮은 단계부터) `vault_stages_done`에 기록(`closer` = `p_kind = 'gift'`이면 `p_user`, 아니면 null; `names`는 그 순간 `vault_log` 합으로 계산)하고 `stage`를 올린다. true.
  - `_vault_floor() returns bigint` (stable) — `vault.stage`의 바닥, 0단계면 0.
  - `_econ_rate_of(p_user uuid) returns bigint` (stable) — `greatest(_econ_rate(_econ_invest(p_user)), _vault_floor())`.
  - `_vault_given(p_user uuid) returns bigint` (stable) — 그 사람의 `kind = 'gift'` 합.
  - 위 함수는 모두 `security definer set search_path = public`, `public, anon, authenticated`에서 실행 권한을 뺀다.
- 바꾸는 기존 함수(각각 지금 마지막 정의를 복사해 그 줄만 바꾼다):
  - `_allowance_now`: `v_c := _econ_rate_of(p_user)`.
  - `_free_plays_gold`(마지막 정의는 `20261203122119_free_gold_option_scale.sql`): 배율의 분자를 `_econ_rate_of(new.user_id)`로.
  - `my_wallet`: `v_c := _econ_rate_of(v_uid)` (그래서 `daily_charge`·`allowance_max`·`econ_rate`가 바닥을 반영한다).
  - `user_econ_rate`: 분자를 `_econ_rate_of(v_target)`로.
  - `_gold_move`: 3) 한도 분기에서 지급되지 않는 몫 `p_delta - v_got`이 0보다 크면 `perform _vault_add(p_user, p_delta - v_got, 'auto', p_reason, p_ref)`. **`v_got <= 0`으로 일찍 돌아가기 전에** 부른다. 지갑을 잠근 뒤라 잠금 순서가 맞다.
  - `gold_ledger_reason_check`: 지금 마지막 목록에 `'vault'`를 더한다.

- [ ] **Step 1: 실패하는 DB 시험** — `32_village_vault.test.sql`에 다음을 단언한다(픽스처 사용자·`_gold_move` 호출 방식은 28번 시험을 따른다).
  1. `world` 초과: 남은 한도 1,000인 사용자에게 `_gold_move(u, 3000, 'world', 'r1')` → 잔액 +2,000, `vault.total` = 1,000, `vault_log` 한 줄 `(u, 1000, 'auto', 'world', 'r1')`.
  2. `free` 초과(일부): 남은 한도 1,000에 `_gold_move(u, 3000, 'free', 'r2')` → 잔액 +1,000, 금고 +2,000.
  3. `free` 전부 초과(지급 0, 장부 없음): 한도 0에 `_gold_move(u, 500, 'free', 'r3')`를 **두 번** → 금고 +500 한 번만, `gold_ledger`에 `r3` 행 없음(Review Focus 2).
  4. 한도 안 지급·지출·`farm`·`reward`는 금고를 건드리지 않는다.
  5. `_vault_add(u, 600000, 'gift', 'vault', 'g1')` → `stage` 1, `_vault_floor()` 15,000, `vault_stages_done` 1번에 `closer = u`, `names`에 u.
  6. 한 번에 여러 단계: 빈 금고에 `_vault_add(u, 4000000, 'gift', 'vault', 'g2')` → `stage` 3, `vault_stages_done` 3줄 모두 `closer = u`, `_vault_floor()` 35,000(Review Focus 3).
  7. 자동 적립으로 문턱을 넘으면 `closer`는 null.
  8. 바닥: 투자 0인 사용자의 `_econ_rate_of` = 단계 0일 때 `_econ_rate(0)`, 단계 1일 때 15,000. `_econ_rate(_econ_invest(v))`가 94,000대인 사용자는 단계 5에서도 그대로.
  9. `_allowance_now`·`my_wallet()`의 `daily_charge`·`_free_plays_gold` 배율이 단계 1에서 15,000 기준으로 바뀐다(투자 0 사용자: 배율 = 15000 / `_econ_rate(0)`).
  10. 맞춤: 모든 시험 끝에 `vault.total = (select sum(amount) from vault_log)`.
  11. `authenticated` 역할로 `vault`·`vault_log`·`vault_stages_done`을 select하면 0줄(RLS), `_vault_add` 직접 호출은 권한 오류.
- [ ] **Step 2: 실패 확인** — `npm run db:test` → 32번 FAIL(테이블 없음).
- [ ] **Step 3: 구현** — 위 Interfaces대로 마이그레이션 하나에.
- [ ] **Step 4: 통과 확인** — `npm run db:test` 전체 PASS, `npx vitest run src/games/economy.test.ts`(마이그레이션 마지막 정의 비교) PASS.
- [ ] **Step 5: 커밋** — `feat: 마을 금고 테이블·자동 적립·충전량 바닥`

### Task 3: 기부·조회 RPC

**Files:**
- Create: `supabase/migrations/<ts>_vault_rpc.sql`
- Create: `supabase/tests/33_vault_rpc.test.sql`

**Interfaces:**
- Consumes: Task 2 전부.
- Produces:
  - `vault_donate(p_amount bigint, p_ref text) returns jsonb` — `_require_approved()`; `p_amount`이 null이거나 1,000 미만이면 `raise exception 'bad_amount'`(errcode `P0001`); `p_ref`는 `^[0-9a-f-]{36}$` 아니면 `bad_ref`; `_gold_move(auth.uid(), -p_amount, 'vault', p_ref)`(모자라면 그 함수가 `not_enough_gold`); `_vault_add(auth.uid(), p_amount, 'gift', 'vault', p_ref)`; `vault_view(null)`와 같은 모양에 `balance`를 더해 돌려준다. 같은 `p_ref` 재호출은 장부·금고 기록의 unique로 아무것도 바꾸지 않고 지금 상태를 돌려준다.
  - `vault_view(p_avatar_game text) returns jsonb` (stable, `_require_approved()`):
    ```
    { total, stage, floor, next: { stage, need, left } | null,
      me: { gift, auto },
      ranks: [{ handle, gift, auto, avatar }]   -- 합계 내림차순, 동률은 마지막 적립 시각이 이른 사람 먼저, 최대 20명
      top: { handle, sum, avatar } | null,       -- ranks[0]
      stages: [{ stage, done_at, closer, names: [{ handle, gift, auto }] }] }
    ```
    `avatar`는 `p_avatar_game`이 있으면 그 게임 `game_records` 키 `avatar`의 `detail`(명예의 전당 `hall_of_fame`과 같은 방식), 없으면 null. `handle`은 `profiles.handle`(프로필이 없어졌으면 `names`에 저장해 둔 값).
  - 둘 다 `authenticated`에만 실행 권한.

- [ ] **Step 1: 실패하는 DB 시험** — `33_vault_rpc.test.sql`:
  1. 잔액 5,000인 승인 사용자 `vault_donate(2000, ref)` → 잔액 3,000, 장부 `(-2000, 'vault', ref)` 한 줄, `vault.total` 2,000, 응답 `me.gift` 2,000.
  2. 같은 `ref`로 한 번 더 → 잔액 3,000 그대로, 금고 2,000 그대로(Review Focus 1).
  3. `vault_donate(999, …)`·`(0, …)`·`(-5, …)`·`(null, …)` → `bad_amount`; 잔액보다 큰 금액 → `not_enough_gold`; 모두 지갑·금고·기록 변화 없음. 승인 안 된 사용자 → 기존 승인 오류(Review Focus 4).
  4. 기부는 활동 한도를 쓰지 않는다(`wallets.allowance` 그대로)고 `_econ_invest`도 그대로다.
  5. `vault_view`: A가 기부 3,000·자동 1,000, B가 기부 4,000이면 `ranks` 순서 A·B는 합계 같음 → 먼저 4,000에 닿은 사람이 앞; `top.handle`이 그 사람; `next.left` = 600,000 − total; 단계 1을 넘긴 뒤 `stages[0].names`에 둘 다, `closer`는 넘긴 사람의 handle.
  6. `anon`은 두 RPC 모두 권한 오류.
- [ ] **Step 2: 실패 확인** — `npm run db:test` → 33번 FAIL.
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — `npm run db:test` PASS.
- [ ] **Step 5: 커밋** — `feat: 금고 기부·조회 RPC`

### Task 4: `world` 연결과 플랫폼 데이터 계층

**Files:**
- Modify: `src/games/types.ts` (`WorldCtx`에 `donated?: number`)
- Modify: `supabase/functions/world/handler.ts` (충전량을 `_econ_rate_of`로, `donated`를 `_vault_given`으로 같은 자리에서 읽어 ctx에)
- Modify: `supabase/functions/world/handler.test.ts`
- Create: `src/platform/vault/api.ts`, `src/platform/vault/api.test.ts`

**Interfaces:**
- Consumes: Task 2 `_econ_rate_of`·`_vault_given`, Task 3 RPC 모양.
- Produces:
  - `WorldCtx = { now; rng; gold; econRate?: number; donated?: number }` (지갑 게임 행동에만 채운다)
  - `src/platform/vault/api.ts`:
    - `type VaultRank = { handle: string; gift: number; auto: number; avatar: string | null }`
    - `type VaultStageDone = { stage: number; doneAt: string; closer: string | null; names: { handle: string; gift: number; auto: number }[] }`
    - `type VaultView = { total: number; stage: number; floor: number; next: { stage: number; need: number; left: number } | null; me: { gift: number; auto: number }; ranks: VaultRank[]; top: { handle: string; sum: number; avatar: string | null } | null; stages: VaultStageDone[] }`
    - `parseVault(raw: unknown): VaultView | null` (모양이 틀리면 null, 숫자가 아닌 칸·음수는 그 줄을 버린다)
    - `loadVault(avatarGame: string | null): Promise<VaultView | null>` (`rpc('vault_view', { p_avatar_game })`, 실패하면 null)
    - `donate(amount: number): Promise<{ ok: true; view: VaultView; balance: number } | { ok: false; error: string }>` (호출마다 `crypto.randomUUID()`로 `p_ref`를 만들고, 네트워크 오류면 **같은 ref로 한 번** 다시 보낸다)
    - `EMPTY_VAULT: VaultView` (0단계·빈 목록)

- [ ] **Step 1: 실패하는 시험**
  - `handler.test.ts`: "ctx.econRate는 금고 바닥을 반영한다"(금고를 600,000으로 만든 뒤 투자 0 사용자의 `rate` 행동 결과가 15000), "ctx.donated는 내 직접 기부 합"(자동 적립은 안 들어감, 기부 없으면 0).
  - `api.test.ts`:
```ts
it('모양이 맞으면 그대로, 틀리면 null', () => {
  expect(parseVault({ total: 5, stage: 0, floor: 0, next: { stage: 1, need: 600000, left: 599995 }, me: { gift: 5, auto: 0 }, ranks: [{ handle: 'a', gift: 5, auto: 0, avatar: null }], top: { handle: 'a', sum: 5, avatar: null }, stages: [] }))
    .toMatchObject({ total: 5, ranks: [{ handle: 'a' }] })
  for (const bad of [null, 'x', {}, { total: -1 }, { total: 1, stage: 'a' }]) expect(parseVault(bad)).toBeNull()
})
it('이상한 순위 줄은 버리고 나머지는 살린다', () => {
  const v = parseVault({ ...ok, ranks: [{ handle: 'a', gift: 1, auto: 0, avatar: null }, { handle: 3 }, null] })!
  expect(v.ranks.map((r) => r.handle)).toEqual(['a'])
})
it('기부: 네트워크 오류면 같은 ref로 한 번만 다시 보낸다', async () => { /* rpc를 mock: 첫 호출 throw, 둘째 성공 → 두 호출의 p_ref가 같고 호출은 정확히 2번 */ })
it('기부: 서버 거절은 다시 보내지 않고 코드를 돌려준다', async () => { /* not_enough_gold → { ok: false, error: 'not_enough_gold' }, 호출 1번 */ })
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/platform/vault && npm run fn:test` → FAIL.
- [ ] **Step 3: 구현.** `api.ts`는 `src/platform/world/hallOfFame.ts`의 해석 도우미 방식(`isObj`·`num`·`str`)을 따른다.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/platform/vault && npm run fn:test && npm run typecheck` → PASS.
- [ ] **Step 5: 커밋·PR ①** — `feat: world에 금고 바닥·기부 누계 전달, 금고 데이터 계층`. `npm test && npm run typecheck && npm run build && npm run db:test` 뒤 푸시, PR 본문에 배포 순서: DB push → `world` 재배포 → 머지. "이 PR부터 금고가 쌓이고 60만에 닿으면 바닥 15,000이 적용된다. 화면은 PR ②."

---

## PR ② `feat/vault-2-village`

### Task 5: 낚시 로직 — 후원 칭호·한정 꾸미기

**Files:**
- Create: `src/games/fishing/patron.ts`, `src/games/fishing/patron.test.ts`
- Modify: `src/games/fishing/achievements.ts` (`hasTitle`·`titleText`가 후원 칭호를 안다)
- Modify: `src/games/fishing/wardrobe.ts` (`Unlock`에 `{ kind: 'donate'; amount: number }`, `OwnFacts.donated`, `unlockText`)
- Modify: `src/games/fishing/deco.ts` (`memorialLamp`), `src/games/fishing/logic.ts` (`setTitle`·옷 해금·꾸미기 놓기에 `ctx.donated`, `logic.version` + 1과 주석), `src/games/fishing/sprites.ts`·`wearArt.ts`(등불·조끼 그림)
- Test: `src/games/fishing/logic.test.ts`, `src/games/fishing/wardrobe.test.ts`, `src/games/fishing/deco.test.ts`

**Interfaces:**
- Consumes: Task 4 `ctx.donated`.
- Produces (`patron.ts`, 서버 공용·순수):
  - `PATRON_TITLES: readonly { id: string; need: number; title: string }[] = [{ id: 'patron-1', need: 50_000, title: '마을 후원자' }, { id: 'patron-2', need: 300_000, title: '마을의 기둥' }, { id: 'patron-3', need: 1_000_000, title: '펨타듀의 은인' }]`
  - `patronTitleOk(id: string, donated: number): boolean`, `isPatronTitle(id: string): boolean`
  - `LAMP_NEED = 100_000`, `VEST_NEED = 500_000`
- 규칙:
  - `setTitle { id: 'patron-n' }`: `ctx.donated ?? 0`이 문턱 이상이면 받고, 아니면 `{ error: 'need_donation' }`. `migrate`는 저장된 후원 칭호를 그대로 둔다(기부는 줄지 않는다).
  - 옷 「후원자 조끼」: `{ slot: 상의 슬롯, id: 'patron-vest', name: '후원자 조끼', price: 0, unlock: { kind: 'donate', amount: 500_000 } }`. 기존 업적 전용 옷이 옷장에 들어오는 길(`newlyEarned`)을 그대로 쓴다.
  - 꾸미기 「기념 등불」: `{ id: 'memorialLamp', name: '기념 등불', cost: { wood: 2, stone: 2, iron: 1, gold: 3000 } }`, 놓을 때 `ctx.donated ?? 0 < 100_000`이면 `need_donation`.
  - 화면 문구(`Game.tsx` 오류 표): `need_donation` '마을 금고에 더 기부해야 해요'.

- [ ] **Step 1: 실패하는 시험**
```ts
// patron.test.ts
it('후원 칭호 문턱', () => {
  expect(patronTitleOk('patron-1', 49_999)).toBe(false); expect(patronTitleOk('patron-1', 50_000)).toBe(true)
  expect(patronTitleOk('patron-3', 999_999)).toBe(false); expect(patronTitleOk('patron-3', 1_000_000)).toBe(true)
  expect(patronTitleOk('a-dex', 9e9)).toBe(false)
})
// logic.test.ts
it('후원 칭호는 직접 기부 누계가 넘어야 고른다', () => {
  expect(apply(s, { type: 'setTitle', id: 'patron-2' }, { donated: 299_999 })).toEqual({ error: 'need_donation' })
  expect(apply(s, { type: 'setTitle', id: 'patron-2' }, { donated: 300_000 }).state.achv.title).toBe('patron-2')
  expect(apply(s, { type: 'setTitle', id: 'patron-1' }, {})).toEqual({ error: 'need_donation' }) // ctx.donated 없음
})
it('후원 칭호는 migrate 뒤에도 남는다', () => {
  expect(logic.migrate({ ...saved, achv: { ...saved.achv, title: 'patron-1' } }, logic.version).achv.title).toBe('patron-1')
})
it('기념 등불은 기부 10만부터 놓는다', () => { /* donated 99,999 → need_donation, 100,000 → 놓이고 재료·골드 차감 */ })
// wardrobe.test.ts
it('후원자 조끼는 기부 50만에 열린다', () => {
  const u = { kind: 'donate', amount: 500_000 } as const
  expect(unlockMet({ ...facts, donated: 499_999 }, u)).toBe(false); expect(unlockMet({ ...facts, donated: 500_000 }, u)).toBe(true)
  expect(unlockText(u)).toBe('마을 금고에 500,000 JWD 기부')
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/patron.test.ts src/games/fishing/logic.test.ts src/games/fishing/wardrobe.test.ts src/games/fishing/deco.test.ts` → FAIL.
- [ ] **Step 3: 구현.** 그림 2종은 기존 등(`deco-lamp` 계열)·상의 그림과 같은 픽셀 스타일.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing && npm run typecheck && npm run fn:test` → PASS(버전 단언을 올린다).
- [ ] **Step 5: 커밋** — `feat: 후원 칭호·기념 등불·후원자 조끼`

### Task 6: 마을 등대와 동상

**Files:**
- Modify: `src/games/fishing/maps/village.ts` (등대 터 + 받침대 칸, 고정물)
- Modify: `src/games/fishing/map.ts` (`FixtureAct`에 `{ kind: 'vault' }`)
- Modify: `src/games/fishing/sprites.ts` (`lighthouse-0`~`lighthouse-5`, `statue-plinth`), `src/games/fishing/scene.ts`
- Test: `src/games/fishing/maps/maps.test.ts`, `src/games/fishing/scene.test.ts`, `src/games/fishing/shoreWalk.test.ts`(그대로 통과)

**Interfaces:**
- Consumes: Task 4 `VaultView`(장면에는 값만 넘긴다: 단계, 동상 `{ handle, avatar } | null`).
- Produces:
  - `VAULT_FRONT: TileFacing` (`maps/village.ts` export, 등대 앞 칸)
  - `STATUE_TILE: { tx: number; ty: number }` (받침대 칸)
  - 장면 입력 `vault?: { stage: number; top: { handle: string; avatar: string | null } | null }` — 없으면 0단계·빈 받침대.
  - `LIGHTHOUSE_SPRITE(stage: number): string` (`scene.ts` export, 0~5 밖은 가까운 값으로)
- 자리 규칙: 마을 지도에서 물가 가까운 빈 땅에 등대 3×3칸(걸을 수 없음)과 그 옆 받침대 1칸(걸을 수 없음). 앞 칸은 걸을 수 있고 마을 스폰에서 닿는다. 기존 건물·출구·낚시 자리 칸을 바꾸지 않는다. 등대 그림은 위로 최대 6칸 높이까지 덧그린다(단계가 오를수록 높아짐, 5단계는 등실에 불빛).
- 동상: 받침대 위에 `top.avatar` 값으로 캐릭터를 그린다. 그리는 길은 명예의 전당·다른 사람 캐릭터가 쓰는 기존 아바타 값 → 캔버스 그리기 함수를 그대로 쓴다(새 합성 코드를 만들지 않는다). 캐릭터 아래 명판에 `handle`. `top`이 null이거나 `avatar`가 null이면 빈 받침대(이름만 있으면 명판만).

- [ ] **Step 1: 실패하는 시험**
```ts
it('등대 앞에서 금고 상호작용이 열린다', () => {
  const f = VILLAGE.fixtures.find((x) => x.act.kind === 'vault')!
  expect(f.front).toEqual(VAULT_FRONT)
  expect(isWalkable(VILLAGE, VAULT_FRONT.tx, VAULT_FRONT.ty, ALL_AREAS_OPEN)).toBe(true)
  expect(isWalkable(VILLAGE, STATUE_TILE.tx, STATUE_TILE.ty, ALL_AREAS_OPEN)).toBe(false)
  expect(reachableTiles(VILLAGE, VILLAGE.spawn, ALL_AREAS_OPEN)).toContainTile(VAULT_FRONT) // 기존 도달 시험 도우미 방식으로
})
it('단계마다 등대 그림이 있고 범위 밖은 가까운 값', () => {
  for (let s = 0; s <= 5; s++) expect(SPRITES[LIGHTHOUSE_SPRITE(s)]).toBeDefined()
  expect(LIGHTHOUSE_SPRITE(-1)).toBe(LIGHTHOUSE_SPRITE(0)); expect(LIGHTHOUSE_SPRITE(9)).toBe(LIGHTHOUSE_SPRITE(5))
})
it('금고 값이 없으면 0단계와 빈 받침대를 그린다', () => { /* drawWorld(마을, vault 없음) → lighthouse-0·statue-plinth가 그려지고 캐릭터 그리기는 호출되지 않는다 */ })
it('1위가 있으면 받침대에 캐릭터와 이름', () => { /* vault: { stage: 2, top: { handle: '가', avatar: <유효한 아바타 값> } } → lighthouse-2, 캐릭터 그리기 1번, 명판 글자 '가' */ })
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/maps src/games/fishing/scene.test.ts` → FAIL.
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing && npm run typecheck` → PASS(`shoreWalk`·`walk` 포함).
- [ ] **Step 5: 커밋** — `feat: 마을 등대(5단계)와 후원자 동상`

### Task 7: 금고 패널과 화면 연결

**Files:**
- Create: `src/games/fishing/VaultPanel.tsx`, `src/games/fishing/VaultPanel.test.tsx`
- Modify: `src/games/fishing/Game.tsx` (금고 값 읽기·장면에 넘기기·등대 상호작용·기부·칭호 목록·오류 문구), `src/games/fishing/Controls.tsx`(필요하면 행동 이름 '살펴보기')

**Interfaces:**
- Consumes: Task 4 `loadVault`·`donate`·`VaultView`·`EMPTY_VAULT`, `VAULT_MIN_GIFT`(Task 1), Task 5 `PATRON_TITLES`·`LAMP_NEED`·`VEST_NEED`, Task 6 장면 입력.
- Produces: `VaultPanel({ view: VaultView | null; balance: number; busy: boolean; onDonate(amount: number): void; onRetry(): void })`
  - `view`가 null이면 "금고를 불러오지 못했어요"와 [다시 시도].
  - 머리: "마을 등대 — n단계"(0단계는 "마을 등대 — 공사 전"), "금고 1,240,000 JWD", 다음 단계 진행 막대와 "n단계까지 2,560,000 JWD 남음"(5단계 뒤에는 "등대가 완성됐어요").
  - "지금 모두의 하루 충전량 최소 25,000 JWD"(0단계면 이 줄 없음).
  - 기부: 숫자 입력 + [기부하기]. 1,000 미만·정수 아님·잔액 초과면 버튼 비활성과 이유("1,000 JWD부터 기부할 수 있어요" / "JWD가 부족해요"). 누르면 "n JWD를 기부할까요? 되돌릴 수 없어요" 확인 뒤 `onDonate`.
  - 내 기여: "직접 기부 n JWD · 자동 적립 n JWD"와 다음 보상까지 남은 금액(문턱 5만·10만·30만·50만·100만 중 다음 것, 이름과 함께).
  - 기여 순위: 줄마다 순위·이름·"기부 n · 적립 n".
  - 새긴 이름: 완성된 단계마다 날짜·이름들, 마지막 기부자는 "마지막 한 닢: ○○".
- 화면 흐름: 낚시 화면에 들어올 때와 마을에 들어올 때, 기부한 뒤 `loadVault(gameId)`로 다시 읽는다. 기부 성공 뒤 지갑(`my_wallet`)을 다시 읽는다. 등대 앞 상호작용 → 패널. 칭호 고르기 목록에 문턱을 넘은 후원 칭호를 더한다(내 직접 기부 누계는 `view.me.gift`).

- [ ] **Step 1: 실패하는 시험** (`VaultPanel.test.tsx`)
```tsx
const view = { ...EMPTY_VAULT, total: 1_240_000, stage: 1, floor: 15_000, next: { stage: 2, need: 1_800_000, left: 560_000 }, me: { gift: 60_000, auto: 9_000 },
  ranks: [{ handle: '가', gift: 410_000, auto: 90_000, avatar: null }], stages: [{ stage: 1, doneAt: '2026-12-20T00:00:00Z', closer: '가', names: [{ handle: '가', gift: 410_000, auto: 90_000 }] }] }
it('금고·다음 단계·바닥을 보여 준다', () => {
  render(<VaultPanel view={view} balance={5000} busy={false} onDonate={vi.fn()} onRetry={vi.fn()} />)
  expect(screen.getByText(/마을 등대 — 1단계/)).toBeInTheDocument()
  expect(screen.getByText(/1,240,000 JWD/)).toBeInTheDocument()
  expect(screen.getByText(/2단계까지 560,000 JWD 남음/)).toBeInTheDocument()
  expect(screen.getByText(/하루 충전량 최소 15,000 JWD/)).toBeInTheDocument()
  expect(screen.getByText(/마지막 한 닢: 가/)).toBeInTheDocument()
})
it('1,000 미만과 잔액 초과는 기부할 수 없다', () => {
  render(<VaultPanel view={view} balance={5000} busy={false} onDonate={vi.fn()} onRetry={vi.fn()} />)
  const input = screen.getByRole('spinbutton'), btn = screen.getByRole('button', { name: '기부하기' })
  fireEvent.change(input, { target: { value: '999' } }); expect(btn).toBeDisabled(); expect(screen.getByText('1,000 JWD부터 기부할 수 있어요')).toBeInTheDocument()
  fireEvent.change(input, { target: { value: '5001' } }); expect(btn).toBeDisabled(); expect(screen.getByText('JWD가 부족해요')).toBeInTheDocument()
})
it('확인한 뒤에만 기부한다', () => {
  const onDonate = vi.fn(); render(<VaultPanel view={view} balance={5000} busy={false} onDonate={onDonate} onRetry={vi.fn()} />)
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2000' } }); fireEvent.click(screen.getByRole('button', { name: '기부하기' }))
  expect(onDonate).not.toHaveBeenCalled(); expect(screen.getByText(/2,000 JWD를 기부할까요\? 되돌릴 수 없어요/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '기부' })); expect(onDonate).toHaveBeenCalledWith(2000)
})
it('다음 보상까지 남은 금액', () => { /* me.gift 60,000 → "기념 등불까지 40,000 JWD" */ })
it('못 불러오면 안내와 다시 시도', () => {
  const onRetry = vi.fn(); render(<VaultPanel view={null} balance={0} busy={false} onDonate={vi.fn()} onRetry={onRetry} />)
  fireEvent.click(screen.getByRole('button', { name: '다시 시도' })); expect(onRetry).toHaveBeenCalled()
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/VaultPanel.test.tsx` → FAIL.
- [ ] **Step 3: 구현.** 패널 마크업·클래스는 `IslePanels.tsx`·`MinePanels.tsx`와 같게. 기부 오류 코드 문구: `not_enough_gold` 'JWD가 부족해요' · `bad_amount` '1,000 JWD부터 기부할 수 있어요' · 그 밖 '다시 시도해 주세요'.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing && npm run typecheck && npm run build` → PASS. 브라우저를 쓸 수 있으면 `npm run dev`로 등대 앞 패널·기부를 한 번 눌러 보고, 못 했으면 보고서에 그렇게 적는다.
- [ ] **Step 5: 커밋** — `feat: 금고 패널과 등대 화면 연결`

### Task 8: 바닥 기록 · 가이드북 · 규칙 문서

**Files:**
- Modify: `src/games/fishing/econSim.ts`, `src/games/fishing/farm/farmSim.ts` (옵션 `floor?: number`, 기본 0: 충전량 = `rateWithFloor(econRate(invest), floor)`)
- Modify: `src/games/fishing/pace.gate.test.ts`, `src/games/fishing/farm/pace.gate.test.ts` (기존 단언은 그대로, 바닥 55,000 기록 줄을 더한다)
- Modify: `src/platform/board/docs/fishing-guide.wiki`(「마을 등대와 금고」 문단, 머리 줄 버전), `src/platform/board/docs/index.ts`(`updated`), 그 날짜를 단언하는 게시판 시험
- Modify: `CLAUDE.md`(폴더 규칙에 금고 한 줄, 지갑 줄에 "넘은 몫은 금고로"), `docs/deploy-checklist.md`("금고 배포": DB push → `world` → ① 머지 → ② 미리보기 → 머지, 되돌리지 않는 것)
- Modify: `docs/superpowers/specs/2026-12-05-village-vault-design.md` (§5 아래 기록 결과 한 문단)

**Interfaces:**
- Consumes: Task 1 `rateWithFloor`·`VAULT_STAGES`.
- Produces: 시뮬레이션 옵션 `floor`. 기록(게이트 아님): 바닥 0과 55,000에서 신규 낚시 진행 날짜(중앙값), 신규 병행 주 5회 농장 60일 완성 비율·마지막 시설 중앙값.

- [ ] **Step 1: 실패하는 시험** — 두 게이트 파일에 더한다:
```ts
it('기록: 금고 바닥 55,000에서 신규 진행(게이트 아님)', () => {
  const base = run({ floor: 0 }), floored = run({ floor: 55_000 }) // 각 파일의 기존 실행 도우미로
  console.log({ base, floored })
  expect(floored.medianDay).toBeLessThanOrEqual(base.medianDay) // 바닥은 진행을 늦추지 않는다
}, 600_000)
```
- [ ] **Step 2: 실패 확인** — `npm run test:gate` → 새 줄 FAIL(`floor` 옵션 없음).
- [ ] **Step 3: 구현과 문서.** 가이드북 문단(위키 문법: `== 제목 ==`, 표 `|| 칸 ||`, 목록 대신 `1.`·`·` 줄): 금고에 돈이 드는 두 길, 단계 표(문턱·바닥), 바닥이 뜻하는 것, 순위판·새긴 이름·동상, 칭호·꾸미기 문턱 표. CLAUDE.md 한 줄: "마을 금고(설계 `docs/superpowers/specs/2026-12-05-village-vault-design.md`): 테이블 `vault`·`vault_log`·`vault_stages_done`(RLS, RPC `vault_donate`·`vault_view`만), 적립은 `_vault_add`(직접 기부와 `_gold_move`의 한도 초과분), 충전량은 `_econ_rate_of`(곡선과 금고 바닥 중 큰 값)로만 읽는다. 단계 표 원본 `economy.ts` `VAULT_STAGES` ↔ `_economy()` `vault_stages`. 화면은 `src/platform/vault/api.ts` + 낚시 `VaultPanel.tsx`·`patron.ts`, `world`가 `ctx.donated`를 채운다. 잠금 순서의 마지막이 금고."
- [ ] **Step 4: 통과 확인** — `npm run test:gate`(기존 게이트 그대로 PASS + 기록), `npm test && npm run typecheck && npm run build` → PASS. 기록 숫자를 게이트 머리 주석과 설계 문서에 적는다.
- [ ] **Step 5: 커밋·PR ②** — `feat: 금고 바닥 진행 기록과 가이드북·규칙 문서`. 푸시, PR(base `feat/vault-1-db`, ①이 main에 들어갔으면 main) 본문에 미리보기 확인 순서: 등대 앞 패널 → 1,000 JWD 기부 → 잔액·금고·순위·동상 → 한도를 넘겨 낚시 판매 후 금고 증가.
