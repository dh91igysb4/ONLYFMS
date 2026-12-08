# ONLYFMS 작업 규칙

두 개발자와 각자의 Claude가 공통으로 따른다. 설계·계획 문서가 먼저이고, 이 파일은 요약이다.

- 설계: `docs/superpowers/specs/2026-10-31-onlyfms-platform-design.md`
- 계획: `docs/superpowers/plans/` (구현 계획)

## 폴더 규칙
- `.claude/skills/` 게임 개발 스킬(외부 Apache 2.0 묶음에서 웹 엔진 6개·공통 15개, 출처·갱신은 `.claude/skills/README.md`). 저장소 규칙과 다르면 저장소 규칙이 먼저다
- `src/app/` 라우팅·레이아웃·공통 스타일 토큰(`theme.css`)
- `src/lib/supabase.ts` supabase 클라이언트
- `src/platform/{auth,games,contests,duel,leaderboard,profile,admin,chat}/` 플랫폼 화면. 게임별 코드는 두지 않는다.
- 앱 껍데기 `src/platform/layout/Layout.tsx`(설계 `docs/superpowers/specs/2026-12-08-fm24-default-design.md`): PC는 전체 폭 한 줄 위 막대(로고·지갑·밸리·내 메뉴) + 그 아래 왼쪽 세로 메뉴, 폰은 위 막대 + 아래 탭 막대(앞 4개 + 「더보기」 판), 게임 화면(`html.game-screen`)은 아래 탭을 숨긴다. 색은 `theme.css` "앱 껍데기" 변수(`--side-bg` 등)로만 받는다. 기본 팔레트는 `fm24`(`palettes.ts` `DEFAULT_PALETTE` = `theme.css` `:root` = DB `profiles.palette` 기본값)
- `src/platform/home/` 메인(`/`): 정사각형 밸리 미리보기(manifest `preview`가 있는 지속형 게임을 `getWorldPreview`로 찾는다) + 이름만 있는 바로가기 버튼(`shortcuts.ts`가 등록부로 목록을 만든다). 메인은 `world` 함수를 부르지 않는다. 설계 `docs/superpowers/specs/2026-11-24-home-valley-design.md`
- `src/games/index.ts` 게임 등록부(Deno Edge Function이 import하므로 React 등 화면 코드를 import하지 않는다). `src/games/ui.ts` 화면 컴포넌트 등록(`getGameComponent`). `src/games/<game-id>/` 에 `manifest.ts`, `logic.ts`, `logic.test.ts`, `Game.tsx`
- `src/test-fixtures/` 테스트 전용 게임(`test-guess`, 숫자 맞히기)과 등록부 래퍼. 운영 등록부에 넣지 않는다. 플랫폼 테스트는 `vi.mock`으로 `withTestGame`/`withTestGameUi`를 끼워 쓴다
- `src/platform/games/freeLogQueue.ts` + 테이블 `free_play_logs`: 자유 플레이의 시드와 행동 기록. `free_plays` 행 저장 뒤에 올린다
- 펨타듀 밸리(`fishing`, 옛 이름 펨타듀 낚시) 도구·가방(설계 `docs/superpowers/specs/2026-12-07-valley-tools-inventory-design.md`): 아래 줄 도구 칸 `rod`·`axe`·`pick`·`shovel`(PC 숫자 1~4, 도끼·곡괭이·삽은 섬을 고른 뒤), 행동 버튼이 대상에 맞게 자동으로 바꿔 들고 도끼·곡괭이는 휘두르기 자세(`player-cast*` 150ms → `player-reel*` 150ms, 요청은 바로 보낸다), 친구 전송은 `outfit` JSON `held`와 `show` `w:<axe|pick>`. 가방 탭 도구·물고기·재료·농산물·보석(재료·농산물·보석은 보기 전용), 농산물은 상점 `ProduceSell`(「농산물 팔기」)에서 팔고 농장 출하함은 없다. 서버·`logic.version`은 그대로.
- 내 섬 집·가구·꾸미기 그림은 `src/games/fishing/houseArt.ts`(외관 4단계·집 안 타일·가구·꾸미기, 외관은 80픽셀 폭·문 18×28로 캐릭터 16×24에 맞춘다. 섬 지도의 집 칸은 5×3(v46), 구역 나누기는 집·작업대 칸을 땅으로 쳐서 옛 구역과 같다. 지붕은 45°보다 완만하고 처마가 벽(7~72열) 밖으로 6픽셀 나온다). 집·작업대 옮기기(v47): 세이브 `isle.housePos`(집 왼쪽 위 칸)·`benchPos`, 행동 `moveHouse`(`HOUSE_MOVE_COST` 5,000 JWD)·`moveBench`(공짜), 규칙 `isle.ts` `canMoveTo`(서버·화면 공용), 화면은 「꾸미기 놓기」 창 아래 버튼(앞 칸 = 문 자리·작업대 자리). 걷는 꾸미기 `path`(이름 흙길, v46까지 돌길)·`stonePath`(돌길, 길 칸 위에 `deco-stonePath`를 덧그린다)·`lawn`(잔디밭)·`flowers`, 집 안 칸별 타일은 `homeTiles.ts`. 여러 칸 물건(v45): 침대 1×2·탁자 2×1(`home.ts` `FURN_SPAN`), 벤치 2×1·분수 2×2(`deco.ts` `DECO_SPAN`), 놓인 자리는 왼쪽 위 칸, 칸 계산은 `span.ts`(놓을 때 `anchorFor`가 캐릭터 반대쪽으로 뻗는 자리를 고른다). 한 칸보다 높거나 여러 칸인 그림은 `scene.ts`가 캐릭터와 깊이를 맞춰 그린다(`MapProp.span`). 1칸 꾸미기의 걷기 막음은 그림 아래 8줄 폭이라 그림을 바꿀 때 그 폭을 지킨다
- 월드 위치 메시지(`src/platform/world/peers.ts`)의 `show`는 게임이 해석하는 짧은 문자열(128자 이하, 플랫폼은 내용을 모른다). 낚시는 `src/games/fishing/show.ts`(자랑·이모트). `tag`는 이름 아래 붙는 짧은 꼬리표(24자 이하, 플랫폼은 내용을 모른다). 낚시는 고른 칭호
- `src/platform/world/` 지속형(world) 게임 화면 `WorldPage`(라우트 `/world/:game`). 게임 화면은 `getWorldComponent`로 찾고, 상태는 서버(Edge Function `world`)가 쥔다. 같은 지역 친구 보이기는 실시간 방 `room.ts`(Supabase Realtime 공개 채널 `world:<gameId>:<areaId>`, 프레즌스 + 브로드캐스트 `pos`)와 순수 로직 `peers.ts`(보내기 간격·보간·정리). 위치는 그리기 전용이고 서버 판정에 쓰지 않는다. 설계 `docs/superpowers/specs/2026-11-24-fishing-online-design.md`. 다른 지역 친구 위치는 게임 전체 프레즌스 `presence.ts`(채널 `world:<gameId>`, 상태 {지역·하는 일·칸}, 메인 화면은 듣기만). 설계 `docs/superpowers/specs/2026-11-24-fishing-online-2a-design.md`
- `src/platform/multi/` 멀티(방, 2~6명) 화면: 탭 `/multi`(공개 방·만들기·코드), 방 `/multi/:id`(방장 시작 → 고르기 단계(manifest `multi.pick`, 레이싱은 차와 성능, `getMultiPickComponent`, 45초, 행동 `pick`·`ready`) → 모두 준비하면 출발, 마감이면 준비한 사람만·재대결, 설계 `docs/superpowers/specs/2026-12-08-multi-car-select-design.md`, 방장 설정은 고르는 순간 `settings`를 보낸다·판돈 입력칸만 600ms 멈춘 뒤), 초대 `/multi/join/:code`. 타임어택(화면 이름 "스피드 개인전", `src/platform/multi/names.ts`)은 게임 탭 줄(manifest `multi.timeAttack`이 있는 멀티 게임) → `/play/:game/time-attack`(옛 `/multi/time-attack/:game`은 넘겨준다), RPC `submit_time`(고스트 `p_ghost`, 기록이 갱신될 때만 저장)·`time_attack_board`·`time_attack_ghost`(1위·내 기록). 고스트 형식은 게임이 정하고(레이싱 `ghost.ts`) 서버는 길이(200,000자)만 본다. 순위 탭 "개인전"은 맵별 RPC `lb_time_attack`. 연결은 `realtime/mesh.ts`(좌석 쌍마다 `openLink`, 대체 경로는 보내는 사람당 한 번). 방 신호 채널 `multi:<방 id>`, 판 연결 채널 `multi-rt:<판 id>`. 설계 `docs/superpowers/specs/2026-11-29-racer-multiplayer-design.md`
- `supabase/functions/multi/` 멀티 방 Edge Function(`list`·`create`·`join`·`leave`·`settings`·`start`·`pick`·`ready`·`report`·`view`). 방 상태 `lobby`→`select`(열 `pick_deadline`, 멤버 `selecting`·`pick`)→`racing`. 테이블 `multi_rooms`·`multi_members`(한 사람 한 방)·`multi_rounds`. 판돈은 `start`에서 `multi_stake`, 지급·환불은 트리거 `_multi_settle_stakes`(분배 `_multi_payouts`: 1·2명 독식, 3명 이상 60/30/10). 등록부 `multis`/`getMulti`, 화면 `getMultiComponent`(`MultiGameProps`). 타임어택 코스 번호 `COURSE_REV`(레이싱 constants)는 DB `_time_attack_courses`와 같아야 한다(`timeAttack.test.ts`)
- `src/platform/shop/` 상점·보유 품목(데이터 계층 `api.ts`·`useOwnedItems`·`ShopPanel`). 자유 플레이 화면(`FreePage`)이 manifest `shop` 옵션이 있는 게임에서 쓴다. 게임별 코드는 두지 않고 품목 그림은 `src/games/ui.ts`의 `getShopPreview`로 찾는다. 설계 `docs/superpowers/specs/2026-11-24-neon-rider-cars-design.md`
- 네온 라이더 차 그림: `python3 scripts/build-neon-cars.py`가 직접 그린 원본 `scripts/neon-cars/reference.png`에서 색 면 윤곽을 따 `src/games/neon-rider/carArt.ts`를 만든다(생성 파일, 직접 고치지 않는다. `opencv-python-headless` 필요). 그림은 화면 전용이고 판정(`cars.ts`, 바탕 차 `BASES`)보다 커도 된다(날개·범퍼는 장식). 지붕 판정이 그림 지붕보다 40 mm 넘게 높지 않은지만 `render.test`가 본다. 원본에 차를 더하면 스크립트의 `CARS`(세로 범위·바퀴 자리)·`IDS`(게임 id → 그림)를 함께 고친다
- `src/platform/chat/` 데일리 채팅(데이터 계층·화면). 권한은 화면이 아니라 DB `can_chat`(RLS·RPC·Storage 정책)이 정한다. 사진은 비공개 Storage 버킷 `daily-chat`에 올리고 서명 주소로만 연다
- `src/platform/suggest/` 제안 게시판(데이터 계층·화면). 읽기는 RLS, 쓰기는 RPC. 분류·진행 기록은 워커가 `supabase/functions/suggest/`로만 쓴다
- `src/platform/board/` 게시판(탭 "게시판", `/board` 문서 목록·`/board/:id` 문서 보기). 글쓰기는 없다(2026-12-01). 문서는 저장소 파일 `docs/<id>.wiki`(나무위키식: `== 제목 ==`·`[목차]`·표 `|| 칸 ||`·한 줄 한 칸 표는 안내 상자·굵게 `'''글자'''`·문서 안 링크 `[[#문단 제목]]`)와 등록부 `docs/index.ts`(`BOARD_DOCS`, 고치면 `updated`를 올린다)이고, 해석은 `sections.ts`·`format.ts`. 화폐는 `JWD`로 적는다. 첫 문서는 「펨타듀 밸리 가이드북」(`fishing-guide`). 옛 글 DB(`board_posts` 등·RPC `board_*`·Storage 정책)는 마이그레이션 `drop_board`로 지웠다(버킷 `board`는 대시보드에서 지운다). 설계 `docs/superpowers/specs/2026-11-30-board-design.md` §7·§8
- `supabase/functions/suggest/` 제안 워커용 Edge Function. 브라우저는 부르지 않고 헤더 `x-worker-token`으로만 인증한다. 워커 절차는 `docs/suggest-worker.md`
- `supabase/functions/turn/` 직접 연결(WebRTC)용 Cloudflare TURN 임시 자격 Edge Function. 로그인한 사람에게 `{ ice_servers, expires_at }`(6시간)을 준다. 키는 시크릿 `TURN_KEY_ID`·`TURN_KEY_API_TOKEN`에만 둔다. 화면은 대국·멀티 방에 들어올 때 `usePrefetchIce`로 받아 두고 `src/platform/duel/realtime/ice.ts`의 `currentIce()`를 연결마다 읽는다(없거나 실패하면 STUN만)
- `supabase/functions/world/` 지속형 게임 Edge Function. 요청은 `{ game, action: 'load' }` 또는 `{ game, action: 'act', payload, action_id? }`이고(`action_id`가 있으면 테이블 `world_actions`로 같은 행동을 한 번만 처리하고 저장한 응답을 돌려준다. 화면 `world()`가 붙이고 응답을 잃으면 같은 id로 다시 보낸다), 트랜잭션에서 `world_saves` 행을 잠근 채 게임의 `WorldLogic`을 돌리고 `game_records`를 upsert한다. 테이블은 `world_saves`·`game_records`. `world_saves`는 클라이언트에서 읽을 수 없다. 화면에 필요한 값은 `WorldLogic.view`로만 내보낸다.
- 등록부 `src/games/index.ts`의 `worlds`/`getWorld`(지속형 게임), 화면은 `src/games/ui.ts`의 `getWorldComponent`
- 농장(설계 `docs/superpowers/specs/2026-12-04-personal-farm-design.md`, 계획 `docs/superpowers/plans/2026-12-04-personal-farm.md`): 코드는 `src/games/fishing/farm/`(`data`·`state`·`sell`·`crops`·`build`·`animals`·`machines`·`farmSim`), 행동(`farmStart`·`farmPlant`·`farmHarvest`·`farmSell` 등)은 `logic.ts`에서 처리하고 기능 플래그 `FARM_FLAGS.farm`(`research.ts`, 2026-12-04 켬, `farmOn.test.ts`가 지키고 끄는 길은 `farm.logic.test.ts`가 `farmOn`을 바꿔 끼워 본다)이 꺼지면 `feature_off`. 판매 수입은 `apply`의 `baseGold`(장부 reason `farm`, 활동 한도 밖), 씨앗·가축·수수료·시설 지출은 `gold`. 하루(KST) 농장 이익 한도는 `FARM_MARGIN_PCT`(30, `economy.ts`) × `ctx.econRate`(하루 충전량, `world` 함수가 채운다, 없으면 `econRate(0)`)이고 가공품은 재료 작물 몫을 센다. 농장 시설 지출은 `econInvest`에 들고, 프로필 기록 `farm_built`(시설 n/10). 진행 속도는 느린 `farm/pace.gate.test.ts`(`npm run test:gate`)가 본다. 농장 수치·로직을 바꾸면 `logic.version`을 올리고 `migrate` 시험을 더한 뒤 `world`를 다시 배포한다.
- 지속형 게임 프로필 캐릭터: manifest `avatar` + `WorldLogic.avatar(state)`(문자열) → `world` 함수가 `game_records` 키 `avatar`(값 0, detail)에 쓰고, 화면은 `src/games/ui.ts`의 `getAvatarComponent`, 플랫폼은 `src/platform/profile/AvatarSection.tsx`(요약 탭). 낚시 옷장 품목은 `src/games/fishing/wardrobe.ts`(서버 공용), 그림은 `wearArt.ts`, 합성은 `outfit.ts`(화면 전용)
- 광산(화면 이름 "폐광", 설계 `docs/superpowers/specs/2026-12-04-mine-design.md`·`2026-12-07-abandoned-mine-design.md`, 탐험 개편 `2026-12-08-mine-explore-design.md`(v42, 구현 결과 §8), 계획 `docs/superpowers/plans/2026-12-04-mine.md`): 코드 `src/games/fishing/mine/`(`data`·`floors`·`gen`·`state`·`actions`·`nav`·`sim`). 40층 무작위 층: 들어갈 때 서버가 `genFloor`로 층(방 하나·바위·숨은 사다리)을 만들어 세이브 `mine.here`에 두고 떠나면 지운다. 행동 `mineRepair`·`mineEnter`·`mineHit`·`mineBomb`·`mineDown`·`mineLeave`·`mineCraftBomb`·`mineSellGems`(옛 `mineDescend`·`mineDig`는 없다), 세이브 `here`·`energy`(값·시각, 곡괭이질 1번 체력 1, 층 입장(`mineEnter`) 체력 1, 하루치 `ENERGY_DAY`가 24시간에 걸쳐 차고 3일치까지)·`bombs`·`bombsUsed`(그날 터뜨린 수, `BOMB_DAILY`), 요청의 `at`은 화면이 선 칸(서버는 빈 바닥 칸·옆 칸인지만 본다). 숨은 사다리·틀 번호 같은 숨은 정보는 `mineView`로 빼고 화면에 보낸다. 수치 원본은 `mine/data.ts`(층·곡괭이 구간 1~10/11~25/26~40·호수 10/25/40·`OBJ_HP`·구간별 `KIND_WEIGHTS`·`YIELDS`·바위 덤 `ROCK_DROPS`·곡괭이질당 보석 덤 `GEM_PER_HIT`(`rollYield`의 `pick`은 실제 곡괭이 단계, 폭탄은 생략)·`BOMB_COST`·`BOMB_DAILY`·보석 값·종류 섞임). `rollYield`는 나온 것들의 배열(`Drop[]`)이고 가방이 가득이어도 바위는 깨지고 넘친 몫은 버린다(`lost`). 플래그 `MINE_FLAGS.mine`(`mineOn.test.ts`), 호수 낚시는 `cast` area `cave`, 장소 키 `mine-<층>`(폐광 안에서는 다른 사람을 그리지 않는다). 수급은 `mine/sim.ts`가 재고 `mine/supply.gate.test.ts`가 똑똑한 사람(`simDayRational`/`bestRational`: 맨 아래 구간 엘리베이터 층 × 문턱, 광석까지 가장 싼 길, `mineEnter`가 체력 1(`ENTER_ENERGY`, v44)만 들어 다시 들어가기를 되풀이한다)의 하루 평균을 곡괭이 단계별 목표(`MINE_DAILY`) ±15%로 지키고, 단순한 사람(`simDay`)은 +15% 이하, 다 깨는 사람(`sweepOpts`)은 보석 값 +15% 이하만 본다. 바위 구성·수확·체력·폭탄·보석 값을 바꾸면 `npm run test:gate`(폐광 수급 `mine/supply.gate.test.ts`와 농장 게이트, 기본 `npm test`에서는 빠진다)를 보고 `logic.version`을 올리고 `world`를 다시 배포한다. 폐광 그림은 맵 id `mine`일 때 `scene.ts` `mineFloorSprite`·`mineFloorDecor`·`mineWallDecor`.
- 자동 방향 전환(탐험 개편 §4.5): `src/games/fishing/map.ts` `interactionNear`가 앞 칸을 먼저 보고 없으면 바라보는 방향에서 시계 방향으로 나머지 세 칸을 봐 처음 찾은 대상으로 돌아선다. `fish`·`drill`(낚시)·`furnSpot`은 앞 칸에서만 찾는다. 행동 버튼 이름표도 같은 함수를 쓴다.
- 숲 벌목(설계 `docs/superpowers/specs/2026-12-07-resource-roles-design.md` §4.1, v41): `src/games/fishing/chop.ts`(`CHOP_TREES` 숲 나무 칸 31그루 `t0`…, `chopTree`, `forestMap`(맵 모양은 그대로, 안 벤 나무만 `nodes`·벤 나무는 `stumps` → 그루터기 `node-stump`)), 행동 `chop { id }`: KST 하루 한 번 나무 +도끼 단계, 섬이 없으면 `no_isle`(화면은 "내 섬을 고르면 나무를 벨 수 있습니다"), 오늘 벤 나무 id는 `isle.gathered`. 내 섬에는 자원 칸·`gather`가 없다(옛 자리 `isleFreedSpots`는 드러나는 구역부터 풀밭, 구역 나누기는 v40 그대로). 장소마다 역할: 숲 = 나무, 폐광 = 돌·철·광물, 내 섬 = 짓고 꾸미기. 데일리 `d-gather`는 벌목(사건 `chop`), 업적 `a-gather`는 벌목 + 폐광에서 깬 물체(잡초 제외, 사건 `dig`). 벌목 나무 수를 바꾸면 `chop.test.ts`·`npm run test:gate`(농장 게이트)를 본다.
- 마을 금고(설계 `docs/superpowers/specs/2026-12-05-village-vault-design.md`): 테이블 `vault`·`vault_log`·`vault_stages_done`(RLS, RPC `vault_donate`·`vault_view`만), 적립은 `_vault_add`(직접 기부와 `_gold_move`의 한도 초과분), 충전량은 `_econ_rate_of`(곡선과 금고 바닥 중 큰 값)로만 읽는다. 단계 표 원본 `economy.ts` `VAULT_STAGES` ↔ `_economy()` `vault_stages`. 화면은 `src/platform/vault/api.ts` + 낚시 `VaultPanel.tsx`·`patron.ts`, `world`가 `ctx.donated`를 채운다. 잠금 순서의 마지막이 금고.
- 지갑(설계 `docs/superpowers/specs/2026-11-23-wallet-design.md`): 테이블 `wallets`(잔액)·`gold_ledger`(장부, `unique (user_id, reason, ref)`, 상한으로 줄기 전 금액 `raw_delta`). 골드를 바꾸는 길은 SQL `_gold_move` 하나이고, 활동 한도(설계 `docs/superpowers/specs/2026-12-03-valley-economy-design.md`: 열 `wallets.allowance`·`allowance_at`, 시간에 따라 쌓이고 하루 충전량의 `BANK_DAYS`(3)일치까지, 충전량은 `_econ_rate`가 밸리 투자액 `_econ_invest`(`game_records` 키 `econ_invest`)로 곡선에서 구한다, `allowance_at`이 null인 새 지갑의 첫 계산은 하루치, `allowance_at`은 뒤로 가지 않는다)도 그 안에서만 쓴다: 미니게임 `free`의 양수 지급은 남은 한도까지만(넘으면 0), 지속형 `world` 수입은 한도까지 전액·넘은 몫은 50%(`over_per_mille_world`)(지급 안 되는 몫과 `free`의 넘은 몫은 금고로, 위 마을 금고 줄), 지출·상금·판돈·환불·`farm`(`apply`가 `baseGold`로 돌려주는 농사 기본 수입)·`reward`(`apply`가 `rewardGold`로 돌려주는 한 번뿐인 보상, 낚시 업적 골드)는 한도를 쓰지 않는다. 기존 지갑은 배포 때 하루치로 시작한다(`allowance_at` = 배포 − 1일). 잠금 순서는 세이브·대국·대회 행 먼저, 지갑 나중. 끝난 대회 정산은 예약 작업 없이 `my_wallet()`(승인 사용자면 지갑 표시와 무관하게 앱 로드마다 `Layout`이 부름)이 부르는 `settle_due()`(끝나고 1분 지난 대회 행 `for no key update skip locked` → 지급 목록을 모아 전체 `user_id` 오름차순으로 `_gold_move`, `settled_at`). 데일리 상금은 `_contest_payouts`(리더보드 순위에서 행동 1번 이상인 사람만 다시 센 등수, `_economy()->'daily_prizes'`). 대회 참가비(`contests.entry_fee`, 0~41,000, 만들 때 고정, 데일리·숨김 게임 0만)는 참가 한 곳 `_contest_enter`가 처음 참가 때 `contest_fee`로 빼고(화면이 본 참가비가 다르면 `fee_mismatch`), 취소는 `cancel_contest`가 즉시 환불, 분배는 같은 `_contest_payouts`(0명 환불, 1·2명 1등 독식, 3명 이상 60/30/10·나머지 1등)가 정산 때 한다. 새 참가비 대회는 SQL `_wallet_enabled()`(등록부 `walletEnabled()`의 사본, `walletFlag.test.ts`가 비교)가 true일 때만 만들 수 있다 — 낚시가 지갑을 쓰면서(`20261124030000_wallet_on`) true다. 지갑 게임이 하나도 없게 되면 새 마이그레이션에서 다시 `select false`로 바꾼다
- `src/games/economy.ts` 경제 상수 원본(`REF`, `ECON_CURVE`(투자액→하루 충전량 곡선), `ECON_CALIBRATION`(0.65, 실측 보정), `econRate`, `BANK_DAYS`, `OVER_PER_MILLE_WORLD`, `allowanceNow`, `applyAllowance`, `freeGold`). 곡선·한도 모양을 바꾸면 `fishing/econCurve.test.ts`·`economyPace.test.ts`와 느린 `fishing/pace.gate.test.ts`(낚시 진행 날짜 기록, `npm run test:gate`)도 함께 본다. `econSim.ts`·`economy.ts`를 바꾸면 `npm run test:gate`를 돌린다. SQL 사본은 `_economy()`이고 `economy.test.ts`가 마이그레이션의 마지막 정의와 비교한다. 수치를 바꾸면 새 마이그레이션에서 `_economy()`(키: `daily_prizes`·`stake_max`·`fee_max`·`econ_curve`·`bank_days`·`over_per_mille_world`)를 `create or replace`한다
- `src/lib/walletStore.ts` 내 잔액 저장소(React 밖, 구독 모듈). `world` 응답 최상위 `gold`와 `my_wallet()`이 채운다. `src/platform/wallet/` 지갑 데이터 계층·헤더 배지·관리자 골드 섹션
- `supabase/migrations/` 스키마·RLS·함수, `supabase/tests/` DB 테스트, `supabase/functions/play/` 출제·판정 Edge Function, `supabase/functions/duel/` 1대1 대전 Edge Function, `supabase/functions/_shared/` 두 함수가 함께 쓰는 코드(`db.ts`)
- `scripts/tiki-taka-toe/` 티키타카토 생성기(`npm run ttt:generate` → `data/tiki-taka-toe/{conditions,condition_players,puzzles}.csv`, 직접 고치지 않는다)와 적재(`npm run ttt:load`, `DATABASE_URL` 필요). 손 입력은 `data/football/manual/nation_continents.csv`·`data/tiki-taka-toe/manual/short_names.csv`. 테이블 `ttt_conditions`·`ttt_condition_players`·`ttt_puzzles`는 클라이언트가 못 읽고, 판은 RPC `ttt_pick_puzzle(p_options)`로만 나간다(authenticated 또는 서버 호출). 데이터 갱신 절차는 아래 "티키타카토 데이터 갱신"

## 게임 추가 절차
1. `src/games/<game-id>/` 폴더 생성 (id는 영문 소문자·숫자·`-`)
2. `manifest.ts`, `logic.ts`, `logic.test.ts`, `Game.tsx` 작성 (테스트 먼저)
3. `src/games/index.ts` 등록부에 한 줄 추가, 화면 컴포넌트는 `src/games/ui.ts`(`getGameComponent`)에 등록 (`index.ts`에 넣지 않는다)
4. 새 마이그레이션(`npx supabase@2 migration new`)으로 `game_modes` 행과, 숨김 게임이면 `hidden_games` 행을 추가 (등록부 테스트 `registry.test.ts`와 일치해야 한다)
5. `hidden: true`로 PR 머지 → 미리보기·운영에서 관리자 확인
6. 문제없으면 `hidden`을 풀어 공개

게임 목록(게임 탭)은 manifest `topic`(예: 축구 게임 `topic: 'football'`)으로 구역을 나눈다. 주제 구역이 먼저, `topic`이 없으면 "다른 게임"이다. 줄에는 이름만 두고 설명(`description`)은 쓰지 않는다. 지속형 게임은 게임 탭에 두지 않는다(들어가는 길은 위 막대 「밸리」 버튼과 메인 미리보기, 2026-12-09). 대전 탭 「같은 화면」은 게임을 고르기 칸으로 고른다. 새 주제는 `src/games/types.ts`의 `GameTopic`과 `src/platform/games/sections.ts`의 `TOPIC_TITLES`에 함께 더한다.

점수로 겨루는 게임은 manifest에 `freeStats: 'score'`를 둔다. 자유 플레이 리더보드가 플레이·평균·최고만 보여 주고 최고 점수 순으로 고정되며, 홈 블록도 최고 점수를 보여 준다.
점수 상한이 10이 아닌 자유 플레이 점수 게임은 manifest `scoreMax`·`scoreDecimals`와 마이그레이션의 `game_modes.score_max`를 맞춘다 (`registry.test.ts`가 `scoreMax`와 `score_max`를 비교한다).
자유 플레이 골드는 진행 배율을 따른다(설계 `2026-12-03-valley-economy-design.md`): 지속형 게임의 `WorldLogic.econInvest`(누적 투자액, 낚시는 `src/games/fishing/invest.ts` — 장비·해금 지출과 도전과제 `freeBonusPct × CHALLENGE_VALUE_PER_PCT`)를 `world` 함수가 `game_records` 키 `econ_invest`(`ECON_INVEST_RECORD_KEY`, manifest records에 쓰지 않고 줄어들지 않게 단조로 쓴다)에 쓰고, `free_plays` 트리거 `_free_plays_gold`가 `_econ_rate`(= `econRate(0)` 이상)로 판당 금액을 곱한다. 도전과제 보너스·게임별 하루 상한은 없다(옛 `free_bonus`·`_free_bonus_pct`·`FREE_BONUS_*`·`FREE_DAILY_CAP` 폐지). 이미 쌓인 세이브는 `DATABASE_URL=… npm run econ:backfill`(psql)이 투자액을 한 번 채운다. 화면 미리 계산은 `freeGold`.
자유 플레이 점수 게임에 골드를 주려면 manifest `gold: { perPoint, playCap, minPlaySec }`과 새 마이그레이션의 고정 형식 한 줄 `update public.game_modes set gold_per_point = X, gold_play_cap = Y, min_play_sec = Z where game_id = '…';`을 맞춘다(`registry.test.ts`가 비교, 없으면 지급 없음). 수치는 `src/games/<id>/gold.test.ts`로 실측한 한 판 간격·평균 점수(출처 주석)에서 기준 플레이 시간당 골드가 `econRate(0)`(Missing 11은 × `FREE_QUIZ_PAY_SCALE` 0.5, 후알야는 × `FREE_WYA_PAY_SCALE` 0.35, 네온 라이더는 × `FREE_RIDER_PAY_SCALE` 0.5) ±20%, 기준 한 판은 600 미만(`FREE_AVG_PLAY_MAX`), `playCap`은 기준 한 판의 5배(10 단위)이되 3000 이하(`FREE_PLAY_CAP_MAX`), `minPlaySec`은 모든 게임 `FREE_MIN_PLAY_SEC`(3초, 하루 총액은 활동 한도가 막으므로 동시·스크립트 판만 막는다. 빨리 맞힌 판을 깎지 않게 실측 간격으로 정하지 않는다), 봇이 있으면 봇 평균 점수도 검사한다. 옵션 하나를 기본값이 아닌 값으로 고른 판을 깎으려면 manifest `gold.optionScale: { option, pct }`와 고정 형식 한 줄 `update public.game_modes set gold_scale_option = '…', gold_scale_default = '<그 옵션의 manifest default>', gold_scale_pct = N where game_id = '…';`을 맞춘다(판당 금액(playCap 뒤)에 N%, 진행 배율 전, 화면은 `goldScaled`. 후알야: 리그를 고르면 40%). 지급은 `free_plays` 트리거가 하고 같은 사람의 다른 자유 플레이와 `min_play_sec` 안에 겹친 판은 0이며, 숨김·`free = false` 게임은 주지 않는다.

대전(1대1) 게임은 다음이 다르다 (설계 `docs/superpowers/specs/2026-11-01-duel-platform-design.md`):
- manifest에 `category: 'duel'`, `modes`는 모두 false, `duel: { turnSeconds, sameScreen }`. 로직은 `DuelLogic`(`src/games/types.ts`).
- 등록은 `src/games/index.ts`의 `duels`, 화면은 `src/games/ui.ts`의 `getDuelComponent`(`DuelGameProps`).
- 마이그레이션에 `game_modes` (false, false, false) 행과 숨김이면 `hidden_games` 행.
- 판돈(`duel_matches.stake`, 0~41,000, 숨김 게임 0만, 지갑 게임이 없으면 함수가 0만 받음)은 `duel` 함수가 `create`·`join`에서 `duel_stake`로 맡기고, 지급·환불은 트리거 `_duel_settle_stakes` 한 곳(`status`가 `finished`/`void`로 바뀔 때, 장부 기준). 대국을 끝내거나 무효로 만드는 새 길을 더해도 `status` update만 하면 된다. 참가는 화면이 본 `stake`를 보내고 다르면 409 `stake_mismatch`.
- `timeoutAction`은 아직 보이지 않은 무작위 결과에 기대지 않는 "다음 행동 하나"를 돌려준다. 서버가 턴이 넘어갈 때까지 반복 호출한다.
- 선택 기능: `apply`의 다섯째 인자 `now`(ms, `duel` 함수는 서버 시각·한 화면 대전은 `Date.now()`)로 시간제 규칙을 만들 수 있고, `turnSecondsFor(state, seat, base)`가 있으면 `duel` 함수가 다음 차례 마감을 그 초(1~base×3)로 잡는다.
- `duel.prepare`(선택)는 대국 시작 때 DB에서 판 같은 준비 값을 받는 RPC 이름이다(`^[a-z_]+$`, 인자 `p_options jsonb`, `authenticated`에 실행 권한). `duel` 함수가 시작 트랜잭션에서 `select public.<prepare>(options)`를 불러 그 결과를 `DuelLogic.init(rng, options, prepared?)`의 세 번째 인자로 넘기고, 한 화면 대전 페이지는 `supabase.rpc(prepare, { p_options })`로 같은 값을 받는다. 호출이 실패하거나 null을 돌려주거나 결과 모양이 틀려 `init`이 던지면 409 `prepare_failed`(같은 트랜잭션 롤백). 한 화면 대전은 manifest `options`를 먼저 고르게 하고(`src/platform/duel/OptionSelects.tsx`, 대국 만들기와 공용) 그 설정으로 준비·`init`한다. `DuelLogic.view(state, viewer, ended?)`의 `ended`는 대국이 끝났는지(status가 active가 아님, 같은 화면은 `result.over`)이고, 거절 이유 `error`가 영문 코드(`^[a-z0-9_]+$`)가 아니면 화면에 그대로 뜬다. 준비 값이 필요 없는 게임은 두지 않는다(티키타카토: `ttt_pick_puzzle`)

펨트랩(가칭 `fem-trap`, 화면 이름은 `src/games/fem-trap/manifest.ts`의 `name` 한 곳, 설계 `docs/superpowers/specs/2026-12-09-trap-party-design.md`, 계획 `docs/superpowers/plans/2026-12-09-fem-trap.md`)은 멀티 방(2~5명) 파티 플랫포머이고 판 하나가 매치 전체다. 서버 `logic.ts`는 끝에 각자 보낸 최종 점수표(`{ scores, rounds }`)를 대조해 과반이 같은 표로 순위(`ticks = 목표 + 40 − 총점`)를 정하고 과반이 없으면 무효다. 고르기·배치·달리기는 브라우저끼리: `session.ts`(방장 = 연결된 가장 작은 좌석, 사건 `seq` 순서, 심장 박동 3.5초로 끊김 판단·승계 때 `snap`), `match.ts`(사건 적용·라운드 점수, 무작위는 서버 씨앗), `physics.ts`(정수 sub 좌표 결정적 물리, 각 화면이 모든 좌석 입력 RLE를 재생해 결과를 정한다). 혼자 연습은 manifest `multi.practice` → 게임 탭 「혼자 연습」 줄 → `/play/:game/practice`(`MultiPracticePage`). 물리·점수·사물·맵을 바꾸면 `logic.version`을 올리고 `multi` 함수를 다시 배포한다(화면만 바뀌어도 판 중간 사람과 규칙이 어긋나므로 버전을 올린다). id를 바꾸려면 폴더 이름·manifest `id`·`src/games/ui.ts` 등록 키·마이그레이션의 `game_modes`·`hidden_games` 행을 함께 바꾼다.

스틱맨 배틀(`stickman-battle`, 설계 `docs/superpowers/specs/2026-12-08-stickman-battle-design.md`)은 턴제 대전이지만 행동 하나가 걷기 입력 기록 + 무기 + 정수 조준 벡터이고, 서버 `apply`가 `physics.ts`의 결정적 물리(1/60초, 사칙연산·`Math.sqrt`만, `sin`·`cos`·`atan2`·`pow` 금지)로 다시 돌려 판정한다. 화면은 같은 `TurnSim`으로 걷기를 기록하고 상대 행동(`view.last`)을 재생한다. 물리·맵 수치를 바꾸면 `logic.version`을 올리고 `duel` 함수를 다시 배포한다.

Two player football(`two-player-football`, 설계 `docs/superpowers/specs/2026-12-08-two-player-football-design.md`): 원판을 새총처럼 튕기는 턴제 축구. 행동은 자유 배치 진형 `{ formation: 5개 자리 }`(서버 `formations.ts` `validLineup`, 화면 `LineupEditor.tsx`)·슛 `{ piece, dx, dy }`(정수 당긴 벡터)·쉬기 `{ pass }`이고 서버 `apply`가 `physics.ts`(결정적: 사칙연산·`Math.sqrt`만, 1/120초 고정 걸음)를 멈출 때까지 돌려 자리를 확정한다. 화면은 `view.last`의 `from`에서 같은 물리를 다시 돌려 애니메이션한다. 물리 수치·진형을 바꾸면 `logic.version`을 올리고 `duel` 함수를 다시 배포한다. 같은 화면 대전은 `DuelGameProps.local`로 경기장을 뒤집지 않는다. v3(설계 `2026-12-09-two-player-football-teams-time-design.md`): 국가대표 팀 13개(`teams.ts`, 능력치 에임·파워·시간 각 1~5·합 9, 단계 폭은 좁게), 득점 뒤 양쪽 다시 배치(`phase: 'place'`), 옵션 `goals`의 `t3`·`t5`는 시간제(동점이면 골든골). 플랫폼 공용 기능 `DuelLogic.apply(…, now)`(서버 시각)·`turnSecondsFor`(좌석별 차례 시간)를 쓴다.

실시간 대전(레이싱, 설계 `docs/superpowers/specs/2026-11-28-duel-racer-design.md`)은 다음이 더 다르다:
- manifest `duel.realtime: { raceSeconds, startDelaySec }`가 있으면 실시간 대전이다(레이싱 `duel-racer`, 2026-11-29 공개 `20261129114314_duel_racer_public.sql`). 플랫폼은 이 값으로만 가른다(게임 id 분기 금지). `turnSeconds`의 하나뿐인 선택지가 대국 마감(출발 지연 + 경주 + 보고 유예, 레이싱 965초: 경주 시간 제한은 없고 15분은 서버 마감용 안전 상한)이고, 출발 = 대국 시작 + `startDelaySec`. `sameScreen: false`.
- 결과는 `duel` 함수 `{ action: 'report', match_id, payload }`(로직 `DuelLogic.report`, 차례·`action_no` 검사 없음). 같은 좌석 두 번째 보고 등 로직 거절은 409 그 코드, 턴 게임이면 409 `not_realtime`, 실시간 게임에 `move`는 409 `realtime_only`. 마감이 지나면(`tick`·`report`) 보고하지 않은 좌석마다 `reportTimeout`(미완주)을 대신 보고하고 그 좌석도 moved로 친다(출발 뒤 끊김·이탈 = 미완주 패). `result()`의 `void: true`(엇갈린 기록·둘 다 미완주)면 무효(판돈 환불).
- 화면은 `src/games/ui.ts`의 `getRealtimeComponent`(`RealtimeGameProps`: `practice` 또는 `match`). 혼자 연습은 `/duel/practice/:game`(`DuelPracticePage`), 대전 홈의 "혼자 연습" 패널이 연다. 대국은 `DuelMatchPage`가 `match` 모드로 띄우고 연결 `src/platform/duel/realtime/peer.ts`(`openLink`: 채널 `duel-rt:<id>`로 WebRTC 신호 → DataChannel, 4초 안에 안 열리면 브로드캐스트 대체 경로 10Hz, `urgent`는 상한 없이)를 넘긴다. 경주 상태는 Supabase로 보내지 않는다(대체 경로만). 터치 기기(`pointer: coarse`)에서는 게임 화면이 위 2/3 화면·아래 1/3 버튼으로 바뀐다(레이싱 `RacerGame`).
- 레이싱 차는 7대(`src/games/duel-racer/constants.ts` `CARS`: 이름·성능(최고속·가속·조향·니트로)·배기구 자리·원작자). 그림은 `public/racer/cars/<id>.glb`(원본 Sketchfab PS1/GT2풍 모델을 m 단위·+z 앞·땅 y=0·바퀴 노드 `wheel_FL/FR/RL/RR`(축 중심)로 맞춰 내보낸 생성 파일, 직접 고치지 않는다). 원작자 표기 `creditOf`를 레이스 화면에서 지우지 않는다. 무게는 모두 `CAR_MASS`(대국 충돌이 같은 질량을 가정). 친선 대국은 아무 차(출발 전 `setMatchCar`, hello 패킷으로 상대에게 알림), 랭크 대국은 `RANKED_CAR` 고정(플랫폼이 `match.rated`를 넘긴다). 차 성능을 바꾸면 `cars.test.ts`(서로 압도하지 않음·점수 ±0.5·좁은 성능 폭)를 지킨다. 드리프트(Space, 마리오카트식 미니 터보)는 `physics/car.ts` `stepDrift`, 손맛 값은 `physics/tune.ts`(`DRIFT_DEFAULTS`, 사용자가 슬라이더로 맞춘 값. 조정 패널은 공개 때 뺐고 연습·대국 모두 기본값). 기본값을 바꾸면 `logic.version`을 올린다. 니트로 불꽃은 `render/flames.ts`. 가장 빠른 차의 니트로 없는 최고속이 190km/h다(`cars.test.ts`). `touge`(산악 헤어핀)는 굽이가 많은 고난도 맵이다. `flat`(평지)은 연습 메뉴 전용(`PRACTICE_COURSE_IDS`, 대국 맵 아님)인 아무것도 없는 넓은 평면이다. 레이스 시간 제한은 없고 `RACE_SECONDS`(15분)는 서버 마감용 안전 상한이다. 미니맵은 `render/minimap.ts`. 운영 맵은 낮은 벽이 없다(`walls: false`): 도로 밖 땅 상자(`ground`)는 잔디라 느려지고(`OFFROAD_SPEED`), 가장자리 8m 밖·도로 아래로 떨어짐·지름길 아닌 다른 구간은 `OFF_COURSE_SECONDS` 뒤 진행한 자리로 돌아온다(`race.ts`). 일부러 둔 지름길만 `course.skips`에 적는다
- 레이싱 맵은 `src/games/duel-racer/course/`(등록부 `index.ts`, 공용 도구 `build.ts`, 이름 `COURSE_NAMES`). 시가지·협곡은 도로 옆 건물·바위 상자(`edgeBoxes`, CourseBox kind `building`/`rock`)가 벽이고 콜라이더다(`walls: false`, 밑에 `ground` 상자). 맵마다 그림 분위기는 `render/themes.ts`. 새 맵은 `courses.test.ts`(형식·건물이 도로를 침범하지 않음)와 `drive.test.ts`(자동 운전 `autopilot.ts`로 끝까지 달림)를 통과해야 한다. 대국 맵은 manifest 옵션 `course`(무작위 포함)를 `logic.init`이 정해 상태(view)에 담고, `DuelMatchPage`가 실시간 화면에 `view`로 넘긴다. 맵·옵션·로직을 바꾸면 `duel` 함수를 다시 배포한다.
- 레이싱 대국 세션은 `src/games/duel-racer/match.ts`(서버 시각 따라잡기, 상대 유령·충돌 `physics/opponent.ts`, 패킷 `net/codec.ts`). 판정 로직(`logic.ts`)을 바꾸면 `duel` 함수를 다시 배포한다.
- `src/games/duel-racer/`: Deno가 번들하는 `manifest.ts`·`logic.ts`·`constants.ts`는 `three`·Rapier·`physics/`·`render/`를 import하지 않는다. 물리(Rapier, `physics/`)·장면(Three, `render/`)·레이스(`race.ts`)는 `RacerGame.tsx`가 동적 `import()`로만 불러 메인 번들에 들어가지 않는다. 수치는 `constants.ts` 한 곳. 코스는 `course/`(neon-1은 제어점을 펴서 3,400m로 맞춘 고가 도로).

상점 품목 추가(설계 `2026-11-24-neon-rider-cars-design.md` §7·§10): 게임 옵션 하나를 상점 품목으로 팔려면 manifest 그 옵션에 `shop: true`, `Manifest.shop: { option, items: [{ id, price }] }`(items는 옵션 choices와 같은 id 집합, 가격 0은 모두가 가진 기본 품목)을 둔다. 마이그레이션에는 고정 형식 `insert into public.shop_items (game_id, item_id, price) values (…);` 한 문장을 쓰고, 가격을 바꿀 때는 새 마이그레이션에 `update public.shop_items set price = N where game_id = '…' and item_id = '…';`을 쓰고 manifest도 함께 바꾼다(`registry.test.ts`가 마이그레이션 최종 상태와 비교, 품목 삭제는 다루지 않는다). 구매·장착·목록은 RPC `buy_item`(화면이 본 가격을 보내고 다르면 `price_mismatch`)·`equip_item`·`my_items`만이고 지갑은 `_gold_move` reason `shop`(지출이라 활동 한도와 무관)으로만 바뀐다. 경쟁 모드(데일리·대회·대전)는 `pinShopOptions`(play·duel 함수가 부른다)로 `shop` 옵션을 manifest `default`에 고정해 산 품목이 들어가지 않게 한다. 품목을 만지면 `play`·`duel` 함수를 다시 배포한다.

지속형(world) 게임은 대전과 비슷하게 추가한다:
- manifest에 `category: 'world'`, `modes`는 모두 false, 필요하면 `records: [{ key, label, unit? }]`(프로필 "기록" 탭이 이 선언과 RPC `user_records`만으로 그린다). 로직은 `WorldLogic`.
- 메인 미리보기를 그리려면 manifest `preview: true` + `src/games/ui.ts`의 `getWorldPreview` 등록(`WorldPreviewProps`). 미리보기에 서버 값이 필요하면 `WorldLogic.previewData`(키마다 `game_records` 행, records·avatar·econ_invest 키와 겹치면 안 된다). 등록부 테스트가 둘을 함께 검사한다.
- 등록은 `src/games/index.ts`의 `worlds`, 화면은 `src/games/ui.ts`의 `getWorldComponent`.
- 마이그레이션에 `game_modes` (false, false, false) 행과 `hidden_games` 행.
- 골드는 세이브에 두지 않는다. 지갑을 쓰는 게임은 logic에 `wallet: true`를 두고 `ctx.gold`(잔액)를 읽어 지출을 검사한 뒤 `apply`의 `gold`(정수 증감)로 돌려준다. 옛 세이브의 골드는 `legacyGold`가 한 번 지갑으로 옮긴다(reason `migrate`). 활동 한도는 게임이 몰라도 된다(핸들러가 `gold_capped`를 응답에 넣고 `WorldPage`가 알린다). 한도를 쓰지 않는 기본 수입은 `apply`가 `baseGold`로(장부 reason `farm`), 업적 같은 한 번뿐인 보상은 `rewardGold`로(장부 reason `reward`, 같은 행동의 지출과 상계하지 않는다) 돌려주고, 한도를 늘리는 투자 지표는 `WorldLogic.econInvest`로 낸다. 잔액이 바뀐 world 응답 뒤에는 `WorldPage`가 지갑(`my_wallet`)을 다시 읽는다.
- 남에게 보여 줄 값이 있으면 `WorldLogic.publicView`를 둔다. `world` 함수의 `{ game, action: 'visit', owner }`가 주인 세이브를 잠그지도 쓰지도 않고 migrate만 해서 이 값만 돌려준다(가방·지갑 같은 개인 값은 넣지 않는다). 그 게임 기록 키가 있는 사람 목록은 RPC `world_players(p_game, p_key)`.
- 접속 방·프레즌스의 장소 값은 지역 id 또는 주인 있는 장소 `isle-<주인 id 하이픈 없는 32자>`·`farm-<주인 id 32자>`(48자 이하, `src/platform/world/presence.ts`의 규칙). 낚시는 `src/games/fishing/isle.ts`의 `placeKey`·`placeName`.

## 마을회관 그림 (`fishing`)
- 회관 외관·1층 실내·2층 전시관 배경은 `python3 scripts/build-hall-art.py`가 `scripts/hall-art/{exterior,interior,gallery}.py`로 그려(실내 공용 도구 `hallkit.py`: 입체 3/4 벽 4띠·줄눈 바닥·그늘) `src/games/fishing/hallArt.ts`를 만든다(생성 파일, 직접 고치지 않는다). 그림을 바꾸면 이 명령을 다시 돌린다.
- 2층 전시관(`maps/hall2.ts`, 지역 `hall2`)은 서버 areas에 없고 화면 `openedOf`가 기능 플래그 exhibit로 연다. 1층과 같은 42×18칸이고 오른쪽 엘리베이터·계단 구역(x35~)은 1층과 칸·벽·그림이 같다(gallery.py가 interior.py 그림을 그대로 쓴다). 계단은 상호작용이 아니라 출구(`HALL_STAIRS`, 걸어 들어가면 다른 층 같은 자리), 엘리베이터는 층 선택(`HALL_ELEVATOR_ENTRY`). 받침대·확장 구역 좌표(`HALL2_PEDESTALS`·`HALL2_WINGS`)는 그림(gallery.py)과 함께 맞추고, 전시 물고기·공사 테이프는 `scene.ts` `drawGallery`가 덧그린다.
- 회관 맵(`maps/hall.ts`)은 행으로 걷기만 정하고(F 바닥, Y 벽·가구), 방 유리벽은 `walls`(칸 사이 모서리), 상호작용은 `fixtures`로 둔다. 그림과 좌표를 함께 맞춘다.
- 명예의 전당 데이터는 RPC `hall_of_fame`과 플랫폼 `src/platform/world/hallOfFame.ts`(게시판). 지속형 게임 화면은 `WorldGameProps.onOpenGames`로 게임 목록에 갈 수 있다.

## 낚시 데이터 갱신 (`fishing`)
- 내 섬(`isle.ts`·`maps/isle-*.ts`)의 행·`NODE_SPOTS`(v41부터는 옛 자원 칸 자리, 구역 계산에서 빼는 칸)·`SMALL_CLUSTER`를 바꾸면 세이브의 `cleared`(치운 구역 수)가 가리키는 칸이 바뀐다. `isle.test.ts`의 고정 스냅숏이 깨지면 그냥 갱신하지 말고, `logic.version`을 올리고 `migrate`로 옛 세이브를 맞춘 뒤 `world`를 다시 배포한다.
`src/games/fishing/data.ts`(어종·낚싯대)나 `logic.ts`를 바꿔 결과가 달라지면:
1. `logic.ts`의 `logic.version`을 올린다.
2. `migrate`가 옛 버전 세이브를 읽는지 `logic.test.ts`에 테스트를 추가한다 (세이브는 서버에 계속 남아 있다).
3. `world` Edge Function을 다시 배포한다 (`npx supabase@2 functions deploy world --no-verify-jwt`, `docs/deploy-checklist.md` "낚시 배포"). 함수가 `src/games/**` 로직·데이터를 함께 번들하므로 Vercel만 배포하면 서버 판정은 옛 데이터로 남는다 (후알야 데이터와 `play`의 관계와 같다).
4. 새 물·땅 칸 종류나 키 큰 물체(나무 등)를 더하면 `src/games/fishing/shore.ts`의 분류(고정·walkwet)와 발밑 표(`footprintAt`)도 함께 고친다. 물가 그림과 걷기 판정이 같은 물 정도 값을 쓴다(`shoreWalk.test.ts`가 모든 맵의 걷는 칸을 본다). 건물(`B`)은 외관 그림(`buildingSprite`)의 불투명 픽셀로 막으므로, 건물 그림을 바꾸면 걷는 범위도 바뀐다.
4. 장비·해금 가격이나 판매가를 바꾸면 진행 속도(하루 1시간 약 25일, 21~31일, 설계 `2026-11-25-fishing-species-expansion-design.md`)를 다시 잰다: `src/games/fishing/econSim.ts`가 판매 마릿수 감쇠(`data.ts` `SELL_DECAY`)로 재고, `fishing/gold.test.ts`의 기록 값·날짜 검사가 통과해야 한다. 낚시 판매 수입(`world`)은 활동 한도를 쓴다(한도까지 전액, 넘은 몫 50%). 느린 진행 날짜 기록은 `fishing/pace.gate.test.ts`이고 `npm run test:gate`로 돌린다.
7. 데일리 과제·업적(v31, 설계 `2026-11-28-fishing-daily-achievements-design.md`): 사건 추출 `goalEvents.ts`(행동 전후 차이만 본다, 행동 함수는 건드리지 않는다), 통계 `stats.ts`, 데일리 `daily.ts`(보상은 어분·미끼·재료만, 뽑기는 행동 뒤에 서버 난수로), 업적 `achievements.ts`(골드는 행동 `gold`와 따로 `rewardGold`로 내서 활동 한도 밖 reason `reward`로 장부에). 새 행동의 사건이 필요하면 `goalEvents`에 더한다. 업적 표를 바꾸면 `goals.test.ts`의 골드 합계도 고친다. 기존 시험은 업적을 다 받은 상태(`DONE_ACHV`)로 돌려 업적 보상이 끼어들지 않게 한다.
6. 경제 기능(경제 설계 `2026-11-27-fishing-economy-design.md`, v27~): 규칙·가격은 `src/games/fishing/research.ts`, 새 행동은 `ECONOMY_FLAGS`가 켜져야 동작한다(2026-11-28부터 운영 값 모두 true, `econOn.test.ts`가 지키고 끄는 길은 `econOff.test.ts`가 본다). 값을 바꾸면 `world`를 다시 배포한다.
5. 골드는 지갑에 있다(logic.version 14부터, `wallet: true`). 새 골드 행동은 `ctx.gold`로 검사하고 `apply`의 `gold`로 증감을 돌려준다. 세이브(`State`)에 골드를 두지 않는다. `world`를 v14 아래로 되돌리지 않는다(`docs/deploy-checklist.md` "지갑 켜기").

## 커리어 퀴즈 데이터 갱신 (`career-quiz`)
1. 문제 명단은 `data/football/manual/career_quiz.csv`(`player_id,tier,name`). 1군만 남기는 규칙의 예외는 `manual/career_quiz_first_teams.csv`·`career_quiz_reserve_teams.csv`·`career_quiz_hide.csv`. 클럽 짧은 영문 이름 직접 지정은 `career_quiz_club_names.csv`.
2. `npm run football:career-quiz` → `src/games/career-quiz/data.ts` 재생성 (직접 고치지 않는다). 1군 경력이 없거나 경력이 같은 다른 선수(인지도 50 이상)가 있으면 실패한다.
3. 출제 풀이 바뀌므로 `logic.version`을 올리고 `play` 함수를 다시 배포한다 (후알야와 같다).
4. 답 검색은 DB `football_search`라서, `data/football/`이 바뀌면 운영 DB에 `npm run football:load`도 한다. 설계 `docs/superpowers/specs/2026-11-25-career-quiz-design.md`

## 로직 버전 규칙
- 버전은 `src/games/<game-id>/logic.ts`의 `logic.version`이다 (manifest 아님). 설계 §4.5 기준.
- 판정·채점·문제 선택 결과가 달라지는 변경은 `logic.version`을 올린다. 불확실하면 올린다.
- 출제 당시 버전이 데일리·대회 기록(`contest_items`, `attempts`)과 `free_plays`에 저장된다.
- 진행 중 기록의 버전이 현재와 다르면 서버가 그 기록을 그 시점 점수로 확정(포기 처리)하고 409 `version_changed`를 돌려준다. 화면에는 "규칙이 바뀌어 이 문제는 종료됐습니다"가 뜬다.
- 새 버전은 이전 버전이 출제한 퍼즐 형식도 읽을 수 있어야 한다 (출제 후 배포된 규칙으로 늦게 시작한 사람이 풀 수 있음). 설계 §4.2, §4.5.
- 규칙 변경은 진행 중인 데일리가 적은 새벽(KST)에 배포하는 것을 권장한다.
- `logic.ts`는 순수 함수만, 외부 의존 없음. 상대 import에는 `.ts` 확장자를 명시한다 (Deno 호환).

## 팔레트 추가
1. `src/app/palettes.ts`에 다크·라이트 묶음을 추가한다.
2. 새 마이그레이션으로 `profiles_palette_check` 목록을 갱신한다.
3. `npm test`의 대비·목록 테스트가 통과해야 한다.

FM 스킨(`fm23`·`fm24`·`fm27`, 설계 `docs/superpowers/specs/2026-11-29-fm-skins-design.md`)은 팔레트 값으로 저장하는 다크 전용 팔레트(`SKIN_IDS`, `light: null`)다. 화면 모드는 `effectiveMode`가 다크로 정하고(저장된 `appearance`는 그대로), `appearance.ts`·`index.html`이 `<html data-skin>`을 붙이면 `theme.css`의 `:root[data-skin=…]` 블록이 머리글·판·표·탭 모양을 바꾼다. 스킨 규칙은 플랫폼 껍데기에만 두고 게임이 함께 쓰는 `.btn`·`.card`·`.input` 모양은 바꾸지 않는다(`skins.test.ts`가 막는다, 머리글 `.valley-btn`만 예외). 스킨별 `--skin-*` 색은 `skins.test.ts`가 대비를 잰다.

## Missing 11 데이터 갱신 (`missing-11`)
1. 손으로 고치는 원본은 `data/missing-11/matches.csv`·`lineups.csv`(국적 보정은 `nations_override.csv`). status는 `verified`/`unverified`/`excluded`이고 `excluded`는 한쪽 팀을 출제하지 않는다(CSV 줄은 보존).
2. `npm run football:missing-11`(정식, 검증 통과 필요. 작업 중에만 `-- --draft`) → `src/games/missing-11/data.ts` 재생성 (직접 고치지 않는다).
3. 출제·판정이 바뀌면 `logic.version`을 올리고 `play` 함수를 다시 배포한다 (`npx supabase@2 functions deploy play --no-verify-jwt`).
4. 난이도(쉬움·보통·어려움, 팀마다): 선수 위키 문서 수 `data/missing-11/sitelinks.csv`(`npm run football:missing-11-sitelinks`로 다시 받는다, 선수가 바뀌면 필수) → 생성기가 팀 점수(ln(1+문서 수) 평균)로 출제 팀을 3등분하고 `tier_override.csv`(`match_id,side,tier,note`)가 덮는다. 재수집·보정으로 등급이 바뀌면 `logic.version`을 올린다. 설계 `docs/superpowers/specs/2026-12-01-missing-11-difficulty-design.md`
5. 절차 세부와 출처 기록은 `data/missing-11/README.md`.

## 티키타카토 데이터 갱신 (`tiki-taka-toe`)
1. 축구 데이터가 바뀌면 `npm run football:seasons` → `npm run football:honours` → `npm run ttt:generate` 순서로 돌려 `data/tiki-taka-toe/*.csv`를 다시 만들고 커밋한다. 축구 적재는 빠진 선수를 지우지 않고 `retired`로 표시하므로 FK로 실패하지 않는다 — 다시 생성하기 전까지 그 선수는 계속 정답으로 남으니, 축구 데이터를 갱신하면 꼭 다시 생성한다.
2. 머지 뒤 운영 DB에 마이그레이션을 적용하고 `DATABASE_URL='…' npm run ttt:load`로 통째 교체 적재한다 (축구 적재가 먼저). 로컬 확인은 `scripts/db-up.sh`의 `TEST_DB_URL`로 `football:load` → `ttt:load`.
3. 판정 규칙(logic)이 바뀔 때만 `logic.version`을 올린다. 데이터만 바뀌면 올리지 않는다.
4. 정답에서 빠진 선수(위키데이터 경력 날짜 없음)는 `npm run football:gaps` 보고서 → `data/football/manual/spells.csv`(+ 없는 선수는 `manual/legends.csv`, `npm run football:add-players`) → `football:seasons` → `football:honours` → `ttt:generate` (`data/football/README.md` "빠진 경력 보정").
5. 선수 이름은 화면에 영어(`name_en`)로만 보인다(검색·칸·예시·동료 머리칸 `"<영어 짧은 이름>의 동료"`, 짧은 이름 예외는 `short_names.csv`의 `short_en`).

## 데이터 갱신 (후알야 `who-are-ya`)
1. FotMob 스쿼드를 다시 수집해 `data/fotmob_squads.json`을 바꾼다.
2. `python3 scripts/build-wya-data.py` → `src/games/who-are-ya/data.ts` 재생성 (직접 고치지 않는다).
   - '쉬움'은 시장가치 3,000만 유로 이상이 기본이고, `scripts/wya_easy.py`의 수동 명단(`EASY_IN`: 값은 낮아도 축구팬이면 알 만한 선수, `EASY_OUT`: 값만 높고 덜 알려진 선수. 경계 예시는 파일 머리말)으로 바로잡는다. 갱신 때 새로 3,000만을 넘긴 선수와 이적·은퇴를 보고 명단을 함께 고친다.
3. 출제 풀·판정이 바뀌므로 `src/games/who-are-ya/logic.ts`의 `logic.version`을 올린다.
4. `npm test && npm run typecheck && npm run build` 후 PR → 진행 중 데일리가 적은 새벽(KST)에 배포.
5. `play` Edge Function을 다시 배포한다 (`npx supabase@2 functions deploy play --no-verify-jwt`, `docs/deploy-checklist.md` §3). 함수가 data.ts를 함께 번들하므로 Vercel만 배포하면 서버 판정은 옛 데이터로 남는다.

## 배포
- 원격 배포 절차(DB push, 함수, Vercel, 첫 관리자, 수동 확인, 머지)는 `docs/deploy-checklist.md`를 따른다.

## 커밋·PR 규칙
- main은 보호 브랜치. 작업 브랜치 → PR → Vercel 미리보기 확인 → 머지.
- 커밋 메시지는 `type: 내용` 형식(`feat`, `fix`, `chore`, `docs`, `test`), 한국어 가능.
- 푸시 전에 `npm test && npm run typecheck && npm run build`.
- DB 변경은 `supabase/migrations/` 마이그레이션 파일로만. 대시보드에서 스키마를 직접 바꾸지 않는다.
- 새 마이그레이션은 `npx supabase@2 migration new <이름>`으로 만든다(파일 이름이 `YYYYMMDDHHMMSS_<이름>.sql` 타임스탬프). 번호(`0011_…`)를 직접 붙이지 않는다 — 두 사람이 동시에 만들어도 겹치지 않게. 이미 운영에 적용된 `0001`~`0010`은 이름을 바꾸지 않는다(이름순 정렬에서 타임스탬프보다 앞). 주의: 대전 마이그레이션(`20261101020000`~`20261101020200`)은 KST 시각으로 이름을 붙여 UTC보다 9시간 앞서 있다. 2026-11-01 11:03 KST 전에 `migration new`로 만든 파일은 이들보다 앞 이름이 되므로, 그때까지는 이름을 `20261101020300_<이름>.sql`처럼 그 뒤 시각으로 직접 고친다.

## 금지 사항
- 비밀값 커밋 금지 (`.env`, `.env.local`, 키, `PLAY_SECRET`). 예시는 `.env.example`만.
- 플랫폼 코드에 게임별 분기 금지. 게임마다 다른 점은 manifest·등록부로 푼다.
- 골드는 `_gold_move`로만 바꾼다. `wallets`·`gold_ledger`를 직접 update/insert하지 않는다(테스트 픽스처 제외).
- 화면에 보이는 화폐 단위는 `JWD`다("1,234 JWD", "JWD가 부족합니다"). 코드·DB·장부의 이름(gold, wallet)은 그대로 둔다.
- 화면 문구의 설명·안내·알림·오류는 합니다체(「~입니다」「~합니다」「~했습니다」, 묻는 말은 「~하시겠습니까?」)로 쓴다. 해요체(「~해요」「~예요」)와 해라체(「~한다」「~이다」)는 쓰지 않는다. 부탁은 「~해 주세요」「~하세요」를 그대로 쓰고, 버튼·이름표처럼 짧은 명사형은 그대로 둔다. 게시판 가이드북도 같다(「ONLYFMS/역사」는 나무위키식 서술이라 예외). 코드 주석·테스트 이름은 해당 없음
- 모든 화면 문구는 한국어, 모바일 우선. 색은 theme.css·src/app/palettes.ts 토큰만 쓴다 (후알야 카드 내부·킷 색, 양치 캔버스 내부 색, 볼 런·몰래 수능 3D 장면 내부 색, 레이싱 3D 장면 내부 색과 차 색 고르기 단추 색(`CAR_COLORS`), 네온 라이더 캔버스 내부 색, 스틱맨 배틀 캔버스 내부 색(`src/games/stickman-battle/Game.tsx` 팀 색·지형·하늘·물), 펨트랩 캔버스 내부 색과 캐릭터 색(`src/games/fem-trap/draw.ts` `JELLY`, 점수 칩·상자 칸의 색 점), Two player football 캔버스 내부 색(`src/games/two-player-football/draw.ts`)과 팀 유니폼 색(`teams.ts`, 배치판 원판), 낚시 캔버스 내부 색, Missing 11 유니폼 색(데이터 킷 hex, `src/games/missing-11/pitch.ts`의 GK 후보·등번호 색), 낚시 캔버스 위 게임 안 글상자(안내 줄·알림·잡은 결과·이름표·말풍선·터치 행동 버튼)와 게임 창(`.fish-panel`)·위 상태 줄·아래 메뉴 줄의 `--px-*` 어두운 나무 상자 팔레트(창·줄 안에서는 `fishing.css` "밸리 UI"가 토큰 이름을 `--px-*` 값으로 다시 묶는다)와 픽셀 글꼴 갈무리(`src/games/fishing/fonts/`, SIL OFL 1.1) 예외). 문구 예외는 네온 라이더 착지 감탄 문구(영어 소문자) 하나뿐이다.

## 비밀값 위치
- Vercel: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (공개용 키)
- Supabase Edge Function 시크릿: `PLAY_SECRET`, `TURN_KEY_ID`·`TURN_KEY_API_TOKEN`(Cloudflare TURN 키, turn 함수), `SUGGEST_WORKER_TOKEN` (제안 워커 토큰. 워커 예약 작업은 환경 변수나 맥의 `.env.local`에서 읽는다)

## 개발 환경
- `npm run dev`, `npm test`, `npm run typecheck`, `npm run build`
- 네온 라이더의 `sim.ts`·`collide.ts`·`pieces.ts`·`constants.ts`를 바꾸면 푸시 전에 `npm run test:gate`(느린 통과 게이트 `*.gate.test.ts`, 기본 `npm test`에서는 빠진다)도 돌린다. `src/games/economy.ts`·`fishing/econSim.ts`를 바꿀 때도 같다(`fishing/pace.gate.test.ts`). 폐광 `mine/data.ts`·`gen.ts`·`sim.ts`를 바꿀 때도 같다(`mine/supply.gate.test.ts`).
- DB 테스트: `npm run db:test` (`scripts/db-test.sh`, 로컬 Postgres + Supabase shim). Docker가 있는 머신에서는 로컬 스택에 `npx supabase test db`가 동일한 역할이다.
- Edge Function 테스트: `npm run fn:test` (`scripts/fn-test.sh`: `scripts/db-up.sh`로 임시 Postgres를 띄우고 `deno test`로 `supabase/functions/play/`, `supabase/functions/duel/`, `supabase/functions/suggest/`, `supabase/functions/world/`를 돌린 뒤 `scripts/db-down.sh`). Deno 경로는 `DENO` 환경 변수로 바꿀 수 있다.
- 게임 로직 공유(설계 §4.7): Edge Function은 `../../../src/games/index.ts`를 상대 경로로 직접 import한다(로컬 `deno check`·실행 확인 완료). 원격 `supabase functions deploy` 번들은 배포 체크리스트 §3에서 확인한다(실패하면 sync-logic 방식으로 전환).
- Deno는 이 클라우드 환경에서 npm으로만 쓸 수 있다 (`npx deno` 또는 로컬 설치). Deno 코드(Edge Function)의 import는 상대 경로, `npm:` 지정자, `node:` 내장 모듈만 쓴다 (jsr, deno.land 금지. 예: `handler.ts`의 `node:crypto`).
