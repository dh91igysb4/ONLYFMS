// 펨트랩 맵(설계 §5.3). 가로 40 × 세로 24칸, 칸 = 24u. 모두 오리지널 모양.
// 순수 데이터, 외부 의존 없음(Deno 번들).

export const COLS = 40
export const ROWS = 24
/** 칸 크기(u) */
export const CELL_U = 24

/** 칸 종류: 빈칸 · 땅(단단함) · 물(닿으면 탈락) */
export const T_EMPTY = 0
export const T_ROCK = 1
export const T_WATER = 2

export type MapDef = {
  id: string
  name: string
  /** ROWS × COLS, 줄 우선(index = y * COLS + x) */
  tiles: Uint8Array
  /** 출발 칸(캐릭터 발이 이 칸 바닥에 선다) */
  start: { x: number; y: number }
  /** 골 깃발 왼쪽 위 칸(2×2) */
  goal: { x: number; y: number }
  /** 배치 금지 칸(출발·골 주변 2칸 등) */
  noPlace: Uint8Array
}

type Op = [x0: number, y0: number, x1: number, y1: number, t: number]

function build(id: string, name: string, ops: Op[], start: { x: number; y: number }, goal: { x: number; y: number }): MapDef {
  const tiles = new Uint8Array(COLS * ROWS)
  for (const [x0, y0, x1, y1, t] of ops) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * COLS + x] = t
  }
  const noPlace = new Uint8Array(COLS * ROWS)
  const block = (cx0: number, cy0: number, cx1: number, cy1: number) => {
    for (let y = Math.max(0, cy0); y <= Math.min(ROWS - 1, cy1); y++) {
      for (let x = Math.max(0, cx0); x <= Math.min(COLS - 1, cx1); x++) noPlace[y * COLS + x] = 1
    }
  }
  // 출발 칸 주변 2칸(캐릭터 키 1칸 위까지), 골 2×2 주변 2칸
  block(start.x - 2, start.y - 3, start.x + 2, start.y + 2)
  block(goal.x - 2, goal.y - 2, goal.x + 3, goal.y + 3)
  return { id, name, tiles, start, goal, noPlace }
}

/** 채석장: 왼쪽 바위 턱에서 출발, 가운데 깊은 구덩이와 돌기둥, 오른쪽 높은 바위 위 골 */
const quarry = build(
  'quarry',
  '채석장',
  [
    [0, 16, 8, 23, T_ROCK],
    [11, 16, 13, 23, T_ROCK],
    [16, 15, 17, 23, T_ROCK],
    [20, 14, 22, 23, T_ROCK],
    [25, 13, 26, 23, T_ROCK],
    [29, 12, 39, 23, T_ROCK],
    // 바위 턱의 울퉁불퉁한 모양
    [0, 15, 1, 15, T_ROCK],
    [33, 11, 34, 11, T_ROCK],
  ],
  { x: 4, y: 15 },
  { x: 36, y: 10 },
)

/** 수로: 바닥 전체가 물, 물 위 기둥 몇 개, 골은 높은 수문 위 */
const canal = build(
  'canal',
  '수로',
  [
    [0, 21, 39, 23, T_WATER],
    [0, 14, 6, 23, T_ROCK],
    [9, 15, 10, 23, T_ROCK],
    [13, 14, 14, 23, T_ROCK],
    [17, 14, 18, 23, T_ROCK],
    [21, 13, 22, 23, T_ROCK],
    [25, 12, 26, 23, T_ROCK],
    [29, 11, 39, 23, T_ROCK],
    // 수문 위 난간
    [39, 9, 39, 10, T_ROCK],
  ],
  { x: 3, y: 13 },
  { x: 36, y: 9 },
)

export const MAPS: Record<string, MapDef> = { quarry, canal }
export const MAP_IDS = ['quarry', 'canal'] as const
export const MAP_NAMES: Record<string, string> = { quarry: quarry.name, canal: canal.name }

export function getMap(id: string): MapDef {
  return MAPS[id] ?? quarry
}

export function tileAt(m: MapDef, x: number, y: number): number {
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return T_EMPTY
  return m.tiles[y * COLS + x]
}
