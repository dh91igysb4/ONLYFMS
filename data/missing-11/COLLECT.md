# Missing 11 라인업 수집 규칙

설계 `docs/superpowers/specs/2026-12-01-missing-11-design.md` §4가 원본이다. 이 파일은 수집 작업자가 따르는 실무 규칙과 앞선 200경기에서 배운 것을 모은다.

## 한 경기에서 모을 것
- `matches.csv` 한 줄: 날짜(실제 경기일), 대회·단계(기존 값과 같은 표기), 홈/원정(실제 공식 순서), 정규+연장 최종 스코어, note(`PK 4-2`처럼 홈 기준), 킷 `#셔츠/#번호`, 출처 URL(` | `).
- `lineups.csv` 22줄: formation, slot, player_qid, shirt_name, name_en, shirt, captain(팀당 1명 `1`), goals(선발 선수만, 경기 중 PK 포함, 자책골·승부차기·교체 선수 골 제외, 없으면 빈칸), club(클럽 경기는 빈칸), status.
- 열 형식·코드: 설계 §4.2·4.3. slot 코드 `GK RB RWB RCB CB LCB LB LWB RDM CDM LDM RM RCM CM LCM LM RAM CAM LAM RW LW RF CF LF ST`. formation 숫자 합 10. GK 정확히 1명.

## 확정 기준 (status)
- 선발 11명과 등번호가 서로 다른 출처 두 곳에서 일치하면 `verified`.
- 클럽 경기 등번호는 그 시즌 스쿼드 번호표(Wikipedia 시즌 문서·구단 명단)를 두 번째 출처로 인정한다(시즌 중 번호 변경 주의, 예: 메시 30→19).
- 두 곳을 끝내 못 찾으면 출처 한 곳 + 경기 영상·하이라이트 라인업 그래픽으로 확인하고 영상 링크를 남긴다. 그래도 안 되면 `unverified`로 두고 보고한다.
- 홈/원정·스코어·날짜가 후보 목록과 다르면 실제 값으로 고치고 보고에 적는다. 경기 자체가 없거나 크게 다르면 멈추고 보고한다.

## 출처 (잘 듣던 순서)
- UEFA 대회: UEFA 라인업 PDF·경기 페이지, ESPN 경기 페이지(`espn.com/soccer/match/_/gameId/…`, 포메이션·번호·골), Wikipedia 결승·녹아웃 문서(번호·주장·킷), Sky Sports 팀 페이지(주장·선발 순서), FotMob, footballwebpages(골), 11v11.
- 리그: ESPN, premierleague.com, Sky Sports, 구단 공식 리포트(lfchistory·tottenhamhotspur.com·avfc.co.uk·fcbayern.com·realmadrid.com 등), Wikipedia 시즌 문서 스쿼드 표, bundesliga.com·datencenter.dfb.de, transfermarkt 경기 기록.
- 셸에서 직접 되는 곳은 en.wikipedia·wikidata뿐이다. 나머지는 WebFetch/WebSearch로 연다.

## 위치·포메이션
- 출처마다 다르면 ESPN 포메이션 라벨과 위치, 보도 기준으로 정하고 근거를 남긴다. 좌우는 오른쪽→왼쪽(R…L) 순.

## 유니폼 이름 (shirt_name)
- 그 경기 셔츠 뒤 인쇄 이름이 기준. 대문자 A–Z·공백·`-`·`'`만, 점은 뺀다(`B. FERNANDES` → `B FERNANDES`, `VINI JR.` → `VINI JR`). 악센트 제거(`MBAPPÉ` → `MBAPPE`). 글자 2개 이상.
- 근거: 실물 셔츠 판매 페이지(classicfootballshirts 상품 slug, cultkits, 공식 네임셋), 경기 사진 설명, 구단 공식 스토어. 근거가 없으면 흔히 쓰는 이름(대개 성)을 두고, 이니셜형은 근거가 있을 때만.
- 이미 `lineups.csv`에 있는 선수는 같은 시즌·팀이면 같은 이름을 쓴다(`shirt_names.md` 참고). 같은 팀 안 같은 이름은 허용.
- 동아시아 선수는 근거가 없으면 성만(`SON`, `KIM`, `LEE`).

## 주장
1. 그 경기 출처가 주장을 표시(Wikipedia (c), UEFA PDF의 C, Sky·구단 리포트)하면 그것.
2. 없으면 그 시즌 주장 서열(주장 → 부주장 → …)에서 그 경기 선발 중 가장 높은 사람(Wikipedia 시즌 문서·선수 문서).
3. 둘 다 없으면 추정하고 보고의 "추정 주장"에 적는다.

## 선수 연결 (player_qid)
- 위키데이터 QID. `data/football/players.csv`에 없으면 그대로 쓰고 보고의 "새 선수" 목록에 QID를 적는다(컨트롤러가 `npm run football:add-players`로 더한다). 위키데이터 항목이 없으면 멈추고 보고.
- 클럽 경기 선수는 players.csv의 `nation_id`가 있어야 한다(국적 힌트). 비어 있거나 국기 없는 국적이면 보고.

## 킷 색
- 셔츠 주색·등번호 색 hex. 못 찾으면 그 시즌 그 유니폼의 대표 색(검수 대상 아님).
