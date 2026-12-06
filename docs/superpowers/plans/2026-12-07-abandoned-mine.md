# 폐광 개편 구현 계획

> 실행: 컨트롤러가 직접(작업이 작고 서로 이어져 있음), 끝에 전체 검토 한 번.

**Goal:** 광산을 폐광으로 바꾸고(버팀목 더미 → 나무, 돌·버팀목 1개, 이름·그림), 같은-바닥 꾸미기를 막는다.
**Spec:** `docs/superpowers/specs/2026-12-07-abandoned-mine-design.md`

## Global Constraints
- 층 모양·바위 자리(`floorRocks`의 tx·ty·id)·철/보석/수정/금광석 수는 그대로.
- `logic.version` 39 → 40, `migrate` 시험, `world` 재배포.
- 화면 문구 한국어, 캔버스 안 색은 예외(낚시 캔버스).

## Review Focus
1. 버팀목 더미를 캐면 나무가 늘고 `mats_full`(나무 가득)이면 거절.
2. 곡괭이 4단계에서도 돌·버팀목은 1개.
3. 이미 길인 칸: 돌길은 못 놓고(서버 `bad_spot`, 보관함 창에서 꺼짐) 벤치 등은 놓인다. "놓기" 버튼은 길·꽃밭 칸에서도 뜬다.
4. 옛 세이브의 길-위-돌길은 `migrate` 뒤 보관함으로.
5. 폐광 장식은 걷기 판정에 영향 없음(그림만).

### Task 1: 버팀목 더미와 수확량
- `map.ts` `NodeKind`, `mine/data.ts` `RockKind`·`ROCK_MAT`·`rockYield`, `mine/floors.ts` `floorRocks`(남은 돌 자리 j%3≠2 → timber).
- 시험: `mine/supply.test.ts`(공급 30·73 / 82·193, 단계 무관), `mine/actions.test.ts`(timber → wood, mats_full), `floors.test.ts`(자리·id 불변).
### Task 2: 같은-바닥 꾸미기 금지
- `isle.ts` `canDecorate`: path on 'path', flowers on 'flower' → false. `Game.tsx` 놓기 칸 탐지는 path 또는 flowers 중 하나라도 되면.
- 시험: `isle.test.ts`·`logic.test.ts`(decorate bad_spot, migrate가 보관함으로), 버전 40.
### Task 3: 이름·설정
- `mine/nav.ts` `floorLabel` "폐광 n층", `data.ts` 지역 이름 "폐광", `MinePanels.tsx` 문구. 관련 시험 문자열.
### Task 4: 폐광 그림
- `sprites.ts`: `mine-floor`·`mine-floor-alt`·`mine-wall`·`mine-wall-beam`·`mine-rail`·`mine-rail-broken`·`mine-rubble`·`mine-cart`·`mine-lantern`·`node-timber`. `scene.ts`: 맵 id 'mine'이면 바닥·벽을 폐광 그림으로, 장식은 칸 해시로(밟는 장식은 바닥, 큰 장식은 바닥 칸 바로 위 벽 칸).
- 시험: `scene.test.ts`(폐광 맵에서 cave 그림 대신 mine 그림, 동굴 맵은 그대로, `ROCK_SPRITE.timber`).
### Task 5: 진행 기록·문서
- `npm run test:gate` 결과를 설계 문서에. 가이드북 폐광 문단·「한눈에 보기」, CLAUDE.md 광산 줄. `npm test && npm run typecheck && npm run build`, PR.
