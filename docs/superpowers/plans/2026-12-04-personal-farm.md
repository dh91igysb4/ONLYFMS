# 개인 농장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 펨타듀 밸리 내 섬 옆에 걸어 다니는 개인 농장(작물 8·시설 10·가축 3·가공 15)을 예고 문서 수치 그대로 만든다.

**Architecture:** 농장 규칙은 `src/games/fishing/farm/`의 순수 모듈이고, 낚시 `logic.ts`가 새 행동을 연결해 낚시 세이브 `State.farm`에 저장한다. 판매 수입은 `apply`의 `baseGold`(장부 `farm`, 활동 한도 밖)이고, 하루 이익은 `ctx.econRate × 30%`로 묶는다. 화면은 새 지역 `farm` 지도 + 섬 패널 결의 농장 패널이며, 기능 플래그 `farm`이 꺼져 있으면 서버 행동·화면 입구가 모두 닫힌다.

**Tech Stack:** TypeScript, React, Vitest, Deno Edge Function `world`, Supabase Postgres.

**Spec:** `docs/superpowers/specs/2026-12-04-personal-farm-design.md` (작물·시설·가축·가공 표와 수치의 원본. 이 계획은 표를 다시 적지 않는다)

## Global Constraints
- 화면 문구는 한국어, 화폐는 "JWD". 색은 theme 토큰만(낚시 캔버스 내부·`--px-*` 글상자 팔레트는 예외).
- `logic.ts`·`farm/*.ts`는 순수 함수, 상대 import에 `.ts` 확장자(Deno 번들).
- 골드는 세이브에 두지 않는다: 지출은 `apply`의 `gold`(음수, reason `world`), 판매는 `baseGold`(reason `farm`).
- 규칙·저장 형식이 바뀌는 PR마다 `logic.version`을 1 올리고 `migrate` 시험을 더한다(현재 31). 옛 세이브는 `farm: null`.
- 시간은 실제 시간 `ctx.now`(ms). 하루 경계는 KST(`logic.ts` `kstDay`).
- 창고 품목당 상한 999.
- 농장 하루 이익 상한 = `floor(econRate × FARM_MARGIN_PCT / 100)`, `FARM_MARGIN_PCT = 30`.
- 설비 대기열 2칸, 자동화 없음, 물 주기 없음, 이랑(6칸) 단위 조작.
- 기능 플래그 `farm`은 Task 13 전까지 운영 값 `false`.
- PR마다 `npm test && npm run typecheck && npm run build`, world 함수가 바뀌면 `npm run fn:test`. 머지 뒤 `world` 재배포(`npx supabase@2 functions deploy world --no-verify-jwt`).

## Review Focus
1. 하루가 바뀐 뒤(KST 자정 넘김) 첫 판매: 이익 한도가 새로 차야 한다 → Task 4 시험 `margin resets on new KST day`.
2. 오래 접속하지 않은 뒤 방문: 작물·가축·두 칸 대기열이 모두 끝난 상태로 한 번에 거둬져야 하고, 대기열 둘째 칸은 첫 칸 끝난 시각부터 시작 → Task 10 시험 `queue second slot starts when first ends, even offline`.
3. 창고 999 상한에 걸린 수확·수거·꺼내기: 넘는 몫이 사라지지 않고 밭·우리·설비에 남아야 한다 → Task 5·8·10 시험 `stock full keeps item in place`.
4. 지갑이 모자란 씨앗·먹이·수수료·시설: 부분 처리 없이 `not_enough_gold`, 상태 불변 → Task 5·7·8·10 시험.
5. 플래그 꺼짐에서 농장 행동 직접 호출: `feature_off` 거절 → Task 5 시험 `farm actions rejected when flag off`.

---

## PR ① 섬 조정 (설계 §6)

### Task 1: 첫 집 재료 인하 + 초승달 둘째 철광 4구역

**Files:**
- Modify: `src/games/fishing/isleEcon.ts` (`houseCost`)
- Modify: `src/games/fishing/isle.ts` (`NODE_SPOTS.crescent`)
- Modify: `src/games/fishing/logic.ts` (`version` 31 → 32, `migrate`)
- Test: `src/games/fishing/isleEcon.test.ts`, `isle.test.ts`, `logic.test.ts`

**Interfaces:**
- Produces: `houseCost(1)` = `{ gold: 34850, wood: 20, stone: 12, iron: 0 }`, `houseCost(n≥2)`는 그대로.

- [ ] **Step 1: 실패하는 시험**
  - `isleEcon.test.ts`: `expect(houseCost(1)).toEqual({ gold: 34850, wood: 20, stone: 12, iron: 0 })`, `expect(houseCost(2)).toEqual(<지금 값 그대로>)`.
  - `isle.test.ts`: `isleNodes('crescent')`의 철광(`kind === 'iron'`) 구역 목록을 정렬해 둘째 값이 `4`. 쌍둥이 만 철광 구역 목록은 지금 값 그대로.
- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run src/games/fishing/isleEcon.test.ts src/games/fishing/isle.test.ts`
- [ ] **Step 3: 구현** — `houseCost`는 n=1만 특례(나무 20·돌 12). 초승달 지금 5구역에 드러나는 철광 칸 하나를 4구역 안 도보로 닿는 칸으로 옮긴다(`isleZoneTiles('crescent')`로 4구역 칸 확인, 그 칸이 나무·바위 덩어리 안이 아니고 4구역을 치운 뒤 걸어서 닿는지 시험으로 확인).
- [ ] **Step 4: 세이브 맞추기** — 자원 칸 id가 바뀌면 `migrate`(fromVersion < 32)가 `isle.gathered.ids`에서 사라진 id를 지운다. `isle.test.ts` 스냅숏은 CLAUDE.md 규칙대로 의도한 칸 이동만 바뀌었는지 확인하고 갱신한다. `logic.test.ts`에 v31 세이브(초승달, gathered에 옛 철광 id) → v32 읽기 시험.
- [ ] **Step 5: 통과 확인** — `npx vitest run src/games/fishing`
- [ ] **Step 6: 커밋** — `git commit -m "feat: 첫 집 재료 인하·초승달 둘째 철광 4구역 (농장 설계 §6)"` → PR ① → 머지 뒤 world 배포.

---

## PR ② 농장 뼈대: 밭·작물·창고·출하함·지도

### Task 2: 하루 충전량을 world 로직에 넘기기

**Files:**
- Modify: `src/games/types.ts` (`WorldCtx`)
- Modify: `supabase/functions/world/handler.ts` (ctx 만들기, 209행 부근)
- Modify: `src/games/economy.ts` (`FARM_MARGIN_PCT`)
- Test: `supabase/functions/world/handler_test.ts`(또는 그 폴더의 기존 시험 파일), `src/games/economy.test.ts`

**Interfaces:**
- Produces: `WorldCtx = { now: number; rng: () => number; gold: number; econRate?: number }`, `export const FARM_MARGIN_PCT = 30`, `export function farmMarginCap(econRate: number): number` (= `Math.floor(econRate * FARM_MARGIN_PCT / 100)`).

- [ ] **Step 1: 실패하는 시험**
  - `economy.test.ts`: `farmMarginCap(21792) === 6537`, `farmMarginCap(econRate(0)) === Math.floor(econRate(0) * 0.3)`.
  - world 함수 시험: 지갑 게임 행동에서 ctx로 넘어온 `econRate`가 그 사람 `_econ_rate(_econ_invest(user))`와 같다(시험용 게임이 `ctx.econRate`를 result로 돌려주게 하거나 기존 시험 게임 픽스처에 맞춰 확인). 투자액 없는 사람은 `econRate(0)`(= 8180).
- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run src/games/economy.test.ts`, `npm run fn:test`
- [ ] **Step 3: 구현** — handler가 지갑 게임 `act`에서 세이브·지갑을 잠근 뒤 `select public._econ_rate(public._econ_invest($1))::bigint`를 읽어 `econRate`로 넘긴다(지갑 아닌 게임은 넘기지 않음). 로직 쪽은 `ctx.econRate ?? econRate(0)`으로 읽는다.
- [ ] **Step 4: 통과 확인** — 같은 명령
- [ ] **Step 5: 커밋** — `feat: world ctx에 하루 충전량 econRate`

### Task 3: 농장 수치 표

**Files:**
- Create: `src/games/fishing/farm/data.ts`
- Test: `src/games/fishing/farm/data.test.ts`

**Interfaces:**
- Produces:
  - `type CropId = 'radish'|'wheat'|'potato'|'pumpkin'|'carrot'|'onion'|'tomato'|'berry'`, `CROPS: Record<CropId, { label: string; minutes: number; seed: number; sale: number; plots: 6|12|18 }>`
  - `type FacilityId = 'stove'|'coop'|'field12'|'mill'|'oven'|'barn'|'dairy'|'field18'|'pen'|'smoker'`, `FACILITIES: readonly { id: FacilityId; label: string; gold: number; wood: number; stone: number; iron: number; needs: FacilityId[]; harvestDays: number }[]` (설계 §4.4 순서, `harvestDays` 없으면 0)
  - `type AnimalId = 'chicken'|'cow'|'pig'`, `ANIMALS: Record<AnimalId, { facility: FacilityId; price: number; feedPrice: number; minutes: number; cycles: number; goods: GoodsId; qty: number; limit: number }>`
  - `type GoodsId = 'egg'|'milk'|'pork'`, `GOODS: Record<GoodsId, { label: string; sale: number }>`
  - `type RecipeId` (15종: `pickle soup stew sauce bread pie tart gratin cheese yogurt smoked porkStew chickenFeed cowFeed pigFeed`), `RECIPES: Record<RecipeId, { label: string; machine: FacilityId; inputs: Partial<Record<CropId|GoodsId, number>>; minutes: number; fee: number; sale: number; feed?: AnimalId; qty: number }>` (요리 `qty` 1, 사료는 3·4·3)
  - `type ItemId = CropId | GoodsId | RecipeId`(사료 품목 제외), `itemSale(id: ItemId): number`, `itemLabel(id): string`
  - `MACHINES: readonly FacilityId[] = ['stove','oven','dairy','smoker','mill']`, `QUEUE_SLOTS = 2`, `STOCK_CAP = 999`, `BED_SIZE = 6`, `START_SEEDS = { radish: 6 }`

- [ ] **Step 1: 실패하는 시험** — 설계 §4.2·4.4·4.5·4.6 표의 행마다 값 비교(예: `CROPS.berry` = `{ minutes: 960, seed: 750, sale: 2120, plots: 18 }`, `FACILITIES` 길이 10이고 `pen.needs` = `['field18','barn']`, `smoker.needs` = `['pen','oven']`, `field18.harvestDays` = 21, `RECIPES.porkStew.inputs` = `{ pork: 1, tomato: 1, onion: 1 }`, `RECIPES.cowFeed` = `{ feed: 'cow', qty: 4 }`). 모든 레시피 재료가 `CROPS`·`GOODS`에 있고, `machine`이 `MACHINES`에 있다.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/farm`
- [ ] **Step 3: 구현** — 설계 표를 그대로 옮긴다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** — `feat: 농장 수치 표`

### Task 4: 농장 상태와 이익 한도 판매 계산

**Files:**
- Create: `src/games/fishing/farm/state.ts`, `src/games/fishing/farm/sell.ts`
- Test: `src/games/fishing/farm/state.test.ts`, `sell.test.ts`

**Interfaces:**
- Produces:
  - `type Plot = { crop: CropId; readyAt: number } | null`
  - `type FarmState = { plots: Plot[]; seeds: Partial<Record<CropId, number>>; stock: Partial<Record<ItemId, number>>; feed: Partial<Record<AnimalId, number>>; built: FacilityId[]; harvestDays: number; lastHarvestDay: string; margin: { day: string; used: number }; animals: AnimalSlot[]; queues: Partial<Record<FacilityId, QueueJob[]>> }`
  - `type AnimalSlot = { id: number; kind: AnimalId; fedAt: number | null; cycles: number; ready: number }` (Task 8이 쓴다), `type QueueJob = { recipe: RecipeId; startAt: number; doneAt: number }` (Task 10이 쓴다)
  - `newFarm(): FarmState` (밭 6칸 빈 칸, `seeds` = `START_SEEDS`), `migrateFarm(raw: unknown): FarmState | null` (모르는 값은 버리고 던지지 않음)
  - `cropMargin(id: CropId): number` (= sale − seed), `itemMargin(id: ItemId): number` (작물이면 cropMargin, 요리면 재료 작물 margin×개수 합, 축산물 0)
  - `sellQuote(farm: FarmState, items: Partial<Record<ItemId, number>>, now: number, econRate: number): { pay: number; marginUsed: number; capped: boolean }` — 아래 알고리즘
  - `marginLeft(farm, now, econRate): number`

  ```
  cap = farmMarginCap(econRate); used = farm.margin.day === kstDay(now) ? farm.margin.used : 0
  left = max(0, cap - used); pay = 0; marginUsed = 0
  품목마다(입력 순서) headline = n × itemSale(id); eligible = n × itemMargin(id)
    credited = min(left, eligible); left -= credited; marginUsed += credited
    pay += max(0, headline - (eligible - credited))
  capped = 어느 품목이든 eligible > credited
  ```
- [ ] **Step 1: 실패하는 시험** — `newFarm()`의 밭 6칸·씨앗 무 6, `migrateFarm(undefined) === null`, 깨진 값에서 던지지 않음. `sellQuote`: 한도 넉넉(econRate 100000)에서 감자 2개 = 2,560 / marginUsed 1,760. 한도 6,537에서 감자 10개 = 12,800 − (8,800 − 6,537) = 10,537, capped true. 감자수프 1개 margin 2,640(감자 3 × 880) 차감. 달걀 3개는 marginUsed 0. `margin resets on new KST day`: `margin = { day: '어제', used: cap }`이면 오늘 한도가 다 차 있다. 합계가 음수가 안 된다.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/farm`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** — `feat: 농장 상태·이익 한도 판매 계산`

### Task 5: 밭·출하 행동을 낚시 로직에 연결 (플래그)

**Files:**
- Create: `src/games/fishing/farm/crops.ts`
- Modify: `src/games/fishing/research.ts` (플래그), `src/games/fishing/logic.ts` (`State.farm`, `Action`, `apply`, `view`, `migrate`, `version` 32 → 33)
- Test: `src/games/fishing/farm/crops.test.ts`, `src/games/fishing/farm.logic.test.ts`

**Interfaces:**
- Consumes: Task 3 표, Task 4 `FarmState`·`sellQuote`·`newFarm`, Task 2 `ctx.econRate`.
- Produces:
  - `FARM_FLAGS = { farm: false } as const`, `farmOn(flags = FARM_FLAGS): boolean` (`research.ts`, `ECONOMY_FLAGS`와 같은 모양)
  - `State.farm: FarmState | null`, `View.farm?: FarmState`
  - Action: `{ type: 'farmStart' }` · `{ type: 'farmPlant'; bed: number; crop: CropId; plots?: number[] }` · `{ type: 'farmHarvest'; bed: number }` · `{ type: 'farmSell'; items: Partial<Record<ItemId, number>>; seen: number }` · `{ type: 'farmBuySeeds'; crop: CropId; n: number }`
  - `crops.ts`: `plantBed(farm, bed, crop, plots, now): { farm; seedCost: number } | { error }`, `harvestBed(farm, bed, now): { farm; got: Partial<Record<CropId, number>> } | { error }`
- 규칙:
  - 모든 농장 행동은 `!farmOn()` → `feature_off`, `state.isle === null` → `no_isle`, `farmStart` 말고는 `state.farm === null` → `no_farm`.
  - `farmStart`는 `farm`이 null일 때만 `newFarm()`(이미 있으면 `already_started`).
  - 심기: 빈 칸만, 그 작물 `plots` ≤ 현재 밭 칸 수(아니면 `crop_locked`), 씨앗 재고 먼저 쓰고 모자란 씨앗은 씨앗값으로 사서 `gold` 음수(모자라면 `not_enough_gold`, 상태 불변). `readyAt = now + minutes × 60000`.
  - 거두기: `readyAt ≤ now`인 칸 모두 → 창고. 창고가 999면 그 칸은 그대로 둔다(`stock full keeps item in place`). 하나라도 거두면 `kstDay(now) !== lastHarvestDay`일 때 `harvestDays += 1`.
  - 판매: `sellQuote`의 `pay`를 `seen`(화면이 본 금액)과 비교해 다르면 `price_mismatch`(상태 불변), 같으면 창고에서 빼고 `margin` 갱신, `baseGold = pay`. 창고보다 많이 팔면 `bad_items`.
- [ ] **Step 1: 실패하는 시험** — `farm actions rejected when flag off`(기본 플래그로 `farmStart` → `feature_off`), 플래그를 켠 시험용 경로(`farmOn` 인자 주입 또는 `vi.mock('../research.ts')`)로: 시작 → 무 6칸 심기(씨앗 무료) → 20분 뒤 거두기 → 창고 무 6 → 판매 `baseGold` 2,100, `gold` 없음. 감자 심기에 씨앗 없으면 `gold: -2400`(6칸). 18칸 작물(딸기) 6칸 밭에서 `crop_locked`. 지갑 부족 `not_enough_gold`. 창고 무 999에서 거두기는 칸 유지. `migrate`: v32 세이브 → `farm: null`.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/farm src/games/fishing/farm.logic.test.ts`
- [ ] **Step 3: 구현** — `logic.ts`에는 `case 'farm…'` 분기와 `farm/` 함수 호출만 두고 규칙은 `farm/`에.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing`
- [ ] **Step 5: 커밋** — `feat: 농장 밭·출하 행동 (플래그 꺼짐)`

### Task 6: 농장 지도·섬 선착장·밭 화면

**Files:**
- Create: `src/games/fishing/maps/farm.ts`, `src/games/fishing/FarmPanels.tsx`, `src/games/fishing/farmArt.ts`
- Modify: `src/games/fishing/data.ts` (`AreaId`에 `'farm'`, `AREAS`에 `{ id: 'farm', name: '농장', spots: [] }`), `maps/index.ts`, `isle.ts`(두 섬 모양 선착장에 농장행 `Dock`, `placeKey`·`ownerOfPlaceKey`·`placeName`이 `'farm'`도 주인 키로, 이름 "내 농장"), `src/platform/world/presence.ts`(장소 키 규칙 주석·검사에 `farm-<32자>`), `Game.tsx`(이동·패널·알림), `scene.ts`(밭·작물 그리기)
- Test: `src/games/fishing/maps/maps.test.ts`(기존 형식 검사에 farm 포함), `FarmPanels.test.tsx`, `Game.test.tsx`(입구 숨김)

**Interfaces:**
- Consumes: Task 5 Action·`View.farm`·`farmOn`.
- Produces: `FARM_MAP: MapDef`(fixtures: `bed-0..2`, 시설 자리 `site-<FacilityId>` 8개(밭 확장 2개는 `bed-1`·`bed-2` 자리), `bin`(출하함), `storage`(창고), 섬행 `Dock`), `farmBeds(farm): number`(= 밭 칸 / 6).
- 규칙:
  - 섬 선착장의 농장행 배는 `farmOn() && view.isle && rt.owner === null`일 때만 보인다(남의 섬에서는 없음). 처음 타면 `farmStart`를 보낸 뒤 이동. 섬↔농장은 무료·즉시.
  - 실시간 방 키는 `placeKey('farm', selfId)` = `farm-<id 32자>`(남과 방을 같이 쓰지 않게).
  - 이랑 패널: "다 자란 칸 모두 거두기", "빈 칸 모두 심기 [작물 고르기]", 칸별 남은 시간. 출하함 패널: 창고 목록·품목별/전체 판매·"오늘 농장 이익 한도 {left} / {cap} JWD"·예상 금액(`sellQuote`). 창고 패널: 목록만.
  - 들어올 때 알림 한 줄: `다 자란 작물 {n}칸`(0이면 생략, 뒤 Task들이 달걀·요리를 덧붙인다).
  - 그림: 갈린 흙·풀밭, 작물 8종×4단계(남은 시간 비율 0–⅓–⅔–1 경계), 출하함·창고·공사 예정지 표지판. 방식은 구현자 판단(`hallArt`처럼 스크립트 생성 가능).
- [ ] **Step 1: 실패하는 시험** — `maps.test.ts` 형식 검사가 `farm`을 돈다(걷는 칸에서 모든 fixture 앞에 닿음). `FarmPanels.test.tsx`: 이랑 패널 버튼이 `farmHarvest`/`farmPlant` 행동을 보내고, 출하함 패널이 `sellQuote` 금액을 `seen`으로 보낸다, 한도 줄이 보인다. `Game.test.tsx`: 플래그 꺼짐에서 섬 선착장에 농장행 배가 없다.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing && npm run typecheck`
- [ ] **Step 5: 수동 확인** — 플래그를 로컬에서만 켜고 `npm run dev`로 섬 → 농장 → 심기·거두기·판매가 화면에서 되는지 본다(스크린숏을 PR에 붙임).
- [ ] **Step 6: 커밋** — `feat: 농장 지도·밭 화면` → PR ② (Task 2~6) → 머지 뒤 world 배포.

---

## PR ③ 시설·가축

### Task 7: 시설 짓기·투자액·기록

**Files:**
- Create: `src/games/fishing/farm/build.ts`
- Modify: `logic.ts` (Action `{ type: 'farmBuild'; id: FacilityId; seen: number }`, `records`, `version` +1), `invest.ts`, `manifest.ts` (`records`에 `{ key: 'farm_built', label: '농장 시설', unit: '개' }`)
- Test: `farm/build.test.ts`, `invest.test.ts`, `src/games/registry.test.ts`(records 검사 통과)

**Interfaces:**
- Produces: `canBuild(farm, isle, id): { ok: true } | { error: 'built'|'needs'|'harvest_days'|'not_enough_mats' }`, `build(farm, isle, id): { farm; isle }`(재료 차감, `field12`·`field18`이면 빈 칸 6 추가), `farmInvest(farm): number`(= 지은 시설마다 gold + 재료×`MAT_VALUE`).
- 규칙: `seen`이 시설 JWD와 다르면 `price_mismatch`. 지갑 부족 `not_enough_gold`. `econInvest`에 `farmInvest`를 더한다. 기록 `farm_built` = 지은 시설 수(0이면 내지 않음, `detail` `"{n}/10"`).
- [ ] **Step 1: 실패하는 시험** — 조리대: 수확한 날 0이면 `harvest_days`, 1이면 짓기 → 18,000 JWD·나무 8·돌 6 차감. 닭장은 조리대 전 `needs`. 돼지우리는 밭 18칸과 외양간 둘 다 필요. 밭 12칸 짓고 나면 `plots.length === 12`. `farmInvest`에 조리대 = 18,000 + 8×100 + 6×150 = 19,700. 재료 부족 `not_enough_mats`, 상태 불변.
- [ ] **Step 2–4: 실패 확인 → 구현 → 통과** — `npx vitest run src/games/fishing src/games/registry.test.ts`
- [ ] **Step 5: 커밋** — `feat: 농장 시설 짓기·투자액`

### Task 8: 가축

**Files:**
- Create: `src/games/fishing/farm/animals.ts`
- Modify: `logic.ts` (Action `{ type: 'farmBuyAnimal'; kind: AnimalId; seen: number }`, `{ type: 'farmTend'; facility: FacilityId }`)
- Test: `farm/animals.test.ts`

**Interfaces:**
- Consumes: Task 4 `AnimalSlot`.
- Produces: `buyAnimal(farm, kind, now)`, `tend(farm, facility, now): { farm; got: Partial<Record<GoodsId, number>>; feedCost: number }`.
- 규칙: 시설이 없으면 `no_facility`, 마리 수가 `limit`이면 `full`. `tend` = 그 우리의 끝난 주기 생산물 모두 수거(창고 999면 그 마리는 수거 보류) + 먹이가 없는 마리 모두 먹이 주기(사료 재고 `farm.feed[kind]` 먼저, 없으면 `feedPrice`로 사서 `gold` 음수, 지갑이 모자라면 산 만큼만 주고 나머지는 굶김 — 이 행동은 부분 처리 허용, 결과에 `unfed` 수). 닭·소는 주기 1번마다 수거, 돼지는 `cycles` 2를 채운 뒤 수거 때 고기 4를 받고 그 마리는 빠진다.
- [ ] **Step 1: 실패하는 시험** — 닭 사기 2,000. 먹이 → 6시간 뒤 `tend` → 달걀 1, 새 먹이 160. 돼지 먹이 2번(24시간씩) 뒤 고기 4, 우리에서 빠짐. 사료 재고가 있으면 JWD를 안 씀. `stock full keeps item in place`. 지갑 0이면 `unfed`가 마리 수.
- [ ] **Step 2–4** — `npx vitest run src/games/fishing/farm`
- [ ] **Step 5: 커밋** — `feat: 농장 가축`

### Task 9: 시설·가축 화면

**Files:**
- Modify: `FarmPanels.tsx`, `farmArt.ts`, `scene.ts`, `Game.tsx`
- Test: `FarmPanels.test.tsx`

**Interfaces:**
- Consumes: Task 7·8 Action, `canBuild`.
- 규칙: 공사 예정지 패널(비용·재료·조건, 안 되면 이유 한국어: "수확한 날이 {n}일 더 필요해요", "{시설}을 먼저 지어야 해요", "재료가 부족해요"), 지으면 그 자리에 건물 그림. 우리 패널: 마리별 상태·남은 시간·"모두 수거하고 먹이 주기"·"{가축} 사기({값} JWD)". 닭·소·돼지 그림(우리 안에서 몇 칸 돌아다님). 들어올 때 알림에 `수거할 달걀 {n}개`·`우유 {n}개`·`출하할 돼지 {n}마리`.
- [ ] **Step 1: 실패하는 시험** — 예정지 패널이 조건 미달 문구를 보이고 짓기 버튼이 꺼짐, 조건 충족이면 `farmBuild`를 `seen`과 함께 보냄. 우리 패널 버튼이 `farmTend`·`farmBuyAnimal`을 보냄.
- [ ] **Step 2–4** — `npx vitest run src/games/fishing && npm run typecheck`
- [ ] **Step 5: 수동 확인** — 로컬 플래그로 시설 짓기·닭 키우기 스크린숏.
- [ ] **Step 6: 커밋** — `feat: 농장 시설·가축 화면` → PR ③ → 머지 뒤 world 배포.

---

## PR ④ 가공

### Task 10: 설비 대기열·요리·사료

**Files:**
- Create: `src/games/fishing/farm/machines.ts`
- Modify: `logic.ts` (Action `{ type: 'farmMachine'; facility: FacilityId; load?: RecipeId[] }`, `version` +1)
- Test: `farm/machines.test.ts`

**Interfaces:**
- Consumes: Task 4 `QueueJob`, Task 3 `RECIPES`.
- Produces: `runMachine(farm, facility, load, now): { farm; got: Partial<Record<ItemId, number>>; fees: number } | { error }`.
- 규칙: 먼저 `doneAt ≤ now`인 작업을 꺼낸다(요리 → 창고, 사료 → `farm.feed`. 창고 999면 그 작업은 남김). 그다음 빈 칸(최대 `QUEUE_SLOTS` 2)에 `load` 순서대로 넣는다: 재료가 창고에 없으면 `no_inputs`, 그 설비 품목이 아니면 `bad_recipe`, 수수료 합이 지갑보다 크면 `not_enough_gold`(넣기 전체 취소, 꺼내기는 그대로 반영). 새 작업 `startAt` = 앞 작업이 있으면 그 `doneAt`, 없으면 `now`.
- [ ] **Step 1: 실패하는 시험** — 조리대에 감자수프 2개 넣기: 감자 6 차감, 수수료 400, 둘째 `startAt` = 첫째 `doneAt`. `queue second slot starts when first ends, even offline`: 넣고 5시간 뒤 꺼내면 수프 2개. 빈 칸보다 많이 넣으면 `queue_full`(넣기 전체 취소). 닭 사료 → `feed.chicken += 3`. `stock full keeps item in place`.
- [ ] **Step 2–4** — `npx vitest run src/games/fishing/farm`
- [ ] **Step 5: 커밋** — `feat: 농장 가공 설비`

### Task 11: 가공 화면

**Files:**
- Modify: `FarmPanels.tsx`, `farmArt.ts`, `scene.ts`, `Game.tsx`
- Test: `FarmPanels.test.tsx`

- 규칙: 설비 패널: 대기열 2칸(품목·남은 시간), "다 된 것 꺼내기", 품목 목록(재료·수수료·판매가, 재료 없으면 꺼짐). 설비 그림 5종. 알림에 `다 된 요리 {n}개`. 출하함 목록에 요리 품목이 보이고 판매 예상이 이익 한도(재료 작물 몫 차감)를 반영.
- [ ] **Step 1: 실패하는 시험** — 설비 패널이 `farmMachine`에 `load`를 보냄, 재료 없는 품목 버튼 꺼짐.
- [ ] **Step 2–4** — `npx vitest run src/games/fishing && npm run typecheck`
- [ ] **Step 5: 수동 확인** — 로컬 플래그 스크린숏.
- [ ] **Step 6: 커밋** — `feat: 농장 가공 화면` → PR ④ → 머지 뒤 world 배포.

---

## PR ⑤ 진행 속도·공개

### Task 12: 농장 진행 시뮬레이션과 가격 조정

**Files:**
- Create: `src/games/fishing/farm/farmSim.ts`, `src/games/fishing/farm/pace.gate.test.ts`
- Modify(미달일 때만): `farm/data.ts` `FACILITIES` 가격·재료·`harvestDays`

**Interfaces:**
- Produces: `simulateFarm(opts: { start: 'new'|'existing'; mode: 'farm'|'mixed'; weekdays: number[]; seed: number; days: number }): { firstBuilt: Partial<Record<FacilityId, number>> }`.
- 규칙: 인수인계 `run-farm-livestock-economy.mjs`·`run-farm-island-calendar.mjs`의 방문 모형(한 방문에 수확·급여·채집·짓기, KST 21시 방문)을 옮기되, 실제 `farm/` 함수(`plantBed`·`harvestBed`·`tend`·`runMachine`·`sellQuote`·`build`)를 불러 진행한다. 낚시 병행 수입은 `fishing/econSim.ts`의 실측 모형(`incomeScale: ECON_CALIBRATION`, `allowance: true`)으로 하루 1시간. 섬 채집은 지금 `isleNodes`·도구 단계 규칙. 시작 상태: 신규 0 JWD·재료 0·개간 0, 기존 200,000 JWD·개간 2·나무 20·돌 15·철 4. 투자액이 오르면 `econRate`도 오른다(`econInvest` + `farmInvest`).
- [ ] **Step 1: 시험** — 신규·기존 각각 `mixed`·주 5회(월~금) 시드 20개: 60일 안에 시설 10개 모두 지은 비율 ≥ 0.8을 단언. 다른 6개 시나리오(농사만·주 3회)는 첫 설치일 기록만 남긴다(`console.table`, 단언 없음).
- [ ] **Step 2: 실행** — `npm run test:gate -- src/games/fishing/farm/pace.gate.test.ts`
- [ ] **Step 3: 미달이면 조정** — 시설 JWD 가격 → 재료 → `harvestDays` 순으로 같은 비율로 낮추며 다시 돌린다. 작물·가축·가공 수치와 대기열 수는 건드리지 않는다. 바꾼 값과 전후 결과를 시험 파일 머리 주석과 PR 설명에 남기고 설계 문서 §4.4 표도 고친다.
- [ ] **Step 4: 통과 확인** — 같은 명령, `npm test`(data.test 표 값도 맞춤)
- [ ] **Step 5: 커밋** — `test: 농장 진행 속도 게이트`

### Task 13: 플래그 켜기·문서

**Files:**
- Modify: `research.ts` (`FARM_FLAGS.farm = true`), 플래그 켜짐을 지키는 시험(`farmOn.test.ts`, `econOn.test.ts`처럼), `src/platform/board/docs/fishing-guide.wiki`(농장 문단: 시작·작물·시설·가축·가공·이익 한도) + `docs/index.ts` `updated`, `CLAUDE.md`("낚시 데이터 갱신"에 농장 규칙 한 줄: `fishing/farm/`, 플래그, 이익 한도 30%, pace 게이트), `docs/deploy-checklist.md`(농장 배포 순서)
- [ ] **Step 1: 실패하는 시험** — `farmOn.test.ts`: `expect(FARM_FLAGS.farm).toBe(true)`.
- [ ] **Step 2–4: 켜기 → 통과** — `npm test && npm run typecheck && npm run build`
- [ ] **Step 5: 커밋** — `feat: 개인 농장 공개` → PR ⑤ → 머지 뒤 world 배포 → 운영에서 섬 → 농장 → 심기·판매(장부 reason `farm`, 활동 한도 그대로) 확인.
