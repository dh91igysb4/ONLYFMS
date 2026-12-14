// 땅 높이 표(높이 있는 맵, 설계 docs/superpowers/specs/2026-12-14-campus-elevation-design.md). 순수 모듈.
// 칸마다 기준 높이 base(픽셀 = 복셀)와 칸 안 기울기 gx·gy(칸 한 변을 건널 때 오르는 높이)를 둔다: 한 점의 높이 = base + gx·fx + gy·fy.
// 평지는 기울기 0, 경사로·계단은 기울기가 있는 칸이다. 맞닿은 변에서 높이가 ELEV_STEP 넘게 다르면 그 변은 벽(축대)이다.

/** 칸 한 변(픽셀). map.ts의 TILE과 같다(서로 import하지 않으려고 따로 둔다, elev.test가 비교) */
export const ELEV_TILE = 16
/** 이웃 칸과 맞닿은 변 가운데의 높이 차가 이보다 크면 못 넘는다(픽셀) */
export const ELEV_STEP = 4

export type Elev = {
  w: number
  h: number
  /** 칸 왼쪽 위 모서리 높이(행 우선, 길이 w·h) */
  base: readonly number[]
  /** 오른쪽으로 한 칸 갈 때 오르는 높이 */
  gx: readonly number[]
  /** 아래쪽으로 한 칸 갈 때 오르는 높이 */
  gy: readonly number[]
}

/** 칸 (tx, ty) 안 (fx, fy)(0~1)의 높이. 맵 밖은 가장 가까운 칸 */
export function elevIn(e: Elev, tx: number, ty: number, fx: number, fy: number): number {
  const cx = Math.min(Math.max(tx, 0), e.w - 1)
  const cy = Math.min(Math.max(ty, 0), e.h - 1)
  const i = cy * e.w + cx
  return e.base[i] + e.gx[i] * fx + e.gy[i] * fy
}

/** 월드 픽셀 (x, y)의 땅 높이 */
export function elevAt(e: Elev, x: number, y: number): number {
  const tx = Math.min(Math.max(Math.floor(x / ELEV_TILE), 0), e.w - 1)
  const ty = Math.min(Math.max(Math.floor(y / ELEV_TILE), 0), e.h - 1)
  return elevIn(e, tx, ty, Math.min(Math.max(x / ELEV_TILE - tx, 0), 1), Math.min(Math.max(y / ELEV_TILE - ty, 0), 1))
}

/** 칸 가운데 높이 */
export const elevMid = (e: Elev, tx: number, ty: number): number => elevIn(e, tx, ty, 0.5, 0.5)

/**
 * 높이 차로 막히는 변들. 키는 MapDef.walls와 같다: `v:x,y` = x 열 왼쪽 변, `h:x,y` = y 줄 위쪽 변.
 * 맞닿은 변의 가운데에서 두 칸이 말하는 높이가 ELEV_STEP 넘게 다르면 벽이다.
 */
export function elevWalls(e: Elev, step = ELEV_STEP): Set<string> {
  const out = new Set<string>()
  for (let ty = 0; ty < e.h; ty++) {
    for (let tx = 0; tx < e.w; tx++) {
      if (tx > 0 && Math.abs(elevIn(e, tx - 1, ty, 1, 0.5) - elevIn(e, tx, ty, 0, 0.5)) > step) out.add(`v:${tx},${ty}`)
      if (ty > 0 && Math.abs(elevIn(e, tx, ty - 1, 0.5, 1) - elevIn(e, tx, ty, 0.5, 0)) > step) out.add(`h:${tx},${ty}`)
    }
  }
  return out
}

/** 줄마다 쉼표로 나눈 정수 표(생성 파일용)를 Elev로. 세 표의 크기가 다르면 throw */
export function parseElev(w: number, h: number, base: string, gx: string, gy: string): Elev {
  const nums = (s: string): number[] => (s.trim() === '' ? [] : s.trim().split(/[\s,]+/).map(Number))
  const b = nums(base)
  const x = nums(gx)
  const y = nums(gy)
  if (b.length !== w * h || x.length !== w * h || y.length !== w * h) throw new Error(`elev table size mismatch (${b.length}, ${x.length}, ${y.length}) for ${w}x${h}`)
  if ([...b, ...x, ...y].some((v) => !Number.isFinite(v))) throw new Error('elev table has a non-number')
  return { w, h, base: b, gx: x, gy: y }
}

/** 생성 파일용 줄인 표: 빈칸으로 나눈 정수, "값*개수"는 같은 값이 개수만큼 이어진 것. 값은 scale로 나눈다(0.1 단위면 10) */
export function parseElevRle(w: number, h: number, base: string, gx: string, gy: string, scale = 1): Elev {
  const nums = (s: string): number[] => {
    const out: number[] = []
    for (const tok of s.trim().split(/\s+/)) {
      if (tok === '') continue
      const star = tok.indexOf('*')
      const v = Number(star < 0 ? tok : tok.slice(0, star)) / scale
      const n = star < 0 ? 1 : Number(tok.slice(star + 1))
      if (!Number.isFinite(v) || !Number.isInteger(n) || n < 1) throw new Error(`elev table has a bad token ${tok}`)
      for (let i = 0; i < n; i++) out.push(v)
    }
    return out
  }
  const b = nums(base)
  const x = nums(gx)
  const y = nums(gy)
  if (b.length !== w * h || x.length !== w * h || y.length !== w * h) throw new Error(`elev table size mismatch (${b.length}, ${x.length}, ${y.length}) for ${w}x${h}`)
  return { w, h, base: b, gx: x, gy: y }
}
