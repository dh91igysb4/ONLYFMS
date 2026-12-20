// 마을 강 맵(river). 순수 모듈.
// 가운데를 가로로 굽이치는 강, 그 위에 나무 다리(H) 하나. 남쪽 들판은 마을로, 북쪽 들판은 서쪽 숲으로 이어진다.
// 북쪽 절벽 사이 골짜기에는 산 호수로 가는 다리(H, 산 호수를 열기 전에는 무너진 다리).
import { defineMap } from '../map.ts'
import { openForest } from '../forestGaps.ts'
import { regionOn } from '../regions.ts'

// 테두리는 출구 세 곳(남쪽 tx 24~25, 서쪽 ty 6~7, 북쪽 tx 24~25의 길)을 빼면 나무·강물·절벽이라 걸을 수 없다.
// 길(=): 남쪽 출구 → 위로 꺾여 다리 남단 → 다리(tx 31~32) → 북쪽 들판을 서쪽으로 → 서쪽 출구.
//        북쪽 들판의 길(tx 24)에서 위로 → 골짜기 다리(tx 24~25, ty 2~3) → 북쪽 출구.
// 강가 모래톱(.)과 풀밭, 다리 위 어디서든 강물을 보면 낚시. 강 속 바위(o)는 찌가 멈추는 곳.
// 골짜기 물(ty 2)도 강물이다. 골짜기 다리 말고는 절벽이라 북쪽 출구로 가는 다른 길은 없다.
const RIVER_ROWS: readonly string[] = [
  'TTTTTTTTTTTTTTTTTTTccccc==ccccTTTTTTTTTTTTTTTTTT',
  'T,,T,,TT,,,,,,T,,TTccccc==ccccTT,,TTTTT,,,TT,TTT',
  'TT,,,,,,,,,f,,TT,TocrrrrHHrrrcoT,,,,,,,,,T,f,,,T',
  'TT,,TTTf,,,,,,,,ff,o,cccHHcc,o,T,,f,,,,TTT,,,fTT',
  'TTf,TTTT,,,,,T,,,,,,f,,,==,,,,,,,,,,,,TTTTT,,TTT',
  'T,,,TTT,,,,,,,,,T,,,ff,,=,,,,,,,,,,,f,,TTT,f,,,T',
  '=============,,,,,ff,,f,=,,T,,,,,,,,,,,,f,f,,,TT',
  '===,,,,,o,,,=============,,,,,,,,,,T,,,,,,o,,,,T',
  'T,,,,,,,,,,,,,,,,,,,,,,,=,,,,,,,,,TT,,,f,T,,f,TT',
  'TT,,,,,,,,,,,,,f,,,,,,,,========,,,T,,f,f,,,,,TT',
  'TT,,f,,,Tf,,f,,f,,,,,T,,,,,,,,,=,,,,,,,f,f,,TT,T',
  'TT,,,,,fT,,f,,,,T,,,,,,,rrrrrr,=,,,,,,,T,,,,,,fT',
  'T,T,,,,,f,,,,,,,,,,,,,rrrrrrrrrHHrr,o,,f,,,,,,TT',
  'T,,,,,,,,,,f,,,,,,,rrrorrrrrrrrHHrrrrr,,,,,f,TTT',
  'rr,,,,,,,,,,,,...rrrrrrrrrrrrrrHHrrrrrrrr,,,,,,T',
  'rrrorr,,,,,...rrrrrrrrrrrrrrrrrHHrrrrrrrrrrrrrrr',
  'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrHHrrrrrrrrrrrorrr',
  'rrrrrrrrrrrrrrrrrrrrrrrrrro,,,,=,,,,,..rrrrrrrrr',
  'rrrrrrrrrrrrrrorr...,,,,,,,,,,,=,,,,,,,...rrrrrr',
  'rrrrrrrrrrrr.....,,,,,,,,,,,,,,=,,,,,f,,,,...rrr',
  'Trrrrro.........,,,,,,,,,,,f,,,=,,,,,,,,,,,,,,,T',
  'TT,,,..,.,.T,,,,,,,,,,,,f,,,,,,=,,,,,,,,,T,,,T,T',
  'TT,,,,,,,f,,,f,,,,,,,,ff,,,ff,,=,,,,T,T,,,,,,,TT',
  'TT,,,,,,,,f,,,,,,T,,,,,,,,f,T,,=,fT,,,,,,,,,,,TT',
  'T,,,,f,,,,,f,,,TTTT,,,T,,,,,====f,,f,f,,,,,,,,,T',
  'T,,TTTf,,f,,f,,,,,,,,,,,ff,,=,,,,,f,,,,,,TTTT,TT',
  'TT,TTT,,fff,,,,,,,,,,,,,,,,,=,,f,,,,TT,,,TTTT,TT',
  'TT,TTT,,,Tf,,,f,,,,,,,,,=====,,,,,,,,,,,,TTTf,TT',
  'T,,,,,,,,,,,ff,T,,,,o,,,==,,,,,,,of,,,,,,,T,f,,T',
  'TT,,,,,,,,,,f,TT,T,,,,,,==f,,,,f,,,,T,,,T,,Tf,fT',
  'T,,,,,,,,,,,f,,,,,f,f,,,==,,,,,,,,,TTT,,,,,,f,fT',
  'T,,,,,T,,,,,,T,,,f,,,,,,==f,,,,,,,,,T,,,,,,ff,,T',
  'TTTT,,f,,,,,,f,T,fTT,T,T==,,TTT,TT,TTT,T,,TT,,,T',
  'TTTTTTTTTTTTTTTTTTTTTTTT==TTTTTTTTTTTTTTTTTTTTTT',
]

/**
 * 안개 계곡(기능 플래그 REGION_FLAGS.gorge)이 켜졌을 때 바뀌는 칸: 북쪽 들판 길(ty 7)을 동쪽 변까지 잇고(tx 25~47),
 * 동쪽 변 ty 6 칸을 풀밭으로 연다. 강물(ty 15~19)은 이미 동쪽 변까지 흐른다(계곡 여울과 맞닿는다)
 */
export function riverRows(gorge: boolean): string[] {
  if (!gorge) return [...RIVER_ROWS]
  return RIVER_ROWS.map((row, ty) => {
    if (ty === 7) return row.slice(0, 25) + '='.repeat(row.length - 25)
    if (ty === 6) return row.slice(0, 45) + ',,,'
    return row
  })
}

export function riverMap(gorge: boolean) {
  return openForest(defineMap('river', riverRows(gorge), {
  spots: { river: 'river' },
  exits: [
    // 남쪽 출구 → 마을 북쪽 출구 두 칸 안쪽
    { edge: 's', from: 24, to: 25, target: 'village', entry: { tx: 24, ty: 2, facing: 'down' } },
    // 서쪽 출구 → 숲 동쪽 출구 두 칸 안쪽
    { edge: 'w', from: 6, to: 7, target: 'forest', entry: { tx: 45, ty: 7, facing: 'left' } },
    // 북쪽 출구 → 산 호수 남쪽 출구 두 칸 안쪽
    { edge: 'n', from: 24, to: 25, target: 'lake', entry: { tx: 24, ty: 45, facing: 'up' }, far: true },
    // 동쪽 출구(안개 계곡이 켜졌을 때만) → 계곡 서쪽 길 두 칸 안쪽
    ...(gorge ? [{ edge: 'e' as const, from: 6, to: 7, target: 'gorge' as const, entry: { tx: 2, ty: 7, facing: 'right' as const } }] : []),
  ],
  // 산 호수를 열기 전에는 골짜기 다리가 무너져 있다. 다리 남쪽 길에서 위를 보면 구매 창
  // 안개 계곡을 열기 전에는 동쪽 길 끝이 낙석에 막혀 있다(계곡 길 정비). 길 끝에서 오른쪽을 보면 구매 창
  gates: [
    { area: 'lake', tiles: { tx: 24, ty: 2, w: 2, h: 2 }, look: 'broken-bridge', front: { tx: 24, ty: 4, facing: 'up' } },
    ...(gorge ? [{ area: 'gorge' as const, tiles: { tx: 46, ty: 6, w: 1, h: 2 }, look: 'rubble' as const, front: { tx: 45, ty: 7, facing: 'right' as const } }] : []),
  ],
  // 순간이동기: 다리 남쪽 들판, 강가 모래톱 아래 풀밭. 세계 지도에서 마을 바로 북쪽
  teleporter: { tiles: { tx: 39, ty: 19, w: 2, h: 2 }, front: { tx: 39, ty: 21, facing: 'down' } },
  world: { tx: 0, ty: -34 },
  }), new Set(), gorge ? ['s', 'w', 'e'] : ['s', 'w'])
}

export const RIVER = riverMap(regionOn('gorge'))
