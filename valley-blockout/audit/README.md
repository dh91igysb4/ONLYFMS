# 펨타듀 밸리 그래픽 대조

## 신규 어종 6종과 계절 도감

[원작 그림과 새 모델](../proof/remaster/season.html) · [첫 렌더와 수정 후](../proof/remaster/season-changes.png) · [여섯 방향](../proof/remaster/season-angles.png) · [단색 조형](../proof/remaster/season-clay.png) · [계절 도감 예시](../proof/remaster/year.html) · [세로 화면](../proof/remaster/year-mobile.png) · [어종과 꾸미기 보상](../proof/remaster/season-rewards.png)

- 산정 호수의 디스커스와 은연어, 늪지의 보우핀, 갯벌의 민어, 섬의 돛새치, 난파선 앞바다의 줄가자미를 추가해 일반 도감은 총 175종이다. 모두 사계절 희귀종이다. 디스커스의 끊기던 무늬를 몸통 곡면에 맞추고 돛새치의 등지느러미가 빛을 받는 방향을 바로잡았다. 새 썸네일을 어종 순서대로 다시 렌더했다.
- 도감과 과제에서 같은 서버 주차의 제철 어종을 확인한다. 봄 15종, 여름 19종, 가을 20종, 겨울 12종이다. 이미 발견한 물고기는 3D로 볼 수 있고 이번 주에 낚은 어종에만 체크가 붙는다. 완성한 계절의 칭호와 벚나무·파라솔·단풍나무·눈사람 제작 해금은 매주 초기화되는 포획 목록과 별도로 보존한다.
- 실제 계정에서 일반 도감 170/175와 산정 호수 19/20, 섬 19/19를 확인했다. 은연어와 돛새치의 기존 기록을 열어 모델을 확인했고 두 메뉴 모두 겨울 1/12에 아로와나가 표시됐다. 계절별 미리보기는 예시 기록만 사용한다.
- 저장 v55는 기존 3D 얼굴과 원작 v54 계절 도감을 함께 읽는다. 임시 로컬 DB에서 얼굴 변경 후 기록을 다시 조회했다. 운영 서버와 데이터베이스에는 변경을 적용하지 않았다.

## 16. 실제 계정과 화면 가림 · 선착장

[같은 시점에서 수정 전후 비교](../proof/remaster/depth-changes.png) · [시점을 바꿔 가림 확인](../proof/remaster/depth.html) · [선착장 둘러보기](../proof/remaster/docks.html) · [위에서 본 정박 위치](../proof/remaster/docks-top.png) · [저장 없는 체험판](../proof/remaster/hud.html)

- 캐릭터만 마지막에 다시 그리던 과정을 제거했다. 나와 상대가 같은 깊이 버퍼를 사용한다. 발이나 허리를 가리는 바위와 난간은 불투명하고 시야를 막는 나무·건물과 머리까지 가리는 큰 바위는 캐릭터보다 가까운 부분만 흐려진다. 1인칭에서는 가림을 해제한다.
- 같은 배를 지역마다 49%로 축소하던 설정을 없앴다. 마을과 같은 선체, 흔들림 중심, 수면 흐름을 쓰고 부두 방향에 따라 선미나 옆면을 댄다. 섬 남쪽은 해변에서 조금 떨어뜨렸고, 마을·섬·초승달 섬의 뱃머리 앞 장식용 암초를 옮겼다. 승선 칸과 목적지, 충돌 규칙은 유지했다.
- 실제 계정의 함정 찌를 해제하고 새로고침한 후 원래대로 재장착하고 다시 불러와 확인했다. 로그인한 개발 서버의 `/valley-blockout/audit/session.html`에서 **점검 시작**을 누르면 진행도를 조회하고 지도와 공개 방문 섬을 그린다. 실제 계정으로 15개 지역, 저장한 도달 층과 도구를 복사해 폐광 40층까지 확인했다. 체력이 드는 폐광 입장은 로컬에서만 계산했다. 방문자 화면에 농장 부두가 없고 공개 응답에 재화·가방·농장·도감·폐광 정보가 없는 것을 확인했다.
- 임시 방에서 실제 계정과 별도 테스트 클라이언트가 양방향으로 이동·낚시 상태를 주고받고 퇴장 후 인원과 표시가 복원됐다. 별도 사용자 두 명이 동시에 접속하는 경우는 미검증이다. 자동 점검 끝에 재조회한 장비·도감·재화·섬·농장·폐광 최고층 등 주요 값은 같았다.
- **당시 버전 차이**는 위의 신규 어종과 계절 도감 작업에서 해소했다. 운영판 산정 호수 도감은 19/20, 로컬은 18/18이었다. 계정이 기록한 어종 중 2종이 로컬 목록에 없다. 로컬은 얼굴 저장에 v52를 쓰고, 확인한 `origin/main`은 v52부터 날씨와 어종 6종, 계절 도감이 추가된 v54다. 이번 검증으로 운영 서버의 로직이나 스키마를 변경하지 않았다.

## 날씨와 얼음낚시

[날씨와 시점 바꾸기](../proof/remaster/weather.html) · [같은 구도에서 수정 전후](../proof/remaster/weather-changes.png) · [균열과 호숫가 보정](../proof/remaster/weather-ice.png) · [여섯 방향과 단색 조형](../proof/remaster/weather-clay.png) · [터치 조작](../proof/remaster/weather-touch.png)

- [산정 호수에서 플레이](../proof/remaster/hud.html#ice)하려면 스페이스나 **구멍 뚫기**를 누른다. 0초, 0.4초, 0.8초에 균열이 늘고 1.2초에 구멍이 열린다. 낚시를 한 번 더 누르면 찌를 띄운다. 네 번째 구멍은 가장 오래된 구멍을 닫는다. 예시 진행도만 사용하며 새로고침하면 초기화된다.
- [가장자리의 얼음](../proof/remaster/weather.html?bank&still#ice)에서는 경사진 눈이 구멍을 가리던 문제를 확인할 수 있다. 균열과 가장자리를 지면에 맞추고 완성된 구멍 안쪽만 비워 찌가 놓이는 수면을 수평으로 유지했다. 산정 얼음 453칸에서 균열 높이와 찌 위치를 검사한다.
- [비 오는 부두](../proof/remaster/hud.html#rain)에서는 빗방울이 규칙적으로 떨어져 보이던 문제를 줄이기 위해 매번 물결의 중심과 간격을 바꾼다. [겨울 마을](../proof/remaster/hud.html#snow)의 [1인칭 눈발](../proof/remaster/weather-snow.png)은 하늘에 가려지지 않게 합성한다. [늪지](../proof/remaster/hud.html#fog)에서는 물 위와 높은 나무 사이의 안개 농도가 다르고 밤에는 데크 등불이 켜진다.
- 체험판은 저장소 루트에서 `node valley-blockout/audit/build-hud.mjs`로 갱신한다. 날씨 화면에서 드래그로 회전하고 휠로 확대한다. **정지**와 단계 버튼으로 비교하고 **재생**으로 이어 본다. 터치 화면은 Chrome에서 모사했다.

## 내 섬 고르기와 개간 미리보기

[두 섬 고르기](../proof/remaster/hud.html#isles) · [초승달 섬 1구역](../proof/remaster/hud.html#clear-crescent-1) · [쌍둥이 만 섬 8구역](../proof/remaster/hud.html#clear-twin-8) · [수정 전후](../proof/remaster/isle-preview-changes.png) · [전체 16구역](../proof/remaster/isle-preview-zones.png)

- 선착장에서 스페이스를 누르고 **내 섬**을 선택한다. 처음 고를 때 두 섬을 비스듬히 보거나 [수직으로 내려다볼 수 있다](../proof/remaster/isle-preview-top.png). 본편에서 섬을 한 번 선택하면 바꿀 수 없다. 체험판은 새로고침하면 예시 상태로 돌아간다.
- 각 구역 링크에서는 스페이스로 작업대를 열고 **개간** 탭을 선택한다. **현재**와 **개간 후**를 같은 각도에서 비교하고 [구역 확대](../proof/remaster/isle-preview-detail.png)로 노란 경계를 확인한다. 실제 비용은 **개간하기**를 눌렀을 때만 차감한다. 체험판 주소 끝의 `#clear-crescent-1`에서 섬은 `crescent` 또는 `twin`, 구역은 `1`부터 `8` 또는 `done`으로 바꿀 수 있다. 각 단계의 집·장식·시설은 예시다.
- 본편의 지형, 집 단계와 위치, 작업대, 배, 장식과 시설을 낮 조명으로 그린다. 개간 뒤 보관함으로 돌아가는 장식은 원작의 배치 검사로 계산한다. 두 지도에서 실제로 열린 칸의 경계만 표시한다. 초승달 섬 121칸, 쌍둥이 만 섬 96칸이다. 확대할 때만 주변 나무를 작게 그리고 시점을 높여 열린 땅이 보이게 했다.
- 본편 렌더러에서 별도 화면으로 한 번씩 렌더하고 최근 네 장을 재사용한다. 2D 모드와 미리보기 렌더 실패 시 기존 격자 지도를 유지한다. [터치로 마지막 구역 개간](../proof/remaster/isle-preview-touch.png)과 [좁은 세로](../proof/remaster/isle-preview-narrow.png)·[가로 화면](../proof/remaster/isle-preview-wide.png)은 Chrome에서 모사했다. 체험판은 저장소 루트에서 `node valley-blockout/audit/build-hud.mjs`로 갱신한다.

## 상점과 아이템 아이콘

[119개 물건 돌려 보기](../proof/remaster/items.html) · [상점 앞에서 플레이](../proof/remaster/hud.html#shop) · [수정 전후](../proof/remaster/items-changes.png) · [여섯 방향과 단색 조형](../proof/remaster/items-views.png)

- 체험판에서 스페이스를 누르면 [상점](../proof/remaster/items-shop.png)이 열린다. 예시 잔액 18,450 JWD로 가방이나 찌를 살 수 있다. E로 가방을 열고 [도구·장비](../proof/remaster/items-gear.png)에서 찌를 교체한다. 새로고침하면 초기화된다.
- 상점 장비 20종과 도구, 재료, 농산물, 요리, 가구, 섬 장식 등에 같은 아이콘을 쓴다. 해금과 가격, 장착 조건은 원작 판정을 따른다. 2D에서는 기존 그림을 유지한다.
- [러닝화 단색 비교](../proof/remaster/items-shoes.png)에서 뒤축이 밑창 가운데에만 닿아 보여 접합면을 넓히고 앞코를 다듬었다. [폭 320px 비교](../proof/remaster/items-narrow.png)에서는 찌 설명이 한 글자씩 줄바꿈돼 보유 안내를 설명 아래로 옮겼다. [터치 구매](../proof/remaster/items-mobile.png)는 Chrome에서 휴대폰 화면을 모사해 확인했다.
- 물건 도감에서 모델을 드래그하거나 45도씩 돌리고 단색으로 볼 수 있다. 게임은 각 모델을 128px 정사각형으로 미리 렌더해 WebP 한 장을 공유한다. 메뉴를 열 때 추가 WebGL 렌더러를 만들지 않는다.
- 모델이나 `itemAtlas.ts`의 배열 순서를 바꾸면 저장소 루트에서 `node valley-blockout/audit/build-items.mjs`를 실행한다. [아이콘 생성 화면](../proof/remaster/items.html#bake)에서 결과를 `valley-blockout/audit/item-tiles.webp`에 저장한 뒤 같은 명령과 `node valley-blockout/audit/build-hud.mjs`를 차례로 실행해 도감과 체험판을 갱신한다.

## 마을회관 1층 박제와 흉상

[175종 바꿔 보기](../proof/remaster/fame.html) · [용왕 박제](../proof/remaster/fame.html#dragon-king) · [전후 비교](../proof/remaster/fame-changes.png) · [여섯 방향과 단색 조형](../proof/remaster/fame-views.png)

- [회관에서 플레이](../proof/remaster/hud.html#fame)에서 스페이스를 누르거나 [1인칭](../proof/remaster/fame-first.png)에서 왼쪽 클릭하면 해당 게시판이 열린다. 다음을 눌러 [최대어 순위](../proof/remaster/fame-board.png)와 명판의 어종, 길이, 보유자를 대조할 수 있다. 체험판은 예시 기록을 쓴다.
- 본편은 기존 게시판 첫 번째 기록을 사용한다. 최대어 두 칸은 기둥을 빼고 한 장으로 이었다. 빈 게시판은 비워 두며 어종이나 아바타 정보가 없을 때는 명판만 남긴다. 북쪽 벽에 걸린 마지막 액자는 카메라를 돌리면 벽과 함께 낮아진다.
- 정면에서 지느러미가 명판에 닿아 보여 위아래 간격을 늘렸다. 옆에서 납작해 보였던 흉상은 모자와 얼굴에 깊이를 더하고 어깨까지 받침대를 넓혔다. 북벽 흉상은 통로를 침범하지 않도록 깊이를 제한했다.
- 흉상은 같은 외형끼리 메시를 공유하고 멀어지면 삼각형 수를 줄인다. 명판은 텍스처 하나를 공유한다. 어종 169종과 모자 11종의 경계를 자동 검사했다. [세로 화면](../proof/remaster/fame-cabinet-mobile.png)은 Chrome에서 모사했다.

## 프로필과 명예의 전당

[인물 선택과 동상 회전](../proof/remaster/profile.html) · [수정 전후](../proof/remaster/profile-changes.png) · [여섯 방향과 단색 조형](../proof/remaster/profile-views.png) · [등대 옆 1인칭](../proof/remaster/profile-patron.png)

- [명예의 전당 앞](../proof/remaster/hud.html#fame)에서 스페이스로 기록을 열고 이전·다음으로 순위를 넘긴다. [등대 옆](../proof/remaster/hud.html#patron)에서는 같은 예시 후원자의 동상을 살펴볼 수 있다. 예시 인물 선택과 회전은 비교 화면 전용이다.
- 얼굴과 옷은 마을에서 걷는 캐릭터 모델과 같다. 프로필과 순위표는 한 렌더러로 정지 화면을 찍어 최대 24장까지 재사용한다. WebGL 2를 쓸 수 없으면 기존 그림을 쓴다. 동상은 옷 색을 살린 청동 마감으로 만들고 기단에 이름을 새겼다.
- 단색 측면에서 명판의 고정 핀이 떨어져 보여 위치를 조정했다. 3D에서 시야 밖의 이름이 화면에 뜨던 현상도 고쳤다. 휴대폰 [세로](../proof/remaster/fame-touch.png)와 [가로](../proof/remaster/fame-wide.png)는 Chrome으로 모사했다. 가로에서는 제목 옆에 이전·다음을 놓아 3위까지 한 화면에 표시한다.
- 본편 v52는 첫 접속 때 저장된 옷, 칭호와 유효한 얼굴 코드를 공개 캐릭터 기록에 반영한다. 예전 기록에 얼굴 코드가 없으면 기본 얼굴에 기존 옷차림을 입힌다. 로컬 PostgreSQL에서 v51 저장을 불러와 얼굴을 바꾼 후 `user_records`, `hall_of_fame`, `vault_view` 결과를 대조했다.
- 회관과 프로필, HUD 체험판은 저장소 루트에서 `node valley-blockout/audit/build-hud.mjs`로 다시 만든다.

## 3D 게임 화면과 조작

[부두에서 플레이](../proof/remaster/hud.html) · [마을에서 시작](../proof/remaster/hud.html#village) · [PC 비교](../proof/remaster/hud-changes.png) · [휴대폰 비교](../proof/remaster/hud-touch.png) · [지도](../proof/remaster/hud-map.png) · [1인칭](../proof/remaster/hud-first.png)

체험판은 실제 `Game.tsx`와 `logic.ts`를 사용한다. 임시 잔액과 예시 가방을 쓰고 새로고침하면 초기화된다. 계정, 서버 저장, 멀티플레이와 금고는 연결하지 않는다. 본편의 서버 처리와 보상 규칙은 그대로다.

- [시점 조작 전후 비교](../proof/remaster/hud-camera.png) · [1인칭 낚시](../proof/remaster/hud-cast-first.png)
- 3인칭에서는 게임 화면을 드래그해 좌우로 돌리거나 위아래로 기울인다. F 또는 1인칭 버튼으로 시점을 전환한다.
- 1인칭에서는 마우스로 시선을 정하고 WASD로 전후좌우로 걷는다. 옆이나 뒤로 걸어도 바라보는 방향이 유지된다. 왼쪽 클릭이나 스페이스로 앞쪽 대상에 행동한다. 낚싯대는 길게 눌러 힘을 모은 뒤 놓으면 던진다.
- Esc를 누르거나 메뉴나 채팅을 열면 마우스 고정이 풀린다. 창을 닫고 게임 화면을 클릭하면 다시 고정된다. 마우스 고정을 지원하지 않는 환경에서는 드래그와 스페이스를 쓴다. 터치 화면에서는 조이스틱으로 이동하며 화면을 쓸어 시점을 조절한다.
- [메뉴 조작 전후 비교](../proof/remaster/hud-controls.png) · [가방에서 채팅](../proof/remaster/hud-bag.png) · [세로 지도](../proof/remaster/hud-controls-map.png) · [가로 지도](../proof/remaster/hud-controls-landscape.png)
- 가방이나 지도를 연 채 T로 말하기, Y로 이모트, 숫자 1~4로 도구 전환을 할 수 있다. 입력 중에는 숫자와 단축키가 글자로 들어간다. Esc는 소통 창이나 펼친 버튼부터 닫고, 다시 누르면 메뉴가 닫힌다.
- 작은 화면에서는 도구 오른쪽의 …에서 말하기·이모트·전체화면을 선택하고, 왼쪽 메뉴 버튼으로 다른 창을 연다. 본편에서 같은 지역에 보내는 메시지와 이모트는 모의 접속 방에서 확인했다. 체험판에서는 다른 사람에게 전송되지 않는다.
- WASD 또는 방향키로 걷고, 부두에서 스페이스를 누르다 떼면 던진다. 입질이 오면 다시 누른다. 힘겨루기 중에는 누를 때 막대가 올라간다.
- 1~4는 도구, E는 가방, V는 밸리, M은 지도, G는 과제, Q는 도감, Z와 X는 시점 회전이다. 좁은 화면에서는 도구 왼쪽에 메뉴, 오른쪽에 시점과 소통 버튼이 있다.
- 1280×720에서 기존 640px 폭 제한을 없앴다. 912px에서 시점 버튼이 삽을 가려 접이식 배치로 변경했다. 세로 화면에서는 낚시 안내를 상단에 두고 힘겨루기 막대 아래에 행동 버튼이 들어갈 공간을 남겼다. 화면 크기와 터치는 Chrome으로 모사했다.
- 시간과 물때는 게임 시각에 맞춘다. 힘겨루기 막대와 용솟음은 `minigame.ts`의 실제 상태를 따른다. 물고기 그림은 13×14 렌더 시트를 공유하고 미발견 어종에는 실루엣을 유지한다. 시트의 칸 순서는 `SPECIES` 순서와 같아야 한다.
- 3D 지도는 원본 칸에서 해안·지붕·수목을 그려 캐시한다. 낚시 자리, 통행, 친구 표시는 기존 좌표를 사용한다. 2D 모드의 픽셀 지도, 조작과 꾸미기 도면의 좌표 판정은 유지한다.

## 친구와 환경 효과

[친구와 바닷가](../proof/remaster/friends.html)에서 같은 방의 캐릭터 4명과 내 캐릭터를 볼 수 있다. 모임 화면에서 옷과 이름표, 참돔 자랑, 혼자 보기를 바꿔 보고 [산책](../proof/remaster/friends.html#walk)에서 두 사람이 앞뒤로 스쳐 갈 때를 확인한다. [낚시](../proof/remaster/friends.html#pier)에서 친구의 투척, 입질, 힘겨루기를 재생한다. [발자국](../proof/remaster/friends.html#sand), [등대](../proof/remaster/friends.html#lighthouse), [온천](../proof/remaster/friends.html#spring)은 같은 3D 렌더러에서 확인할 수 있다. 이 페이지는 예시 장면만 재생하며 접속 또는 채팅 전송을 하지 않는다.

- 본편은 기존 방의 동기화 주기와 메시지 한도를 유지한다. `peerArt.ts`는 외형 문자열에 대각선 방향이나 낚시 단계와 찌 좌표를 선택적으로 담는다. 이전 버전의 데이터에 찌 좌표가 없으면 낚시 자세만 표시한다. 어획 결과는 사용자가 자랑한 어종만 표시한다.
- `live-peers.mjs`는 캐릭터와 장비를 접속자 ID로 구별한다. 화면에서 앞뒤가 바뀌어도 받았던 동작은 이어진다. 손님이 떠나면 해당 장비와 효과를 해제한다. 이름표는 그 프레임에 보이는 모자와 머리, 물고기 위에 놓는다.
- `live-sand.mjs`는 `computeGround`, `stepFootprints`와 `footprintAlpha`를 사용한다. 모래와 썰물에 드러난 진흙 위에 내 발자국이 최대 20개 남는다. `isle-air.mjs`는 보유 중인 시설에만 원작 주기로 광선과 김을 그린다.
- `npm run test -- src/games/fishing/peerArt.test.ts`는 두 로컬 클라이언트에 본편의 방 코드를 사용하고 통신만 모의 처리한다. `node --test live-friends.test.mjs`는 외형, 낚시, 카메라, 흔적과 시설을 검사한다.

[동일 구도 전후 비교](../proof/remaster/friends-changes.jpg) · [회전과 야간 장면](../proof/remaster/friends-angles.jpg) · [모임 화면](../proof/remaster/friends-desktop.png) · [휴대폰 크기](../proof/remaster/friends-mobile.png)

## 내 섬 개간과 꾸미기

[내 섬 가꾸기](../proof/remaster/isle.html)에서 초승달 섬과 쌍둥이 만 섬, 개간 0~8구역, 텐트부터 큰 집까지 다섯 단계, 낮과 밤, 해상 시설을 볼 수 있다. [개간](../proof/remaster/isle.html#clear/crescent)에서 노란 칸을 확인한 뒤 개간 후를 누르면 해당 구역만 열린다. [꾸미기](../proof/remaster/isle.html#edit/crescent)에서 장식을 놓고 옮기거나 회수할 수 있다. 집은 새 현관문 자리를 누르고, 벤치는 R이나 회전 단추로 돌린다. 연습 화면은 원작의 위치 판정을 사용하며 소지품과 재료, 골드는 차감하지 않는다. 변경 사항은 새로고침할 때 사라진다.

본편 작업대와 개간 연출은 `isleArt.ts`에서 이전 지도와 다음 지도를 대조한다. 개간 성공 후 실제로 풀밭이 된 나무와 바위 칸에만 잎이 흩날린다. 섬과 실내 편집은 `isle-edit.mjs`에서 화면 좌표를 원래 지도의 칸으로 변환한다. 구매, 배치, 저장, 회수 판정은 기존 게임에 맡긴다. `node --test live-isle.test.mjs`로 두 섬의 모든 구역과 편집 좌표, 방문자 시점, 배치 미리보기, 장식 한도를 검사한다.

[같은 구도에서 비교](../proof/remaster/isle-changes.jpg) · [두 섬의 개간 전후](../proof/remaster/isle-zones.jpg) · [배치와 회전](../proof/remaster/isle-edit.jpg) · [시설과 주택](../proof/remaster/isle-sites.jpg) · [무채색 6방향](../proof/remaster/isle-clay.jpg) · [모바일 크기](../proof/remaster/isle-mobile.png)

## 채광과 벌목

[채광과 벌목 미리보기](../proof/remaster/gather.html)에서 채굴 대상 7종, 폭탄, 오늘의 나무를 고른다. 드래그로 시점을 돌리고, 1인칭과 단계별 단추로 타격과 획득 순간을 비교할 수 있다. 39층 예시는 대상을 보기 좋게 배치한 뒤 해당 층의 곡괭이 단계와 본편의 채굴·폭파 함수를 사용한다. [직접 벌목](../proof/remaster/gather.html#play)은 본편과 같은 입력 기록을 로컬에서 재생한다. 예시 결과는 저장하거나 서버에 보내지 않는다.

본편은 `gatherMotion.ts`에서 확정된 획득 내역과 지도 변경을 읽는다. 응답이 빠르면 타격 순간까지 직전 3D 장면을 유지한다. 나무는 창을 닫은 뒤 획득 연출을 시작한다. 벌목의 기력, 가지 방향, 판정, 획득량은 기존 `chopGame.ts`에 따른다. 3D를 준비하지 못하면 원래의 픽셀 화면으로 같은 판을 진행한다.

[같은 구도에서 비교](../proof/remaster/gather-changes.jpg) · [작업 순서](../proof/remaster/gather-actions.jpg) · [벌목 전후](../proof/remaster/gather-chop.jpg) · [줄기와 가지 4종 수정 전후](../proof/remaster/gather-tree.jpg) · [1인칭](../proof/remaster/gather-first.jpg) · [무채색 6방향](../proof/remaster/gather-clay.jpg) · [모바일 크기](../proof/remaster/gather-mobile.png)

## 내 농장

[농장 미리보기](../proof/remaster/farm.html)에서 12·24·36칸 상태와 작물, 가축, 가공 대기열을 고른다. 농사 동작은 미리보기에서 반복하고 본편에서는 메뉴를 닫으면 재생한다. 이동하거나 지도를 바꾸면 멈춘다. 본편은 `farmMotion.ts`에서 서버 응답 전후의 차이를 읽고 `farmArt.ts`에서 가축과 설비 상태를 전달한다. 예시 데이터는 `farm-sample.mjs`에만 둔다.

[같은 구도에서 비교](../proof/remaster/farm-changes.jpg) · [작물 8종](../proof/remaster/farm-harvest.jpg) · [축사와 설비](../proof/remaster/farm-stock.jpg) · [작업 동작](../proof/remaster/farm-actions.jpg) · [여섯 방향 조형 검사](../proof/remaster/farm-shape.jpg)

`node --test live-farm.test.mjs`로 작물 32가지 형태, 가공 결과 15종, 최대 사육 수에서의 간격, 작업 대기열과 동작 취소를 검사한다. `node audit/build-live.mjs`로 미리보기 파일을 다시 만든다.

## 본편의 3D 지도

`src/games/fishing/Game.tsx`가 현재 지도를 포함한 장면을 `live-render.mjs`에 전달한다. `live-world.mjs`는 원작의 통행 규칙으로 높이를 정하고 `live-homes.mjs`, `live-land.mjs`, `live-town.mjs`가 상태에 맞춰 모델을 배치한다. 지도 객체 또는 지형에 영향을 주는 상태가 바뀌면 장면을 교체한다. 이동과 날씨는 매 프레임 갱신한다. 본편은 예시 저장 데이터를 가져오지 않는다.

WebGL 2 환경에서 3D로 시작하며 3D 버튼으로 전환한다. 3D 꾸미기에서는 위에서 본 격자와 배치할 모형이 나타난다. 서버가 확인한 배치를 같은 장면에 표시한다. 3D 초기화나 렌더링에 실패하면 2D로 돌아간다.

[3D 전후 비교 22쌍](../proof/remaster/live.html) · [원작 전후 비교](../proof/remaster/world-changes.html). 비교 페이지와 별도 산책 시안은 예시 상태를 사용하며 계정, 저장, 지갑, 온라인 세션과 연결하지 않는다.

[지역 경계 산책](../proof/remaster/routes.html)에서 다섯 길을 골라 W 또는 조이스틱으로 건널 수 있다. V로 1인칭과 3인칭을 전환한다. [같은 위치에서 이웃 지형 표시 전후](../proof/remaster/borders.jpg), [1인칭 이동 전후](../proof/remaster/first.jpg), [벌목·채광 방향 수정 전후](../proof/remaster/facing.jpg), [장식 배치](../proof/remaster/sites.png)는 본편 3D 렌더러로 촬영했다.

본편의 통행과 행동 대상은 기존 `feetBlocked`, `seamAt`, `interactionAt`이 결정한다. `seam-view.mjs`는 양쪽에 연결 출구가 있는 지도만 하나의 좌표계에 배치하고 가까운 지형을 미리 그린다. 물때와 해금 상태, 오늘의 벌목 상태가 바뀌면 해당 장면을 갱신한다. 원거리 산길, 승선, 실내 출입, 순간 이동은 기존 절차를 따른다. 산책은 모든 지역이 열려 있는 예시이며 키보드와 조이스틱 외에 화면에 보이는 이웃 길을 눌러서도 이동할 수 있다.

렌더링한 장면은 [농장·개간·조수 6쌍](../proof/remaster/progress.jpg), [섬·지역 해금 8쌍](../proof/remaster/unlocks.jpg), [탐험·마을·회관 8쌍](../proof/remaster/exploration.jpg), [회관 입구와 옆길](../proof/remaster/townhall.jpg)에서도 확인할 수 있다.

[3D 옷장](../proof/remaster/wardrobe.html)에서 얼굴을 편집하고 6개 부위의 74개 항목을 입어 본 뒤 산책할 수 있다. 별도 HTML에서는 선택을 주소에만 보존한다. 본편에서는 얼굴 편집의 저장 버튼이 `setFace`를 전송하며 머리 모양과 색은 기존 옷장의 장착값을 우선한다. 예전 얼굴 링크는 얼굴 편집에서 불러올 수 있다. [같은 자리에서 외형 적용 전후](../proof/remaster/appearance.jpg)를 확인할 수 있다.

[낚시 재생과 175종 도감](../proof/remaster/fishing.html)은 비교용으로 모든 어종을 같은 부두에서 보여 준다. 어종을 검색하고 낚시 단계, 놓침, 1인칭을 선택하거나 도감에서 모델을 회전해 볼 수 있다. 본편은 원작의 낚시터, 확률, 입력, 소유와 발견 조건을 따른다. [동작 비교](../proof/remaster/fishing-comparison.jpg) · [1인칭](../proof/remaster/fishing-first.jpg) · [원작 그림과 어종 비교](../proof/remaster/species.jpg)

### 색이 다른 전설과 신화

저장소 루트에서 `node valley-blockout/audit/build-live.mjs`를 실행하고 [색이 다른 물고기 도감](../proof/remaster/shiny.html)을 연다. 두 모델을 함께 회전할 수 있고 [전체 비교표](../proof/remaster/shiny.html#sheet)에서 한 어종을 클릭해 살펴볼 수 있다. [전시관 예시](../proof/remaster/gallery.html#myth/abyss/full/shiny)의 색 선택은 미리보기 안에서만 적용된다.

본편은 낚시 저장 버전 57부터 전설·신화의 첫 포획과 연구 재포획에 성공한 후 서버에서 2.5% 확률로 색이 다른 개체가 나온다. 이름은 ‘색이 다른 황금 쏘가리’처럼 어종 이름 앞에 ‘색이 다른’을 붙인다. `Fish.shiny`는 개체에 속하고 `dex[id].shinyCount`는 판매나 기증 뒤에도 남는다. 이미 전시한 어종에서 색이 다른 개체를 처음 발견하면 그 색으로 전시한다. 이후 직접 고른 색은 `gallery.shinyExhibits`에 보관한다. 색 선택은 전시 수와 판매가, 기존 보상 조건에 영향을 주지 않는다.

모델과 픽셀 그림은 `shinyPalette.ts`의 어종별 팔레트를 공유한다. 색이나 순서를 바꾸면 위 빌드 후 `shiny.html#tiles`를 브라우저 확대율 100%, 기기 배율 1에서 열고 첫 624×472 영역을 JPEG로 저장해 `audit/shiny-tiles.jpg`를 갱신한다. 순서는 `Object.keys(SHINY_PALETTES)`이고 한 칸은 156×118이다.

### 마을회관 2층 전시관

[전시관 둘러보기](../proof/remaster/gallery.html)에서 신화 3종, 전설 13종, 전시관 전체와 개별 전시물을 회전하고 확대할 수 있다. [수정 전후](../proof/remaster/gallery-comparison.jpg) · [전시 진행도](../proof/remaster/gallery-stages.jpg) · [여섯 테마](../proof/remaster/gallery-themes.jpg) · [용왕 전시대 무채색 6방향](../proof/remaster/gallery-clay.jpg)

[신화 단상 변경 전후](../proof/remaster/gallery-lineup.jpg)에서 이무기, 용왕, 천지 백룡 순서와 후면 고리 제거를 확인할 수 있다. 단상과 개별 전시물 선택기는 같은 순서를 따른다.

본편에서는 `galleryScene`이 전달한 영구 전시 목록과 `HALL2_PEDESTALS`의 지정석이 일치하는 자리만 채운다. 기증 중이거나 전시료를 내지 않은 자리에는 어종, 명판 글자, 빛 효과가 없다. 확장 단계에 따라 공사 테이프를 걷고, 각 테마의 배경·바닥·조명은 구입한 부품별로 표시한다. 별도 HTML의 처음, 일부 전시, 전시 완료는 예시 상태다. 테마 버튼을 선택하면 해당 테마의 세 부품을 갖춘 완료 예시로 바뀐다.

`gallery-collection.mjs`에서 도감용 `catchModel`과 같은 형상과 재질을 사용한다. 전시대와 명판, 물결, 물고기가 한 그룹으로 가려진다. 화면상 크기와 중심까지의 거리를 기준으로 정밀 모델을 한 프레임에 최대 하나만 생성하고 모바일은 한 개, 데스크톱은 세 개까지 보관한다. 전시물은 3D 장면에만 속하며 퇴장할 때 해제한다. `node audit/build-live.mjs`는 진행도 비교와 전시관 HTML을 함께 생성한다.

### 신화와 전설의 조형

[도감](../proof/remaster/fishing.html)은 신화·전설 13종 중 용왕을 먼저 보여 준다. 등급 필터에서 모든 등급을 선택하면 175종을 볼 수 있다. 드래그와 방향키로 돌리고, 2배 확대 중에는 드래그로 위치를 옮긴다. 무채색 모드에서는 색, 반사 효과와 입자를 제거한다. 낚시 재생 탭의 어획과 자랑은 게임과 같은 모델을 사용한다.

- [현재 용왕](../proof/remaster/dragon-king.jpg)은 별도 조형인 `catch-king.mjs`를 사용한다. 긴 몸의 곡선을 따라 각 비늘, 갈기와 발이 붙은 위치를 `spine` 속성에 기록한다. 음수는 여의주와 수염, 0은 머리, 양수는 목에서 꼬리까지의 거리를 나타낸다. [왕관 물고기와 황룡 비교](../proof/remaster/dragon-king-comparison.jpg)
- `myth('dragon-king', true, 'straight')`로 [몸을 편 용왕의 위와 옆](../proof/remaster/dragon-king-straight.jpg)을 확인할 수 있다. 목부터 꼬리까지의 길이에서 어깨는 36.6%, 골반은 68.7% 지점에 있다. 각 쌍을 같은 단면의 양옆에 붙인 뒤, 원래 자세에서는 단면을 따라 회전하고 발을 벌린다. [다리 수정 전후](../proof/remaster/dragon-king-legs.jpg) · [황룡의 여섯 방향](../proof/remaster/dragon-king-clay.jpg) · [부두 어획과 자랑](../proof/remaster/dragon-king-game.jpg)
- 아래 두 자료는 황룡으로 변경하기 전의 검수 기록이다. [신화 3종 전후](../proof/remaster/mythic-comparison.jpg)와 [전설 10종 전후](../proof/remaster/legend-comparison.jpg)는 같은 방향으로 촬영했다. 이무기와 백룡의 몸선이 겹쳐 보이던 점, 용왕과 화룡어의 비늘이 네모나게 뜨던 점, 자라의 앞발과 등갑 접합부를 수정했다. 금속과 비늘의 반사를 분리하고, 조명 아래 회색처럼 보이던 용왕의 꼬리에는 청금색을 더했다.
- [여섯 방향 무채색 검사](../proof/remaster/legend-clay.jpg)는 위 두 비교 자료의 순서대로 왼쪽 측면, 정면, 오른쪽 측면, 뒤, 45도, 위에서 본 모형을 보여 준다. [게임 카메라](../proof/remaster/legend-game.jpg)에서는 부두 어획 연출을 확인할 수 있다.
- `catchModel(id, true)`는 도감과 내 어획에 정밀 모델을 쓴다. 주변 이용자는 `catchModel(id)`로 표시한다. 신화와 전설만 재질 속성 `finish`를 쓴다. 0은 살과 표피, 1은 금속, 2는 진주광, 3은 지느러미, 4는 눈과 보석, 5는 발광점, 6은 음각이다. 움직임과 그림자에 같은 시각과 변형식을 쓴다. 별빛과 물빛은 어획이 확정되거나 자랑할 때만 생성하며 판정에는 관여하지 않는다.

저장소 루트에서 진행도 비교 화면과 테스트를 다시 만들 수 있다.

```sh
node valley-blockout/audit/build-changes.mjs
node valley-blockout/audit/build-live.mjs
node valley-blockout/audit/build-hud.mjs
node valley-blockout/audit/build-wardrobe.mjs
node valley-blockout/audit/build-fishing.mjs
node --test valley-blockout/*.test.mjs valley-blockout/audit/*.test.mjs
npm run test -- src/games/fishing
```

## 연동 전 산책 시안 대조표

- [장비 비교](../proof/remaster/index.html)에서 원작의 `drawWorld`와 `sceneAvatar`가 같은 마을 출발 장면을 읽는다. 비교를 위해 화면을 인물 중심으로 잘라 표시한다. 얼굴은 B형, 옷은 기본형으로 고정했다. 모자 없음과 모자 10종, 도구 4종, 낚싯대 외형 11종을 지원한다. 대나무 스킨과 기본 낚싯대는 한 모델이다. 미리보기에서의 선택은 지급·구매·장착 요청을 보내지 않는다.
- [기능 지도](../proof/remaster/index.html#maps)와 [기능별 경로 CSV](../proof/remaster/access.csv)는 원작의 기능을 현재 3D 지형에서 이용할 공간이 있는지 보여 준다. 같은 기능으로 이어지는 자리라면 원래 위치에서 움직여도 된다. 접근할 수 있는 장소가 있다는 것은 해당 기능이 본편에 연결됐다는 뜻이 아니다.
- [목록 CSV](../proof/remaster/inventory.csv)는 분류와 ID를 함께 사용한다. [전체 데이터](../proof/remaster/inventory.json)의 access에는 예시 경로, 위치와 방향의 후보, 점검 근거가 있다. [좌표 비교 자료](../proof/remaster/locations.csv)는 이전 위치를 확인하는 참고 자료로만 쓴다.
- 원작 대조표의 행은 서로 다른 유형의 검사다. 전체 행 수를 모델 개수나 완성률로 해석하지 않는다. 대응 확인은 명시한 형상 생성, 받침대 위치 또는 기능별 후보까지의 접근에 한정한다. 일부 대응은 일부 조건, 기존 유사 모델 또는 별도 시안이다. 미연결은 개별 모델이 없거나 실제 상태를 아직 반영하지 못하는 경우다. 원작 화면 유지는 기존 2D 패널이나 성능 자료를 재사용할 항목이다.
- 현재 3D 표시 대상의 분류와 근거는 코드 검토와 원작 목록 추출을 병행했다. 신규 3D 자산이 추가되면 대응 분류도 갱신해야 한다. 퀘스트 내용, 가격, 보상식, 저장 필드나 모든 RNG 조합을 복제한 표가 아니다.

## 본편 연동 기준

1. `Game.tsx`가 만든 `WorldScene`을 읽는다. 시안의 자유 이동, 산책용 워프, 시험용 도구 선택, 고정 난수는 본편에 사용하지 않는다. 입력, 타이밍, 액션, 판정, 경제, 해금, 저장과 서버 호출은 현행 경로에 둔다.
2. 3D의 현재 지형과 건물 배치를 유지한다. 마을회관은 두 문과 각각의 목적지, 부두는 낚시와 승선, 회관 내부는 옷 가게 등 원작에서 할 수 있던 일이 보존돼야 한다. 장식용 주택에 원작 기능을 임의로 부여하지 않는다.
3. 원작의 행동 ID, 대상, 해금 조건, 판정과 결과를 보존한다. 이동한 시설은 실제 앞칸과 방향으로 연결하고 저장 위치는 불러올 때 안전하게 대응시킨다. 원래 좌표와 다르다는 이유만으로 지형을 고치지 않는다. 기존 동선을 이용할 수 없는 경우에만 접근로를 검토한다.
4. 폐광은 원작이 보낸 현재 층의 바위, 사다리와 구멍을 표시한다. 산책용 `openMinePath`는 경로를 미리 뚫는다. 원작의 올라가는 사다리는 동굴로 나가는 동작이다.
5. 캐릭터는 `scene-avatar.mjs`에서 얼굴 설정과 옷을 함께 적용한다. 얼굴을 지정하지 않은 저장본은 B형에서 시작한다. `fishing-motion.mjs`는 손과 낚싯대 동작을 계산한다. `live-fishing.mjs`가 줄과 찌, 어획과 자랑을 3D로 그린다. `drawLiveOverlay`는 기존 게이지, 시계, 신화 빛고리를 담당한다.

## 산책 시안 검사 범위

- 16개 지역을 포함하는 예시 배치 59개가 대상이다. 섬·가구·집은 `areas.mjs#source`의 예시이며 폐광 난수 초기값은 12739에 층 번호를 더한다. 모든 지역이 열려 있다고 가정하고 갯벌은 밀물도 따로 확인한다.
- `access-context.mjs`는 산책용 시작점에서 `walkGrid`, `canStep`, `navigation.clear`를 사용해 경로를 찾는다. 이동할 때는 목적지 쪽 발 디딜 곳도 확인한다. 낚시는 물 종류, 낚시 부두와 승선장 구분, 얼음 뚫기, 물때와 방향을 확인한다. 물고기 종류, 성공 확률, 입질, 상점 구매, 저장 결과 등은 실제 게임에서 추가 검증해야 한다.
- 선행 채굴은 다른 채광 물체를 제거할 수 있다고 가정했을 때만 보이는 경로다. 대상 자체를 먼저 제거하는 경로는 제외한다. 자리 미확인은 해당 예시에서 물체나 경로가 없다는 뜻이다. 동선 다름은 사다리 목적지처럼 이동 결과가 달라지는 경우다.
- 원작의 통행 격자와 비교한 과거 수치는 별도 참고용으로 유지한다. 격자 차이는 기능 누락 수나 지형 수정 목표가 아니다.

첫 렌더에서는 비니 폭이 넓었고 곡괭이의 끝이 잘렸다. 손목 위주의 들어 올리기 자세에서도 도구의 상승이 부족했다. 모자 크기와 각도, 소품 카메라 여백, 어깨·팔꿈치 움직임과 손목 보정을 조절했다. 장비 비교 하단에서 처음과 수정 후 프레임, 정면·후면·양 측면·사선·상단 및 단색 촬영을 볼 수 있다.

## 다시 만들기

저장소 루트에서 Node 22.18 이상과 기존 의존성으로 실행한다.

```sh
node valley-blockout/audit/build.mjs
node --test valley-blockout/audit/*.test.mjs
node valley-blockout/audit/capture.mjs
```

마지막 명령이 표시하는 루프백 주소를 브라우저에서 열면 비교 이미지 5장을 출력한다. 완료 문구를 확인하고 촬영 서버를 종료한다. 첫 렌더 파일은 덮어쓰지 않는다. 평소에는 촬영 서버 없이 `valley-blockout/proof/remaster/index.html`을 열면 된다.
