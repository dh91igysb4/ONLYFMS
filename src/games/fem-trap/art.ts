// 펨트랩 픽셀 그림(펨타듀 밸리 그림 결에 맞춘 오리지널, 2026-12-09). 화면 전용(Deno 번들에 들어가지 않는다).
// 1u = 그림 1픽셀: 칸 24×24, 캐릭터는 밸리 캐릭터 그대로 16×24. 색은 밸리 sprites.ts 팔레트(나무·쇠·바위·풀·물·얼음)에서 가져오고
// 외곽선은 1픽셀 어두운 색. 모든 그림은 이 파일의 격자 도구로 픽셀을 직접 찍어 만든다(무작위 없음, 결정적).
// 캔버스 내부 색은 CLAUDE.md 색 예외(펨트랩 캔버스 내부 색).

/** 픽셀 그림: rows의 글자 → palette 색, '.'은 투명 */
export type Px = { w: number; h: number; rows: string[]; palette: Record<string, string> }

/** 픽셀 격자: 글자를 찍고 마지막에 Px로 굳힌다 */
export class Grid {
  readonly g: string[][]
  constructor(readonly w: number, readonly h: number) {
    this.g = Array.from({ length: h }, () => Array<string>(w).fill('.'))
  }
  get(x: number, y: number): string {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.g[y][x] : '.'
  }
  set(x: number, y: number, c: string): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y][x] = c
  }
  /** 꽉 찬 네모(양 끝 포함) */
  rect(x0: number, y0: number, x1: number, y1: number, c: string): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c)
  }
  /** 네모 테두리(양 끝 포함) */
  box(x0: number, y0: number, x1: number, y1: number, c: string): void {
    for (let x = x0; x <= x1; x++) { this.set(x, y0, c); this.set(x, y1, c) }
    for (let y = y0; y <= y1; y++) { this.set(x0, y, c); this.set(x1, y, c) }
  }
  /** 브레젠햄 선 */
  line(x0: number, y0: number, x1: number, y1: number, c: string): void {
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let err = dx + dy
    let x = x0
    let y = y0
    for (;;) {
      this.set(x, y, c)
      if (x === x1 && y === y1) break
      const e2 = 2 * err
      if (e2 >= dy) { err += dy; x += sx }
      if (e2 <= dx) { err += dx; y += sy }
    }
  }
  /** 투명 칸 중 (keep에 든 글자가 아닌) 칠한 칸과 상하좌우로 닿은 칸을 c로 칠한다 */
  outline(c: string): void {
    const hit: [number, number][] = []
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.g[y][x] !== '.') continue
        const n = [this.get(x - 1, y), this.get(x + 1, y), this.get(x, y - 1), this.get(x, y + 1)]
        if (n.some((v) => v !== '.' && v !== c)) hit.push([x, y])
      }
    }
    for (const [x, y] of hit) this.g[y][x] = c
  }
  done(palette: Record<string, string>): Px {
    return { w: this.w, h: this.h, rows: this.g.map((r) => r.join('')), palette }
  }
}

/** 좌우 뒤집기 */
export function flipX(p: Px): Px {
  return { ...p, rows: p.rows.map((r) => [...r].reverse().join('')) }
}
/** 위아래 뒤집기 */
export function flipY(p: Px): Px {
  return { ...p, rows: [...p.rows].reverse() }
}
/** 시계 방향 90° */
export function rot90(p: Px): Px {
  const rows: string[] = []
  for (let x = 0; x < p.w; x++) {
    let s = ''
    for (let y = p.h - 1; y >= 0; y--) s += p.rows[y][x]
    rows.push(s)
  }
  return { w: p.h, h: p.w, rows, palette: p.palette }
}
export function rotN(p: Px, n: number): Px {
  let out = p
  for (let i = 0; i < ((n % 4) + 4) % 4; i++) out = rot90(out)
  return out
}

/** 32비트 해시(그림 무늬용, 결정적) */
export function hash(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

// ── 팔레트(밸리 sprites.ts에서) ──
/** 나무(밸리 울타리 FENCE) */
export const WOOD = { k: '#3b2a22', w: '#e9c58e', u: '#c8925a', U: '#a2703f', n: '#7a4f2a' }
/** 쇠(밸리 쇠 광석 NODE_IRON + 밝은 면) */
export const IRON = { k: '#1e1f28', h: '#c3c7d3', l: '#8d91a3', m: '#636779', d: '#454858' }
/** 얼음(밸리 ICE) */
export const ICE = { k: '#7fa6bd', a: '#dcecf4', b: '#c4dcea', w: '#ffffff', l: '#9fc3d6' }
/** 사암(밸리 흙길 PATH) */
export const SAND = { k: '#6e5131', p: '#d6b27a', d: '#bb955e', l: '#e7cb98', n: '#9e7b4d' }
/** 꿀(끈끈이) */
export const HONEY = { k: '#6b3f12', o: '#e8a33a', O: '#f6cd6e', q: '#c47f22', w: '#fff1c4' }
/** 빨간 받침(밸리 비니 방울 산호색) */
export const RED = { r: '#e0584a', R: '#f59a7f', q: '#a83a33' }

// ── 사물(칸 24×24, 돌림 0 기준) ──

function crate(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'k')
  g.rect(1, 1, 22, 22, 'u')
  g.rect(1, 1, 22, 1, 'w')
  g.rect(1, 1, 1, 22, 'w')
  g.rect(1, 22, 22, 22, 'U')
  g.rect(22, 1, 22, 22, 'U')
  g.box(4, 4, 19, 19, 'n')
  g.rect(5, 5, 18, 18, 'U')
  for (const y of [5, 10, 15]) g.rect(5, y, 18, y, 'u')
  for (const y of [9, 14]) g.rect(5, y, 18, y, 'n')
  // 대각선 버팀목
  g.line(5, 17, 17, 5, 'w')
  g.line(6, 17, 18, 5, 'w')
  g.line(5, 18, 18, 5, 'u')
  g.line(7, 18, 18, 7, 'n')
  for (const [x, y] of [[2, 2], [21, 2], [2, 21], [21, 21]]) g.set(x, y, 'k')
  return g.done(WOOD)
}

/** 가로 긴 판(얇은 발판, 72×24): 위 7픽셀 판자 + 양 끝 받침 */
function plankH(): Px {
  const g = new Grid(72, 24)
  g.rect(0, 0, 71, 6, 'k')
  g.rect(1, 1, 70, 1, 'w')
  g.rect(1, 2, 70, 4, 'u')
  g.rect(1, 5, 70, 5, 'U')
  for (let x = 3; x < 70; x++) if (hash(x, 3, 7) % 9 === 0) g.set(x, 3, 'U')
  for (const x of [23, 47]) { g.set(x, 2, 'n'); g.set(x, 3, 'n'); g.set(x, 4, 'n') }
  for (const x of [4, 34, 67]) g.set(x, 3, 'k')
  // 받침(세모 버팀대)
  for (const x0 of [4, 64]) {
    const right = x0 > 30
    for (let i = 0; i < 6; i++) {
      const len = 4 - Math.floor(i * 4 / 6)
      for (let j = 0; j < len; j++) g.set(right ? x0 + 3 - j : x0 + j, 7 + i, j === len - 1 || i === 5 ? 'k' : 'U')
      g.set(right ? x0 + 3 : x0, 7 + i, 'k')
    }
  }
  return g.done(WOOD)
}

/** 세운 긴 판(단단한 기둥, 24×72): 세로 판자 세 장 + 쇠띠 */
function plankV(): Px {
  const g = new Grid(24, 72)
  g.rect(0, 0, 23, 71, 'k')
  for (let i = 0; i < 3; i++) {
    const x = i * 8
    g.rect(x + 1, 1, x + 1, 70, 'w')
    g.rect(x + 2, 1, x + 5, 70, 'u')
    g.rect(x + 6, 1, x + 6, 70, 'U')
    for (let y = 2; y < 70; y++) if (hash(x, y, 11) % 11 === 0) g.set(x + 3 + (hash(y, x) % 2), y, 'U')
  }
  for (const y0 of [8, 33, 58]) {
    g.rect(1, y0, 22, y0 + 3, 'n')
    g.rect(1, y0, 22, y0, 'k')
    g.rect(1, y0 + 3, 22, y0 + 3, 'k')
    for (const x of [3, 11, 19]) g.set(x, y0 + 1, 'w')
  }
  return g.done(WOOD)
}

/** 철골 칸(24×24) */
function beam(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'k')
  g.rect(1, 1, 22, 3, 'm')
  g.rect(1, 1, 22, 1, 'h')
  g.rect(1, 20, 22, 22, 'm')
  g.rect(1, 22, 22, 22, 'd')
  g.rect(1, 4, 22, 19, 'd')
  g.rect(1, 4, 22, 4, 'k')
  g.rect(1, 19, 22, 19, 'k')
  g.line(2, 5, 21, 18, 'm')
  g.line(3, 5, 22, 18, 'l')
  g.line(21, 5, 2, 18, 'm')
  g.line(22, 5, 3, 18, 'l')
  for (const [x, y] of [[3, 2], [20, 2], [3, 21], [20, 21]]) g.set(x, y, 'h')
  return g.done(IRON)
}

/** 가시(위로, 24×24): 받침판 + 세모 셋 */
function spikes(): Px {
  const g = new Grid(24, 24)
  for (let i = 0; i < 3; i++) {
    const cx = 4 + i * 8
    for (let y = 4; y <= 18; y++) {
      const half = Math.floor(((y - 4) * 4) / 14)
      for (let x = cx - half - 1; x <= cx + half; x++) g.set(x, y, x < cx ? 'h' : 'l')
    }
  }
  g.outline('k')
  g.rect(0, 18, 23, 23, 'k')
  g.rect(1, 19, 22, 22, 'm')
  g.rect(1, 19, 22, 19, 'l')
  g.rect(1, 22, 22, 22, 'd')
  for (const x of [3, 11, 19]) g.set(x, 21, 'h')
  return g.done(IRON)
}

/** 톱날 레일(가로 4칸, 96×24) */
function rail(): Px {
  const g = new Grid(96, 24)
  g.rect(10, 10, 85, 13, 'k')
  g.rect(10, 11, 85, 11, 'l')
  g.rect(10, 12, 85, 12, 'd')
  for (const cx of [12, 84]) {
    g.rect(cx - 6, 6, cx + 5, 17, 'k')
    g.rect(cx - 5, 7, cx + 4, 16, 'm')
    g.rect(cx - 5, 7, cx + 4, 7, 'l')
    g.rect(cx - 5, 16, cx + 4, 16, 'd')
    g.rect(cx - 1, 11, cx, 12, 'h')
  }
  for (const cx of [36, 60]) {
    g.rect(cx - 2, 9, cx + 1, 14, 'k')
    g.rect(cx - 1, 10, cx, 13, 'm')
  }
  return g.done(IRON)
}

/** 톱날(24×24, 프레임 f = 0..3이 한 이 간격만큼 돈다) */
function saw(f: number): Px {
  const g = new Grid(24, 24)
  const c = 11.5
  const teeth = 10
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const dx = x - c
      const dy = y - c
      const r = Math.sqrt(dx * dx + dy * dy)
      let a = Math.atan2(dy, dx) / (Math.PI * 2) + f / (teeth * 4)
      a = ((a % 1) + 1) % 1
      const p = (a * teeth) % 1
      const edge = 7.5 + 3.6 * (1 - p)
      if (r <= 2) g.set(x, y, 'k')
      else if (r <= 3.2) g.set(x, y, 'd')
      else if (r <= 7.5 || r <= edge) g.set(x, y, dx + dy < -4 ? 'h' : r > 7 ? 'm' : 'l')
    }
  }
  // 구멍 셋(돌아간다)
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3 + f / (teeth * 4)) * Math.PI * 2
    const hx = Math.round(c + Math.cos(ang) * 5)
    const hy = Math.round(c + Math.sin(ang) * 5)
    g.set(hx, hy, 'd')
  }
  g.outline('k')
  return g.done(IRON)
}

/** 스프링(위로, 24×24) */
function spring(): Px {
  const g = new Grid(24, 24)
  g.rect(2, 19, 21, 23, 'k')
  g.rect(3, 20, 20, 22, 'm')
  g.rect(3, 20, 20, 20, 'l')
  for (const y of [10, 13, 16]) {
    g.rect(6, y, 17, y, 'h')
    g.rect(6, y + 1, 17, y + 1, 'l')
  }
  g.line(6, 11, 17, 13, 'd')
  g.line(6, 14, 17, 16, 'd')
  g.line(6, 17, 17, 19, 'd')
  g.rect(2, 4, 21, 9, 'k')
  g.rect(3, 5, 20, 8, 'r')
  g.rect(3, 5, 20, 5, 'R')
  g.rect(3, 8, 20, 8, 'q')
  return g.done({ ...IRON, ...RED })
}

function ice(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'k')
  g.rect(1, 1, 22, 22, 'a')
  g.rect(1, 17, 22, 22, 'b')
  g.rect(1, 1, 22, 1, 'w')
  g.line(3, 6, 7, 3, 'w')
  g.line(4, 7, 8, 4, 'w')
  g.line(15, 14, 19, 10, 'w')
  g.line(12, 9, 14, 13, 'l')
  g.line(14, 13, 13, 17, 'l')
  g.set(20, 20, 'w')
  return g.done(ICE)
}

/** 컨베이어(72×24, 오른쪽으로 흐른다. 프레임 f = 0..5) */
function belt(f: number): Px {
  const g = new Grid(72, 24)
  g.rect(0, 0, 71, 23, 'k')
  g.rect(1, 1, 70, 5, 'B')
  g.rect(1, 6, 70, 6, 'k')
  g.rect(1, 7, 70, 22, 'd')
  g.rect(1, 22, 70, 22, 'k')
  // 위 고무띠의 화살표(오른쪽으로 2픽셀씩)
  for (let x = 1; x <= 70; x++) {
    for (let y = 2; y <= 4; y++) {
      const o = y === 3 ? 1 : 0
      const p = (((x - f * 2 - o) % 12) + 12) % 12
      if (p === 3 || p === 4) g.set(x, y, 'y')
    }
  }
  // 굴대 셋(바퀴살이 돈다)
  for (const cx of [12, 36, 60]) {
    for (let y = 8; y <= 21; y++) {
      for (let x = cx - 7; x <= cx + 7; x++) {
        const d = (x - cx + 0.5) ** 2 + (y - 14.5) ** 2
        if (d <= 36) g.set(x, y, d <= 30 ? 'm' : 'k')
      }
    }
    const spoke = f % 3
    if (spoke === 0) { g.rect(cx - 4, 14, cx + 3, 15, 'l') } else if (spoke === 1) { g.line(cx - 3, 11, cx + 2, 18, 'l'); g.line(cx - 2, 11, cx + 3, 18, 'l') } else { g.line(cx + 2, 11, cx - 3, 18, 'l'); g.line(cx + 3, 11, cx - 2, 18, 'l') }
    g.rect(cx - 1, 14, cx, 15, 'h')
  }
  return g.done({ ...IRON, B: '#3a3843', y: '#eaa53c' })
}

/**
 * 무너지는 발판(24×24). stage 0 = 멀쩡함, 1~3 = 밟은 뒤 금이 점점 깊어진다(경고).
 * 칸마다 금 모양이 조금씩 다르게 seed를 받는다
 */
function crumble(stage: number, seed = 0): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'k')
  g.rect(1, 1, 22, 22, 'p')
  g.rect(1, 1, 22, 2, 'l')
  g.rect(1, 20, 22, 22, 'd')
  g.rect(1, 3, 1, 19, 'l')
  g.rect(22, 3, 22, 19, 'd')
  for (let y = 4; y < 19; y++) for (let x = 3; x < 21; x++) if (hash(x, y, 3 + seed) % 15 === 0) g.set(x, y, 'd')
  // 모래 결(가로 줄 둘)
  g.rect(3, 9, 9, 9, 'd'); g.rect(13, 14, 20, 14, 'd')
  const o = seed % 3
  if (stage >= 1) {
    g.line(8 + o, 1, 11 + o, 7, 'n')
    g.line(11 + o, 7, 9 + o, 12, 'n')
  }
  if (stage >= 2) {
    g.line(9 + o, 12, 12 + o, 22, 'n')
    g.line(11 + o, 7, 18, 10, 'n')
    g.line(4, 16, 9 + o, 12, 'n')
    g.set(2, 1, 'k'); g.set(21, 22, 'k')
  }
  if (stage >= 3) {
    g.line(8 + o, 1, 11 + o, 7, 'k')
    g.line(11 + o, 7, 9 + o, 12, 'k')
    g.line(9 + o, 12, 12 + o, 22, 'k')
    g.line(18, 10, 21, 17, 'n')
    // 모서리가 떨어져 나간다
    for (const [x, y] of [[1, 1], [2, 1], [1, 2], [22, 1], [22, 2], [1, 22], [22, 22], [21, 22]]) g.set(x, y, '.')
    g.set(0, 0, '.'); g.set(23, 0, '.'); g.set(0, 23, '.'); g.set(23, 23, '.')
  }
  return g.done(SAND)
}

/** 대포 오른쪽(24×24): 쇠 몸통 + 칸 윗부분의 포신(가로 탄은 칸 위에서 3픽셀 높이로 나간다) */
function cannonSide(): Px {
  const g = new Grid(24, 24)
  // 몸통
  g.rect(1, 7, 22, 23, 'k')
  g.rect(2, 8, 21, 22, 'd')
  g.rect(2, 8, 21, 8, 'm')
  g.rect(4, 11, 19, 19, 'm')
  g.box(4, 11, 19, 19, 'k')
  g.rect(5, 12, 18, 12, 'l')
  for (const [x, y] of [[3, 9], [20, 9], [3, 21], [20, 21]]) g.set(x, y, 'h')
  // 포신(0~6행)
  g.rect(7, 0, 23, 6, 'k')
  g.rect(8, 1, 20, 5, 'm')
  g.rect(8, 1, 20, 1, 'h')
  g.rect(8, 5, 20, 5, 'd')
  g.rect(21, 1, 22, 5, 'l')
  g.rect(23, 2, 23, 4, 'K')
  g.rect(9, 6, 12, 7, 'k')
  return g.done({ ...IRON, K: '#0e0f14' })
}

/** 대포 아래로(24×24): 포신이 칸 아래 가운데 */
function cannonDown(): Px {
  const g = new Grid(24, 24)
  g.rect(1, 0, 22, 14, 'k')
  g.rect(2, 1, 21, 13, 'd')
  g.rect(2, 1, 21, 1, 'm')
  g.rect(5, 3, 18, 11, 'm')
  g.box(5, 3, 18, 11, 'k')
  g.rect(6, 4, 17, 4, 'l')
  for (const [x, y] of [[3, 2], [20, 2], [3, 12], [20, 12]]) g.set(x, y, 'h')
  g.rect(7, 13, 16, 23, 'k')
  g.rect(8, 14, 15, 20, 'm')
  g.rect(8, 14, 8, 20, 'h')
  g.rect(15, 14, 15, 20, 'd')
  g.rect(8, 21, 15, 22, 'l')
  g.rect(9, 23, 14, 23, 'K')
  return g.done({ ...IRON, K: '#0e0f14' })
}

function glue(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 1, 23, 19, 'o')
  // 윗면 물결
  for (let x = 0; x < 24; x++) g.set(x, 0, hash(x, 0, 5) % 3 === 0 ? '.' : 'o')
  // 흘러내림
  for (const [x, len] of [[4, 4], [13, 3], [19, 4]] as const) {
    g.rect(x - 1, 19, x + 1, 19 + len - 1, 'o')
    g.rect(x, 19 + len, x, 19 + len, 'o')
  }
  g.outline('k')
  for (let x = 1; x < 23; x++) if (g.get(x, 1) === 'o') g.set(x, 1, 'O')
  g.rect(2, 3, 7, 3, 'O')
  g.rect(3, 4, 4, 4, 'w')
  for (let y = 13; y < 19; y++) for (let x = 1; x < 23; x++) if (g.get(x, y) === 'o' && (y > 15 || hash(x, y) % 4 === 0)) g.set(x, y, 'q')
  g.set(15, 8, 'O'); g.set(16, 8, 'w'); g.set(9, 11, 'O')
  return g.done(HONEY)
}

/** 폭탄(24×24, 프레임 f = 0..1 불똥) */
function bomb(f: number): Px {
  const g = new Grid(24, 24)
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const d = (x - 11.5) ** 2 + (y - 14.5) ** 2
      if (d <= 64) g.set(x, y, d < 30 && x < 11 && y < 14 ? 'm' : 'd')
    }
  }
  g.rect(9, 4, 14, 6, 'l')
  g.outline('k')
  g.set(8, 10, 'w'); g.set(7, 11, 'w'); g.set(8, 11, 'h')
  g.line(13, 3, 15, 1, 'f')
  g.set(16, 1, 'f')
  if (f === 0) { g.set(17, 0, 'y'); g.set(18, 1, 'o'); g.set(17, 2, 'o') } else { g.set(18, 0, 'o'); g.set(17, 1, 'y'); g.set(19, 2, 'y') }
  return g.done({ ...IRON, d: '#3a3540', m: '#6b6573', w: '#ffffff', f: '#8e5a2e', y: '#ffd36a', o: '#f27d5e' })
}

function bullet(): Px {
  const g = new Grid(12, 12)
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      const d = (x - 5.5) ** 2 + (y - 5.5) ** 2
      if (d <= 20) g.set(x, y, d < 6 && x < 6 && y < 6 ? 'm' : 'd')
    }
  }
  g.outline('k')
  g.set(4, 3, 'h')
  return g.done({ ...IRON, d: '#3a3540', m: '#6b6573' })
}

/** 골 깃발(48×48 = 2×2칸, 프레임 f = 0..1 펄럭임) */
function goalFlag(f: number): Px {
  const g = new Grid(48, 48)
  // 바위 받침
  for (let y = 40; y < 48; y++) {
    const half = Math.min(12, 6 + (y - 40))
    g.rect(13 - half, y, 13 + half, y, y === 40 ? 'h' : y > 45 ? 'd' : 'r')
  }
  for (let x = 2; x < 26; x++) if (hash(x, 44, 9) % 5 === 0) g.set(x, 43 + (hash(x, 1) % 3), 'm')
  // 깃대
  g.rect(12, 4, 14, 41, 'w')
  g.rect(14, 4, 14, 41, 'U')
  // 깃발(오른쪽으로 펄럭)
  for (let x = 15; x <= 40; x++) {
    const wave = Math.round(Math.sin((x - 15) / 4 + f * Math.PI) * 1.2)
    const top = 6 + wave
    const len = 16 - Math.floor((x - 15) / 6)
    for (let y = top; y < top + len; y++) {
      const stripe = y - top >= len - 3
      g.set(x, y, stripe ? 'P' : y === top ? 'Q' : 'p')
    }
  }
  // 별 무늬
  const sx = 25
  const sy = 12 + Math.round(Math.sin(10 / 4 + f * Math.PI) * 1.2)
  for (const [dx, dy] of [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [1, 1]]) g.set(sx + dx, sy + dy, 'y')
  g.outline('k')
  // 깃대 꼭지
  g.rect(11, 0, 15, 3, 'k')
  g.rect(12, 1, 14, 2, 'y')
  g.set(12, 1, 'Y')
  return g.done({ k: '#2a2135', w: '#e9c58e', U: '#a2703f', p: '#f27d5e', P: '#c4523b', Q: '#f7a98f', y: '#ffd36a', Y: '#fff3c4', h: '#b8b2ba', r: '#8f8993', m: '#756f7b', d: '#5a5560' })
}

/** 출발 발판(24×5) */
function startMat(): Px {
  const g = new Grid(28, 5)
  g.rect(0, 0, 27, 4, 'k')
  g.rect(1, 1, 26, 1, 'w')
  g.rect(1, 2, 26, 3, 'u')
  g.set(4, 2, 'k')
  g.set(23, 2, 'k')
  return g.done(WOOD)
}

export const ART = {
  crate: crate(),
  plankH: plankH(),
  plankV: plankV(),
  beam: beam(),
  spikes: spikes(),
  rail: rail(),
  saw: [0, 1, 2, 3].map(saw),
  spring: spring(),
  ice: ice(),
  belt: [0, 1, 2, 3, 4, 5].map(belt),
  crumble: [0, 1, 2].map((seed) => [0, 1, 2, 3].map((st) => crumble(st, seed))),
  cannonSide: cannonSide(),
  cannonDown: cannonDown(),
  glue: glue(),
  bomb: [0, 1].map(bomb),
  bullet: bullet(),
  goal: [0, 1].map(goalFlag),
  start: startMat(),
}

// ── 지형(맵마다 팔레트) ──

export type Theme = {
  /** 하늘 띠(위 → 아래) */
  sky: string[]
  /** 먼 언덕 두 겹(먼 것, 가까운 것) */
  hills: [string, string]
  cloud: [string, string]
  /** 구덩이 바닥 쪽 어둠 */
  pit: string
  /** 땅 몸통: 외곽선·바탕·그늘·밝은 결·돌 밝은 면·돌 그늘 */
  body: { k: string; b: string; d: string; l: string; p: string; P: string }
  /** 'soil' 흙 지층 · 'brick' 돌 벽돌 */
  pattern: 'soil' | 'brick'
  /** 윗면 풀: 외곽선·그늘·바탕·밝은 잎 */
  grass: { k: string; d: string; g: string; l: string }
  water: { a: string; d: string; b: string; c: string }
  /** 구름을 그리는가(갱도처럼 지붕 아래면 false) */
  clouds?: boolean
}

export const THEMES: Record<string, Theme> = {
  quarry: {
    sky: ['#f4c98f', '#f7d5a2', '#f9e0b6', '#fbe9c8', '#fcf1da'],
    hills: ['#e6c08f', '#d2a676'],
    cloud: ['#fffaf0', '#f3dcc0'],
    pit: '#9c7652',
    body: { k: '#3b2a22', b: '#a8794f', d: '#8f6340', l: '#bf8f61', p: '#d8b083', P: '#6f4a2e' },
    pattern: 'soil',
    grass: { k: '#2f5a2a', d: '#5f9e4a', g: '#78b85c', l: '#9ad172' },
    water: { a: '#2f7fb5', d: '#2a72a5', b: '#4c9dd1', c: '#a6dcf2' },
  },
  canal: {
    sky: ['#8ec9ef', '#a3d5f4', '#b8dff6', '#cce8f8', '#ddf0fa'],
    hills: ['#b3d6e2', '#94c2a8'],
    cloud: ['#ffffff', '#dceaf3'],
    pit: '#6f9a86',
    body: { k: '#3d3a44', b: '#8f8993', d: '#756f7b', l: '#b8b2ba', p: '#a59fa9', P: '#5a5560' },
    pattern: 'brick',
    grass: { k: '#2f5a2a', d: '#4f8a3e', g: '#6aa653', l: '#8cc46a' },
    water: { a: '#2f7fb5', d: '#2a72a5', b: '#4c9dd1', c: '#a6dcf2' },
  },
  // 갱도: 땅속. 하늘 대신 어두운 굴 안쪽, 먼 언덕 대신 바위 기둥 그림자, 윗면은 이끼 낀 자갈
  mine: {
    sky: ['#2c2433', '#342a3b', '#3c3143', '#45384b', '#4e4054'],
    hills: ['#3a2f40', '#2f2635'],
    cloud: ['#4e4054', '#4e4054'],
    pit: '#1b1520',
    body: { k: '#1e1a24', b: '#6a6170', d: '#564e5c', l: '#857b8a', p: '#9b91a0', P: '#433c48' },
    pattern: 'brick',
    grass: { k: '#24301f', d: '#4a5a3a', g: '#5d6e48', l: '#7b8c5c' },
    water: { a: '#24607e', d: '#1f5470', b: '#3a7f9e', c: '#7fbcd2' },
    clouds: false,
  },
  // 계곡: 붉은 흙 절벽과 짙은 풀, 푸른 먼 산
  valley: {
    sky: ['#a9dcef', '#bbe4f2', '#cbebf4', '#daf1f5', '#e8f6f4'],
    hills: ['#a3c9c6', '#7fae92'],
    cloud: ['#ffffff', '#d9ebf0'],
    pit: '#6d4a3a',
    body: { k: '#3a2a24', b: '#a2664a', d: '#87523b', l: '#b97d5c', p: '#d29a78', P: '#5e3b2b' },
    pattern: 'soil',
    grass: { k: '#244a22', d: '#4c8a3a', g: '#62a34a', l: '#86c262' },
    water: { a: '#2f7fb5', d: '#2a72a5', b: '#4c9dd1', c: '#a6dcf2' },
  },
}
/** 무너지는 다리(v9)는 계곡과 같은 하늘·물 */
THEMES.bridge = THEMES.valley

const CLOUD = [
  '.......aaaa.............',
  '.....aaaaaaaa...aaa.....',
  '..aaaaaaaaaaaaaaaaaaa...',
  '.aaaaaaaaaaaaaaaaaaaaaa.',
  'aaaaaaaaaaaaaaaaaaaaaaaa',
  'bbbbbbbbbbbbbbbbbbbbbbbb',
  '.bbbbbbbbbbbbbbbbbbbbbb.',
]

/** 픽셀 하나의 땅 몸통 색(월드 픽셀 좌표 기준이라 칸 사이가 이어진다) */
function bodyPixel(th: Theme, x: number, y: number): string {
  const b = th.body
  if (th.pattern === 'brick') {
    const row = Math.floor(y / 8)
    const off = row % 2 === 0 ? 0 : 6
    const bx = (x + off) % 12
    const by = y % 8
    if (by === 7) return b.d
    if (bx === 11) return b.d
    if (by === 0) return b.l
    if (bx === 0) return b.p
    return hash(Math.floor((x + off) / 12), row, 2) % 4 === 0 ? b.p : hash(x, y, 1) % 23 === 0 ? b.d : b.b
  }
  // 흙: 지층 띠 + 작은 돌
  const band = Math.floor((y + Math.floor(Math.sin(x / 9) * 2)) / 11) % 3
  const h = hash(x >> 2, y >> 2, 4)
  if (h % 29 === 0 && (x & 3) < 3 && (y & 3) < 2) return (y & 3) === 0 ? b.p : b.P
  if (band === 1 && hash(x, y, 6) % 3 !== 0) return b.d
  if (band === 2 && hash(x, y, 8) % 5 === 0) return b.l
  return hash(x, y, 3) % 31 === 0 ? b.d : b.b
}

const T_ROCK = 1
const T_WATER = 2

export type TileMap = { cols: number; rows: number; cell: number; tiles: ArrayLike<number> }

/** 물 칸 한 픽셀(밸리 물결 무늬 결, 프레임 f = 0..1) */
function waterPixel(th: Theme, x: number, y: number, surface: boolean, f: number): string {
  const w = th.water
  const ly = y % 24
  if (surface) {
    const wave = (x + f * 3) % 12
    if (ly === 0) return wave < 7 ? w.c : w.b
    if (ly === 1) return wave < 4 || wave > 9 ? w.b : w.a
  }
  const sx = (x + f * 5) % 16
  const sy = y % 16
  if ((sy === 3 && sx >= 3 && sx <= 5) || (sy === 11 && sx >= 11 && sx <= 13)) return w.b
  if ((sy === 7 && (sx === 7 || sx === 8)) || (sy === 14 && sx === 2)) return w.d
  return w.a
}

/**
 * 맵 정적 그림(하늘·구름·언덕·땅·물)을 RGBA 배열로. f: 물결 프레임. 결과 크기 = cols×cell × rows×cell
 * 땅 칸: 몸통 무늬 + 빈칸 쪽 1픽셀 외곽선, 위가 비었으면 풀(밑으로 풀잎이 늘어진다), 아래가 비었으면 그늘
 */
export function paintMap(th: Theme, m: TileMap, f: number): { w: number; h: number; data: Uint8ClampedArray } {
  const W = m.cols * m.cell
  const H = m.rows * m.cell
  const data = new Uint8ClampedArray(W * H * 4)
  const rgb = new Map<string, [number, number, number]>()
  const put = (x: number, y: number, c: string) => {
    let v = rgb.get(c)
    if (!v) { v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; rgb.set(c, v) }
    const i = (y * W + x) * 4
    data[i] = v[0]; data[i + 1] = v[1]; data[i + 2] = v[2]; data[i + 3] = 255
  }
  const tile = (cx: number, cy: number) => (cx < 0 || cx >= m.cols ? T_ROCK : cy < 0 ? 0 : cy >= m.rows ? T_ROCK : m.tiles[cy * m.cols + cx])
  // 하늘: 띠 사이를 2줄 체크무늬로 섞는다
  const bands = th.sky.length
  const bandH = Math.ceil(H / bands)
  // 언덕 높이(먼 것·가까운 것)
  const far = (x: number) => Math.round(H * 0.5 + Math.sin(x / 61) * 18 + Math.sin(x / 23 + 1) * 7)
  const near = (x: number) => Math.round(H * 0.62 + Math.sin(x / 47 + 2) * 14 + Math.sin(x / 17) * 5 + ((hash(x >> 3, 0, 12) % 3) - 1))
  for (let y = 0; y < H; y++) {
    const bi = Math.min(bands - 1, Math.floor(y / bandH))
    const into = y - bi * bandH
    for (let x = 0; x < W; x++) {
      let c = th.sky[bi]
      if (bi > 0 && into < 2 && (x + y) % 2 === 0) c = th.sky[bi - 1]
      if (y >= near(x)) c = th.hills[1]
      else if (y >= far(x)) c = th.hills[0]
      // 맨 아래 2칸은 구덩이 어둠(체크무늬로 섞었다가 꽉 채운다)
      const pit = y - (H - 48)
      if (pit >= 0 && (pit >= 12 || (pit >= 6 && (x + y) % 2 === 0) || (pit < 6 && (x % 2 === 0 && y % 2 === 0)))) c = th.pit
      put(x, y, c)
    }
  }
  // 구름(맵 폭을 따라 되풀이)
  const clouds: [number, number][] = []
  if (th.clouds !== false) for (let x = 0; x < W; x += 960) for (const [cx, cy] of [[60, 50], [300, 90], [540, 40], [760, 110], [880, 60]]) clouds.push([x + cx + (hash(x, cy, 41) % 40), cy])
  for (const [cx0, cy0] of clouds) {
    for (let r = 0; r < CLOUD.length; r++) {
      for (let c = 0; c < CLOUD[r].length * 2; c++) {
        const ch = CLOUD[r][c >> 1]
        if (ch === '.' || cx0 + c >= W) continue
        put(cx0 + c, cy0 + r * 2, ch === 'a' ? th.cloud[0] : th.cloud[1])
        put(cx0 + c, cy0 + r * 2 + 1, ch === 'a' ? th.cloud[0] : th.cloud[1])
      }
    }
  }
  // 칸
  const cell = m.cell
  for (let cy = 0; cy < m.rows; cy++) {
    for (let cx = 0; cx < m.cols; cx++) {
      const t = m.tiles[cy * m.cols + cx]
      const x0 = cx * cell
      const y0 = cy * cell
      if (t === T_WATER) {
        const surface = tile(cx, cy - 1) !== T_WATER
        for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) put(x0 + x, y0 + y, waterPixel(th, x0 + x, y0 + y, surface, f))
        continue
      }
      if (t !== T_ROCK) continue
      const up = tile(cx, cy - 1) === T_ROCK
      const down = tile(cx, cy + 1) === T_ROCK
      const left = tile(cx - 1, cy) === T_ROCK
      const right = tile(cx + 1, cy) === T_ROCK
      const b = th.body
      for (let y = 0; y < cell; y++) {
        for (let x = 0; x < cell; x++) {
          let c = bodyPixel(th, x0 + x, y0 + y)
          if (!down && y >= cell - 2) c = y === cell - 1 ? b.k : b.d
          if (!left && x === 0) c = b.k
          else if (!left && x === 1) c = b.l
          if (!right && x === cell - 1) c = b.k
          else if (!right && x === cell - 2) c = b.d
          put(x0 + x, y0 + y, c)
        }
      }
      if (!up) {
        // 풀: 위 1줄 외곽선, 2줄 밝은 잎, 바탕, 그늘, 아래로 풀잎이 1~4픽셀 늘어진다
        const g = th.grass
        for (let x = 0; x < cell; x++) {
          const wx = x0 + x
          const hang = 4 + (hash(wx, cy, 21) % 4 === 0 ? (hash(wx, cy, 22) % 4) + 1 : 0)
          const edgeL = !left && x === 0
          const edgeR = !right && x === cell - 1
          for (let y = 0; y <= hang + 1; y++) {
            let c = g.g
            if (y === 0 || edgeL || edgeR) c = g.k
            else if (y === 1) c = g.l
            else if (y === 2 && hash(wx, cy, 23) % 3 === 0) c = g.l
            else if (y === hang) c = g.d
            else if (y === hang + 1) c = g.k
            put(wx, y0 + y, c)
          }
        }
        // 풀 위 작은 잎(칸 위로 1~2픽셀 솟는다)
        for (let x = 1; x < cell - 1; x++) {
          const wx = x0 + x
          if (y0 >= 2 && hash(wx, cy, 31) % 7 === 0) { put(wx, y0 - 1, g.k); put(wx, y0, g.d) }
        }
      }
    }
  }
  return { w: W, h: H, data }
}

/** 배치 금지 칸 무늬(빗금) 색 */
export const NOPLACE = 'rgba(42,33,53,0.16)'
