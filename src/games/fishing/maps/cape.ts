// 등대 갯바위 맵(cape, 기능 플래그 REGION_FLAGS.cape). 순수 모듈. 마을 모래사장 동쪽 끝에서 이어지는 바위 곶
// (기획 https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP 「등대 갯바위」).
// 서쪽 모래사장(마을 모래사장과 맞닿는다)에서 남동쪽으로 회색 갯바위(G)가 바다로 뻗고, 곶 안쪽 움푹한 곳에 조수 웅덩이(l)가 있다.
// 곶 끝에서 동쪽으로 콘크리트 방파제(#)가 나가고, 끝에 빨간 등대(CAPE_LIGHTHOUSE, 못 걷는 칸)와 테트라포드(o)가 있다.
// 방파제 북쪽 선착장(K)은 유빙 바다로 가는 쇄빙선 자리다(유빙 바다가 열릴 때 배를 단다). 북쪽은 풀 언덕과 절벽(c)이다.
import { defineMap } from '../map.ts'
import { regionOn } from '../regions.ts'

/** 방파제 끝 등대 칸(못 걷는 칸). 2D는 바위로 그리고 3D가 등대를 세운다 */
export const CAPE_LIGHTHOUSE: { tx: number; ty: number } = { tx: 46, ty: 32 }

// 테두리는 서쪽 변(모래사장 ty 11~25는 마을 맵 동쪽 변과 맞닿는다. 마을 쪽이 바위라 ty 19~21 출구로만 건넌다)을 빼면
// 나무·절벽·바다라 걸을 수 없다.
// 갯바위(곶 앞바다)는 바다(~)를 보면, 조수 웅덩이는 웅덩이(l)를 보면 낚는다. 웅덩이는 썰물에만 열린다(CAPE_AREA.tideSpots).
const CAPE_ROWS: readonly string[] = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'T,,,T,,,,T,,,,T,,,T,,,,,T,,fT,,,,,,,,,,,,,,,,,,T',
  'TT,,,,,,,T,,,,,,,,T,T,,,,,,,Tf,fT,T,,,,T,TT,,,,T',
  'T,T,T,,f,T,,,,,,,,,T,f,,,,,,,,,,T,T,,,T,,T,,ff,T',
  'T,,,,f,f,Tf,,,,fT,,,T,,,,T,,,,,,T,,,,,,,,T,,f,,T',
  'T,,,=,,,,,T,T,,T,,,,,TTfT,,,,,,,,,,,,,,,,,,,T,,T',
  'T,TT=,,,T,,,,,fT,,,,,,T,,T,T,f,,,,,,,,,,,,f,fT,T',
  'T,,T=,,,,,,,,,T,,,T,,,,,,,f,,,TT,,,,,,,,,,,f,,fT',
  'TT,,=,,,,T,,,,,,,,fcccccccccc,T,,,TT,,,f,,,,,,,T',
  'T,,,=ff,,,,,,Tcccccccccccccccccccc,,,,ff,,,,,,,T',
  'T,,,=f,,,f,,T,ccccccccccccccccccccc,f,,T,,,,f,,T',
  '....=...............~~~~~~~~~cccccccccf,,,,,,,,T',
  '....=...............~~~~~~~~~~~~~~cccccccc~~~c~~',
  '.=========.........~~~~~~~~~~~~~~~~ccccccccccccc',
  '.........=.........~~~~~~~~~~~~~~~~~~~cccccccccc',
  '.........=........~~~~~~~~~~o~~~~~~~~~~~~~ccc~cc',
  '.........=........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '.........=.......~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  'o........=.......~~~~~~~~~~~~~~~~~~~~~~~o~~~~~~~',
  '.........=.....Go~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '...............GGGo~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '...............GGGGGGG~~~~~~~~~~~~~~~~~~~~~~~~~~',
  'o..............GGGGGGGGG~~~~~~~~~~~~~~~~~~~~o~~~',
  'o..............GGGGGGGGlll~~~~~~~~~~~~~~~~~~~~~~',
  'o.............~oGGGGGGGGlllG~~~~~~~~~~~~~~~~~~~~',
  '.............~~~~GGGGGGGGGGGGo~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~GooGGGGGGGGGll~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~GoGGGGGGGGlol~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~oGGGGGGGGGGGG~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~GoGGGGGGGGGGG~~~~~~~~~',
  '~~~~~~~~o~~~~~~~~~~~~~~~~~~~~GGGGGGGGGGGGo~~K~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~oGGGGGGGGGGGGGKoo~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~GGGGG########o~',
  '~~~~~~~~~~~~~~~~~o~~~~~~~~~~~~~~~~~~GGGGGGGGooo~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~GGGGGo~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
]

/** 쇄빙선 선착장(유빙 바다가 켜졌을 때만 배를 단다): 방파제 북쪽 선착장 끝에서 위(배)를 보면 유빙 바다로 */
export function capeMap(floe: boolean) {
  return defineMap('cape', [...CAPE_ROWS], {
    tidal: true,
    spots: { water: 'rock', lagoon: 'reef' },
    // 서쪽 출구 → 마을 동쪽 출구(모래사장 끝) 두 칸 안쪽
    exits: [{ edge: 'w', from: 19, to: 21, target: 'village', entry: { tx: 45, ty: 20, facing: 'left' } }],
    // 순간이동기: 서쪽 모래사장, 길 오른쪽
    teleporter: { tiles: { tx: 12, ty: 15, w: 2, h: 2 }, front: { tx: 12, ty: 17, facing: 'down' } },
    // 마을(0,0) 동쪽에 붙는다. 마을 행 19~21 ↔ 갯바위 행 19~21
    ...(floe ? { docks: [{ front: { tx: 44, ty: 30, facing: 'up' as const }, target: 'floe' as const, entry: { tx: 38, ty: 29, facing: 'left' as const }, boat: { tx: 44, ty: 29 } }] } : {}),
    world: { tx: 48, ty: 0 },
  })
}

export const CAPE = capeMap(regionOn('floe'))
