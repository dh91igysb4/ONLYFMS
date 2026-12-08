# Two player football 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 원판을 새총처럼 튕겨 n골 먼저 넣는 1대1 턴제 축구 대전 `two-player-football`을 숨김 상태로 더한다.

**Architecture:** 기존 턴제 대전 경로(`DuelLogic` → `duel` Edge Function, 화면 `getDuelComponent`). 행동은 `{원판, 당긴 정수 벡터}`이고 서버 `apply`가 결정적 물리(`physics.ts`)를 멈출 때까지 돌려 자리를 확정한다. 화면은 같은 물리를 다시 돌려 애니메이션하고 끝에 서버 좌표로 맞춘다.

**Tech Stack:** TypeScript, React, 2D Canvas, Vitest(+Testing Library), Supabase 마이그레이션.

**Spec:** `docs/superpowers/specs/2026-12-08-two-player-football-design.md`

## Global Constraints

- 게임 id `two-player-football`, 화면 이름 `Two player football`, `topic: 'football'`, `hidden: true`.
- `physics.ts`·`formations.ts`·`logic.ts`·`manifest.ts`는 순수 함수·외부 의존 없음, 상대 import에 `.ts` 확장자(Deno 번들). React·화면 코드를 import하지 않는다.
- 물리는 사칙연산·`Math.sqrt`·`Math.round`·`Math.min`·`Math.max`·`Math.abs`만. `sin`·`cos`·`tan`·`atan*`·`pow`·`exp`·`log`·`hypot`·`**` 금지. 처리 순서 고정.
- 논리 경기장 1000×640u, 골문 폭 180·깊이 40, 골대 반지름 4, 모서리 반지름 30, 가운데 원 반지름 80. 원판 r 26·m 1, 공 r 13·m 0.4. `PULL_MAX` 160, `VMAX` 1400u/s, `DT` 1/120, `MAX_STEPS` 2400, `REST` 3u/s. 반발 원–원 0.85, 원–벽·골대 0.7.
- 끝: 옵션 `goals` 선택지 `1`·`2`·`3`·`5`, 기본 `3`. 슛(쉬기 포함) 합계 `SHOT_CAP` 120이면 점수 비교. `turnSeconds` choices `[15, 30, 45]`, default 30. `sameScreen: true`.
- 진형 `2-1-1`(균형, 기본)·`1-2-1`(다이아)·`2-2`(수비)·`1-1-2`(공격).
- 화면 문구 한국어(게임 이름만 영어), 모바일 우선. 캔버스 내부 색은 CLAUDE.md 색 예외에 더한다. 그 밖의 색은 theme 토큰.
- 국기·실제 팀 상징·참고 게임 이름·그림 사용 금지.
- 커밋 `type: 내용`, 끝에 세션 attribution 줄. 푸시 전 `npm test && npm run typecheck && npm run build`.

## Review Focus

1. 원판이 골문 상자 안·골대 뒤에 끼거나 경기장 밖으로 나감 → 모든 물체는 항상 경기장 또는 골문 상자 안. Task 1 `bodies_stay_in_bounds`.
2. 소수 둘째 자리 반올림 뒤 겹친 채 다음 슛 시작 → 폭발 없이 밀려나고 속력은 `VMAX` 이하, 끝까지 멈춘다. Task 1 `overlap_start_is_stable`.
3. 상대 슛 애니메이션 중이거나 `busy`일 때 쏘기 → 입력 무시. Task 5 `no_shot_while_busy_or_animating`.
4. 끌다가 손가락이 화면 밖으로 나가거나 `pointercancel` → 쏘지 않는다. Task 5 `pointercancel_cancels`.
5. 같은 화면 대전에서 차례마다 경기장이 뒤집힘 → `local`이면 방향 고정. Task 4 `local_never_flips`.

---

### Task 1: 물리

**Files:**
- Create: `src/games/two-player-football/physics.ts`
- Test: `src/games/two-player-football/physics.test.ts`

**Interfaces:**
- Produces:
  - `type Vec = [number, number]`
  - 상수 `FIELD = { w: 1000, h: 640, goalW: 180, goalD: 40, postR: 4, cornerR: 30, centerR: 80 }`, `DISC_R`, `DISC_M`, `BALL_R`, `BALL_M`, `PULL_MAX`, `VMAX`, `K = VMAX / PULL_MAX`, `DT`, `MAX_STEPS`, `REST`
  - `type World = { discs: Vec[]; ball: Vec }` — `discs` 10개, 좌석 0이 0~4(0이 골키퍼), 좌석 1이 5~9.
  - `type Shot = { index: number; dx: number; dy: number }` — `index`는 0~9, 원판 속도 = `(-dx·K, -dy·K)`(당긴 반대 방향).
  - `type Frame = World`
  - `simulate(start: World, shot: Shot, onFrame?: (f: Frame, step: number) => void): { end: World; conceded: 0 | 1 | null; steps: number }` — `conceded`는 공이 들어간 골문의 주인 좌석(왼쪽 골문 = 0). `end`는 소수 둘째 자리 반올림(`Math.round(v * 100) / 100`). 득점이면 그 걸음에서 멈추고 `end`는 그 순간 자리.
  - `round2(v: number): number`

- [ ] **Step 1: 실패하는 시험 작성** — `physics.test.ts`에 시드 LCG(`s = (s * 1103515245 + 12345) % 2147483648`) 도우미와 아래 시험:
  - `deterministic_snapshot`: 고정 시작(`start` 리터럴)과 슛 3개 연속 → `end`를 `toMatchInlineSnapshot()`(첫 실행 값 고정). 같은 입력 두 번 → `toEqual`.
  - `no_tunnel_at_vmax`: 공을 벽 20u 앞, 0~355° 5° 간격 방향(각도는 시험에서 `Math.cos` 써도 됨)으로 원판을 VMAX로 맞혀 보냄 → 모든 프레임에서 공은 경기장 안 또는 골문 상자 안(`x ≥ -FIELD.goalD`, `x ≤ w + goalD`, 골문 밖에서는 `0 ≤ x ≤ w`, `0 ≤ y ≤ h`).
  - `always_terminates`: 시드 슛 300개 → `steps ≤ MAX_STEPS`, 득점 아닌 경우 마지막 프레임의 모든 속력이 `REST` 미만(프레임 간 이동 < `REST·DT`).
  - `bodies_stay_in_bounds`: 같은 300개 동안 모든 프레임의 모든 원판·공이 위 범위 안.
  - `overlap_start_is_stable`: 원판 두 개를 중심 거리 40(겹침)으로 두고 다른 원판을 약하게 쏨 → 연속 프레임 이동 ≤ `VMAX·DT + 1e-9`, 끝남.
  - `goal_left_and_right`: 공을 왼쪽 골문 앞(30, 320), 원판 (90, 320)을 왼쪽으로 쏨(`dx: 100, dy: 0`) → `conceded: 0`. 오른쪽 거울 → `1`.
  - `own_goal_counts`: 좌석 0 원판으로 자기(왼쪽) 골문에 넣어도 `conceded: 0`.
  - `post_bounces`: 공을 골대(0, 230) 정면으로 → 골 아님, 공이 되튕김.
  - `ball_speed_capped`: 원판 VMAX로 정지한 공 정면 충돌 → 모든 프레임 공 이동 ≤ `VMAX·DT + 1e-9`.
  - `safe_math_only`: `readFileSync`로 `physics.ts` 원문을 읽어 `/Math\.(sin|cos|tan|atan2?|pow|exp|log|hypot)\b|\*\*/`가 없음.
- [ ] **Step 2: 실행해 실패 확인** — `npx vitest run src/games/two-player-football/physics.test.ts` → 모듈 없음으로 FAIL.
- [ ] **Step 3: `physics.ts` 구현** — 걸음 순서 고정: (1) 모든 물체 이동 (2) 원–원 쌍 `i<j` 순(원판 0~9, 공 10)으로 겹침 해소 + 반발 0.85 충격량(질량비) (3) 벽: 직선 변·모서리 원호(안쪽 원 반지름 `cornerR`)·골문 입구는 열고 골문 상자 뒤·옆 벽, 골대는 고정 원 (4) 공 중심이 `x < 0`(또는 `> w`)이고 골문 입구 y 범위면 득점 종료 (5) 마찰: 속력 `s`에서 `max(0, s − FRICTION·DT)·(1 − DAMP·DT)`, `FRICTION` 300·`DAMP` 0.6에서 시작해 손맛으로 조정 (6) 속력 `VMAX`로 자름 (7) 모두 `REST` 미만이면 끝. `MAX_STEPS`에 닿으면 그 자리에서 끝.
- [ ] **Step 4: 실행해 통과 확인** — 같은 명령 → PASS.
- [ ] **Step 5: 커밋** — `git commit -m "feat: Two player football 물리"`.

### Task 2: 진형

**Files:**
- Create: `src/games/two-player-football/formations.ts`
- Test: `src/games/two-player-football/formations.test.ts`

**Interfaces:**
- Consumes: Task 1 `Vec`, `FIELD`, `DISC_R`.
- Produces: `type FormationId = '2-1-1' | '1-2-1' | '2-2' | '1-1-2'`, `FORMATIONS: { id: FormationId; label: string; spots: Vec[] }[]`(라벨 `균형`·`다이아`·`수비`·`공격`, `spots` 5개 좌석 0 기준, 0이 골키퍼), `DEFAULT_FORMATION: FormationId = '2-1-1'`, `isFormationId(x: unknown): x is FormationId`, `placeFormation(id: FormationId, seat: 0 | 1): Vec[]`(좌석 1은 `x → w − x`).

- [ ] **Step 1: 실패하는 시험** — `four_formations_in_order`(id 순서·라벨), `five_spots_each`, `no_overlap`(모든 쌍 거리 ≥ `2·DISC_R + 4`), `inside_own_half`(x ≤ `w/2 − DISC_R`, x ≥ `DISC_R`, y ∈ [`DISC_R`, `h − DISC_R`]), `outside_center_circle`(가운데 점과 거리 ≥ `centerR + DISC_R`), `seat1_mirrors`, `isFormationId_rejects_unknown`.
- [ ] **Step 2: 실행해 실패 확인** — `npx vitest run src/games/two-player-football/formations.test.ts`.
- [ ] **Step 3: 구현** — 좌표는 손으로 정한다(골키퍼는 골문 앞 x≈60).
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 커밋** — `feat: Two player football 진형`.

### Task 3: 규칙(`DuelLogic`)·manifest·등록·마이그레이션

**Files:**
- Create: `src/games/two-player-football/logic.ts`, `logic.test.ts`, `manifest.ts`, `supabase/migrations/<타임스탬프>_two_player_football.sql`
- Modify: `src/games/index.ts`(`duels`에 한 줄)

**Interfaces:**
- Consumes: Task 1 `simulate`, `World`, `Vec`, `PULL_MAX`; Task 2 전부.
- Produces:
  - `type Seat = 0 | 1`
  - `type State = { v: 1; goals: number; phase: 'pick' | 'play'; formation: [FormationId | null, FormationId | null]; kickoff: Seat; world: World | null; score: [number, number]; shots: number; turn: Seat; moves: number; last: Last | null }`
  - `type Action = { formation: FormationId } | { piece: number; dx: number; dy: number } | { pass: true }`
  - `type Last = { seat: Seat; kind: 'formation' } | { seat: Seat; kind: 'pass' } | { seat: Seat; kind: 'shot'; piece: number; dx: number; dy: number; from: World; conceded: Seat | null }`
  - `type View = Omit<State, 'formation'> & { formation: [FormationId | 'hidden' | null, FormationId | 'hidden' | null] }`
  - `SHOT_CAP = 120`, `GOAL_CHOICES = [1, 2, 3, 5]`
  - `logic: DuelLogic<State, Action, View>`(version 1), `manifest`
- 규칙(설계 §4): `init`은 `goals`를 옵션에서 읽고(목록 밖이면 3), `kickoff = rng() < 0.5 ? 0 : 1`, `phase: 'pick'`, `turn: 0`. 고르기는 좌석 0 → 1, 둘 다 고르면 `world` 배치·`phase: 'play'`·`turn = kickoff`. 슛은 정수 `dx`·`dy`, `1 ≤ dx²+dy² ≤ PULL_MAX²`, `piece` 0~4 정수, 세계 index `seat·5 + piece`. 슛·쉬기 뒤 `shots += 1`. 득점이면 `score[1 − conceded] += 1`, 두 진형으로 다시 배치(공 가운데), `turn = conceded`, 아니면 `turn = 1 − seat`. 모든 행동 `moves += 1`. 끝난 뒤 행동은 error. error는 영문 코드: `not_your_turn`, `game_over`, `picking`(고르기 단계에 슛·쉬기), `playing`(놀이 단계에 진형), `bad_formation`, `bad_shot`.
  - `timeoutAction`: 고르기면 `{ formation: DEFAULT_FORMATION }`, 아니면 `{ pass: true }`. `turnNo` = `moves`. `toMove` = `turn`.
  - `result`: 한쪽 `score ≥ goals` → 그쪽 승, `shots ≥ SHOT_CAP` → 점수 비교(같으면 `winner: null`), `scores: score`.
  - `view(state, viewer, ended)`: `phase === 'pick' && !ended`면 viewer가 아닌 좌석의 고른 값을 `'hidden'`으로(관전자 `null` viewer는 둘 다), 나머지는 그대로.
- manifest: Global Constraints 값, `description: '원판을 튕겨 먼저 정한 골 수를 넣으면 이긴다'`, `options: [{ key: 'goals', label: '목표 골', choices: [1,2,3,5] → { value: '1', label: '1골' } …, default: '3' }]`, `modes` 모두 false, `puzzleSource: 'generate'`, `dailyTimeLimitSec: null`.
- 마이그레이션: `npx supabase@2 migration new two_player_football`, 내용은 머리 주석(설계 경로) + `insert into game_modes (game_id, daily, contest, free) values ('two-player-football', false, false, false);` + `insert into hidden_games (game_id) values ('two-player-football');`.

- [ ] **Step 1: 실패하는 시험(`logic.test.ts`)** — `rng`는 `() => 0.1`(킥오프 0)·`() => 0.9`(킥오프 1):
  - `init_reads_goals_option`(`'5'` → 5, `'7'`·없음 → 3), `init_starts_in_pick_with_seat0`.
  - `pick_order_and_placement`: 0이 `1-2-1`, 1이 `2-2` → `phase: 'play'`, `world.discs`가 `placeFormation` 둘을 이은 것, 공 (500, 320), `turn === kickoff`, `moves === 2`, `shots === 0`.
  - `pick_errors`: 고르기 중 슛 → `picking`, 놀이 중 진형 → `playing`, 모르는 진형 → `bad_formation`, 남의 차례 → `not_your_turn`.
  - `view_hides_opponent_pick`: 0만 고름 → `view(s, 1)`의 `formation[0] === 'hidden'`, `view(s, 0)`은 보임, `view(s, null)`은 둘 다 `'hidden'`(고른 것만), `view(s, 1, true)`는 보임. 놀이 단계면 다 보임.
  - `shot_validation`: `dx: 0, dy: 0`, 길이 161, 소수 `dx: 1.5`, `piece: 5`, `piece: -1` → `bad_shot`. 길이 160 정확히는 허용.
  - `shot_uses_simulate`: 슛 뒤 `world`가 `simulate(from, { index: seat*5+piece, dx, dy }).end`와 같고 `last`에 `from`·`conceded` 기록, `turn` 바뀜, `shots` 1.
  - `goal_resets_and_conceder_kicks_off`: 득점이 나는 세계를 상태에 직접 넣고(공 왼쪽 골문 앞) 좌석 1이 득점 → `score: [0, 1]`, `world`가 다시 배치, `turn: 0`.
  - `own_goal_shooter_shoots_again`: 좌석 0이 자기 골문에 넣음 → `score: [0, 1]`, `turn: 0`.
  - `first_to_n_wins`: `goals: 1`에서 득점 → `result` `{ over: true, winner: 1, scores: [0, 1] }`, 이후 행동 → `game_over`.
  - `shot_cap_compares_score`: `shots: 119`, 점수 `[1, 1]`인 상태에서 쉬기 → `{ over: true, winner: null }`. 점수 `[2, 1]`이면 `winner: 0`.
  - `timeout_actions`: 고르기 → `{ formation: '2-1-1' }`, 놀이 → `{ pass: true }`, 둘 다 `apply`가 받고 `turnNo` 증가, 쉬기는 `shots` +1.
  - `apply_does_not_mutate`: 입력 상태 깊은 복사와 비교해 그대로.
- [ ] **Step 2: 실행해 실패 확인** — `npx vitest run src/games/two-player-football/logic.test.ts`.
- [ ] **Step 3: `logic.ts`·`manifest.ts` 구현, `index.ts` `duels`에 `{ manifest: tpfManifest, logic: tpfLogic }`, 마이그레이션 파일 생성.**
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/two-player-football src/games/registry.test.ts` → PASS(등록부·숨김 시드 일치 포함).
- [ ] **Step 5: 커밋** — `feat: Two player football 규칙·등록(숨김)`.

### Task 4: 화면 좌표·조작·재생 도우미

**Files:**
- Create: `src/games/two-player-football/board.ts`, `board.test.ts`

**Interfaces:**
- Consumes: Task 1 `simulate`, `World`, `Frame`, `Vec`, `FIELD`, `DISC_R`, `PULL_MAX`; Task 3 `Last`.
- Produces:
  - `type Orient = { rotate: boolean; flip: boolean }`
  - `orientFor(widthPx: number, heightPx: number, mySeat: 0 | 1 | null, local: boolean): Orient` — 세로 화면(`h > w`)이면 `rotate`. `flip`은 `!local && mySeat === 1`(내 골문이 아래, 가로면 왼쪽).
  - `fieldToScreen(p: Vec, o: Orient, scale: number): Vec`, `screenToField(p: Vec, o: Orient, scale: number): Vec`(서로 역함수, 여백은 골문 깊이만큼 포함).
  - `pickDisc(p: Vec, discs: Vec[], seat: 0 | 1): number | null` — 좌석의 원판 중 거리 ≤ `1.6·DISC_R`인 가장 가까운 것의 piece(0~4).
  - `pullToShot(disc: Vec, pointer: Vec): { dx: number; dy: number } | null` — `pointer − disc`를 길이 `PULL_MAX`로 자르고 정수로 반올림(반올림 뒤에도 `PULL_MAX` 이하가 되게 내림 보정), 길이 < 10이면 null.
  - `replayFrames(last: Extract<Last, { kind: 'shot' }>): Frame[]` — `simulate`의 `onFrame`을 모은 배열(마지막은 결과 자리).

- [ ] **Step 1: 실패하는 시험** — `rotate_on_portrait`, `local_never_flips`(`orientFor(400, 800, 1, true).flip === false`), `seat1_flips_online`, `screen_field_roundtrip`(네 방향 모두, 오차 < 1e-9), `pick_disc_own_only_and_radius`(상대 원판 위 → null, 1.6r 경계 안/밖), `pull_clamps_rounds_and_cancels`(길이 300 → 길이 ≤ 160인 정수 벡터, 방향 유지, 길이 9 → null), `replay_ends_at_simulate_end`(마지막 프레임을 `round2`한 값 = `simulate(...).end`).
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/two-player-football/board.test.ts`.
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 커밋** — `feat: Two player football 화면 좌표·조작 도우미`.

### Task 5: 게임 화면·플랫폼 `local` 값·문서

**Files:**
- Create: `src/games/two-player-football/Game.tsx`, `Game.test.tsx`, `draw.ts`, `tpf.css`
- Modify: `src/games/ui.ts`(`DuelGameProps`에 `local?: boolean` 주석과 함께, `duelComponents`에 한 줄), `src/platform/duel/DuelLocalPage.tsx`(`<Board … local />`), `CLAUDE.md`(폴더 규칙에 게임 한 줄, 색 예외에 "Two player football 캔버스 내부 색"), 설계 문서 상태 줄

**Interfaces:**
- Consumes: `DuelGameProps`; Task 3 `View`, `Action`, `Last`; Task 2 `FORMATIONS`, `placeFormation`; Task 4 전부.
- Produces: `TwoPlayerFootballGame`(default 또는 named, `ui.ts`에 등록), `drawScene(ctx: CanvasRenderingContext2D, frame: Frame, o: Orient, scale: number, opts: { aim?: { from: Vec; to: Vec } | null; selectable: number[] | null; ballRing: boolean }): void`.
- 화면(설계 §7): `phase: 'pick'`이면 진형 카드 4장(작은 경기장에 `placeFormation` 점 5개, 라벨)과 「이 진형으로」 버튼 → `onAction({ formation })`. 내가 이미 골랐으면 "상대가 진형을 고르는 중". 놀이 단계면 머리줄 `"{이름0} {점수0} : {점수1} {이름1} · {goals}골 먼저"`, 캔버스(ResizeObserver로 크기·`orientFor`), 득점 직후 1.5초 "골!" 알림. 차례 안내는 플랫폼 `footer`가 한다.
- 애니메이션: `view.last`가 새 슛(`moves`로 판별)이면 `replayFrames`를 120걸음/초로 재생(requestAnimationFrame, 경과 시간으로 걸음 계산), 끝나면 `view.world`를 그린다. 내 슛은 놓는 순간 로컬 재생을 시작하고 `onAction`; 서버 `last`가 같은 슛(`from`·`piece`·`dx`·`dy` 같음)이면 재생을 다시 시작하지 않는다.
- 입력: 내 차례(`mySeat === toMove`)·`!busy`·`!finished`·재생 중 아님일 때만. `pointerdown`에서 `pickDisc`, `pointermove`로 조준선, `pointerup`에서 `pullToShot` → null이 아니면 `onAction({ piece, dx, dy })`. `pointercancel`·`pointerleave`(캡처 없이)면 취소. `setPointerCapture` 사용. `getContext('2d')`가 null(jsdom)이면 그리기만 건너뛴다.
- 그림: 좌석 색 두 가지 원판 + 흰 등번호(골키퍼 1, 나머지 진형 순 번호), 흑백 공, 쏠 수 있는 원판 테두리 강조, 조준 중 반투명 최대 힘 원(반지름 `PULL_MAX`)과 방향 선.

- [ ] **Step 1: 실패하는 시험(`Game.test.tsx`)** — 캔버스 `getBoundingClientRect`를 0,0,1000,700으로 모킹하고 view는 Task 3 `logic`으로 만든다:
  - `pick_phase_sends_formation`: 카드 「수비」 클릭 → 「이 진형으로」 → `onAction({ formation: '2-2' })`.
  - `waiting_for_opponent_pick`: 내 것만 고른 view → "상대가 진형을 고르는 중" 보임, 버튼 없음.
  - `header_shows_score_and_target`: 점수 `[1, 2]`, `goals: 3` → "1 : 2"와 "3골 먼저".
  - `drag_sends_shot`: 내 골키퍼 화면 위치에서 pointerdown → 100px 옆으로 move → up → `onAction`이 `{ piece: 0, dx, dy }`(정수, 길이 ≤ 160) 한 번.
  - `no_shot_while_busy_or_animating`: `busy: true`면 같은 끌기에 `onAction` 없음. 새 `last` 슛이 들어온 직후(재생 중)도 없음.
  - `pointercancel_cancels`: down → move → `pointercancel` → up → `onAction` 없음.
  - `not_my_turn_no_shot`: `toMove !== mySeat`면 없음.
  - `ui_registered`: `getDuelComponent('two-player-football')`가 정의됨.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/two-player-football/Game.test.tsx`.
- [ ] **Step 3: 구현** — `Game.tsx`·`draw.ts`·`tpf.css`(배치·카드는 theme 토큰), `ui.ts`·`DuelLocalPage.tsx`·`CLAUDE.md` 수정. `DuelLocalPage.test.tsx`가 그대로 통과하는지 함께 본다.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/two-player-football src/platform/duel src/games/ui.test.ts`.
- [ ] **Step 5: 손맛 확인** — `npm run dev`로 같은 화면 대전(`/duel/local/two-player-football` 경로는 대전 홈에서 확인)을 폰 크기(390×844)·PC 크기로 열어, 한 번 쏜 원판이 경기장 반쯤 가는지 보고 `FRICTION`·`DAMP`·`K`를 맞춘다. 수치를 바꾸면 Task 1 스냅숏을 갱신한다(아직 배포 전이라 `logic.version`은 1 그대로). 폰·PC 스크린샷을 `/mnt/project-files/two-player-football/`에 둔다.
- [ ] **Step 6: 커밋** — `feat: Two player football 화면`.

### Task 6: 전체 확인·PR

- [ ] **Step 1:** `npm test && npm run typecheck && npm run build` → 모두 통과.
- [ ] **Step 2:** `npm run fn:test` → 통과(`duel` 함수가 새 로직을 번들해 import하는지).
- [ ] **Step 3:** 푸시, PR(템플릿·attribution 머리 두 줄, 배포 절차 적기: 사용자 맥에서 `git checkout main && git pull`, `git log --oneline -1`이 머지 커밋인지 확인 → `npx supabase@2 db push` → `npx supabase@2 functions deploy duel --no-verify-jwt` → Vercel). 숨김 상태로 관리자 확인 뒤 공개는 별도 마이그레이션.
