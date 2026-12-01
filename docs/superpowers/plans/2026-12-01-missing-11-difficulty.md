# Missing 11 난이도 분류 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 399개 출제 팀마다 쉬움·보통·어려움을 매기고, 난이도 옵션으로 골라 풀게 한다.

**Architecture:** 위키데이터 sitelinks 수를 CSV로 받아 두고(네트워크 단계), 생성기가 팀 점수 → 3등분 → 보정 CSV 덮기로 `Team.tier`를 data.ts에 쓴다. 로직은 대회·난이도 두 옵션을 함께 걸러 출제한다.

**Tech Stack:** TS, vitest, 위키데이터 SPARQL(`scripts/football/wikidata.ts`의 기존 배치 도구).

**Spec:** `docs/superpowers/specs/2026-12-01-missing-11-difficulty-design.md`

## Global Constraints
- 팀 점수 = 선발 11명 `ln(1 + sitelinks)` 평균. 등분은 출제 가능한 팀(playable)만, 점수 내림차순 위 ⌈n/3⌉ easy, 다음 ⌈(n−easy)/2⌉ normal, 나머지 hard. 동점은 `match_id`, `side`(home 먼저) 순으로 정렬해 결정적으로.
- 보정 CSV `data/missing-11/tier_override.csv` 열 `match_id,side,tier,note`, tier ∈ easy|normal|hard. 없는 팀·제외 팀·중복 행은 생성기 오류.
- `sitelinks.csv` 열 `player_qid,sitelinks`(정수). playable 팀 선수가 빠지면 생성기 오류.
- data.ts는 생성 파일(손대지 않음). `Team.tier: 'easy' | 'normal' | 'hard'`(excluded 팀도 자동 계산 대신 'hard'로 채우되 출제 안 됨).
- 옵션 key `tier`, label `난이도`, choices `all 전체 / easy 쉬움 / normal 보통 / hard 어려움`, default `all`. `logic.version` 2.
- logic.ts 순수, `.ts` import. 화면 문구 한국어.

## Review Focus
- 대회 × 난이도 조합이 0팀이면 → 대회만 맞는 팀, 그것도 없으면 전체 playable에서 출제(빈 풀에서 터지지 않음).
- 옵션 값이 이상하면(`tier: 'x'`) 전체로 취급.
- 보정이 등분 수를 바꿔도 그대로 따른다(보정은 크기 균형을 지키지 않음).
- sitelinks 재수집으로 값이 바뀌면 tier가 바뀐다 → 데이터 갱신 절차에 logic.version을 올리라고 적는다.

---

### Task 1: sitelinks 수집 + 생성기 tier

**Files:**
- Create: `scripts/football/missing-11-sitelinks.ts` (npm script `football:missing-11-sitelinks`), `data/missing-11/sitelinks.csv`, `data/missing-11/tier_override.csv`(헤더만)
- Modify: `scripts/football/missing11.ts`, `scripts/football/build-missing-11.ts`, `package.json`, `src/games/missing-11/data.ts`(재생성), `data/missing-11/README.md`, `CLAUDE.md`(Missing 11 데이터 갱신 절에 sitelinks·보정·버전 한 줄)
- Test: `scripts/football/missing11.test.ts`

**Interfaces:**
- Produces: `export function assignTiers(teams: { key: string; score: number }[]): Map<string, Tier>`; `export function teamScore(sitelinks: number[]): number`; `buildMatches` input에 `sitelinks: Row[]; tierOverride: Row[]` 추가; `Team.tier`.

- [ ] 테스트: `teamScore([0, Math.E - 1])` = 0.5; `assignTiers` 7팀 → easy 3, normal 2, hard 2, 동점은 key 순; 보정이 자동 결과를 덮음; 보정 오류(없는 팀·excluded 팀·잘못된 tier·중복); sitelinks 누락 오류; excluded 팀은 등분에서 빠짐.
- [ ] 실패 확인 → 구현 → 통과.
- [ ] 수집 스크립트: lineups의 QID 전부를 기존 `batched`/SPARQL 패턴(`?p wikibase:sitelinks ?links`)으로 받아 QID 정렬로 CSV에 쓴다. 실행해 sitelinks.csv 생성(셸에서 wikidata 접속 됨).
- [ ] `npm run football:missing-11`(정식) → 200경기·미확인 0. 등급별 팀 수를 출력.
- [ ] 커밋 `feat: missing 11 팀 난이도 자동 분류(위키 문서 수)`.

### Task 2: 보정 1차 (데이터)

**Files:** `data/missing-11/tier_override.csv`, `src/games/missing-11/data.ts`(재생성)

- [ ] 자동 결과를 등급별로 훑어 한국 축구팬 기준(팀 인지도·시대·선수 체감)으로 어긋난 팀만 보정, note에 한 줄 이유. 예상 후보: 한국·일본 대표팀, 오래된 중소 클럽의 화려한 경기.
- [ ] 재생성, 등급별 수 기록. 커밋 `data: missing 11 난이도 보정`.

### Task 3: 옵션 + 출제

**Files:** `src/games/missing-11/manifest.ts`, `src/games/missing-11/logic.ts`, `src/games/missing-11/logic.test.ts`

**Interfaces:** Consumes `Team.tier`.

- [ ] 테스트: `tier: 'hard'` 4000 시드에서 hard 팀만 나오고 hard 팀 전부 도달; 대회+난이도 조합; 조합이 빈 경우 대회만으로, 그것도 비면 전체로; 이상한 값은 전체; `logic.version === 2`.
- [ ] 구현: 기존 `pairs`에 tier 필터를 더한다. manifest 옵션 추가.
- [ ] `npm test && npm run typecheck && npm run build`. 커밋 `feat: missing 11 난이도 옵션`.
