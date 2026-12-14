// 숲 맵(forest). 순수 모듈.
// 빽빽한 나무 사이 오솔길. 북쪽 절벽(c)에서 폭포(w)가 웅덩이(b)로 떨어지고, 남서쪽 빈터에 연못(p)이 있다.
import { defineMap } from '../map.ts'
import { openForest } from '../forestGaps.ts'

/** 벌목 나무 자리(chop.ts CHOP_TREES). 빈 칸 열기에서도 늘 나무로 남긴다 */
export const FOREST_CHOP_SPOTS: readonly (readonly [number, number])[] = [
  [16, 5], [32, 5], [30, 6], [37, 6], [16, 7], [29, 7], [32, 7], [36, 7], [31, 9], [11, 11], [14, 11],
  [15, 12], [18, 12], [5, 13], [15, 14], [21, 14], [7, 15], [26, 15], [28, 15], [10, 16], [14, 17],
  [12, 20], [15, 21], [18, 21], [6, 24], [6, 26], [39, 26], [41, 26], [20, 28], [9, 31], [41, 32],
]

// 테두리는 동쪽 출구(ty 6~7의 길 — 강)와 서쪽 출구(ty 11~12의 길 — 늪지)를 빼면 나무·절벽이라 걸을 수 없다.
// 길(=): 동쪽 출구 → 서쪽으로 갈라져 위로는 폭포 웅덩이 빈터, 아래로는 연못 빈터, 남동쪽 꽃 빈터.
// 웅덩이 가 풀밭에서 웅덩이를 보면 waterfall, 연못 가에서 연못을 보면 pond. 폭포·절벽 앞은 낚시 불가.
// 동굴 입구(E): 웅덩이 동쪽 작은 빈터 위 절벽(tx 35, ty 5). 동굴을 열기 전에는 돌무더기로 막혀 있고,
// 바로 아래 빈터(tx 35, ty 6)에서 위를 보면 구매 창. 열리면 입구 칸에 들어서는 순간 동굴로 간다.
// 동쪽 끝 아래 4줄(ty 34~37)은 강 맵이 아니라 마을 북서쪽 숲과 맞닿아 이어지지 않는다: 늘 나무
const EAST_VILLAGE_EDGE = [34, 35, 36, 37].flatMap((y) => [`46,${y}`, `47,${y}`])

export const FOREST = openForest(defineMap('forest', [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'TTTTTcccccccccccccccccwwwccccccccccccccccccTTTTT',
  'TTTTTcccccccccccccccccwwwccccccccccccccccccTTTTT',
  'TTTTTcccccccccccccccccwwwccccccccccccccccccTTTTT',
  'TTTTTcccccccccccccccccwwwccccccccccccccccccTTTTT',
  'TTTTTTTTTcccTTT,T,ccccwwwccc,,,fTccEcccTTTTTTTTT',
  'TTTTTTTTTTTTTTT,f,,,obbbbb,,,,T,To,,,TTTTTTTTT==',
  'TTTTTTTTTTTTTTT,T,obbbbbbbbboT,,T,,,T===========',
  'TTTTTTTTTTTTTTf,,f,bbbbbbbbb,,,f,,f,,=,TTTTTTTTT',
  'TTTTTTTTTTTTTT,f,,,bbbbbbbbbf,,Tf,,,,=TTTTTTTTTT',
  'TTTTTTTTT,,TTT,,,,,ofbbbbb,o,,,,,,,,T=TTTTTTTTTT',
  '======,,,,,Tf,T,f,,,,,,f,,,,,,,,TTTTT=TTTTTTTTTT',
  '=======,,,,,,,,T,,T,,,,f,,,,,,,,TTTTT=TTTTTTTTTT',
  'TTTTTT========================,,,,,,,=TTTTTTTTTT',
  'TTTTT,,,f,,f,,,T,TTT,T,,,f,f,=========,TTTTTTrrr',
  'TTTTTT,T,ff,,fffTTTTTTTTT,T,T,,,,,,,,=,TTTTTTTrr',
  'TTTTTTTT,,T,,,,fTTTTTTTTTTTTTTTTTTTT,=,TTTTTTTrr',
  'TTTTTTTTTTT,,,T,TTTTTTTTTTTTTTTTTTTT,=,,,,,,,rrr',
  'TTTTTTTTTTTTT,,fTTTTTTTTTTTTTTTTTTTT,=,,,,,,rrrr',
  'TTTTTTTTTTTTT,,,TTTTTTTTTTTTTTTTTTTT,=,,,,,rrrrr',
  'TTTTTTTTTTT,T,,,TTTTTTTTTTTTTTTTTTTT,=,TTTTrrrrT',
  'TTTTTTTTTT,,,,,T,,T,,TTTTTTTTTTTTTTT,=,TTTTrrrrT',
  'TTTTTTTTTTf,,,,,,,,,,,TTTT,,,,,,,,,,,=,TTTTrrrrT',
  'TTTTTTTT,f,,,,,,,,,,,,fTT,============,TTTTrrrrT',
  'TTTTT,T,,pppppppp,ff,,,TT,=,,,,,,,,,,=,TTTTrrrrT',
  'TTTTT,f,,poppppppp,,,,,,,,=,TTTTTTTT,=,TTTTrrrrT',
  'TTTTTTT,ppppppppopp,,======,TTTTTTTT,=,T,T,rrrrT',
  'TTTTTT,,ppppppppppp,,,,,,,,TTTTTTTTT,=,,,,,rrrrT',
  'TTTTTf,,,ppppppppp,fTT,TTTTTTTTTTTTT,=,,,,,rrrrT',
  'TTTTTTT,,f,,,pp,,,,ffTTTTTTTTTTTTTTT,====,,rrrrT',
  'TTTTTTTT,,,,,,,,,f,fTTTTTTTTTTTTTTTT,,,,,,,rrrrT',
  'T,,,,,,,,T,f,,,,,,TTTTTTTTTTTTTTTTTTTTTT,,,rrrrT',
  'T,,TTTTTTTT,TT,TTTTTTTTTTTTTTTTTTTTTTTTT,TrrrrrT',
  'T,,TTTTTrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrT',
  'T,,TTTrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrTT',
  'T,,TrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrTTTTT',
  'T,,rrrrTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'T,,rrrrTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
], {
  spots: { pond: 'pond', basin: 'waterfall' },
  exits: [
    // 동쪽 출구 → 강 서쪽 출구 두 칸 안쪽
    { edge: 'e', from: 6, to: 7, target: 'river', entry: { tx: 2, ty: 6, facing: 'right' } },
    // 동굴 입구 → 동굴 남쪽 출구 두 칸 안쪽
    { at: { tx: 35, ty: 5, w: 1, h: 1 }, target: 'cave', entry: { tx: 24, ty: 31, facing: 'up' } },
    // 서쪽 출구 → 늪지 동쪽 출구 두 칸 안쪽. 잠긴 동안 엉킨 덩굴(tx 1, ty 11~12)이 막는다
    { edge: 'w', from: 11, to: 12, target: 'swamp', entry: { tx: 45, ty: 11, facing: 'left' } },
    // 남쪽 → 갯벌 북서쪽 강가 오솔길(tx 1)
    { edge: 's', from: 1, to: 2, target: 'tideflat', entry: { tx: 1, ty: 2, facing: 'down' } },
  ],
  gates: [
    { area: 'cave', tiles: { tx: 35, ty: 5, w: 1, h: 1 }, look: 'rubble', front: { tx: 35, ty: 6, facing: 'up' } },
    { area: 'swamp', tiles: { tx: 1, ty: 11, w: 1, h: 2 }, look: 'vines', front: { tx: 2, ty: 11, facing: 'left' } },
  ],
  // 순간이동기: 폭포 빈터로 오르는 길(tx 29) 끝 서쪽 풀밭. 세계 지도에서 강 서쪽
  teleporter: { tiles: { tx: 28, ty: 11, w: 2, h: 2 }, front: { tx: 28, ty: 13, facing: 'down' } },
  world: { tx: -48, ty: -34 },
}), new Set([...FOREST_CHOP_SPOTS.map(([x, y]) => `${x},${y}`), ...EAST_VILLAGE_EDGE]), ['e', 'w', 's'])
