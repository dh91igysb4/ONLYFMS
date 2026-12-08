// 글자 격자에 칠하는 작은 붓(농장·집·등대 그림이 함께 쓴다). 순수 모듈.
export type Brush = {
  /** 사각형 채우기 */
  fill: (x: number, y: number, w: number, h: number, c: string) => Brush
  /** 사각형 테두리 */
  box: (x: number, y: number, w: number, h: number, c: string) => Brush
  /** 원(가운데 cx, cy, 반지름 r) 채우기 */
  disc: (cx: number, cy: number, r: number, c: string) => Brush
  /** 가운데 cx에서 아래로 넓어지는 지붕(y 줄에서 폭 w0 → 줄마다 양쪽 1칸씩) */
  roof: (cx: number, y: number, h: number, w0: number, c: string, edge: string) => Brush
  /** 점 여러 개 */
  dots: (pts: readonly (readonly [number, number])[], c: string) => Brush
  done: () => string[]
}
/** 작은 붓: w×h 투명 칸에 그리고 done()으로 행 문자열을 낸다(마을 등대 그림 lighthouseArt.ts도 쓴다) */
export function paint(w: number, h: number): Brush {
  const g = Array.from({ length: h }, () => Array<string>(w).fill('.'))
  const put = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c }
  const b: Brush = {
    fill: (x, y, fw, fh, c) => { for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) put(i, j, c); return b },
    box: (x, y, fw, fh, c) => {
      for (let i = x; i < x + fw; i++) { put(i, y, c); put(i, y + fh - 1, c) }
      for (let j = y; j < y + fh; j++) { put(x, j, c); put(x + fw - 1, j, c) }
      return b
    },
    disc: (cx, cy, r, c) => {
      for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) put(i, j, c)
      return b
    },
    roof: (cx, y, rh, w0, c, edge) => {
      for (let j = 0; j < rh; j++) {
        const half = Math.floor(w0 / 2) + j
        for (let i = cx - half; i < cx + half; i++) put(i, y + j, c)
        put(cx - half - 1, y + j, edge)
        put(cx + half, y + j, edge)
      }
      return b
    },
    dots: (pts, c) => { for (const [x, y] of pts) put(x, y, c); return b },
    done: () => g.map((r) => r.join('')),
  }
  return b
}

