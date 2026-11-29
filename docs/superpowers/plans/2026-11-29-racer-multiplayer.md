# 레이싱 멀티플레이어 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 레이싱을 대전에서 빼서 최대 6명 방(재대결·판돈 60/30/10)과 타임어택(명전 최단 기록)으로 옮기고, 맵을 4차선·2배 길이·카운트다운 5초로 바꾼다.

**Architecture:** 플랫폼에 게임 무관 "멀티 방"(테이블 3개 + Edge Function `multi` + 정산 트리거)을 새로 두고, 레이싱은 등록부 `multis`의 첫 게임이 된다. N명 연결은 `peer.ts`를 쌍마다 하나씩 여는 메시(`mesh.ts`)로 일반화한다. 타임어택 기록은 테이블 `time_attack` + RPC.

**Tech Stack:** Vite/React/TS, Supabase(Postgres·RLS·Realtime·Deno Edge Function), Rapier3D, three.js, vitest, deno test.

**Spec:** `docs/superpowers/specs/2026-11-29-racer-multiplayer-design.md`

## Global Constraints

- 골드는 `_gold_move`로만. reason `multi_stake`·`multi_payout`·`multi_refund`, ref = 판 id. 잠금 순서: 판 행 → 지갑(user_id 오름차순).
- 판돈 0~41,000(`STAKE_MAX`), 숨김 게임·지갑 꺼짐이면 0만.
- 분배: 출발 n명, 완주자 0 → 전원 환불; n ≤ 2 → 1등 독식; n ≥ 3 → 60/30/10, 빈 몫은 1등, 동률은 같은 등수로 몫 균등, 나머지 1원은 1등. 무효 → 전원 환불.
- 방 최대 6명. 판 시작은 준비한 사람 2명 이상 + 방장 준비.
- 카운트다운 5초. 도로 폭 2배(4차선), 코스 길이 2배, touge 헤어핀 반지름 26m.
- 타임어택 명전 기록은 bx300만, flat 제외, 코스별 `course_rev`(이번 변경 1).
- 플랫폼 코드에 게임 id 분기 금지. 화면 문구 한국어, 화폐 단위 `JWD`, 색은 토큰만.
- 마이그레이션은 `npx supabase@2 migration new`. Edge Function import는 상대 경로·`npm:`·`node:`만.
- 푸시 전 `npm test && npm run typecheck && npm run build`, DB `npm run db:test`, 함수 `npm run fn:test`.

## Review Focus

1. 판 도중 방장이 나감 → 판은 계속, 방장은 다음 사람, 판 끝나면 로비. (Task 4 시험)
2. `start` 때 한 사람 잔액 부족 → 아무 돈도 빠지지 않고 그 사람 준비만 풀린다(트랜잭션 롤백 후 준비 해제 커밋). (Task 4)
3. 같은 판에 `report`가 동시에 두 번(재시도) → 한 번만 반영, 정산 한 번. (Task 2·4)
4. 마감이 지났는데 아무도 `view`를 안 부름 → 다음 `view`/`join`이 마감 정리. (Task 4)
5. 메시에서 한 쌍만 직접 연결 실패 → 그 쌍만 대체 경로, 나머지 직접. (Task 5)

---

### Task 1: 맵 4차선·2배·카운트다운 5초

**Files:**
- Modify: `src/games/duel-racer/course/{neon1,street,coast,canyon,touge}.ts`, `course/index.ts`, `race.ts`, `constants.ts`
- Test: `src/games/duel-racer/course/courses.test.ts`(있으면 보강, 없으면 생성), `race.test.ts`, 기존 `drive.test.ts`

**Interfaces:**
- Produces: `COURSE_REV: Record<string, number>`(`course/index.ts`, flat 제외 모두 1), `COUNTDOWN_TICKS = 5 * TICK_HZ`(`constants.ts`로 옮김)

- [ ] 실패 시험: 코스마다 `arcLength` 끝값 ≥ 옛 길이 × 1.9(neon-1 6460, coast 5700, canyon 5700, neon-street 5130, touge 3800), 모든 `width` ≥ 20; touge는 중심선에서 진행 거리 60m 이상 떨어진 두 점의 수평 거리가 `max(width)+2*8` 이상; `COUNTDOWN_TICKS === 300`.
- [ ] 실행해 실패 확인: `npx vitest run src/games/duel-racer`.
- [ ] 구현: 폭 상수·ctrl의 w ×2, `targetLength` ×2(ctrl 좌표 ×2 배율), touge 헤어핀 r 26 + 구간 이어 붙이기, 점프대·지름길 위치 재확인. `drive.test.ts` 시간 범위 120~200초.
- [ ] 통과 확인 + `npm test`. 커밋 `feat: 레이싱 4차선·2배 코스·카운트다운 5초`.

### Task 2: DB — 멀티 방·정산·타임어택·명전

**Files:**
- Create: `supabase/migrations/<ts>_multi_rooms.sql`, `supabase/tests/multi_rooms.test.sql`(기존 DB 시험 형식)

**Interfaces:**
- Produces: 테이블 `multi_rooms`·`multi_members`·`multi_rounds`·`time_attack`(설계 §2.1·§2.4 열 그대로), 함수 `_multi_payouts(p_stake int, p_ticks int[]) returns int[]`(좌석별 지급액, 미완주 null), 트리거 `_multi_settle_stakes`, RPC `submit_time(text,text,int,int) returns jsonb {best, improved}`, `time_attack_board(text) returns jsonb`, `hall_of_fame` 재정의(`times` 묶음 추가: `{game_id, course, handle, ticks, avatar}` 코스별 상위 3, 레이싱 `duel` 묶음 제외는 화면이 한다).
- 코스별 하한 표: SQL 함수 `_time_attack_floor(p_game, p_course) returns int`(Task 1 뒤 자동 주행 기록 × 0.8, ticks).

- [ ] 실패 DB 시험: payouts(n=1·2·3·6, 완주 0·1·2명, 동률), 정산 트리거(finished/void, 두 번 update 해도 장부 한 번), submit_time(더 느리면 갱신 안 함, 하한 미만 거부, bx300 외는 화면이 안 보냄), RLS(비멤버 못 읽음).
- [ ] `npm run db:test` 실패 확인 → 마이그레이션 작성 → 통과. 커밋 `feat: 멀티 방·타임어택 DB`.

### Task 3: 등록부 `multis`·레이싱 판정 v9

**Files:**
- Modify: `src/games/types.ts`(`MultiLogic`, manifest `category: 'multi'`, `multi` 옵션), `src/games/index.ts`(`multis`, `getMulti`, 레이싱을 `duels`→`multis`), `src/games/ui.ts`(`getMultiComponent`, `RealtimeGameProps` match 모드 `mySeat: number`, `names: string[]`, `rated` 제거), `src/games/duel-racer/{logic.ts,manifest.ts,logic.test.ts}`, `registry.test.ts`

**Interfaces:**
- Produces: `MultiLogic<S>` = `{ version; init(rng, options): S; report(s, seat, payload): S | { error }; reportTimeout(s, seat): S; result(s, n): { over: boolean; void?: boolean; ticks?: (number|null)[] } }`. 레이싱 보고 `{ my: number|null, seen: Record<number, number|null>, met: boolean, abort?: boolean }`.

- 레이싱 manifest `options`에 `car`(choices: `free` + 차 id 7개, default `free`). `init`이 `{ course, car }`를 상태에 둔다. 보고에 `cars: Record<number, CarId>`(hello로 본 차) — 고정 차인데 다른 차가 보이면 void.
- [ ] 실패 시험(logic.test): 고정 차 설정에서 보고에 다른 차 → void; 3명 모두 일치 → ticks 그대로; 한 사람 기록을 둘이 다르게 말함 → void; 모두 met=false → void; 시간 초과 좌석 → null.
- [ ] 구현, `logic.version = 9`. 대전 쪽 진행 중 대국 정리를 위해 `duels`에서 레이싱 로직은 남기고 목록·생성에서만 뺀다(설계 §5).
- [ ] `npm test`·typecheck 통과, 커밋.

### Task 4: Edge Function `multi`

**Files:**
- Create: `supabase/functions/multi/{index.ts,handler.ts,handler.test.ts}`; Modify: `scripts/fn-test.sh`

**Interfaces:**
- Consumes: Task 2 테이블, Task 3 `getMulti`. `_shared/db.ts`.
- Produces: 액션 `create|join|leave|settings|ready|start|report|view`(설계 §2.2), 응답 `{ room, members, round, now }`, 오류 코드 `room_full|not_host|stake_mismatch|not_enough_gold|not_ready|bad_state|version_changed`. 신호 채널 `multi:<room id>` 이벤트 `changed`.

- [ ] 실패 함수 시험: Review Focus 1~4 + 정상 흐름(만들기→3명 준비→시작→보고→정산→로비, 준비 풀림) + settings가 준비를 푼다.
- [ ] `npm run fn:test` 실패 확인 → 구현 → 통과. 커밋.

### Task 5: N명 메시 연결

**Files:**
- Create: `src/platform/multi/realtime/mesh.ts`, `mesh.test.ts`; Modify: `src/platform/duel/realtime/peer.ts`(신호에 `from`·`to` 좌석, 채널 이름 주입)

**Interfaces:**
- Produces: `openMesh({ channel, mySeat, seats, makePc }): MeshLink` = `{ send(data, urgent?), onMessage(cb: (data, fromSeat) => void), status(seat), close() }`, `meshChannelName(roundId) = 'multi-rt:' + roundId`. 대체 경로는 보내는 사람당 한 번 브로드캐스트(받는 사람 모두), RELAY_HZ는 Supabase 문서 확인 뒤 정한다(인원 n이면 `min(10, floor(80 / (n*(n-1))))`, 근거 Ruling).

- [ ] 실패 시험: 3좌석 가짜 채널·가짜 RTC로 모든 쌍 메시지 전달, 한 쌍 RTC 실패 → 그 쌍만 relay, 기존 1대1 peer 시험 그대로 통과.
- [ ] 구현·통과·커밋.

### Task 6: 레이싱 N명 세션

**Files:**
- Modify: `src/games/duel-racer/match.ts`, `match.test.ts`, `net/codec.ts`(필요 시)

**Interfaces:**
- Consumes: `MeshLink`형 `LinkLike` = `{ send; onMessage(cb: (data, from: number) => void) }`.
- Produces: `MatchOpts.mySeat: number`, `seats: number`; `MatchSession.opps: Map<number, Opp>`; `MatchView.opps: { seat, view: OppView, progress, finished }[]`, `rank: number`, `field: number`; 보고 `seen`.

- [ ] 실패 시험: 3세션을 가짜 링크로 이어 달려 각 보고의 `seen`이 서로 일치, 순위 계산, 한 상대 끊김 → 그 상대만 stale.
- [ ] 구현·통과·커밋.

### Task 7: 레이싱 화면 N명

**Files:** Modify `RacerGame.tsx`, `render/minimap.ts`, `render/scene.ts`(유령 차 여러 대), `racer.css`, `RacerGame.test.tsx`

- [ ] 시험: view의 `car`가 고정이면 차 선택 패널이 잠기고 그 차로 출발, `free`면 고를 수 있다.
- [ ] 시험: match 모드 props 3명 → 순위 "1/3위", 미니맵 점 3개, 이름표. 연습 모드는 타임어택(Task 9).
- [ ] 구현·통과·커밋.

### Task 8: 멀티플레이어 탭·방 화면

**Files:**
- Create: `src/platform/multi/{api.ts,MultiHomePage.tsx,MultiRoomPage.tsx,MultiJoinPage.tsx,TimeAttackPage.tsx}` + 시험
- Modify: `src/app/routes.tsx`(`/multi`, `/multi/join/:code`, `/multi/:roomId`, `/multi/time-attack/:game`, `/duel/practice/:game` → `/multi/time-attack/:game` 이동), `src/platform/layout/Layout.tsx`(탭 "멀티"), `src/platform/duel/DuelHomePage.tsx`(실시간 연습 묶음 제거), 홈 바로가기

- 방 설정 화면은 manifest `options`를 `OptionSelects`로 그린다(맵·차).
- [ ] 실패 시험: 방 목록·만들기, 방에서 준비/시작 버튼 상태(방장·준비 수), settings 뒤 준비 풀림 표시, 결과표·재대결, stake_mismatch 문구.
- [ ] 구현·통과·커밋.

### Task 9: 타임어택·명전 코스 게시판

**Files:** Modify `RacerGame.tsx`(practice → time-attack: 완주 시 bx300이고 flat 아니면 `submit_time`), `src/platform/multi/TimeAttackPage.tsx`(코스별 내 기록·1위), `src/platform/world/hallOfFame.ts`(+test, `times` 게시판, 레이싱 레이팅 게시판 제거)

- [ ] 실패 시험: bx300 완주만 제출, 신기록 표시, 명전 코스별 3명 짧은 순.
- [ ] 구현·통과·커밋.

### Task 10: 검증·배포 묶음

- [ ] `npm test && npm run typecheck && npm run build && npm run db:test && npm run fn:test`.
- [ ] 로컬에서 브라우저 3개로 방 흐름 수동 확인(가능한 범위).
- [ ] 배포 안내: `npx supabase@2 db push --linked`, `functions deploy multi --no-verify-jwt`, `functions deploy duel --no-verify-jwt`, Vercel.
