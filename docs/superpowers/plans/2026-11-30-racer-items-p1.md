# 레이싱 아이템전 1단계 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 멀티 레이싱에 아이템전 모드를 더하고, 1단계 아이템 9종(기어, 바나나 ×1·×3, 부스터 3종, 실드, 석궁, 아이스 건)으로 판이 돌게 한다.

**Architecture:** 아이템 상태·뽑기·탄 경로는 물리 엔진을 쓰지 않는 순수 모듈(`src/games/duel-racer/items/`)에 둔다. `match.ts`가 매 틱 그 모듈을 부르고 결과(잠금, 속도 배율, 부스트)를 `Race`/`Car`에 건다. 다른 화면과는 새 패킷 `spawn`·`hit`와 state 플래그 비트로 맞춘다. 맞았는지는 맞은 사람 화면이 정한다.

**Tech Stack:** TS, vitest, Rapier(기존), three.js(기존)

**Spec:** `docs/superpowers/specs/2026-11-30-racer-items-design.md`

## Global Constraints
- 아이템전에는 니트로가 없다(게이지·충전·분사 모두). 추격 부스트도 끈다.
- 판돈은 두 모드 모두 그대로다. 서버(DB·multi 함수)는 바꾸지 않는다.
- 로직 버전 14. 판정(`result`)은 스피드전과 같다.
- 화면 문구 한국어. 색은 theme 토큰. 캔버스 안 색만 예외.
- `logic.ts`는 three·rapier·physics·render·net을 import하지 않는다.

## Review Focus
1. 늦게 받은 `spawn`: 생성 틱이 과거여도 지금 위치에서 시작해야 한다. 이미 사거리를 지난 탄은 만들지 않는다.
2. 같은 `spawn`·`hit`를 여러 번 받는 경우: id로 한 번만 처리한다.
3. 들고 있는 동안 상자 통과: 아무것도 얻지 않고, 뽑기 횟수(난수)도 쓰지 않는다.
4. 내가 놓은 바나나: 놓은 직후 0.5초는 나에게 걸리지 않는다. 그 뒤로는 걸린다.
5. 스피드전 회귀: 모드가 speed면 니트로·추격 부스트·패킷이 전과 같다.

## Tasks
1. **판정·옵션**: manifest `mode` 옵션(speed/item, 기본 speed), `RacerState.mode`·`seed`(u32), view에 둘 다, 버전 14. `logic.test.ts`.
2. **상수·뽑기·상자**: `items/constants.ts`, `items/roll.ts`(`rollItem(seed, seat, n, rank, field)`, 해시 mulberry32, 1단계 임시 표), `items/boxes.ts`(`itemBoxes(course)`). 시험: 열 합 100, 1등만 기어, 같은 입력 같은 결과, 코스마다 상자 줄 ≥ 3, 피하는 구간.
3. **상태 기계**: `items/status.ts` — 기절·빙결·실드·면역·기어·부스트 요청. 시험: 겹쳐 맞기, 0.8초 면역, 실드 막기, 기어 잃기·상한.
4. **탄 경로**: `items/sim.ts` — 직진탄 위치(생성 틱·속도·사거리), 벽 이탈, 바나나 위치. 시험.
5. **패킷**: `net/codec.ts` — state 플래그 비트, `spawn`·`hit`. 왕복 시험.
6. **아이템 세션**: `items/session.ts` — 줍기·룰렛·사용·맞대기·보낼 패킷·받은 패킷. 시험(순수, 가짜 입력).
7. **경기 연결**: `race.ts`(니트로 끔, 잠금), `physics/car.ts`(`topMul`), `match.ts`(모드, 세션, 이벤트 송수신·되풀이, 플래그, MatchView). 두 세션 시험: 바나나 밟기, 탄 맞기, 스피드전 회귀.
8. **화면**: 아이템 칸·룰렛·기어 수, 아이템 키(니트로 키 자리)·터치 버튼, 상태 표시, 장면에 상자·바나나·탄·실드·얼음·별. `RacerGame.test.tsx`.
9. **검증**: `npm test && npm run typecheck && npm run build`, 묶음 전달.
