// 펨트랩 v3 사물 그림(2026-12-09). art.ts와 같은 결: 1u = 1픽셀, 칸 24×24, 1픽셀 어두운 외곽선, 밸리 팔레트.
// 원작 사물 그림을 따라 그리지 않은 오리지널이다. 화면 전용(Deno 번들에 들어가지 않는다).
// 캔버스 내부 색은 CLAUDE.md 색 예외(펨트랩 캔버스 내부 색).
import { Grid, IRON, RED, SAND, WOOD, hash, type Px } from './art.ts'

/** 불꽃 */
const FIRE = { k: '#7a2a12', r: '#e0584a', o: '#f28c3a', y: '#ffd36a', w: '#fff6d8' }
/** 소용돌이(보라) */
const VOID = { k: '#1b1027', d: '#3a2357', m: '#6b3fa0', l: '#a77bd6', w: '#e6d4ff' }
/** 돌(계단) */
const STONE = { k: '#3d3a44', b: '#8f8993', d: '#756f7b', l: '#b8b2ba', P: '#5a5560' }
/** 건초 */
const HAY = { k: '#6b4a1a', y: '#e8c25a', Y: '#f6dc8a', o: '#c9a03a', n: '#9a7428', t: '#8e5a2e' }
/** 경고 노랑 */
const WARN = { y: '#eaa53c', Y: '#ffd36a' }

const dist = (x: number, y: number, cx: number, cy: number) => Math.sqrt((x - cx) ** 2 + (y - cy) ** 2)

/** 가시 공(24×24): 쇠 공 + 가시 8개 */
function spikeball(): Px {
  const g = new Grid(24, 24)
  const c = 11.5
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const dx = x - c
      const dy = y - c
      const r = Math.sqrt(dx * dx + dy * dy)
      const p = (((Math.atan2(dy, dx) / (Math.PI * 2)) * 8 + 0.0625) % 1 + 1) % 1
      const tri = 1 - Math.min(p, 1 - p) * 2
      if (r <= 6.8) g.set(x, y, dx + dy < -5 ? 'h' : dx + dy < 1 ? 'l' : r > 5.6 ? 'd' : 'm')
      else if (r <= 6.8 + 4.6 * tri * tri) g.set(x, y, dx + dy < 0 ? 'h' : 'l')
    }
  }
  g.outline('k')
  g.set(8, 8, 'w'); g.set(9, 8, 'w'); g.set(8, 9, 'w')
  return g.done({ ...IRON, w: '#ffffff' })
}

/** 뒤집개 가시 몸통(24×24): 가운데 굴대가 있는 쇠판 */
function flipBlock(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'k')
  g.rect(1, 1, 22, 22, 'm')
  g.rect(1, 1, 22, 1, 'h')
  g.rect(1, 22, 22, 22, 'd')
  g.rect(1, 1, 1, 22, 'l')
  g.rect(22, 1, 22, 22, 'd')
  // 빨간 띠(함정 표시)와 굴대
  g.rect(2, 10, 21, 13, 'r')
  g.rect(2, 10, 21, 10, 'R')
  g.rect(2, 13, 21, 13, 'q')
  for (let y = 9; y <= 14; y++) for (let x = 9; x <= 14; x++) if (dist(x, y, 11.5, 11.5) <= 3) g.set(x, y, dist(x, y, 11.5, 11.5) <= 1.6 ? 'h' : 'k')
  for (const [x, y] of [[3, 3], [20, 3], [3, 20], [20, 20]]) g.set(x, y, 'h')
  return g.done({ ...IRON, ...RED })
}

/** 가시 줄(20×8, 위로): 뒤집개·숨은 가시 */
function spikeStrip(w: number, h: number): Px {
  const g = new Grid(w, h)
  const n = Math.max(2, Math.round(w / 5))
  const sw = w / n
  for (let i = 0; i < n; i++) {
    const cx = i * sw + sw / 2 - 0.5
    for (let y = 0; y < h; y++) {
      const half = ((y + 1) / h) * (sw / 2)
      for (let x = Math.floor(cx - half + 0.5); x <= Math.ceil(cx + half - 0.5); x++) g.set(x, y, x <= cx ? 'h' : 'l')
    }
  }
  g.rect(0, h - 1, w - 1, h - 1, 'm')
  g.outline('k')
  return g.done(IRON)
}

/** 화염 분사기 몸통(24×24, 오른쪽으로 뿜는다) */
function flameNozzle(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 2, 17, 21, 'k')
  g.rect(1, 3, 16, 20, 'd')
  g.rect(1, 3, 16, 3, 'm')
  g.rect(3, 6, 14, 17, 'm')
  g.box(3, 6, 14, 17, 'k')
  g.rect(4, 7, 13, 7, 'l')
  // 연료 눈금(빨강)
  g.rect(6, 10, 11, 13, 'r')
  g.rect(6, 10, 11, 10, 'R')
  // 주둥이
  g.rect(16, 7, 23, 16, 'k')
  g.rect(17, 8, 22, 15, 'm')
  g.rect(17, 8, 22, 8, 'h')
  g.rect(17, 15, 22, 15, 'd')
  g.rect(23, 9, 23, 14, 'K')
  for (const [x, y] of [[2, 4], [15, 4], [2, 19], [15, 19]]) g.set(x, y, 'h')
  return g.done({ ...IRON, ...RED, K: '#0e0f14' })
}

/** 불꽃 한 칸(24×24, 오른쪽으로, 프레임 f = 0..2). tip이면 끝이 가늘어진다 */
function flameTile(f: number, tip: boolean): Px {
  const g = new Grid(24, 24)
  for (let x = 0; x < 24; x++) {
    const taper = tip ? Math.max(0, 1 - x / 24) : 1
    const wob = Math.sin((x + f * 5) / 3) * 1.6 + Math.sin((x * 2 + f * 9) / 5)
    const half = (7 + wob) * (0.35 + 0.65 * taper)
    for (let y = 0; y < 24; y++) {
      const d = Math.abs(y - 11.5 - Math.sin((x + f * 7) / 4) * 0.8)
      if (d > half) continue
      const k = d / Math.max(1, half)
      g.set(x, y, k < 0.3 ? 'w' : k < 0.55 ? 'y' : k < 0.85 ? 'o' : 'r')
    }
  }
  // 날리는 불똥
  for (let i = 0; i < 3; i++) {
    const x = (hash(i, f, 31) % 22) + 1
    const y = (hash(i, f, 32) % 2 === 0 ? 2 : 20) + (hash(i, f, 33) % 3)
    if (!tip || x < 14) g.set(x, y, 'y')
  }
  return g.done(FIRE)
}

/** 대각선 화염 분사기(24×24, 오른쪽 위로): 왼쪽 아래 몸통 + 45° 주둥이 */
function flameNozzleDiag(): Px {
  const g = new Grid(24, 24)
  // 주둥이(몸통 아래에 깔린다): 축 (9,14)에서 오른쪽 위
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const along = (x - 9 - (y - 14)) / Math.SQRT2
    const across = (x - 9 + (y - 14)) / Math.SQRT2
    if (along < 0 || along > 14.2 || Math.abs(across) > 4.6) continue
    g.set(x, y, along > 12.8 ? (Math.abs(across) < 3 ? 'K' : 'k') : across < -2 ? 'h' : across > 2.4 ? 'd' : 'm')
  }
  // 몸통
  g.rect(0, 8, 15, 23, 'k')
  g.rect(1, 9, 14, 22, 'd')
  g.rect(1, 9, 14, 9, 'm')
  g.rect(3, 12, 12, 20, 'm')
  g.box(3, 12, 12, 20, 'k')
  g.rect(4, 13, 11, 13, 'l')
  g.rect(5, 15, 10, 17, 'r')
  g.rect(5, 15, 10, 15, 'R')
  for (const [x, y] of [[2, 10], [13, 10], [2, 21], [13, 21]]) g.set(x, y, 'h')
  g.outline('k')
  return g.done({ ...IRON, ...RED, K: '#0e0f14' })
}

/** 대각선 불꽃 한 칸(40×40, 칸 가운데에 맞춰 이웃 칸까지 걸친다, 오른쪽 위로, 프레임 f). tip이면 끝이 가늘어진다 */
function flameDiagTile(f: number, tip: boolean): Px {
  const g = new Grid(40, 40)
  const c = 19.5
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    // along: 칸 가운데에서 오른쪽 위로(-17..17 = 칸 대각선), across: 그에 수직
    const along = (x - c - (y - c)) / Math.SQRT2
    const across = (x - c + (y - c)) / Math.SQRT2
    if (along < -17.5 || along > 17.5) continue
    const a = along + 17
    const taper = tip ? Math.max(0, 1 - a / 34) : 1
    const wob = Math.sin((a + f * 5) / 3) * 1.6 + Math.sin((a * 2 + f * 9) / 5)
    const half = (7 + wob) * (0.35 + 0.65 * taper)
    const d = Math.abs(across - Math.sin((a + f * 7) / 4) * 0.8)
    if (d > half) continue
    const k = d / Math.max(1, half)
    g.set(x, y, k < 0.3 ? 'w' : k < 0.55 ? 'y' : k < 0.85 ? 'o' : 'r')
  }
  for (let i = 0; i < 3; i++) {
    const a = (hash(i, f, 41) % 30) + 2
    const side = hash(i, f, 42) % 2 === 0 ? -1 : 1
    const off = 9 + (hash(i, f, 43) % 3)
    if (tip && a > 20) continue
    const x = Math.round(c + (a - 17) / Math.SQRT2 + (side * off) / Math.SQRT2)
    const y = Math.round(c - (a - 17) / Math.SQRT2 + (side * off) / Math.SQRT2)
    if (x >= 0 && y >= 0 && x < 40 && y < 40) g.set(x, y, 'y')
  }
  return g.done(FIRE)
}

/** 회전 톱 굴대(24×24) */
function spinHub(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'k')
  g.rect(1, 1, 22, 22, 'd')
  g.rect(1, 1, 22, 1, 'm')
  g.rect(1, 22, 22, 22, 'k')
  for (let y = 3; y <= 20; y++) for (let x = 3; x <= 20; x++) {
    const r = dist(x, y, 11.5, 11.5)
    if (r <= 8.5) g.set(x, y, r <= 3 ? 'h' : r <= 4.2 ? 'k' : r > 7.5 ? 'k' : (x + y) < 22 ? 'l' : 'm')
  }
  for (const [x, y] of [[2, 2], [21, 2], [2, 21], [21, 21]]) g.set(x, y, 'h')
  return g.done(IRON)
}

/** 소용돌이(40×40, 프레임 f = 0..3 한 바퀴의 4분의 1씩) */
function vortex(f: number): Px {
  const g = new Grid(40, 40)
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const dx = x - 19.5
      const dy = y - 19.5
      const r = Math.sqrt(dx * dx + dy * dy)
      if (r > 18.5) continue
      const a = Math.atan2(dy, dx)
      const arm = Math.sin(a * 3 + r * 0.45 - (f * Math.PI) / 2)
      if (r <= 3.5) g.set(x, y, 'k')
      else if (r <= 6) g.set(x, y, arm > -0.2 ? 'd' : 'k')
      else if (arm > 0.55) g.set(x, y, r < 11 ? 'l' : r < 15 ? 'm' : 'd')
      else if (arm > 0.1 && r < 16) g.set(x, y, r < 10 ? 'm' : 'd')
      else if (r < 9) g.set(x, y, 'd')
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + (f * Math.PI) / 2
    g.set(Math.round(19.5 + Math.cos(a) * 9), Math.round(19.5 + Math.sin(a) * 9), 'w')
  }
  return g.done(VOID)
}

/** 선풍기(24×24, 오른쪽으로 분다. 프레임 f = 0..2 날개) */
function fan(f: number): Px {
  const g = new Grid(24, 24)
  // 받침
  g.rect(0, 0, 9, 23, 'k')
  g.rect(1, 1, 8, 22, 'd')
  g.rect(1, 1, 8, 1, 'm')
  g.rect(3, 4, 6, 19, 'm')
  for (const y of [6, 10, 14]) g.rect(3, y, 6, y, 'k')
  // 둥근 망
  for (let y = 0; y < 24; y++) for (let x = 6; x < 24; x++) {
    const r = dist(x, y, 15.5, 11.5)
    if (r <= 8.6) g.set(x, y, r > 7.6 ? 'k' : 'D')
  }
  // 날개 셋(돈다)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + (f / 3) * ((Math.PI * 2) / 3)
    for (let s = 1.5; s <= 6.5; s += 0.5) {
      for (const w of [-0.35, 0, 0.35]) {
        const x = Math.round(15.5 + Math.cos(a + w / s * 2.4) * s)
        const y = Math.round(11.5 + Math.sin(a + w / s * 2.4) * s)
        g.set(x, y, w === 0 ? 'h' : 'l')
      }
    }
  }
  g.rect(15, 11, 16, 12, 'y')
  // 망 살
  for (const y of [5, 11, 18]) for (let x = 9; x < 23; x++) if (g.get(x, y) === 'D') g.set(x, y, 'm')
  // 부는 쪽 표시
  g.set(23, 11, 'y'); g.set(23, 12, 'y')
  return g.done({ ...IRON, D: '#2b2d38', y: WARN.y })
}

/** 순간이동 문 틀(24×48, 안쪽은 비어 있다) */
function portalFrame(): Px {
  const g = new Grid(24, 48)
  for (let y = 0; y < 48; y++) for (let x = 0; x < 24; x++) {
    // 위가 둥근 아치
    const top = y < 12 ? dist(x, y, 11.5, 12) : Math.abs(x - 11.5)
    const inner = y < 12 ? dist(x, y, 11.5, 12) : Math.abs(x - 11.5)
    if (y >= 44) { g.set(x, y, y === 44 ? 'l' : 'b'); continue }
    if (top <= 11.5 && inner > 7.6) g.set(x, y, (x + Math.floor(y / 6)) % 5 === 0 ? 'd' : x < 12 ? 'l' : 'b')
  }
  g.outline('k')
  // 돌 이음매
  for (const y of [14, 24, 34]) { g.set(1, y, 'k'); g.set(2, y, 'k'); g.set(21, y, 'k'); g.set(22, y, 'k') }
  g.rect(0, 44, 23, 44, 'k')
  g.rect(0, 47, 23, 47, 'k')
  return g.done(STONE)
}

/** 순간이동 문 안쪽 소용돌이(24×48, 틀 안쪽만, 프레임 f = 0..2). a 진한·b 중간·c 밝은 색은 짝마다 바꾼다 */
function portalSwirl(f: number): Px {
  const g = new Grid(24, 48)
  for (let y = 0; y < 44; y++) for (let x = 0; x < 24; x++) {
    const inner = y < 12 ? dist(x, y, 11.5, 12) : Math.abs(x - 11.5)
    if (inner > 7.6) continue
    const v = Math.sin(y / 3 - f * 2.1 + Math.abs(x - 11.5) / 2) + Math.sin(x / 2 + y / 7 + f)
    g.set(x, y, v > 1 ? 'c' : v > -0.3 ? 'b' : 'a')
  }
  return g.done({ a: '#000000', b: '#000000', c: '#000000' })
}

/** 여닫이 문 틀(24×48): 위아래 쇠 받침, 등(lamp) 자리는 위 받침 가운데 */
function doorFrame(): Px {
  const g = new Grid(24, 48)
  g.rect(0, 0, 23, 5, 'k')
  g.rect(1, 1, 22, 4, 'm')
  g.rect(1, 1, 22, 1, 'h')
  g.rect(0, 43, 23, 47, 'k')
  g.rect(1, 44, 22, 46, 'm')
  g.rect(1, 44, 22, 44, 'l')
  g.rect(0, 5, 1, 43, 'k')
  g.rect(22, 5, 23, 43, 'k')
  for (const x of [4, 19]) { g.set(x, 2, 'h'); g.set(x, 45, 'h') }
  return g.done(IRON)
}

/** 여닫이 문짝(20×37): 판자 + 경고 줄무늬 */
function doorPanel(): Px {
  const g = new Grid(20, 37)
  g.rect(0, 0, 19, 36, 'k')
  g.rect(1, 1, 18, 35, 'u')
  g.rect(1, 1, 18, 1, 'w')
  g.rect(18, 1, 18, 35, 'U')
  for (const x of [6, 12]) g.rect(x, 2, x, 34, 'U')
  // 아래 경고 줄무늬
  for (let y = 28; y <= 35; y++) for (let x = 1; x <= 18; x++) g.set(x, y, ((x + y) >> 2) % 2 === 0 ? 'y' : 'k')
  g.rect(1, 27, 18, 27, 'k')
  for (const y of [5, 22]) { g.rect(2, y, 17, y + 1, 'n'); g.set(3, y, 'w'); g.set(16, y, 'w') }
  return g.done({ ...WOOD, y: WARN.y })
}

/** 캐논(48×48 = 2×2칸, 오른쪽 위로 쏜다): 나무 수레 위 굵은 쇠 포신, 빨간 띠, 바퀴 둘 */
function launcher(): Px {
  const g = new Grid(48, 48)
  // 수레(나무)
  for (let y = 29; y <= 40; y++) {
    const inset = Math.max(0, 31 - y) * 2
    for (let x = 5 + inset; x <= 42; x++) g.set(x, y, y === 29 || x === 5 + inset ? 'w' : y >= 39 ? 'U' : (x + y * 3) % 9 === 0 ? 'n' : 'u')
  }
  g.rect(5, 34, 42, 34, 'U')
  for (const x of [9, 38]) { g.set(x, 31, 'n'); g.set(x, 37, 'n') }
  // 포신: 축(18,31)에서 오른쪽 위 45°
  const px = 18
  const py = 31
  for (let y = 0; y < 44; y++) for (let x = 0; x < 48; x++) {
    const along = (x - px - (y - py)) / Math.SQRT2
    const across = (x - px + (y - py)) / Math.SQRT2
    const lip = along >= 25.5
    const r = lip ? 10.5 : 8.6 - Math.max(0, along - 4) * 0.035
    if (along > 29.5 || Math.abs(across) > r) continue
    if (along < -3 && Math.hypot(along + 3, across) > r) continue
    let c: string
    if (along > 27.8 && Math.abs(across) < 7) c = Math.abs(across) < 4.5 && along > 28.6 ? 'K' : 'd'
    else if (lip) c = across < -6.5 ? 'h' : across > 6 ? 'd' : 'l'
    else if (along > 11 && along < 15.5) c = across < -4.5 ? 'R' : across > 5 ? 'q' : 'r'
    else c = across < -5.5 ? 'h' : across < -2 ? 'l' : across < 4.5 ? 'm' : 'd'
    if (!lip && Math.abs(along - 22) < 0.8 && Math.abs(across) < r - 1) c = 'd'
    g.set(x, y, c)
  }
  // 바퀴 둘(앞)
  for (const [cx, cy] of [[13, 39], [34, 39]]) {
    for (let y = cy - 8; y <= cy + 8; y++) for (let x = cx - 8; x <= cx + 8; x++) {
      const d = Math.hypot(x - cx, y - cy)
      if (d > 7.6) continue
      const spoke = Math.abs(x - cx) < 0.6 || Math.abs(y - cy) < 0.6 || Math.abs(Math.abs(x - cx) - Math.abs(y - cy)) < 0.6
      g.set(x, y, d > 5.6 ? (d > 6.8 ? 'd' : y < cy - 2 ? 'l' : 'm') : d < 1.6 ? 'h' : spoke ? 'U' : 'n')
    }
  }
  g.outline('k')
  return g.done({ ...WOOD, ...IRON, ...RED, K: '#0e0f14' })
}

/** 숨은 가시 받침(24×24): 윗면에 구멍 다섯. armed면 구멍이 빨갛게 빛난다 */
function trigBlock(armed: boolean): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'k')
  g.rect(1, 1, 22, 22, 'p')
  g.rect(1, 1, 22, 3, 'l')
  g.rect(1, 20, 22, 22, 'd')
  g.rect(22, 4, 22, 19, 'd')
  for (let y = 6; y < 19; y++) for (let x = 3; x < 21; x++) if (hash(x, y, 13) % 17 === 0) g.set(x, y, 'd')
  for (let i = 0; i < 5; i++) {
    const x = 3 + i * 4
    g.rect(x, 2, x + 1, 3, armed ? 'r' : 'k')
  }
  return g.done({ ...SAND, r: '#e0584a' })
}

/** 폭탄류 아이콘(24×24, 프레임 f = 0..1 불똥). size 작은·큰 폭탄 */
function bombOf(kind: 'tnt' | 'mega', f: number): Px {
  const g = new Grid(24, 24)
  const r = kind === 'tnt' ? 6.2 : 10.2
  const cy = kind === 'tnt' ? 16.5 : 13.5
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const d = dist(x, y, 11.5, cy)
    if (d > r) continue
    const band = kind === 'mega' ? Math.abs(y - cy) <= 1.6 : Math.abs(y - cy) <= 1
    g.set(x, y, band ? (kind === 'mega' ? 'y' : 'r') : d < r * 0.6 && x < 11 && y < cy ? 'm' : 'd')
  }
  const ny = Math.round(cy - r) - 1
  g.rect(9, ny, 14, ny + 1, 'l')
  g.outline('k')
  g.set(Math.round(11.5 - r * 0.45), Math.round(cy - r * 0.45), 'w')
  // 심지
  g.line(13, ny - 1, 15, ny - 3, 'f')
  if (f === 0) { g.set(16, ny - 4, 'y'); g.set(17, ny - 3, 'o') } else { g.set(17, ny - 4, 'o'); g.set(16, ny - 3, 'y') }
  return g.done({ ...IRON, d: '#3a3540', m: '#6b6573', w: '#ffffff', f: '#8e5a2e', y: '#ffd36a', o: '#f27d5e', r: '#e0584a' })
}

/** 한쪽 문(24×48, 오른쪽으로만 지나간다): 위아래 고정쇠 + 양옆 가는 틀 + 화살표가 그려진 초록 날개문 */
function gate(): Px {
  const g = new Grid(24, 48)
  g.rect(0, 0, 23, 4, 'k')
  g.rect(1, 1, 22, 3, 'm')
  g.rect(1, 1, 22, 1, 'h')
  g.rect(0, 43, 23, 47, 'k')
  g.rect(1, 44, 22, 46, 'm')
  g.rect(1, 44, 22, 44, 'l')
  // 양옆 틀
  for (const x of [1, 21]) { g.rect(x, 5, x + 1, 42, 'k'); g.rect(x, 5, x, 42, 'd') }
  // 날개문(오른쪽 경첩에서 살짝 열린 모습: 왼쪽 끝이 1픽셀 안쪽)
  g.rect(4, 6, 19, 41, 'k')
  g.rect(5, 7, 18, 40, 'g')
  g.rect(5, 7, 18, 7, 'G')
  g.rect(5, 7, 5, 40, 'G')
  g.rect(18, 8, 18, 40, 'D')
  g.rect(5, 23, 18, 24, 'D')
  // 화살표(오른쪽) 둘
  for (const cy of [15, 32]) {
    for (let i = 0; i < 5; i++) {
      for (const x0 of [7, 12]) { g.set(x0 + i, cy - 4 + i, 'w'); g.set(x0 + i, cy + 4 - i, 'w') }
    }
  }
  // 경첩
  for (const y of [9, 38]) { g.set(19, y, 'h'); g.set(20, y, 'h') }
  return g.done({ ...IRON, g: '#4f9a6a', G: '#7cc48f', D: '#2f6a46', w: '#f3fff4' })
}

/** 계단(72×72, 오른쪽으로 오른다): 칸 (2,0) (1,1) (2,1) (0,2) (1,2) (2,2) */
function stairs(): Px {
  const g = new Grid(72, 72)
  const has = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < 3 && cy < 3 && cx + cy >= 2
  for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) {
    if (!has(cx, cy)) continue
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const wx = cx * 24 + x
      const wy = cy * 24 + y
      const row = Math.floor(wy / 8)
      const bx = (wx + (row % 2 ? 6 : 0)) % 12
      let c = wy % 8 === 7 || bx === 11 ? 'd' : wy % 8 === 0 ? 'l' : 'b'
      if (hash(wx, wy, 5) % 29 === 0) c = 'd'
      g.set(wx, wy, c)
    }
    // 디딤판(위가 비었으면)
    if (!has(cx, cy - 1)) {
      g.rect(cx * 24, cy * 24, cx * 24 + 23, cy * 24 + 2, 'l')
      g.rect(cx * 24, cy * 24 + 3, cx * 24 + 23, cy * 24 + 3, 'd')
    }
  }
  g.outline('k')
  // 바깥 테두리를 안쪽 1픽셀로
  for (let y = 0; y < 72; y++) for (let x = 0; x < 72; x++) {
    if (g.get(x, y) === '.' || g.get(x, y) === 'k') continue
    const out = [g.get(x - 1, y), g.get(x + 1, y), g.get(x, y - 1), g.get(x, y + 1)].some((v) => v === '.')
    if (out) g.set(x, y, 'k')
  }
  return g.done(STONE)
}

/** 비계 발판(72×24): 양 끝 칸은 단단한 나무 틀, 가운데 칸은 X자 가는 버팀목(지나갈 수 있다) */
function scaffold(): Px {
  const g = new Grid(72, 24)
  // 가운데 버팀목(옅게)
  g.line(23, 3, 48, 20, 'n')
  g.line(23, 20, 48, 3, 'n')
  for (const x0 of [0, 48]) {
    g.rect(x0, 0, x0 + 23, 23, 'k')
    g.rect(x0 + 1, 1, x0 + 22, 22, 'U')
    g.rect(x0 + 1, 1, x0 + 22, 3, 'u')
    g.rect(x0 + 1, 1, x0 + 22, 1, 'w')
    g.rect(x0 + 1, 20, x0 + 22, 22, 'u')
    g.rect(x0 + 1, 22, x0 + 22, 22, 'n')
    g.rect(x0 + 1, 4, x0 + 3, 19, 'u')
    g.rect(x0 + 20, 4, x0 + 22, 19, 'u')
    g.line(x0 + 4, 19, x0 + 19, 4, 'w')
    g.line(x0 + 4, 18, x0 + 18, 4, 'u')
    g.line(x0 + 5, 19, x0 + 19, 5, 'n')
    for (const [x, y] of [[2, 2], [21, 2], [2, 21], [21, 21]]) g.set(x0 + x, y, 'k')
  }
  return g.done(WOOD)
}

/** 건초 더미(48×48) */
function hay(): Px {
  const g = new Grid(48, 48)
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    // 모서리를 둥글게
    const cx = Math.min(x, 47 - x)
    const cy = Math.min(y, 47 - y)
    if (cx < 3 && cy < 3 && dist(cx, cy, 3, 3) > 3.2) continue
    const h = hash(x, y >> 1, 17)
    let c = h % 5 === 0 ? 'o' : h % 7 === 0 ? 'Y' : 'y'
    if (y > 38) c = h % 3 === 0 ? 'n' : 'o'
    if (y < 4) c = h % 3 === 0 ? 'y' : 'Y'
    g.set(x, y, c)
  }
  // 짚 결(짧은 사선)
  for (let i = 0; i < 70; i++) {
    const x = hash(i, 1, 18) % 44 + 2
    const y = hash(i, 2, 18) % 34 + 5
    g.line(x, y, x + 2, y + 1, hash(i, 3, 18) % 2 ? 'o' : 'n')
  }
  // 묶은 끈 둘
  for (const x0 of [12, 33]) { g.rect(x0, 0, x0 + 2, 47, 't'); g.rect(x0 + 1, 0, x0 + 1, 47, 'n') }
  g.outline('k')
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    if (g.get(x, y) === '.' || g.get(x, y) === 'k') continue
    if ([g.get(x - 1, y), g.get(x + 1, y), g.get(x, y - 1), g.get(x, y + 1)].some((v) => v === '.')) g.set(x, y, 'k')
  }
  // 삐져나온 짚
  for (const [x, y] of [[5, 0], [20, 0], [41, 1], [0, 18], [47, 30]] as const) g.set(x, y, 'y')
  return g.done(HAY)
}

/** 쇠공 추 받침(24×24): 위에 매단 고리 */
function wreckMount(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'k')
  g.rect(1, 1, 22, 22, 'd')
  g.rect(1, 1, 22, 2, 'm')
  g.rect(1, 1, 22, 1, 'h')
  g.rect(4, 5, 19, 18, 'm')
  g.box(4, 5, 19, 18, 'k')
  for (let y = 7; y <= 17; y++) for (let x = 7; x <= 16; x++) {
    const r = dist(x, y, 11.5, 12)
    if (r <= 4.6 && r > 2.6) g.set(x, y, 'h')
  }
  for (const [x, y] of [[2, 3], [21, 3], [2, 21], [21, 21]]) g.set(x, y, 'h')
  return g.done(IRON)
}

/** 쇠공(24×24) */
function wreckBall(): Px {
  const g = new Grid(24, 24)
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const d = dist(x, y, 11.5, 11.5)
    if (d <= 10.6) g.set(x, y, d < 6 && x < 11 && y < 11 ? 'm' : d > 9.5 ? 'K' : 'd')
  }
  g.outline('k')
  g.rect(10, 0, 13, 1, 'l')
  g.set(6, 6, 'w'); g.set(7, 6, 'w'); g.set(6, 7, 'w'); g.set(8, 7, 'h')
  return g.done({ ...IRON, d: '#3a3540', m: '#5b5563', K: '#2b2730', w: '#ffffff' })
}

export const ART3 = {
  spikeball: spikeball(),
  flipBlock: flipBlock(),
  flipSpikes: spikeStrip(20, 8),
  trigSpikes: spikeStrip(18, 10),
  flameNozzle: flameNozzle(),
  flame: [0, 1, 2].map((f) => flameTile(f, false)),
  flameTip: [0, 1, 2].map((f) => flameTile(f, true)),
  flameNozzleDiag: flameNozzleDiag(),
  flameDiag: [0, 1, 2].map((f) => flameDiagTile(f, false)),
  flameDiagTip: [0, 1, 2].map((f) => flameDiagTile(f, true)),
  spinHub: spinHub(),
  vortex: [0, 1, 2, 3].map(vortex),
  fan: [0, 1, 2].map(fan),
  portalFrame: portalFrame(),
  portalSwirl: [0, 1, 2].map(portalSwirl),
  doorFrame: doorFrame(),
  doorPanel: doorPanel(),
  launcher: launcher(),
  trig: trigBlock(false),
  trigArmed: trigBlock(true),
  tnt: [0, 1].map((f) => bombOf('tnt', f)),
  megabomb: [0, 1].map((f) => bombOf('mega', f)),
  gate: gate(),
  stairs: stairs(),
  scaffold: scaffold(),
  hay: hay(),
  wreckMount: wreckMount(),
  wreckBall: wreckBall(),
}

/** 순간이동 문 짝 색(진한·중간·밝은): 놓인 순서로 두 개씩 같은 색 */
export const PORTAL_COLORS: [string, string, string][] = [
  ['#1f6f78', '#3fb3b9', '#a8eef0'],
  ['#8a2f6a', '#d65aa8', '#f6b8de'],
  ['#8a5a12', '#e0a23a', '#ffe0a0'],
  ['#3a3f8a', '#6f78d6', '#c6ccff'],
]
