# 폐광 탐험 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 폐광을 스타듀식 무작위 층·숨은 사다리·체력·폭탄 탐험(40층)으로 바꾸고, 낚시가 아닌 상호작용은 옆 칸 대상으로 자동으로 돌아서게 한다.

**Architecture:** 서버(`world` → `logic.ts` → `mine/actions.ts`)가 층을 만들어 세이브에 두고 휘두를 때마다 판정한다. 화면에는 `mineView`로 숨은 사다리·내용물을 뺀 층만 보낸다. 화면(`Game.tsx`)은 그 층으로 `MapDef`를 만들고, 휘두르기는 바로 그리며 요청은 하나씩 보낸다(대기 중 입력 하나만 줄 세움). 하루 수급은 순수 시뮬레이션 `mine/sim.ts`가 지금 수급표의 ±15%로 맞춘다.

**Tech Stack:** TypeScript, Vitest, React(캔버스), Deno Edge Function(`world`가 `src/games/**`를 번들).

**Spec:** `docs/superpowers/specs/2026-12-08-mine-explore-design.md`

## Global Constraints

- 낚시 `logic.version` 41 → **42**. 옛 세이브 `migrate` 시험을 더한다. 머지 뒤 `world` 재배포(사용자 몫).
- 40층(`MINE_FLOORS = 40`), 엘리베이터 5층마다(`LIFT_EVERY = 5`, 1층 + 5의 배수 ≤ deepest).
- 곡괭이 구간: 1~10층 1단계, 11~25층 2단계, 26~40층 3단계. 단계가 모자라면 그 층에 못 들어간다(`need_pick`, `mineEnter`·`mineDown`).
- 호수 층 10·25·40(물 글자 `u`·`q`·`L`, 낚시는 `cast` area `cave`).
- 체력: 곡괭이질 한 번 1(잡초 0), 하루치 `ENERGY_DAY`(시작값 100, 조정)가 24시간에 걸쳐 시간 비례로 차고 최대 3일치. 사다리·엘리베이터·걷기·나가기·폭탄은 체력을 쓰지 않는다. 0이면 `no_energy`.
- 바위 내구도는 곡괭이질 한 번에 곡괭이 단계만큼 깎인다.
- 폭탄: 1개 = 돌 5·철 1(조정), 상한 99, 범위 `dx²+dy² ≤ 4`(13칸), 체력 안 씀. 작업대에서 만든다.
- 층은 떠나면(사다리·구멍·엘리베이터 고르기·입구로 나가기) 사라진다. 머무는 층은 새로고침·날짜 바뀜에도 그대로다.
- 올라가는 사다리 = 폐광 입구로 나가기(`mineLeave`). 체력 0이어도 된다.
- 폐광 안에서는 다른 사람을 그리지 않는다(접속 방 키 `mine-<층>`·지도 표시는 유지).
- 자동 방향 전환: 앞 칸 먼저, 없으면 바라보는 방향에서 시계 방향으로 나머지 세 칸. `fish`·`drill`은 앞 칸에서만. 앞 칸 결과는 지금과 같다.
- 하루 수급 목표(체력 하루치, 구간 층을 고르게): 1단계 돌 30·철 15·수정 0·금광석 0·보석 2(값 3,000 JWD) / 2단계 55·30·20·0·5(8,250) / 3단계 80·40·60·30·9(19,750). 각 ±15%.
- 재료 상한 `MAT_CAP`, 보석 상한 `GEM_CAP`(999)은 그대로. 골드는 보석 팔기(`mineSellGems`, 그대로)로만.
- 화면 문구 한국어, 화폐 JWD, 캔버스 안 색은 예외 허용. 상대 import는 `.ts` 확장자(Deno). `logic.ts`·`mine/*.ts`(화면 아닌 것)는 React를 import하지 않는다.
- 커밋 메시지 `type: 내용`, 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`와 `Claude-Session: https://claude.ai/code/session_01T7oyVtqX26kZTYjNkn9zqs`.
- 푸시 전 `npm test && npm run typecheck && npm run build`, 그리고 `npm run test:gate`(경제·광산 공급 변경).

## Review Focus

1. 화면이 받는 `view`(JSON)에 숨은 사다리 자리나 바위 내용물이 섞이는 것 → `mineView` 결과를 문자열로 만들어 숨은 칸 좌표·`hidden` 키가 없는지 본다(작업 4).
2. 응답을 잃어 같은 `action_id`로 다시 보내는 경우 → 서버는 `world_actions`가 처리하지만, 화면 큐가 같은 입력을 두 번 보내지 않는지 본다(작업 7: 대기 중 입력은 하나, 같은 대상 연타는 응답 뒤 다시 판단).
3. 가방(재료·보석)이 거의 찬 상태에서 캐기 → 체력을 쓰기 전에 `mats_full`/`gems_full`로 거절, 폭탄은 상한까지만 받고 `lost: true`(작업 4).
4. 체력 0에서 갇힌 경우 → 입구로 나가기(올라가는 사다리·엘리베이터)는 언제나 된다(작업 4·7).
5. 옛 세이브(v40 이하 30층, v41 15층)의 깊이가 곡괭이 구간 경계에 정확히 맞는지(옛 5→10, 10→25, 15→40, 30층 세이브 30→40) — 작업 2 시험.

---

### Task 1: 자동 방향 전환

**Files:**
- Modify: `src/games/fishing/map.ts` (새 함수, `interactionAt`은 그대로)
- Modify: `src/games/fishing/Game.tsx` (`interactionFor`·`hereAt` 쓰는 곳, 누를 때 돌아서기)
- Test: `src/games/fishing/map.test.ts`

**Interfaces:**
- Produces: `export function interactionNear(map: MapDef, pos: Vec, facing: Facing, opened: Opened, dyn?: MapDynamic): { at: Interaction; facing: Facing }` — `at`이 null이면 `facing`은 입력 그대로.

- [ ] **Step 1: 실패하는 시험** (`map.test.ts`, 기존 맵이나 `defineMap`으로 작은 맵을 만든다)
  - `앞 칸 대상이 있으면 interactionAt과 같고 방향도 그대로`
  - `앞이 비고 오른쪽에 자원 칸(node)이 있으면 그 node와 'right'`
  - `여러 옆 칸에 대상이 있으면 바라보는 방향에서 시계 방향 첫 번째` (up 기준 순서 right → down → left; right 기준 down → left → up 등)
  - `옆 칸이 물이어도 fish는 돌려주지 않는다(앞 칸 물일 때만 fish)`, `옆 칸 얼음은 drill이 아니다`
  - `앞 칸이 물(fish)이고 옆에 node가 있으면 fish(앞이 이긴다)`
  - `고정물(fixture)·선착장·잠긴 문은 그 front 칸에서 다른 방향을 보고 있어도 찾는다`
- [ ] **Step 2:** `npx vitest run src/games/fishing/map.test.ts` → 새 시험 FAIL.
- [ ] **Step 3:** `interactionNear` 구현: `interactionAt(…, facing)` 먼저, null이면 시계 순서 나머지 세 방향으로 `interactionAt`을 불러 `kind`가 `fish`·`drill`이 아닌 첫 결과.
- [ ] **Step 4:** `Game.tsx`: `interactionFor`가 `interactionNear`를 쓰고, 행동 버튼 이름표(`here`)도 그 결과를 쓴다. 누르는 순간(`press`/`release`에서 행동을 실행하기 직전) 결과의 `facing`이 지금과 다르면 `rt.player.facing`을 그 방향으로 바꾼다. `openPress` 비교(`interactionKey`)는 그대로 동작해야 한다.
- [ ] **Step 5:** `npx vitest run src/games/fishing` 통과(atlas·home·Game 시험 포함).
- [ ] **Step 6:** 커밋 `feat: 상호작용 대상 쪽으로 자동으로 돌아서기(낚시 제외)`

### Task 2: 폐광 상수·세이브(40층·체력·폭탄)

**Files:**
- Modify: `src/games/fishing/mine/data.ts`, `src/games/fishing/mine/state.ts`
- Test: `src/games/fishing/mine/data.test.ts`(새), `src/games/fishing/mine/state.test.ts`(새)

**Interfaces:**
- Produces (`mine/data.ts`):
  - `MINE_FLOORS = 40`, `LIFT_EVERY = 5`, `pickNeeded(floor): 1|2|3`(≤10 1, ≤25 2, 그 위 3), `isLiftFloor`, `liftFloors(deepest)`(그대로 의미), `LAKE_FLOORS: Record<10|25|40,'u'|'q'|'L'>`, `MINE_CAST_AREA`, `REPAIR_WOOD`, `GEM_CAP`, `GEMS`, `GEM_IDS`, `drawGem`(그대로).
  - `export type ObjKind = 'rock' | 'hard' | 'iron' | 'crystal' | 'goldOre' | 'gem' | 'weed'`
  - `export const OBJ_HP: Record<ObjKind, number> = { rock: 1, hard: 2, iron: 2, crystal: 3, goldOre: 4, gem: 3, weed: 1 }`
  - `export function objKindsAt(floor): Partial<Record<ObjKind, number>>` 층별 종류 가중치(조정). 규칙 고정: `hard`·`crystal`은 11층~, `goldOre`는 26층~, `gem`은 6층~, `rock`·`iron`·`weed`는 전 층, 철은 깊을수록 많게.
  - `export type Yield = { mat: keyof Mats; n: number } | { gem: GemId } | null` 과 `export function rollYield(kind: ObjKind, floor: number, rng: () => number): Yield` (돌바위·단단한 바위 = 확률로 돌 1, 철·수정·금광석 = 1~2, 보석 = `drawGem`, 잡초 = null; 확률은 조정 상수) 와 `export function maxYield(kind: ObjKind): number` (가방 검사용 최악 개수, 보석 1·잡초 0).
  - `gemWeights(floor)`: 6층 미만 `{}`, 6~15 자수정 100, 16~30 자수정 70·루비 30, 31~40 자수정 50·루비 35·다이아 15(경계는 조정).
  - `ENERGY_DAY = 100`(조정), `ENERGY_BANK_DAYS = 3`, `energyMax() = ENERGY_DAY * 3`, `export function energyNow(e: { v: number; at: number }, now: number): number` (시간 비례, 상한, `at`보다 이른 `now`면 v).
  - `BOMB_COST = { stone: 5, iron: 1 }`(조정), `BOMB_CAP = 99`, `BOMB_R2 = 4`.
  - `export const MINE_DAILY: Record<1|2|3, { stone: number; iron: number; crystal: number; goldOre: number; gems: number; gemValue: number }>` = Global Constraints의 목표 표(1: 30/15/0/0/2/3000, 2: 55/30/20/0/5/8250, 3: 80/40/60/30/9/19750). 곡괭이 4단계는 3을 쓴다(`dailyFor(pick)`).
  - 없앤다: `rockMix`, `rockCount`, `FLOOR_MIX`, `rockYield`, `RockKind`, `ROCK_MAT`(쓰는 곳은 이후 작업에서 바꾼다; 이 작업에서 타입이 깨지는 곳은 이 작업 안에서 최소 수정으로 컴파일만 맞추거나, 깨지는 파일 목록을 보고서에 적고 작업 3·4·5가 고친다 — **typecheck가 깨진 채 커밋해도 된다**, 단 `mine/data`·`mine/state` 시험은 통과).
- Produces (`mine/state.ts`):
  - `export type MineObj = [tx: number, ty: number, kind: ObjKind, hp: number]`
  - `export type MineExit = { tx: number; ty: number; kind: 'ladder' | 'hole'; to: number }`
  - `export type MineFloor = { floor: number; tpl: number; rows: string[]; up: TileFacing; lift: TileFacing | null; objs: MineObj[]; hidden: [number, number] | null; exit: MineExit | null }`
  - `export type MineState = { deepest: number; gems: Partial<Record<GemId, number>>; bombs: number; energy: { v: number; at: number }; here: MineFloor | null }` (`gathered` 없앰)
  - `newMine(now: number): MineState` — deepest 1, bombs 0, energy `{ v: ENERGY_DAY, at: now }`, here null.
  - `MINE42_VERSION = 42`, `migrateMine(raw, fromVersion, now): MineState | null`.

- [ ] **Step 1: 실패하는 시험**
  - `data.test.ts`: `pickNeeded` 경계(1,10→1 / 11,25→2 / 26,40→3), `liftFloors(40)` = `[1,5,10,…,40]`, `objKindsAt(10)`에 hard·crystal·goldOre 없음, `objKindsAt(11)`에 crystal 있음·goldOre 없음, `objKindsAt(26)`에 goldOre, `objKindsAt(5)`에 gem 없음, `rollYield('weed',…)` null, `rollYield('iron',…)` n ∈ {1,2}, `energyNow` 반나절 뒤 +50·상한 300·과거 now면 그대로, `MINE_DAILY` 표 값.
  - `state.test.ts`: `migrateMine(v41 세이브 {deepest:5}, 41, NOW).deepest === 10`, 10→25, 15→40, 1→2, 7→16(10+3·2), 12→31; v40 30층 세이브 `{deepest:30}` → 40, `{deepest:10}`(15층 기준 5) → 10; 보석 보존; `here` null; `bombs` 0; `energy` = `{ v: ENERGY_DAY, at: NOW }`; v42 세이브는 `here`·`bombs`·`energy`를 그대로 읽되 모양이 틀린 `here`는 null, `bombs`는 0~99로 자름; 객체가 아니면 null.
- [ ] **Step 2:** `npx vitest run src/games/fishing/mine/data.test.ts src/games/fishing/mine/state.test.ts` → FAIL.
- [ ] **Step 3:** 구현. 옛 깊이 사상: 15층 기준 d → `d ≤ 5 ? 2d : d ≤ 10 ? 10 + 3(d−5) : 25 + 3(d−10)`. v41 미만은 먼저 `ceil(d/2)`(최대 15)로 15층 기준을 만든 뒤 사상.
- [ ] **Step 4:** 위 시험 통과.
- [ ] **Step 5:** 커밋 `feat: 폐광 40층·체력·폭탄 상수와 세이브(v42 migrate)`

### Task 3: 층 만들기와 화면용 층

**Files:**
- Create: `src/games/fishing/mine/gen.ts`
- Modify: `src/games/fishing/mine/floors.ts` (틀 7개는 남기고 `floorRocks`·`mineMap` 대신 `mineMapOf`), `src/games/fishing/maps/index.ts` (`mapFor` 광산 인자), `src/games/fishing/map.ts` (`NodeKind`에 `'hard' | 'weed'`, `FixtureAct` ladder에 `hole?: boolean`)
- Test: `src/games/fishing/mine/gen.test.ts`(새), `src/games/fishing/mine/floors.test.ts`(고침), `maps/maps.test.ts`·`shoreWalk.test.ts`의 광산 부분

**Interfaces:**
- Consumes: 작업 2의 `MineFloor`, `MineObj`, `MineExit`, `objKindsAt`, `OBJ_HP`, `LAKE_FLOORS`, `isLiftFloor`.
- Produces:
  - `gen.ts`: `export function genFloor(floor: number, rng: () => number): MineFloor` — 틀 고르기(호수 층은 호수 틀, 그 밖은 일반 틀 6개 중 rng), 물체 뿌리기(빈 바닥 칸의 45~60%, 조정), 숨은 사다리 칸 하나(40층은 null), `exit` null.
  - `gen.ts`: `export function rollExit(mf: MineFloor, broken: { tx: number; ty: number }, rng): MineExit | null` — 숨은 칸이면 사다리, 아니면 확률(남은 물체가 적을수록 높게, 조정)로 사다리, 그중 일부(조정)는 구멍(2~4층, 같은 곡괭이 구간·40층을 넘지 않게 자름, 줄인 결과가 1층이면 사다리). 40층·이미 `exit`이 있으면 null.
  - `floors.ts`: `export type FloorView = { floor: number; rows: readonly string[]; up: TileFacing; lift: TileFacing | null; objs: readonly MineObj[]; exit: MineExit | null }` 와 `export function mineMapOf(fv: FloorView): MapDef` — 물체는 `nodes`(id `"tx,ty"`, kind는 `ObjKind`의 `'rock'`→`'rock'`, `'hard'`, `'weed'` 등) + 그 칸 못 걷기, 고정물: 올라가는 사다리(`up`, `{kind:'ladder',dir:'up'}`), 엘리베이터(`lift`), `exit`이 있으면 그 칸의 걷는 4이웃마다 그 칸을 보는 `{kind:'ladder',dir:'down',hole?}`. `exit` 칸은 못 걷는다. 같은 입력이면 같은 객체(메모, 지금처럼 크기 제한).
  - `maps/index.ts`: `mapFor(area, shape?, mineFloor?: FloorView | null)` — 광산은 `mineFloor`가 없으면 null.
- 생성 규칙(고정): 도착 칸(`up`)과 그 4이웃, 엘리베이터 층이면 `lift` 칸과 그 4이웃, 호수 층이면 물에 붙은 바닥 칸에는 물체를 두지 않는다. 물체 hp는 `OBJ_HP`. 물 칸 글자는 층에 맞게(`u`/`q`/`L`).

- [ ] **Step 1: 실패하는 시험** (`gen.test.ts`, 시드 난수 mulberry32로 층 1·11·26·10·25·40을 여러 시드)
  - `빈 바닥 칸 중 물체 비율이 0.45~0.60`
  - `도착 칸과 4이웃, 엘리베이터 층의 lift 칸과 4이웃에는 물체가 없다`
  - `물체를 길로 보면 모든 바닥 칸이 도착 칸에서 이어진다`(`reachableTiles`를 물체 없는 맵으로)
  - `숨은 칸은 물체 칸 중 하나, 40층은 null`
  - `층의 종류 규칙: 10층에 hard·crystal·goldOre 없음, 11층에 goldOre 없음, 5층에 gem 없음`
  - `호수 층: 물 글자가 층에 맞고, 물에 붙은 칸에 물체 없음, 낚시 자리(spots)가 잡힌다`
  - `rollExit: 숨은 칸이면 ladder(to = floor+1), 10층의 구멍은 10층을 넘지 않는다(=사다리 to 11은 됨), 40층은 null, exit이 있으면 null`
  - `floors.test.ts`: `mineMapOf`의 nodes 수 = objs 수, 물체 칸 못 걷음, exit 칸 못 걷음·4이웃 고정물 down, 엘리베이터 층만 mineLift, 같은 입력 같은 객체.
- [ ] **Step 2:** 시험 FAIL 확인.
- [ ] **Step 3:** 구현. `floors.ts`의 `floorRocks`·`mineMap`·바위 스냅숏 시험은 지운다. `maps.test.ts`·`shoreWalk.test.ts`·`scene.test.ts`에서 광산 층을 돌던 부분은 `genFloor`로 만든 몇 층을 `mineMapOf`로 바꿔 같은 성질을 본다.
- [ ] **Step 4:** `npx vitest run src/games/fishing/mine src/games/fishing/maps src/games/fishing/shoreWalk.test.ts src/games/fishing/scene.test.ts` 통과(서버 행동·화면은 아직 옛 코드라 typecheck는 작업 4·6 뒤에 맞는다).
- [ ] **Step 5:** 커밋 `feat: 폐광 무작위 층 만들기와 화면용 층 맵`

### Task 4: 서버 행동·view·v42

**Files:**
- Modify: `src/games/fishing/mine/actions.ts` (전부 다시), `src/games/fishing/logic.ts` (행동 타입·`mineAction`·버전 42 주석·`view`·`migrate` 호출·`init`), `src/games/fishing/goalEvents.ts`, `src/games/fishing/invest.ts`(보수 판정 그대로 동작 확인)
- Test: `src/games/fishing/mine.logic.test.ts`(다시), `src/games/fishing/mine/actions.test.ts`(다시), `goals.test.ts`의 광산 사건

**Interfaces:**
- Consumes: 작업 2·3 전부.
- Produces (행동 `type`과 payload, 오류 코드):
  - `mineRepair` 그대로(`newMine(ctx.now)`).
  - `mineEnter { floor }` → `floor`가 `liftFloors(deepest)`에 없으면 `bad_floor`, 곡괭이 부족 `need_pick`. 머물던 층 버리고 `genFloor`. result `{ floor }`.
  - `mineHit { tx, ty, at: { tx, ty } }` → 층 없음 `no_floor`, `at`이 그 층의 빈 바닥 칸(벽·물·물체·exit 아님)이 아니거나 대상이 `at`의 4이웃이 아니면 `bad_spot`, 대상 칸에 물체 없음 `bad_rock`. 잡초가 아니면 체력 < 1이면 `no_energy`. 이번에 깨지는 경우(hp − 곡괭이 단계 ≤ 0) 재료 `n`을 `maxYield`로 보고 넘치면 `mats_full`, 보석 바위는 그 층에서 나올 수 있는 보석 중 하나라도 가득이면 `gems_full`(지금 dig와 같은 방식) — 둘 다 체력을 쓰기 전에. result `{ broke: boolean, hp: number, got: Yield, exit: MineExit | null }`.
  - `mineBomb { tx, ty, at }` → 폭탄 0이면 `no_bombs`, `at` 검사는 같고 대상은 `at` 자신이나 4이웃. `dx²+dy² ≤ BOMB_R2` 안의 물체를 모두 깬다(내구도 무시), 내용물은 하나씩 `rollYield`, 상한을 넘는 몫은 버리고 `lost: true`. 깬 물체마다 `rollExit`. result `{ broke: number, got: { mats: Partial<Mats>; gems: Partial<Record<GemId, number>> }, lost: boolean, exit: MineExit | null }`.
  - `mineDown { at }` → `exit` 없음 `no_exit`, `at`이 빈 바닥이 아니거나 exit의 4이웃이 아니면 `bad_spot`, 곡괭이 부족 `need_pick`. `genFloor(exit.to)`, `deepest = max(deepest, to)`. result `{ floor }`.
  - `mineLeave {}` → `here = null`. 언제나 성공(층이 없어도).
  - `mineCraftBomb { n }` → 광산 없음 `no_mine`, 섬 없음 `no_isle`, n은 1~99 정수, 재료 부족 `not_enough_mats`, `bombs + n > 99`면 `bombs_full`.
  - `mineSellGems` 그대로. `mineDescend`·`mineDig` 없앰(알 수 없는 행동 오류).
  - 모든 광산 행동은 `state.pending`이면 `busy`(지금 규칙과 같게), 플래그 꺼지면 `feature_off`, 보수 전이면 `no_mine`.
  - 체력은 쓸 때 `energy = { v: energyNow(e, now) − cost, at: now }`.
  - `export function mineView(m: MineState, now: number): MineView` (`mine/actions.ts` 또는 새 `mine/view.ts`), `export type MineView = { deepest: number; gems: …; bombs: number; energy: number /* 내림 정수 */; energyMax: number; energyDay: number; here: FloorView | null }`. `logic.view`가 `mine: state.mine && mineView(state.mine, ctx.now)`를 넣고, `View`의 `mine` 타입은 `MineView | null`.
  - `goalEvents`: `mineHit`·`mineBomb`에서 잡초가 아닌 물체를 깬 수만큼 `{ k: 'dig' }`(result로 센다; 잡초 수를 빼려면 result에 `weeds`를 함께 넣어도 된다).
  - `logic.version = 42`, 주석 한 줄(“42: 폐광 탐험 — 40층 무작위 층·체력·폭탄(mineEnter·mineHit·mineBomb·mineDown·mineLeave·mineCraftBomb), migrate는 깊이를 곡괭이 구간 비례로 옮기고 그날 캔 기록을 버린다(설계 2026-12-08-mine-explore-design.md)”).

- [ ] **Step 1: 실패하는 시험** (`mine.logic.test.ts`, 기존 파일의 플래그 끼우기 방식 유지)
  - 보수 → `mineEnter 1` → view에 `here`가 있고 `JSON.stringify(view.mine)`에 `hidden`이 없으며, 숨은 칸 좌표가 `exit`·`objs` 말고는 드러나지 않는다(숨은 칸 물체는 다른 물체와 같은 모양)
  - `mineEnter 5`(deepest 1) `bad_floor`, deepest 15·곡괭이 1로 `mineEnter 15` `need_pick`
  - `mineHit` 한 번: 돌바위(hp1) 곡괭이 1 → broke, 체력 −1, 물체 사라짐; 철(hp2) 곡괭이 1 → 첫 번째 broke false·hp 1, 두 번째 broke; 곡괭이 2면 한 번
  - 잡초는 체력 0에서도 깨진다; 체력 0에서 돌바위 `no_energy`
  - `at`이 대상과 대각·두 칸 떨어짐·물체 칸이면 `bad_spot`
  - 철 MAT_CAP−1에서 깨지는 철 `mats_full`, 체력 그대로
  - 숨은 칸 물체를 깨면 result.exit.kind ladder·to 2, view.here.exit 같다
  - `mineDown`: exit 옆에서 → 새 층(floor 2), deepest 2; exit 없으면 `no_exit`; 10층 사다리(to 11) 곡괭이 1이면 `need_pick`
  - `mineBomb`: 폭탄 1, 범위 안 물체 모두 사라짐, 범위 밖 그대로, 체력 그대로, bombs 0; 폭탄 0이면 `no_bombs`
  - `mineCraftBomb 2`: 돌 10·철 2 빠지고 bombs 2; 재료 부족; 98개에서 2개 `bombs_full`
  - `mineLeave` 뒤 here null, 체력 0이어도 된다
  - 같은 rng·같은 행동이면 같은 결과(결정성)
  - `migrate`: v41 세이브(`mine: { deepest: 15, gathered: {...}, gems: {ruby: 2} }`) → deepest 40, gems 보존, here null, version 42 세이브로 다시 읽어도 같다
  - goals: 돌바위 깨기 → `a-gather` 진행 +1, 잡초 깨기 → +0, 폭탄으로 3개 → +3
- [ ] **Step 2:** FAIL 확인.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** `npx vitest run src/games/fishing` (화면 시험 중 광산 흐름이 깨지는 것은 작업 7에서 고친다 — 깨지는 시험 목록을 보고서에 적는다), `npm run fn:test`가 이 환경에서 돌면 `world` 부분 확인.
- [ ] **Step 5:** 커밋 `feat: 폐광 탐험 서버 행동과 view(v42)`

### Task 5: 수급 시뮬레이션과 조정

**Files:**
- Create: `src/games/fishing/mine/sim.ts`
- Modify: `src/games/fishing/mine/supply.test.ts`(다시), `mine/data.ts`·`mine/gen.ts`의 (조정) 상수, `src/games/fishing/farm/farmSim.ts`(폐광 공급을 `dailyFor(pick)`로)
- Test: `mine/supply.test.ts`, `npm run test:gate`

**Interfaces:**
- Consumes: `genFloor`, `rollExit`, `rollYield`, `OBJ_HP`, `ENERGY_DAY`, `MINE_DAILY`, `liftFloors`, `pickNeeded`, `GEMS`.
- Produces: `export function simDay(pick: number, rng: () => number): { stone: number; iron: number; crystal: number; goldOre: number; gems: number; gemValue: number; floors: number }` 와 `export function simAvg(pick: number, days: number, seed: number)`(같은 모양 평균).
- 흉내 내는 사람(고정 규칙): 갈 수 있는 맨 아래 층 `reach`(1단계 10, 2단계 25, 3·4단계 40). 하루 시작에 `liftFloors(reach)` 중 무작위 층으로 들어간다. 한 층에서 광석(철·수정·금광석·보석)을 모두 먼저 깨고, 그다음 나머지(돌·단단한 바위)를 도착 칸에서 맨해튼 거리 가까운 순으로 깬다. 잡초는 깨지 않는다. 사다리·구멍이 나오면 그 층 광석을 다 깬 뒤 내려간다(`reach`를 넘는 곳은 못 간다). `reach` 층에서는 광석을 다 깨면 다시 무작위 엘리베이터 층으로 들어간다. 체력이 0이면 끝. 가방 상한은 보지 않는다. 걷기·자리는 보지 않는다.

- [ ] **Step 1: 시험** (`supply.test.ts`, 시드 고정, 200일 이상)
  - `곡괭이 1·2·3단계 평균이 MINE_DAILY의 ±15%`(돌·철·수정·금광석·보석 수·보석 값; 목표 0인 칸은 0)
  - `곡괭이 4단계 평균을 기록하고, 3단계 대비 이득(재료·보석 값 합)이 30% 이하`
  - `폭탄 하나의 평균 수확(1~10층, 돌·철 개수)이 BOMB_COST 개수 합(6) 이상 15 이하` (시뮬레이션 층 가운데에 터뜨려 잰다)
- [ ] **Step 2:** FAIL(또는 범위 밖) 확인.
- [ ] **Step 3:** (조정) 상수만 바꿔 통과시킨다. 고친 값과 측정 평균을 `supply.test.ts` 머리 주석에 적는다.
- [ ] **Step 4:** `farmSim.ts` 폐광 부분: 보수 조건은 그대로, 하루 한 번 `dailyFor(isle.pick)` 만큼 재료를 더하고 보석 값은 지금처럼 바로 팔아 `applyAllowance 'world'`. 층 돌기·`floorRocks`·`mineDeepest` 계산은 지운다(`mineDeepest`는 보고 값이면 reach로).
- [ ] **Step 5:** `npm test`, `npm run test:gate`. 게이트가 깨지면 원인(폐광 공급 변화)을 보고서에 적고, 게이트 기준 날짜를 바꾸지 말고 멈춘다(컨트롤러가 판단).
- [ ] **Step 6:** 커밋 `feat: 폐광 수급 시뮬레이션으로 체력·확률 맞추기`

### Task 6: 화면 부품(그림·창·도우미)

**Files:**
- Modify: `src/games/fishing/mine/nav.ts`(다시), `src/games/fishing/MinePanels.tsx`, `src/games/fishing/IslePanels.tsx`(`WorkbenchPanel`에 폭탄 만들기 줄), `src/games/fishing/scene.ts`·`sprites.ts`(새 그림), `src/games/fishing/Game.tsx`의 오류 문구 표(`fishingMessage` 쓰는 표)
- Test: `mine/nav.test.ts`, `MinePanels.test.tsx`, `IslePanels.test.tsx`, `scene.test.ts`, `sprites.test.ts`

**Interfaces:**
- Consumes: `MineView`, `FloorView`, `MineExit`, `Yield`, `BOMB_COST`, `BOMB_CAP`, `energyMax`.
- Produces:
  - `nav.ts`: `MINE_DOOR_FRONT`(그대로), `castArea`, `floorLabel`, `floorHeader`(그대로), `export function hitNote(got: Yield): string | null`("철 +2", "자수정!", null), `export function bombNote(r: { got: { mats; gems }; lost: boolean }): string`("돌 +7 · 철 +3", 비면 "아무것도 없었어요", lost면 " (가방이 가득 차서 일부를 버렸어요)"), `export function exitNote(e: MineExit): string`("사다리가 나왔어요" / "구멍이 나왔어요! 3층 아래로 떨어져요"), `export function energyText(now: number, maxV: number): string`("체력 87/300").
  - `MinePanels.tsx`: `MineFloorPanel`(1층 + 엘리베이터 층, 새 선택 prop `resume?: number | null` — 있으면 맨 앞에 "{n}층 이어 하기" 버튼, `onGo('resume')`; `onGo` 타입은 `(to: number | 'door' | 'resume') => void`), 새 `export function EnergyBar({ energy, max }: { energy: number; max: number })`(폐광 안 HUD, `aria-label="체력"`, `role="meter"`).
  - `WorkbenchPanel`: 광산을 보수했으면 「폭탄」 줄(가진 수, 비용 "돌 5 · 철 1", 1개·5개 만들기 버튼, 재료 부족·99개면 꺼짐) → `onBomb(n: number)` prop.
  - 그림: `node-hard`, `node-weed`, `node-crack`(남은 내구도 < 최대일 때 덧그림), `mine-hole`, `bomb`, `bomb-blast`(2프레임 이상). `scene.ts`의 바위 그림 표를 `ObjKind` 전부로, `drawMineFixtures`는 `hole`이면 `mine-hole`. `WorldScene`에 `blast?: { tx: number; ty: number; t: number } | null`(터지는 연출)과 `bombAt?`(놓인 폭탄) 그리기.
  - 오류 문구: `no_floor` "층 정보가 없어요. 입구로 다시 들어가 주세요", `bad_spot` "조금 더 가까이 가야 해요", `no_energy` "체력이 바닥났어요. 시간이 지나면 다시 차요", `no_bombs` "폭탄이 없어요", `bombs_full` "폭탄은 99개까지 가질 수 있어요", `no_exit` "아직 내려갈 길이 없어요".
- [ ] **Step 1:** 시험 먼저: nav 문구 함수들, `EnergyBar` 값·라벨, 작업대 폭탄 줄(버튼 꺼짐 조건·`onBomb(5)` 호출), 새 그림 키가 `SPRITES`에 있고 `scene` 바위 표가 모든 `ObjKind`를 덮음.
- [ ] **Step 2:** FAIL 확인 → 구현 → 통과.
- [ ] **Step 3:** 커밋 `feat: 폐광 탐험 화면 부품(체력 막대·폭탄·새 그림)`

### Task 7: 화면 흐름(Game.tsx)

**Files:**
- Modify: `src/games/fishing/Game.tsx`, 필요하면 `src/games/fishing/Menus.tsx`
- Test: `src/games/fishing/Game.test.tsx`(광산 흐름 시험 고치기/더하기), 필요하면 새 `Game.mine.test.tsx`

**Interfaces:**
- Consumes: 작업 1(`interactionNear`), 3(`mineMapOf`, `mapFor`), 4(행동·`MineView`), 6(부품).
- 흐름(고정):
  - 지금 층 맵은 언제나 `view.mine.here`에서 `mineMapOf`로 만든다. 서버 응답마다(같은 층에 있고 전환 중이 아니면) 맵을 바꾼다. 응답 층 번호가 화면 층과 다르면 새 층으로 옮긴다(페이드).
  - 입구 앞(`mineDoor`)·엘리베이터(`mineLift`) 창에서 층을 고르면 `mineEnter` → 응답 뒤 `here.up`으로 페이드. 창의 "폐광 입구로"와 올라가는 사다리는 `mineLeave`를 보내고(응답을 기다리지 않아도 된다) 동굴 `MINE_DOOR_FRONT`로.
  - 새로고침·접속: 저장 위치는 지금처럼 동굴 입구 앞(폐광 안 위치는 저장하지 않는다). `view.mine.here`가 남아 있으면 입구·엘리베이터 창에 "{n}층 이어 하기" 버튼이 함께 보이고, 누르면 서버 요청 없이 그 층 `here.up`으로 페이드한다(설계 §4.1 "머무는 층은 새로고침에도 그대로").
  - 물체(node) 상호작용: 휘두르기를 곧바로 시작(`rt.swingAt`), `mineHit { tx, ty, at: 서 있는 칸 }`. 요청이 진행 중이면 그 입력을 **하나만** 줄에 넣고(이미 있으면 새것으로 바꾼다) 응답 뒤 다시 지금 자리에서 대상을 구해 보낸다. 깨졌으면 `hitNote`·`exitNote` 알림.
  - 폭탄: 폐광 안에서 도구 줄 또는 행동 버튼으로(키 `B`, 터치는 폐광 안에서만 보이는 폭탄 버튼) 발밑/앞 칸에 놓는다 → 화면 2초 연출(`bombAt`→`blast`) 동안 `mineBomb`을 보내고, 응답과 연출이 둘 다 끝나면 맵을 바꾸고 `bombNote`.
  - exit(사다리·구멍) 상호작용 → `mineDown { at }` → 응답 뒤 새 층 `here.up`으로 페이드(구멍은 알림 "n층 아래로 떨어졌어요").
  - 체력 막대 `EnergyBar`는 맵이 `mine`일 때만, 값은 `view.mine.energy`에 서버 시각 이후 흐른 시간만큼 더해 표시(상한).
  - 폐광 맵에서는 다른 사람(peers)과 이름표를 그리지 않는다(접속 방은 그대로).
  - 옛 `climbDown`·`digRock`·`ladderDown`·`descendAction`·`dugToday` 경로는 지운다.
- [ ] **Step 1:** 시험(가짜 `world`로): 입구에서 1층 고르기 → `mineEnter` 보냄·맵 id mine; 바위 앞에서 행동 → `mineHit` 한 번, 응답 전 두 번 더 누르면 응답 뒤 한 번만 더 보냄; 체력 막대 보임; 올라가는 사다리 → `mineLeave`·동굴; 폭탄 키 → `mineBomb`; exit 앞 → `mineDown`.
- [ ] **Step 2:** FAIL → 구현 → `npm test && npm run typecheck && npm run build` 모두 통과.
- [ ] **Step 3:** 커밋 `feat: 폐광 탐험 화면 흐름(입장·캐기 줄·폭탄·내려가기)`

### Task 8: 문서

**Files:**
- Modify: `src/platform/board/docs/fishing-guide.wiki`(폐광 문단 전체·조작·재료 표·「최근 바뀐 것」 맨 위), `src/platform/board/docs/index.ts`(`updated`를 `2026-12-08`), `CLAUDE.md`(광산 줄: 40층·무작위 층·행동 이름·`sim.ts`·`supply.test.ts`·자동 방향 전환 한 줄), `docs/deploy-checklist.md`("낚시 배포"에 v42 확인 한 줄)
- Test: `src/platform/board` 시험(날짜·문서 해석)

- [ ] **Step 1:** 문서 고치기. 수치는 코드의 최종 상수에서 읽어 적는다(체력 하루치, 폭탄 비용, 층·구간, 호수 층, 보석 층).
- [ ] **Step 2:** `npx vitest run src/platform/board` 통과(날짜 시험이 있으면 기대값을 고친다).
- [ ] **Step 3:** 커밋 `docs: 폐광 탐험 개편 가이드북·작업 규칙`
