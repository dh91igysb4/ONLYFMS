# Missing 11 데이터

열 설명·검수 기준은 설계 `docs/superpowers/specs/2026-12-01-missing-11-design.md` §4.2를 본다. `npm run football:missing-11`이 `src/games/missing-11/data.ts`를 만든다(`--draft`면 unverified 팀도 포함).

## 진행 기록

| 구간 | 경기 수 | verified | unverified | 비고 |
|---|---|---|---|---|
| #1–19 월드컵 2002–2014 | 19 | 19경기 38팀 | 0 | 2002는 DFB 데이터센터·RSSSF, 2006·2010은 RSSSF(번호 포함), 2014는 DFB/Sky Sports/football-lineups·AP 등으로 대조. 위치 L/R 순서와 포메이션은 Wikipedia 줄 순서(오른쪽→왼쪽) 기준이라 불확실(특히 m013 브라질 중원, m014 스페인 2선은 RSSSF 순서로 보정). 유니폼 이름은 흔히 쓰는 성 기준(한국 2002는 이니셜 표기 추정). m003 Wikipedia 셔츠색이 양팀 흰색(충돌, 한국 쪽은 붉은색일 가능성) |

## 시트 고칠 것

| 시트 # | 항목 | 시트 값 | 실제 값 | 출처 |
|---|---|---|---|---|
| 3 | 홈/원정·PK | 대한민국 vs 스페인, 0-0 (PK 5-3) | 스페인 vs 대한민국, 0-0 (PK 3-5) | FIFA·DFB Datencenter(Spanien - Südkorea 3:5 i.E.) |
| 4 | 홈/원정·스코어 | 브라질 vs 잉글랜드 2-1 | 잉글랜드 vs 브라질 1-2 | DFB Datencenter(England - Brasilien 1:2) |
| 5 | 홈/원정·스코어 | 브라질 vs 독일 2-0 | 독일 vs 브라질 0-2 | DFB Datencenter(Deutschland - Brasilien 0:2) |
| 8 | 홈/원정·스코어 | 프랑스 vs 브라질 1-0 | 브라질 vs 프랑스 0-1 | Wikipedia 2006 FIFA World Cup knockout stage (Brazil vs France) |
| 9 | 홈/원정·스코어 | 이탈리아 vs 독일 2-0 (연장) | 독일 vs 이탈리아 0-2 (연장) | Wikipedia 2006 FIFA World Cup knockout stage (Germany vs Italy) |
| 14 | 홈/원정·스코어 | 스페인 vs 네덜란드 1-0 (연장) | 네덜란드 vs 스페인 0-1 (연장) | Wikipedia 2010 FIFA World Cup final (Netherlands v Spain) |
