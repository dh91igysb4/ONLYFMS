// 동굴 맵(cave). 순수 모듈. 숲 동굴 입구의 돌무더기를 치우면(15,000G) 열린다. 실내라 비·눈·밤 색조가 없다.
// 남쪽 입구에서 위로 갈수록 깊다: 첫 방 웅덩이(u, cave1) → 둘째 방 수정 웅덩이(q, cave2) → 가장 깊은 방 용암(L, cave3).
import { defineMap } from '../map.ts'
import { MINE_DOOR_FRONT } from '../mine/nav.ts'

// 테두리는 남쪽 출구(tx 24~25의 바닥)를 빼면 동굴 벽(W)이라 걸을 수 없다.
// 방 셋은 좁은 굴로 이어진다. 바닥(_) 위 바위(o)는 장식. 용암은 동굴 바닥으로만 둘러싼다(모래 옆 물가 거품 없음).
export const CAVE = defineMap('cave', [
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWW____________WWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWW_____LLLLLLL______WWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWW____LLLLLLLLLLL_____WWWWWWWWWWWWWWWWW',
  'WWWWWWWWWW___o_LLLLLLLLLLLL___o_WWWWWWWWWWWWWWWW',
  'WWWWWWWWWW______LLLLLLLLLL_______WWWWWWWWWWWWWWW',
  'WWWWWWWWWWW_______LLLLLL________WWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWW__________________WWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWW____WWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWW____WWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWW____WWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWW________WWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWW______qqq_____WWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWW____qqqqqqqq_____WWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW___o_qqqqqqqqqq_____WWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW_____qqqqqqqqqq___o__WWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWW_____qqqqqqqq_______WWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWW______qqqq_______WWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWW___________WWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWW____WWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWW____WWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWW____WWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWW_____________WWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWW_____uuuu________WWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWW____uuuuuuu___o_____WWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWW___uuuuuuuuu_________WWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWW___uuuuuuu____uuu____WWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWW_o__uuu_____uuuuu___WWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWW_________________WWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWW_____________WWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWW_______WWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWW__WWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWW__WWWWWWWWWWWWWWWWWWWWWW',
], {
  spots: { 'cave-pool': 'cave1', crystal: 'cave2', lava: 'cave3' },
  // 남쪽 출구 → 숲 동굴 입구 바로 아래 빈터
  exits: [{ edge: 's', from: 24, to: 25, target: 'forest', entry: { tx: 35, ty: 6, facing: 'down' } }],
  indoor: true,
  // 순간이동기: 첫 방 동쪽(입구에서 올라오는 길 옆). 세계 지도에서 숲 북쪽 산속
  teleporter: { tiles: { tx: 29, ty: 25, w: 2, h: 2 }, front: { tx: 30, ty: 27, facing: 'down' } },
  // 갱도 입구: 용암 방 북쪽 벽의 2×2(tx 20~21, ty 0~1, 벽이라 못 걷는다). 앞 칸 (20,2)은 바닥. 광산 보수·입장은 화면이 정한다
  fixtures: [{ front: MINE_DOOR_FRONT, act: { kind: 'mineDoor' } }],
  world: { tx: -40, ty: -70 },
})
