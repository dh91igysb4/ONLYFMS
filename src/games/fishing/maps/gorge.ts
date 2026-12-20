// 안개 계곡 맵(gorge, 기능 플래그 REGION_FLAGS.gorge). 순수 모듈. 마을 강 동쪽 상류 골짜기(기획 https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP 「안개 계곡」).
// 동쪽 절벽(c)에서 폭포(w)가 깊은 소(b, 폭포 웅덩이)로 떨어지고, 소에서 나온 물이 바위 여울(r, 강물)을 지나 서쪽 강 맵으로 흘러든다.
// 북쪽 기슭 길(=)이 소까지 가고, 여울 가운데 징검다리(H)로 남쪽 기슭에 건넌다. 남쪽은 절벽, 그 너머는 숲. 안개가 낀다(장면 효과).
import { defineMap } from '../map.ts'
import { openForest } from '../forestGaps.ts'

// 테두리는 서쪽 변(위쪽 길 ty 6~7은 강 맵 북쪽 들판, 여울 ty 15~19는 강 맵 강물과 맞닿는다)을 빼면 나무·절벽이라 걸을 수 없다.
// 소는 기슭(북쪽 길 끝·소 둘레 풀밭)에서, 여울은 기슭과 징검다리 어디서든 물을 보면 낚는다.
export const GORGE = openForest(defineMap('gorge', [
  'TTTTTTTTTTTTTTTTTTccccccccccccccccccwwwcccccccTT',
  'TTTTTTTTTTTTTTTTTTccccccccccccccccccwwwcccccccTT',
  'T,,T,TT,,,,,,,,,,,ccccccccccccccccccwwwcccccccTT',
  'T,T,,,,,,,T,,,,,,,,,TcccccccccccccccwwwcccccccTT',
  'T,,,,T,,,,,,T,T,,,,,,T,,ccccccccccccwwwcccccccTT',
  'T,,,,,,,,,,,,,,,,,,,,,,,,,fcccccccccwwwcccccccTT',
  '===,,,,,,T,,o,,,,,,,,,,,,,,,,,o,,Tbbbbbbb,,,,,TT',
  '============================,,,,bbbbbbbbbbb,,,TT',
  'TT,,,,,,,,,,,o,,,,,,,,,,,T,=,o,bbbbbbbbbbbbbo,TT',
  'T,,,,,,,,,T,T,,,=,,,,,,o,,,=,,bbbbbbbbbbbbbbb,TT',
  'T,,,,,,,,,,,,,,,=,,,,,,,,,,=,.bbbbbbbbbbbbbbb,TT',
  'T,,,,,,,o,T,,,,,=T,,,,,,,,,T.rbbbbbbbbbbbbbbb,TT',
  'T,,,,,,,,,,,T,,,=,,,....,.,,rrrbbbbbbbbbbbbbofTT',
  'T,,,,,,,,TT,,,,,,...rrrrrrrrrrrrbbbbbbbbbbb,,,TT',
  'TT,,,,,,,,,,,,o,HHrrrrrrrrrrrrorrrbbbbbbb,,,,,TT',
  'r.,o,.,..,,,,.orHHrrrrrrrrrrrrrrrrr,,,,,,,o,T,TT',
  'rrrorrrrrrrrrrrrHHrrrrrrrrorrrrrrr.,T,,,,,,,,,TT',
  'rrrrrrrrrrrrrrrrHHorrrrrrrrrrrrrr,,,,,,T,,,,,,TT',
  'rrrrrrorrrrrrrrr,.,T,,.,.rrrrrrrr,o,,,,,,,,,T,TT',
  'rrrrrrrrrorrr.,o,,,,,,T,,.T..,,.f,T,T,,,,,,,,,TT',
  'Trrrrrrrrr,..,o,,,,,,T,,,,,,,o,,,,,,,,,,,,,,,,TT',
  'T,,,rrr,,.T,,T,,,,,,,,,,,,,,,,,T,,,,,,,,,,,,,,TT',
  'TT,,T..,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,o,,,,,,TT',
  'T,,,TT,o,,==============,,,,T,,,,,,,,,,,,,,,,,TT',
  'T,,,,,,,,T,,,,,,,ccccc,T,,,,,,T,,,T,,,,,,,ccccTT',
  'Tccc,,,,,ccccccccccccccccccccc,,T,ccccccccccccTT',
  'TcccccccccccccccccccccccccccccccccccccccccccccTT',
  'TccccccccccccccccTTTTTccccccccccccccccccccTTTTTT',
  'TTTTcccccTTTTTTTTTTTTTTTTTTTTTccccTTTTTTTTTTTTTT',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
], {
  fog: true,
  spots: { basin: 'pool', river: 'rapids' },
  // 서쪽 출구 → 강 맵 동쪽 출구(길 끝) 두 칸 안쪽
  exits: [{ edge: 'w', from: 6, to: 7, target: 'river', entry: { tx: 45, ty: 7, facing: 'left' } }],
  // 순간이동기: 남쪽 기슭 동쪽 풀밭
  teleporter: { tiles: { tx: 36, ty: 20, w: 2, h: 2 }, front: { tx: 36, ty: 22, facing: 'down' } },
  // 세계 지도에서 강 맵 바로 동쪽(강 맵 48칸 폭)
  world: { tx: 48, ty: -34 },
}), new Set(), ['w'])
