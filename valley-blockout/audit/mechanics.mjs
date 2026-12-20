// Game.tsx#frame builds this object once per frame. Only read its output.
// Group its top-level fields once each, even if several render passes share a field.
// "partial" includes static scenery and independent previews, never a live binding.
const scene = [
  ['terrain','지역과 주변 지형',['map'],'maps/index.ts#mapFor','partial','areas.mjs#area',
    '현재 맵의 행, 출구, 벽, 물체와 이웃 맵을 사용. 산책용 지형은 통행 범위가 달라짐.'],
  ['player','캐릭터 위치와 보행',['player'],'walk.ts#stepWalk','partial','audit/scene-avatar.mjs#visualState',
    '발 중앙의 월드 좌표와 시선, 이동 방향, 걸음 시간을 사용. 본편의 모래 발자국은 원작 물때와 지면을 기준으로 표시. 산책은 별도 이동 계산 사용.'],
  ['camera','시점과 화면 좌표',['camera','rot'],'rotView.ts#rotProj','partial','shore-camera.mjs#orbitRig',
    '원본의 카메라 기준점과 회전 각도를 읽고, 이름표와 클릭 위치도 같은 좌표계로 변환. 산책 시점은 독립 동작.'],
  ['clock','시간과 날씨',['tMs','cond'],'clock.ts#conditionsAt','partial','shore-look.mjs#lightWorld',
    '흐르는 물과 바람은 애니메이션 시간, 계절과 밤 밝기, 눈과 비는 서버 보정 시각의 조건을 사용. 현재 조명은 별도 설정.'],
  ['travel','잠금과 순간이동기',['opened','teleporterOn'],'logic.ts#teleporterOpen','partial','travel.mjs#exits',
    '개방 상태로 길목 장애물과 신호기 점등을 결정. 산책에서는 지역 목록과 이동 경로를 바로 사용.'],
  ['fade','지역 전환과 암전',['fade'],'Game.tsx#stepTransition','missing','',
    '원본 전환 시점과 화면 암전 농도를 그대로 표시. 맞닿은 지역을 걷는 동안은 암전 생략.'],
  ['water','물때와 얼음',['dyn','drill'],'Game.tsx#stepTide','partial','layout.mjs#walkGrid',
    '물때와 열린 구멍 좌표, 드릴 경과 시간으로 수면과 균열을 표시. 산책은 썰물로 고정되며 구멍 상태가 없음.'],
  ['equipment','착용과 도구 동작',['outfit','faceCode','held','swingMs'],'tools.ts#swingPhase','partial','audit/scene-avatar.mjs',
    '본편의 도구, 휘두른 시간, 얼굴과 여섯 부위의 옷장 장착값을 표시.'],
  ['casting','투척과 입질',['phase','bobber'],'Game.tsx#frame','exact','live-fishing.mjs#fishingFX',
    '본편 투척과 입질, 힘겨루기와 놓침 단계에 맞춰 대 끝에서 수면까지 줄과 찌, 파문을 표시.'],
  ['hud','낚시 게이지와 시계',['gauge','bar','barParams','hudTop','externalHud'],'Game.tsx#frame','ui','SeaHud.tsx#FishingMeter',
    '3D에서는 원본 시각·날씨·물때, 투척 강도와 힘겨루기 상태를 화면에 맞춰 표시한다. 신화 용솟음도 같은 판정 폭을 사용한다.'],
  ['catch','어획 결과와 자랑',['caughtSpecies','caughtShiny','holding','holdingShiny','mythicFlashMs'],'scene.ts#drawWorld','exact','live-fishing.mjs#catchDisplay',
    '포획과 자랑에서 색이 다른 개체는 어종 이름 앞에 ‘색이 다른’을 붙인다. 신화 포획 후 경과 시간에 맞춰 빛을 재생한다.'],
  ['online','접속자와 이름표',['others'],'Game.tsx#stepOnline','exact','live-peers.mjs#roomAvatars',
    '접속자별 외형, 도구, 8방향과 낚시 단계, 실제 찌 위치를 사용. 이름표는 현재 카메라로 투영. 개인별 폐광에서는 친구를 숨김.'],
  ['records','회관의 기록 액자',['fame'],'Game.tsx#frame','exact','fame-display.mjs#mountFame',
    '회관 1층 최대어는 기록 어종의 3D 박제와 길이, 나머지 액자는 1위의 얼굴과 옷을 입힌 흉상과 이름을 표시. 빈 게시판과 북벽 자리도 원작을 따른다.'],
  ['exhibition','전시관과 테마 효과',['gallery'],'scene.ts#galleryScene','exact','gallery-collection.mjs#mountCollection',
    '영구 전시된 16종의 원작 지정석에 도감 모델을 배치. 확장 단계와 선택한 테마의 구매 부품만 표시.'],
  ['vault','등대와 후원자',['vault'],'Game.tsx#sceneVaultOf','partial','shore-world.mjs#buildShore',
    '금고 단계와 기여 1위의 프로필, 이름표를 표시. 산책은 고정된 등대와 동상을 사용.'],
  ['facilities','개인 섬과 방문한 섬',['facilities'],'Game.tsx#facilitiesHere','exact','live-homes.mjs#liveCoast',
    '섬 주인의 보유 시설에 맞춰 야간 등대 광선과 온천 김을 표시. 친구 섬은 방문 대상의 값으로 표시.'],
  ['farm','농장 성장과 생산',['farm','farmAction'],'farmArt.ts#farmScene','partial','farm-stock.mjs#dressFarm',
    '실제 작물 단계, 사육과 가공 상태, 파종·수확·급여·가공 동작을 표시. 산책은 예시 농장 사용.'],
  ['editing','배치와 이동 미리보기',['edit','island'],'Game.tsx#editGhosts','exact','isle-edit.mjs#isleEditor',
    '원본 도면의 선택 범위, 회전, 배치 가능 여부와 임시 외형을 표시. 산책용 지형 편집기는 별도 도구.'],
  ['resources','벌목과 채굴 대상',['readyNodes','gathering'],'Game.tsx#frame','partial','gather-effects.mjs#gatherEffects',
    '오늘의 나무 표식과 그루터기, 광석 균열, 타격과 파편, 실제 수령한 품목을 표시. 산책은 예시 배치.'],
  ['mine','폐광 입구와 발파',['mineOpen','bombAt','blast'],'Game.tsx#bombScene','partial','mine-path.mjs#openMinePath',
    '보수 상태에 따라 입구 외형을 바꾸고 폭탄 위치와 진행률로 심지와 폭발 표시. 산책은 열린 통로를 사용.'],
]

// These owners act before or alongside drawing. They are not additional
// WorldScene fields. Keep the existing loop, calls, payloads and persistence.
const systems = [
  ['controls','입력과 이동 제한','Game.tsx#frame','partial','free-walk.mjs#joystickVector',
    '키보드와 스틱 입력, 카메라 방향 변환, 신발 배율, 메뉴와 낚시 중 이동 제한은 원본에서 처리. 산책은 별도 조작 사용.'],
  ['collision','충돌과 맵 연결','walk.ts#feetBlocked · neighbours.ts#seamAt','partial','layout.mjs#canStep',
    '원본의 발 크기, 해안선, 벽과 이웃 맵 연결 판정을 유지. 타일 일치만으로 픽셀 단위 이동을 검증할 수 없음.'],
  ['action','상호작용 대상 선택','map.ts#interactionNear · Game.tsx#syncHere','partial','shore.js#checkExit',
    '원본이 결정한 대상과 시선을 사용. 산책은 가까운 출구와 이동기 중심으로만 동작.'],
  ['panels','메뉴와 행동 버튼','Game.tsx · Controls.tsx','ui','Game.tsx · Controls.tsx',
    '조작과 창의 기능을 유지하면서 3D용 도구·메뉴·상태 표시를 배치한다. 좁은 화면은 도구 양쪽에서 메뉴와 시점 설정을 펼친다.'],
  ['position','저장 위치와 복귀','position.ts#startPosition · Game.tsx#savePlayer','missing','',
    '계정별 저장 위치를 원본에서 확인하고 도착한 좌표를 저장. 산책의 시점 기록은 별도.'],
  ['world','서버 판정과 진행 상태','Game.tsx#act · logic.ts#logic','missing','',
    '행동 요청, 저장, 보상, 가격과 해금 판정을 기존 서버에 유지. 산책은 계정과 분리되어 결과를 기록하지 않음.'],
]

export function mechanics() {
  const rows=scene.map(([key,name,fields,owner,status,target,note])=>({
    group:'장면 상태', id:'scene/'+key, name, source:'scene.ts#WorldScene · '+fields.join(', ')+' · '+owner,
    status,target,note,
  }))
  for (const [key,name,source,status,target,note] of systems) {
    rows.push({group:'게임 동작', id:'system/'+key, name, source,status,target,note})
  }
  return rows
}
