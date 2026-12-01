# Missing 11 데이터

열 설명·검수 기준은 설계 `docs/superpowers/specs/2026-12-01-missing-11-design.md` §4.2를 본다. `npm run football:missing-11`이 `src/games/missing-11/data.ts`를 만든다(`--draft`면 unverified 팀도 포함).

## 진행 기록

| 구간 | 경기 수 | verified | unverified | 비고 |
|---|---|---|---|---|
| #1–19 월드컵 2002–2014 | 19 | 19경기 38팀 | 0 | 2002는 DFB 데이터센터·RSSSF, 2006·2010은 RSSSF(번호 포함), 2014는 DFB/Sky Sports/football-lineups·AP 등으로 대조. 위치 L/R 순서와 포메이션은 Wikipedia 줄 순서(오른쪽→왼쪽) 기준이라 불확실(특히 m013 브라질 중원, m014 스페인 2선은 RSSSF 순서로 보정). 유니폼 이름은 흔히 쓰는 성 기준(한국 2002는 이니셜 표기 추정). m003 Wikipedia 셔츠색이 양팀 흰색(충돌, 한국 쪽은 붉은색일 가능성) |
| #20–38 월드컵 2018–2026 | 19 | 19경기 38팀 | 0 | Wikipedia 조별리그·토너먼트 문서(번호·주장·킷) + ESPN 경기 페이지(번호 일치 확인, 2018 m020은 DFB 데이터센터도), 2026 m038은 Sky Sports 팀 페이지·Bundesliga.com 라인업. 소속 클럽은 대회 스쿼드 문서 Club 열(번호로 조회). 포메이션·좌우 위치는 Wikipedia 줄 순서(오른쪽→왼쪽) 기준이라 불확실(출처마다 포메이션 표기가 다름: m020 포르투갈 4-2-2-2/4-4-2, m027·m034 아르헨티나, m033 등). 유니폼 이름은 흔히 쓰는 성 기준(한국 선수 성만, 같은 팀 중복 성 허용). m036 아르헨티나–카보베르데 111분 골은 Wikipedia·ESPN·footballwebpages가 디니 자책골(Sky는 로메로 득점으로 표기)이라 로메로 goals 비움. 2026 경기는 ESPN 슛맵 등에 오류가 섞여 있어 득점은 Wikipedia·Sky·ESPN 요약 기준 |
| #39–62 유로 2000–2024 | 24 | 24경기 48팀 | 0 | 2000·2004는 Wikipedia 조별리그·토너먼트·결승 문서(번호·주장·킷) + DFB 데이터센터(번호·선발 11명 일치 확인; 2000 준결승 네덜란드 스탐·코퀴는 DFB에 번호가 없어 FBref 경기 기록으로 확인, FBref는 선발 표기가 없어 출전 시간으로 추정된 목록이라 Wikipedia·DFB와 함께 대조), 2008–2024는 Wikipedia + ESPN 경기 페이지(번호 일치 확인; DFB 2008 페이지는 번호 대부분 없음). 소속 클럽은 `UEFA Euro <연도> squads` Club 열(번호로 조회, 2021 대회는 `UEFA Euro 2020 squads`). 킷은 Wikipedia 라인업 킷 상자(UEFA 라인업 PDF 기준): m046 크로아티아 청색·터키 적색, m053 크로아티아 검정·스페인 흰색(둘 다 어웨이), m055 스페인 흰색. 포메이션·좌우 위치는 Wikipedia 줄 순서(오른쪽→왼쪽) 기준이라 불확실(m058 이탈리아는 ESPN이 3-1-4-2로 표기, m061 네덜란드는 ESPN이 4-2-3-1, m062 잉글랜드는 ESPN 4-2-3-1 vs Wikipedia 3-4-2-1, m051 웨일스는 Wikipedia가 테일러(3)를 RW·건터(2)를 LW로 적었으나 실제 포지션(건터 우측·테일러 좌측 윙백)대로 RWB 건터·LWB 테일러로 기록). 유니폼 이름은 흔히 쓰는 성 기준이고 확인 못 함(특히 m046 터키 선수는 이름만 쓰는 경우가 있어 RUSTU·TUNCAY·ARDA·NIHAT은 통칭, 포르투갈 2000·2004 일부, 스페인 2000 PACO·SERGI, 스페인 2024 RUIZ·WILLIAMS, 아이슬란드 SIGURDSSON 두 명, 크로아티아 KOVAC 두 명, 벨기에 LUKAKU 두 명, 잉글랜드 NEVILLE 두 명은 같은 팀 중복 허용). 주장은 Wikipedia 기준(m046 터키 니하트는 다른 출처로 못 확인). 득점은 Wikipedia 골 기록 기준(자책골·승부차기 제외; m053 페드리 자책골은 크로아티아 득점으로 세지 않음) |
| #63–90 챔스 2002–2017 | 28 | 28경기 56팀 | 0 | 결승 11경기(2002·2005·2006·2008–2014·2016)는 Wikipedia 결승 문서(번호·주장·킷·포지션) + ESPN 로스터(번호 집합 일치 확인; 2006은 ESPN이 18명을 선발로 표시해 UEFA 전술 라인업 PDF `1108503_LU.pdf`로 대조). m089는 Wikipedia 경기 문서 + ESPN. 녹아웃 2차전/1차전 17경기는 Wikipedia에 라인업이 없어 ESPN(summary·core roster API, 번호·선발) + 별도 출처로 대조: UEFA 전술 라인업 PDF(m071·073·075·082·084·090, 번호·일부 주장), Sky Sports(m065·074·077), fcbayern.com 라인업(m081·087·090), 구단 아카이브·기록(lfchistory m068·073, FC Barcelona m067, inter.it m077, 일간지 m066), FBref 출전 분(m064, 선발 표기 없음). 2002–05 경기(m064–068)와 m079 등 UEFA PDF가 없는 경기의 번호는 Wikipedia 시즌 문서 스쿼드 표로 보강(스크립트 대조). ESPN 이름 오류: m066 Deportivo 14번을 'João Paulo'로 적었으나 시즌 스쿼드·신문 모두 Jorge Andrade(번호 14)라 안드라드로 기록. m073 Real 중원은 lfchistory가 Mahamadou Diarra, ESPN·UEFA PDF(#39)·ThisIsAnfield가 Lassana Diarra라 후자. m077 Inter는 ESPN·Sky가 12명(판데프 포함)을 적었으나 inter.it·Bleacher Report 모두 판데프 제외 11명이라 그쪽. 포메이션·좌우 위치는 Wikipedia 줄 순서(오른쪽→왼쪽) 또는 ESPN 포지션 라벨/UEFA·fcbayern 포메이션 기준이라 불확실(출처 없는 경기는 ESPN 라벨로 추정: m064 맨유 4-3-3, m065 맨유 4-4-1-1, m071 맨유 4-5-1, m079·m080 바르샤 좌우 윙 등). 킷 색은 대부분 기억·추정(정확하지 않음; 특히 바르셀로나 어웨이·세컨드 킷). 주장은 Wikipedia·UEFA PDF에서 확인된 경기 외에는 추정: m065 맨유 G. 네빌, m066 데포르티보 나이벳, m071 밀란 암브로시니·맨유 긱스, m074 첼시 램퍼드(테리 결장)·리버풀 캐러거(제라드 결장), m075·m077 바르샤 사비(푸욜 결장). 유니폼 이름은 성(또는 그 시즌 구단 관행) 기준이고 직접 확인하지 못함: 레알(XABI ALONSO 2011–14, 그 외 성), 바르사(JORDI ALBA·NEYMAR JR·ALVES·TOURE), 도르트문트 KUBA(블라쇼비코프스키), 리버풀 2005 ALONSO·GARCIA, 포르투 PAULO FERREIRA·JORGE COSTA·NUNO VALENTE·CARLOS ALBERTO, 첼시 LUIZ·COLE(조·애슐리 모두), 맨유 NEVILLE(게리·필 모두)·FABIO·HERNANDEZ, 바이에른 ALONSO·MARTINEZ·GUSTAVO. 골 수는 Wikipedia 녹아웃·결승 문서 골 기록(자책골·교체 출전자 골은 선발에 넣지 않음; m090 호날두 3골, m084 레반도프스키 4골). 국적 보정: 카탈루냐·갈리시아·세르비아 몬테네그로처럼 국기가 없는 국적은 스페인(Q29)·세르비아(Q403)로 players.csv에서 `nations_override.csv`로 덮어씀(Sergio González Q145808, Oleguer Q313682, Cuenca Q54060, Diego López Q314617, Kežman Q204059; players.csv는 건드리지 않음) |

## 시트 고칠 것

| 시트 # | 항목 | 시트 값 | 실제 값 | 출처 |
|---|---|---|---|---|
| 3 | 홈/원정·PK | 대한민국 vs 스페인, 0-0 (PK 5-3) | 스페인 vs 대한민국, 0-0 (PK 3-5) | FIFA·DFB Datencenter(Spanien - Südkorea 3:5 i.E.) |
| 4 | 홈/원정·스코어 | 브라질 vs 잉글랜드 2-1 | 잉글랜드 vs 브라질 1-2 | DFB Datencenter(England - Brasilien 1:2) |
| 5 | 홈/원정·스코어 | 브라질 vs 독일 2-0 | 독일 vs 브라질 0-2 | DFB Datencenter(Deutschland - Brasilien 0:2) |
| 8 | 홈/원정·스코어 | 프랑스 vs 브라질 1-0 | 브라질 vs 프랑스 0-1 | Wikipedia 2006 FIFA World Cup knockout stage (Brazil vs France) |
| 9 | 홈/원정·스코어 | 이탈리아 vs 독일 2-0 (연장) | 독일 vs 이탈리아 0-2 (연장) | Wikipedia 2006 FIFA World Cup knockout stage (Germany vs Italy) |
| 14 | 홈/원정·스코어 | 스페인 vs 네덜란드 1-0 (연장) | 네덜란드 vs 스페인 0-1 (연장) | Wikipedia 2010 FIFA World Cup final (Netherlands v Spain) |
| 35 | 홈/원정 | 오스트리아 vs 알제리 3-3 | 알제리 vs 오스트리아 3-3 (2026-06-27, 캔자스시티) | Wikipedia 2026 FIFA World Cup Group J, ESPN gameId 760484 |
| 38 | 홈/원정·스코어 | 잉글랜드 vs 멕시코 3-2 | 멕시코 vs 잉글랜드 2-3 (2026-07-05, 멕시코시티, 16강) | Wikipedia 2026 FIFA World Cup knockout stage (Mexico v England), Sky Sports |
| 45 | 홈/원정·스코어 | 그리스 vs 포르투갈 1-0 | 포르투갈 vs 그리스 0-1 (2004-07-04, 리스본) | Wikipedia UEFA Euro 2004 final, DFB 데이터센터(Portugal - Greece) |
| 46 | 홈/원정·PK·날짜 | 터키 vs 크로아티아 1-1 (PK 3-1) | 크로아티아 vs 터키 1-1 (PK 1-3, 2008-06-20, 빈) | Wikipedia UEFA Euro 2008 knockout stage, ESPN gameId 232281, UEFA "Croatia 1-1 Turkey (1-3 pens)" |
| 47 | 홈/원정·스코어 | 러시아 vs 네덜란드 3-1 (연장) | 네덜란드 vs 러시아 1-3 (연장, 2008-06-21, 바젤) | Wikipedia UEFA Euro 2008 knockout stage (Netherlands vs Russia), ESPN gameId 232282 |
| 48 | 홈/원정·스코어 | 스페인 vs 독일 1-0 | 독일 vs 스페인 0-1 (2008-06-29, 빈) | Wikipedia UEFA Euro 2008 final (Germany vs Spain), ESPN gameId 232286 |
| 63 | 홈/원정·스코어 | 레알 마드리드 vs 레버쿠젠 2-1 | 레버쿠젠 vs 레알 마드리드 1-2 (2002-05-15, 글래스고) | Wikipedia 2002 UEFA Champions League final, ESPN gameId 48494 |
| 78 | 홈/원정·스코어 | 인테르 vs 바이에른 뮌헨 2-0 | 바이에른 뮌헨 vs 인테르 0-2 (2010-05-22, 마드리드) | Wikipedia 2010 UEFA Champions League final, ESPN gameId 292088 |
| 85 | 홈/원정·스코어 | 바이에른 뮌헨 vs 도르트문트 2-1 | 도르트문트 vs 바이에른 뮌헨 1-2 (2013-05-25, 런던) | Wikipedia 2013 UEFA Champions League final, ESPN gameId 365094 |

## nations_override.csv

`player_qid,nation_id,note`. 위키데이터 국적에 국기가 없는 선수(카탈루냐·갈리시아·세르비아 몬테네그로 등)의 클럽 경기 힌트 국적을 빌드에서만 덮어쓴다. `players.csv`는 위키데이터 원본 그대로 두어 재수집해도 유지된다. 파일은 선택이고, 라인업에 없는 QID 줄은 무시된다.
