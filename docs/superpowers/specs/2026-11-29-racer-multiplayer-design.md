# 레이싱 멀티플레이어(최대 6명 방) 설계

2026-11-29. 사용자 요청: "6명으로 하고, 대전 말고 멀티플레이어 탭으로 레이싱을 옮기자. 도로 폭 2차선 → 4차선, 맵 길이 더 길게,
한 판마다 방을 새로 파는 게 아니라 매치가 끝나면 맵·판돈을 바꿔 바로 재대결. 레이스 시작 3초 → 5초."

사용자가 정한 것: 판돈 분배는 대회 참가비 정산과 같은 규칙(1·2명 1등 독식, 3명 이상 60/30/10, 나머지는 1등).
재대결은 각자 "준비"를 눌러야 다음 판에 들어간다(그때 판돈을 맡긴다). 맵 길이 2배(한 판 약 3분).

## 1. 목표 · 안 하는 것

목표
- 사이트에 **멀티플레이어** 탭(`/multi`)을 새로 두고 레이싱은 여기서만 한다. 대전(1대1) 목록에서는 뺀다.
- **방**: 방장이 만들고 초대 링크·공개 목록으로 최대 6명이 들어온다. 판이 끝나면 같은 방에서 맵·판돈을 바꿔 재대결.
- 판돈(0~41,000 JWD)을 걸 수 있다. 판이 끝나면 순위대로 나눈다.
- 레이싱 자체: 도로 4차선(폭 2배), 맵 길이 2배, 출발 카운트다운 5초.

안 하는 것(이번에는)
- 레이팅(Elo)·전적: 여러 명 판에는 1대1 Elo가 맞지 않는다. 명예의 전당은 레이팅 대신 타임어택 최단 기록으로 바꾼다(§2.4).
- 1대1 레이싱 대국: 방에서 2명이 하면 된다.
- 관전, 중간 참가(달리는 중인 판에 들어오기), 봇.

## 2. 플랫폼: 게임과 무관한 "멀티 방"

플랫폼 코드에 게임 id 분기를 두지 않는다(CLAUDE.md). 레이싱은 등록부의 첫 멀티 게임일 뿐이다.

- manifest: `category: 'multi'`, `multi: { maxPlayers: 6, startDelaySec, raceSeconds }`, `modes` 모두 false.
- 로직: `MultiLogic`(`src/games/types.ts`) — `version`, `init(rng, options)`(맵 고르기), `report(state, seat, payload)`,
  `reportTimeout(state, seat)`, `result(state, seats)` → `{ over, void?, ranks?: (number | null)[], scores?: number[] }`(등수, 미완주 null).
- 등록부: `src/games/index.ts`의 `multis`·`getMulti`, 화면 `src/games/ui.ts`의 `getMultiComponent`(실시간 화면 props는 지금
  `RealtimeGameProps`를 N명으로: `mySeat: number`, `names: string[]`).
- 레이싱은 `duels`에서 빼고 `multis`로 옮긴다. `game_modes` 행은 그대로 둔다(세 모드 모두 false).

### 2.1 DB(새 마이그레이션)

- `multi_rooms`: `id`, `game_id`, `code`(초대 10자), `host`, `visibility`('public'|'invite'), `options jsonb`(맵), `stake int`(0~41,000),
  `status`('lobby'|'racing'|'closed'), `round_no`, `created_at`, `updated_at`.
- `multi_members`: `room_id`, `user_id`, `seat_order`(들어온 순서), `ready bool`, `joined_at`. 기본키 (room_id, user_id). 방당 최대 6명.
- `multi_rounds`: `id`, `room_id`, `round_no`, `game_id`, `logic_version`, `options`, `stake`, `players uuid[]`(출발한 사람, 좌석 = 배열 순서),
  `start_at`, `deadline`, `status`('active'|'finished'|'void'), `state jsonb`(로직 상태: 보고들), `ranks int[]`, `created_at`, `finished_at`.
- RLS: 방·멤버·판은 그 방 멤버(공개 방은 로비 목록용 일부 열은 승인 사용자 모두)만 읽는다. 쓰기는 Edge Function `multi`(서버 역할)만.
- 판돈 지급·환불은 `multi_rounds.status`가 `finished`/`void`로 바뀔 때 트리거 한 곳(`_multi_settle_stakes`)에서, 장부(`multi_stake`
  줄 = 실제로 빠진 돈) 기준으로 한다(대전 `_duel_settle_stakes`와 같은 방식). 골드는 `_gold_move`로만(reason `multi_stake`·`multi_payout`·
  `multi_refund`, ref = 판 id). 판돈은 사람 사이 돈이라 사이트 하루 상한과 무관하다. 잠금 순서: 판 행 → 지갑(user_id 오름차순).
- 분배 `_multi_payouts`: 출발 인원 n, 상금 = 맡긴 돈 합. 완주자 0명이면 모두 환불. n ≤ 2면 1등 독식. n ≥ 3이면 1·2·3등 60/30/10,
  받을 사람이 모자라면(완주자가 3명 미만) 그 몫은 1등. 같은 기록(동률)은 같은 등수로 몫을 나눈다. 1원 단위 나머지는 1등.
  무효 판은 모두 환불.

### 2.2 Edge Function `multi` (요청 `{ action, ... }`, 한 트랜잭션에서 방 행을 `for update`로 잠근다)

- `create { game_id, options, stake, visibility }` → 방 + 방장 멤버.
- `join { code | room_id }` → 멤버(로비일 때만, 6명 넘으면 409 `room_full`). 경기 중이면 로비로 돌아올 때까지 기다린다(들어오되 이번 판엔 없음).
- `leave` → 멤버 삭제. 방장이 나가면 가장 먼저 들어온 사람이 방장. 아무도 없으면 `closed`. 경기 중에 나가면 그 판은 미완주.
- `settings { options, stake }` (방장, 로비에서만) → 바뀌면 **모두의 준비를 푼다**(바뀐 판돈을 보고 다시 준비하게).
- `ready { ready, stake }` → 화면이 본 판돈을 보내고 다르면 409 `stake_mismatch`(대전 참가와 같은 방식).
- `start` (방장, 준비한 사람 2명 이상, 방장도 준비) → 판 생성: 준비한 사람만 좌석에 앉히고 판돈을 맡긴다(잔액이 모자란 사람은
  준비를 풀고 409 `not_enough_gold`로 알려 방장이 다시 시작). `start_at = now + startDelaySec`, `deadline = start_at + raceSeconds + 유예`.
  방 `status = racing`.
- `report { round_id, payload }` → 로직 `report`. 모두 보고하면 판 끝(결과·분배), 방은 `lobby`로, 준비는 모두 풀린다.
- `view { room_id }` / `tick` → 마감이 지난 판은 보고 안 한 좌석을 `reportTimeout`(미완주)으로 채워 끝낸다(대전 실시간 마감과 같다).
- 커밋 뒤 Realtime 신호(`multi:<room id>`)로 "바뀜"만 보낸다. 화면은 신호를 받으면 `view`를 다시 부른다.

### 2.3 화면

- 탭: 사이트 탭 줄에 "멀티"(대전 옆). `/multi`(방 목록·만들기·혼자 연습), `/multi/join/:code`, `/multi/:roomId`(방),
  `/multi/time-attack/:game`(지금 연습 화면을 타임어택으로, §2.4).
- 방 화면(FM24풍): 왼쪽 멤버 목록(이름·준비·방장 표시, 최대 6줄), 오른쪽 맵·판돈(방장만 바꿈), 아래 "준비"/"시작".
  방 설정의 차: **자유**(각자 고름) 또는 **방장이 정한 차 하나**(전원 같은 차). 사용자 결정 2026-11-29.
  레이싱 manifest `options`에 `car: 'free' | <차 id>`를 두고 방 `options`에 저장한다. 고정이면 화면이 차 선택을 막고, 판정은
  hello의 차가 방 설정과 다르면 그 판을 무효로 본다(로직 v9). 플랫폼은 옵션 내용을 모른다(대국 만들기의 `OptionSelects` 재사용).
  판이 시작되면 실시간 화면(레이싱)을 띄우고, 끝나면 결과표(등수·기록·받은 판돈)와 **재대결**(= 로비로, 각자 다시 준비).

### 2.4 타임어택(연습 탭 대체) · 명예의 전당

사용자 결정(2026-11-29): "연습 탭을 타임어택으로 바꾸고, 최단 랩타임으로 명전". 코스는 한 바퀴 주행이라 랩타임 = 완주 기록.

- 혼자 연습 화면을 **타임어택**으로 바꾼다(`/multi/time-attack/:game`). 코스를 고르고 달리면 완주 기록을 서버에 올린다.
  평면 맵(`flat`)은 기록이 없다(연습용으로만 남김). 화면에 코스별 내 최고 기록과 1위 기록을 보여 준다.
- **명전 기록은 랭겜 고정 차(bx300)로 달린 기록만.** 다른 차로도 달릴 수는 있지만 기록은 올리지 않는다(내 판단: 차마다 성능이
  달라 기록을 비교할 수 없다. 사용자가 원하면 차별 기록으로 바꿀 수 있다).
- DB: 테이블 `time_attack`(`user_id`, `game_id`, `course`, `course_rev`, `ticks int`, `logic_version`, `updated_at`,
  기본키 (user_id, game_id, course, course_rev)). 내 최고만 남긴다(더 짧을 때만 갱신). RPC `submit_time(p_game, p_course, p_course_rev, p_ticks)`
  (authenticated, 숨김 게임은 관리자만). 읽기 RPC `time_attack_board(p_game)`(코스별 상위 3 + 내 기록).
- `course_rev`: 코스 모양이 바뀌면 올리는 코스별 번호(manifest의 코스 표). 이번 4차선·2배 변경은 rev 1부터 시작. 옛 rev 기록은 보이지 않는다.
- **부정 방지 한계**: 기록은 브라우저가 보고한다. 서버에서 주행을 다시 돌려 검증하려면 3분 × 60Hz 물리를 Edge Function에서 돌려야 해서
  CPU 한도(무료 2초)를 넘길 가능성이 크다(추측, 재지 않음). 대신 코스별 하한(자동 주행 기록 × 0.8, 서버 표)보다 짧으면 거부한다.
  친구 사이트라 이 정도로 둔다.
- 명예의 전당: `hall_of_fame`에 `times` 묶음을 더해(코스별 최단 상위 3, 짧을수록 위) 화면이 레이싱 게시판을 코스마다 그린다.
  기존 `duel` 묶음의 레이싱 레이팅 게시판은 뺀다.

## 3. 연결(N명)

- 모두가 서로 잇는다(메시): 좌석 i < j 쌍마다 i가 offer. 채널 `multi-rt:<round id>` 하나로 신호(`from`·`to` 좌석 포함).
  6명이면 한 사람당 연결 5개, 상태 패킷 초당 60 × 50바이트 × 5 ≈ 15KB/s 올림.
- 쌍마다 4초 안에 직접 연결이 안 열리면 그 쌍만 브로드캐스트 대체 경로(보낸 사람 좌석을 붙인다). 대체 경로는 보내는 사람마다
  초당 RELAY_HZ로 묶어 한 번 보내면 모두가 받는다. **확인할 것**: Supabase 무료 한도(초당 100건)가 전달 수 기준이면 6명 × 10Hz × 5명이
  넘는다 → 인원이 많으면 RELAY_HZ를 낮춘다(구현 때 공식 문서로 확인하고 수치를 정한다).
- 게임은 좌석별로 받는다: `link.onMessage((data, fromSeat) => …)`, `link.send(data, urgent?)`는 모두에게.

## 4. 레이싱 게임 변경

- 상대 차 N-1대(유령), 충돌은 쌍마다, 순위 "n/N위", 미니맵·진행 막대에 모두의 점(좌석 색), hello에 차, 상대 이름표.
- 판정(로직 v9): 보고 `{ my, seen: { [seat]: ticks | null }, met, abort? }`. 누군가의 기록을 두 보고가 다르게 말하면 판 무효(환불,
  지금 1대1 규칙과 같다). 출발 전 버전이 다른 사람이 있으면 무효. 아무도 서로 소식을 못 들었으면 무효. 등수 = 기록 오름차순, 미완주는 순위 없음.
- 도로 폭 2배(4차선: 기존 10.5~14m → 21~28m). 건물·바위·가로등·연석은 폭을 따라 자동으로 바깥으로. 산악 헤어핀은 다리 사이가
  잔디 경계(가장자리 8m)보다 넓게 헤어핀 반지름을 키운다(18 → 26m).
- 맵 길이 2배(제어점 배율로 늘리고 점프대 위치는 직선 위 그대로). 산악 헤어핀은 반지름을 늘리지 않고 구간을 이어 붙여 늘린다.
  `drive.test.ts`는 120~200초로.
- 카운트다운 3 → 5초(`COUNTDOWN_TICKS`), 연습도 같다.

## 5. 위험 · 열린 점

- 대체 경로 한도(§3). 학교 망처럼 직접 연결이 막힌 사람이 많으면 유령 차가 끊겨 보인다.
- 폰 성능: 차 6대 + 불꽃. 모델당 삼각형 ~400개라 괜찮을 것으로 보지만 실기기 확인이 필요하다.
- 진행 중인 1대1 레이싱 대국은 배포 순간 화면을 못 띄운다(공개한 지 하루, 거의 없음). 판돈이 걸린 진행 중 대국은 마감 때 무효 처리되도록
  대전 쪽 로직 등록을 마감 정리 전까지 남겨 둔다(목록·생성에서만 뺀다).

## 6. 나누어 만들기

1. 레이싱 맵: 4차선·2배 길이·카운트다운 5초 (게임 안에서 끝남, 바로 확인 가능)
2. DB·`multi` 함수·판돈 정산 (DB 시험·함수 시험)
3. N명 연결(`peer` 일반화) + 레이싱 N명 세션(`match.ts`)·판정 v9
4. 멀티플레이어 탭·방 화면·재대결, 대전에서 레이싱 빼기
4.5 타임어택·기록 RPC·명예의 전당 코스 게시판
5. 배포(마이그레이션, `multi` 함수, `duel` 재배포)

## 오래 쉬는 방 닫기 (2026-12-03)
- 대기실(`lobby`)에서 10분(`ROOM_IDLE_MS`) 동안 레이스가 없으면 방을 닫는다. 마지막 레이스는 가장 최근 판이 끝난 시각(없으면 출발 시각), 판이 없으면 방을 만든 시각.
- `multi` 함수가 목록·입장·보기 요청 때마다 몇 개씩(5개) 확인해 멤버를 빼고 `closed`로 둔다. 방 신호를 보내 안에 있던 화면은 "없거나 닫힌 방이에요"로 바뀐다. 레이스 중인 방은 닫지 않는다. 대기실에는 판돈이 묶여 있지 않아 돈 처리는 없다.
