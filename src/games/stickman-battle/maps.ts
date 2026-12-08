// 스틱맨 배틀 맵 (설계 docs/superpowers/specs/2026-12-08-stickman-battle-design.md §4). 순수 데이터, 외부 의존 없음.
// 좌표는 u, y는 아래로 증가. 지형은 축에 맞춘 상자. 왼쪽 절반(좌석 0 쪽)과 가운데 상자만 적고 오른쪽은 좌우를 뒤집어 만든다.

export const WORLD_W = 1600
export const WORLD_H = 900

export type Rect = { x: number; y: number; w: number; h: number }

export type MapDef = {
  id: string
  name: string
  /** 물 높이. 막대 인간의 발이 이 아래로 내려가면 죽는다 */
  water: number
  rects: Rect[]
  /** 좌석마다 처음 자리(발 위치) 5개. 좌석 1은 좌석 0을 뒤집은 것 */
  spawns: [[number, number][], [number, number][]]
  /** 그림 분위기(화면 전용) */
  theme: 'sea' | 'site' | 'rock'
}

type HalfDef = Omit<MapDef, 'rects' | 'spawns'> & { left: Rect[]; center: Rect[]; spawns: [number, number][] }

const mirror = (r: Rect): Rect => ({ x: WORLD_W - r.x - r.w, y: r.y, w: r.w, h: r.h })

function build(d: HalfDef): MapDef {
  return {
    id: d.id,
    name: d.name,
    water: d.water,
    theme: d.theme,
    rects: [...d.left, ...d.center, ...d.left.map(mirror)],
    spawns: [d.spawns, d.spawns.map(([x, y]) => [WORLD_W - x, y] as [number, number])],
  }
}

const PIER = build({
  id: 'pier',
  name: '부두',
  water: 800,
  theme: 'sea',
  left: [
    { x: 0, y: 700, w: 420, h: 200 },
    { x: 120, y: 640, w: 140, h: 60 },
    { x: 420, y: 690, w: 180, h: 16 },
    { x: 300, y: 520, w: 160, h: 16 },
  ],
  center: [
    { x: 690, y: 720, w: 220, h: 40 },
    { x: 760, y: 660, w: 80, h: 60 },
    { x: 720, y: 470, w: 160, h: 16 },
  ],
  spawns: [[60, 700], [190, 640], [340, 700], [380, 520], [520, 690]],
})

const SITE = build({
  id: 'site',
  name: '공사장',
  water: 820,
  theme: 'site',
  left: [
    { x: 0, y: 760, w: 300, h: 140 },
    { x: 60, y: 620, w: 220, h: 16 },
    { x: 200, y: 480, w: 200, h: 16 },
    { x: 80, y: 340, w: 180, h: 16 },
    { x: 380, y: 620, w: 160, h: 16 },
  ],
  center: [
    { x: 700, y: 700, w: 200, h: 16 },
    { x: 790, y: 536, w: 20, h: 164 },
    { x: 740, y: 520, w: 120, h: 16 },
    { x: 760, y: 300, w: 80, h: 16 },
  ],
  spawns: [[40, 760], [150, 620], [300, 480], [150, 340], [460, 620]],
})

const CLIFF = build({
  id: 'cliff',
  name: '절벽',
  water: 820,
  theme: 'rock',
  left: [
    { x: 0, y: 740, w: 360, h: 160 },
    { x: 360, y: 690, w: 100, h: 210 },
    { x: 460, y: 640, w: 100, h: 260 },
    { x: 560, y: 590, w: 100, h: 310 },
    { x: 660, y: 530, w: 140, h: 370 },
    { x: 120, y: 560, w: 150, h: 16 },
  ],
  center: [],
  spawns: [[50, 740], [210, 740], [195, 560], [410, 690], [510, 640]],
})

export const MAPS: MapDef[] = [PIER, SITE, CLIFF]

export function getMap(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0]
}
