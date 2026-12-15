// 빽빽한 숲 나무 칸(T)을 띄엄띄엄 세우고, 나무를 세우지 않은 칸은 걷는 땅으로 연다(2026-12-14 사용자: 나무 사이 빈 곳은 지나다니게).
// 순수 모듈. 서버는 이 맵들의 칸을 보지 않으므로(위치는 화면이 정한다) 화면 전용 변경이다.
//
// 나무 고르기(treeSpots): 무리 밖 외톨이 나무(이웃 8칸 가운데 나무 2칸 이하)는 그대로, 무리 속은 이미 세운 나무와
// 같은 줄 2칸·윗줄 1칸(대각 포함) 안에 붙지 않을 때만, 그중 6분의 5만 세운다(옛 그림의 약 1.5배, 사이사이 한 칸 남짓 빈 땅). keep(벌목 나무)은 늘 나무다.
// 맵 테두리 줄은 열지 않는다(막힌 채, 그림은 같은 규칙으로 띄엄띄엄 = 맵 끝). 이웃 맵과 이어진 변(edges)은 안쪽처럼 연다.
// 빈 땅으로 열기(openForest): 빈 칸을 하나씩 열 때 원래 걷던 서로 다른 구역(잠긴 문·순간이동기도 막힌 것으로 본다)을
// 잇게 되면, 또는 물·수렁·절벽 같은 못 걷는 칸 옆이면 그 칸은 나무로 남긴다. 사람 발이 나무 줄기 사이를 대각선으로 빠질 수 있어 이웃은 8방향으로 본다.
import { STATIC_DYNAMIC, isWalkable, tileAt, type MapDef, type Opened } from './map.ts'

const NO_AREAS: Opened = new Set()
/** 이웃 맵과 맞닿아 한 장처럼 이어지는 변(테두리 나무를 안쪽처럼 띄엄띄엄 연다) */
export type Edge = 'n' | 's' | 'e' | 'w'

function hash(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

/** 나무 칸 가운데 나무를 세울 칸(칸 번호 ty*w+tx). keep: 늘 나무("tx,ty") */
export function treeSpots(map: MapDef, keep: ReadonlySet<string> = new Set()): Set<number> {
  const out = new Set<number>()
  const isTree = (x: number, y: number) => tileAt(map, x, y) === 'tree'
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      if (!isTree(tx, ty)) continue
      const i = ty * map.w + tx
      let crowd = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isTree(tx + dx, ty + dy)) crowd++
      let near = false
      for (let dy = -1; dy <= 0 && !near; dy++) for (let dx = -2; dx <= 2 && !near; dx++) if ((dy < 0 || dx < 0) && (dy === 0 || Math.abs(dx) <= 1) && out.has(i + dy * map.w + dx) && tx + dx >= 0 && tx + dx < map.w) near = true
      const h = hash(tx * 7 + 3, ty * 13 + 5)
      if (keep.has(`${tx},${ty}`) || crowd <= 2 || (!near && h % 6 !== 0)) out.add(i)
    }
  }
  return out
}

// 칸 줄(rows) 배열로 찾는다: 숲 맵은 오늘의 벌목 나무만 붙인 사본({ ...FOREST, nodes }, chop.ts forestMap)으로 그리는데,
// 맵 객체로 찾으면 사본에서 값을 잃어 다른 규칙(treeSpots)으로 나무를 고르게 되고 벌목 나무가 안 보이는 칸이 생겼다
const shownOf = new WeakMap<readonly string[], ReadonlySet<number>>()
/** openForest로 빈 칸을 연 맵에서 나무를 그릴 칸(테두리 줄은 띄엄띄엄, 안쪽 나무 칸은 모두). 연 맵이 아니면 undefined */
export const forestShown = (map: MapDef): ReadonlySet<number> | undefined => shownOf.get(map.rows)

/** 이웃 땅 글자(가장 흔한 걷는 칸 글자, 없으면 풀) */
function groundChar(map: MapDef, tx: number, ty: number): string {
  const count = new Map<string, number>()
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx
      const y = ty + dy
      if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue
      const ch = map.rows[y][x]
      const k = tileAt(map, x, y)
      if (k === 'grass' || k === 'sand' || k === 'snow') count.set(ch, (count.get(ch) ?? 0) + 1)
    }
  }
  let best = ','
  let n = 0
  for (const [ch, c] of count) if (c > n) { best = ch; n = c }
  return best
}

/** 나무를 세우지 않은 나무 칸을 걷는 땅으로 바꾼 맵(같은 옵션으로 다시 정의). 열 칸이 없으면 map 그대로 */
export function openForest(map: MapDef, keep: ReadonlySet<string> = new Set(), edges: readonly Edge[] = []): MapDef {
  const { w, h } = map
  const open = new Set(edges)
  const trees = treeSpots(map, keep)
  // 원래 걷던 구역(4방향) 번호
  const comp = new Int32Array(w * h).fill(-1)
  let nComp = 0
  for (let i = 0; i < w * h; i++) {
    if (comp[i] >= 0 || !isWalkable(map, i % w, Math.floor(i / w), NO_AREAS, STATIC_DYNAMIC)) continue
    const q = [i]
    comp[i] = nComp
    for (let k = 0; k < q.length; k++) {
      const x = q[k] % w
      const y = Math.floor(q[k] / w)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const j = ny * w + nx
        if (comp[j] >= 0 || !isWalkable(map, nx, ny, NO_AREAS, STATIC_DYNAMIC)) continue
        comp[j] = nComp
        q.push(j)
      }
    }
    nComp++
  }
  // 합치기: 열린 빈 칸 묶음마다 닿은 원래 구역(-1 = 아직 없음)
  const parent = new Int32Array(w * h).map((_, i) => i)
  const tag = new Int32Array(w * h).fill(-1)
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const isOpen = new Uint8Array(w * h)
  const rows = map.rows.map((r) => r.split(''))
  let changed = false
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h
  for (let ty = open.has('n') ? 0 : 1; ty < (open.has('s') ? h : h - 1); ty++) {
    for (let tx = open.has('w') ? 0 : 1; tx < (open.has('e') ? w : w - 1); tx++) {
      const i = ty * w + tx
      if (tileAt(map, tx, ty) !== 'tree' || trees.has(i)) continue
      // 물·수렁·절벽 같은 못 걷는 칸 옆은 열지 않는다(새 물가·좁은 틈이 생기지 않게)
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        if (!inside(tx + dx, ty + dy)) return false
        const k = tileAt(map, tx + dx, ty + dy)
        return k !== 'tree' && !isWalkable(map, tx + dx, ty + dy, NO_AREAS, STATIC_DYNAMIC)
      })) continue
      // 8이웃의 원래 구역·열린 묶음
      const roots = new Set<number>()
      let area = -1
      let ok = true
      for (let dy = -1; dy <= 1 && ok; dy++) {
        for (let dx = -1; dx <= 1 && ok; dx++) {
          if ((!dx && !dy) || !inside(tx + dx, ty + dy)) continue
          const j = i + dy * w + dx
          let a = -1
          if (comp[j] >= 0) a = comp[j]
          else if (isOpen[j]) {
            const r = find(j)
            roots.add(r)
            a = tag[r]
          }
          if (a < 0) continue
          if (area >= 0 && a !== area) ok = false
          else area = a
        }
      }
      if (!ok) continue
      isOpen[i] = 1
      tag[i] = area
      for (const r of roots) parent[r] = i
      rows[ty][tx] = groundChar(map, tx, ty)
      changed = true
    }
  }
  if (!changed) return map
  const shown = new Set<number>()
  for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
    const i = ty * w + tx
    const edge = (tx === 0 && !open.has('w')) || (ty === 0 && !open.has('n')) || (tx === w - 1 && !open.has('e')) || (ty === h - 1 && !open.has('s'))
    if (rows[ty][tx] === 'T' && (!edge || trees.has(i))) shown.add(i)
  }
  // rows만 바꾼 사본(칸 글자만 바뀌고 문·출구·자리는 그대로)
  const out: MapDef = { ...map, rows: rows.map((r) => r.join('')) }
  shownOf.set(out.rows, shown)
  return out
}
