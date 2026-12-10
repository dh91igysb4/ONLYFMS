// 펨치홀 v13 사물·맵 장치 그림(2026-12-10). art.ts·itemArt.ts와 같은 결: 1u = 1픽셀, 칸 24×24, 1픽셀 어두운 외곽선, 밸리 팔레트.
// 원작 사물 그림을 따라 그리지 않은 오리지널이다. 화면 전용(Deno 번들에 들어가지 않는다).
// 캔버스 내부 색은 CLAUDE.md 색 예외(펨트랩 캔버스 내부 색).
import { Grid, HONEY, ICE, IRON, RED, WOOD, hash, type Px } from './art.ts'

/** 잎 */
const LEAF = { k: '#24401f', d: '#4c8a3a', g: '#78b85c', l: '#a6d97f', v: '#d8f0b0' }
/** 금 */
const GOLD = { k: '#6b4a12', d: '#c9902a', g: '#eaa53c', l: '#ffd36a', w: '#fff3c4' }
/** 물 */
const WATER = { k: '#1f4f78', d: '#2f7fb5', b: '#4c9dd1', c: '#a6dcf2', w: '#ffffff' }
/** 구름 */
const CLOUD = { k: '#8aa2ba', w: '#ffffff', s: '#e8f0f8', d: '#c4d4e4' }
/** 꽃(자주 꽃잎·풀 줄기) */
const FLOWER = { k: '#2a1a2a', p: '#b84a7a', P: '#e07aa8', q: '#7a2a52', g: '#5f9e4a', G: '#9ad172', w: '#fff6d8', t: '#ffffff' }
/** 벌 */
const BEE = { k: '#1e1f28', y: '#ffd36a', o: '#eaa53c', w: '#e6f2ff', W: '#ffffff' }
/** 가죽 */
const LEATHER = { q: '#7a3e22', Q: '#a85a32' }
/** 돌 */
const ROCK = { k: '#2e2b33', s: '#8f8993', S: '#b8b2ba', d: '#5a5560' }

const dist = (x: number, y: number, cx: number, cy: number) => Math.sqrt((x - cx) ** 2 + (y - cy) ** 2)

/** 쇠뇌(24×24, 오른쪽을 본다): 쇠 받침 위 나무 개머리, 활 팔, 걸린 화살 */
function crossbow(): Px {
  const g = new Grid(24, 24)
  // 받침
  g.rect(3, 15, 10, 22, 'm'); g.rect(3, 15, 10, 15, 'h'); g.rect(3, 22, 10, 22, 'd'); g.rect(4, 17, 9, 17, 'd')
  // 개머리(나무)
  g.rect(2, 10, 17, 13, 'u'); g.rect(2, 10, 17, 10, 'w'); g.rect(2, 13, 17, 13, 'U')
  // 활 팔
  for (let y = 2; y <= 21; y++) {
    const x = 16 + Math.round(2.6 * Math.sin(((y - 2) / 19) * Math.PI))
    g.set(x, y, 'n'); g.set(x + 1, y, 'U')
  }
  // 시위
  g.line(16, 2, 10, 11, 'h'); g.line(10, 12, 16, 21, 'h')
  // 화살(쇠 촉)
  g.rect(9, 11, 19, 12, 'n')
  g.set(20, 10, 'h'); g.rect(20, 11, 21, 12, 'h'); g.set(22, 11, 'h'); g.set(22, 12, 'h'); g.set(20, 13, 'h')
  g.rect(9, 10, 10, 10, 'r'); g.rect(9, 13, 10, 13, 'r')
  g.outline('k')
  return g.done({ ...IRON, ...WOOD, ...RED })
}

/** 화살(14×6, 오른쪽으로) */
function arrowShot(): Px {
  const g = new Grid(14, 6)
  g.rect(1, 2, 10, 3, 'n')
  g.rect(11, 1, 11, 4, 'h'); g.rect(12, 2, 12, 3, 'h')
  g.rect(1, 1, 3, 1, 'r'); g.rect(1, 4, 3, 4, 'r')
  g.outline('k')
  return g.done({ ...IRON, ...WOOD, ...RED })
}

/** 돌팔매(24×24, 오른쪽으로 쏜다): 돌 받침 위 Y자 나무, 고무줄과 가죽 주머니. pull: 당긴 모습 */
function sling(pull: boolean): Px {
  const g = new Grid(24, 24)
  g.rect(4, 19, 19, 22, 's'); g.rect(4, 19, 19, 19, 'S'); g.rect(4, 22, 19, 22, 'd')
  // Y자 나무
  g.rect(14, 12, 15, 18, 'u'); g.set(14, 12, 'w')
  g.line(14, 12, 11, 4, 'u'); g.line(15, 12, 12, 4, 'U')
  g.line(15, 12, 19, 4, 'u'); g.line(16, 12, 20, 4, 'U')
  // 고무줄과 주머니
  const px = pull ? 3 : 6
  g.line(11, 4, px + 1, 9, 'q'); g.line(19, 4, px + 2, 11, 'q')
  g.rect(px, 8, px + 2, 12, 'Q'); g.rect(px + 1, 9, px + 2, 11, 'S')
  g.outline('k')
  return g.done({ ...WOOD, ...ROCK, ...LEATHER })
}

/** 돌팔매 돌(10×10) */
function stoneShot(): Px {
  const g = new Grid(10, 10)
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
    const r = dist(x, y, 4.5, 4.5)
    if (r <= 3.8) g.set(x, y, x + y < 7 ? 'S' : r > 3 ? 'd' : 's')
  }
  g.outline('k')
  return g.done(ROCK)
}

/** 나뭇잎 날리개(24×24, 오른쪽으로): 속 빈 통나무, 앞에 잎 무늬 */
function gliderTube(): Px {
  const g = new Grid(24, 24)
  g.rect(1, 5, 18, 18, 'u'); g.rect(1, 5, 18, 6, 'w'); g.rect(1, 17, 18, 18, 'U')
  for (let x = 3; x < 18; x += 5) g.rect(x, 8, x, 15, 'n')
  // 입구(오른쪽 끝 둥근 구멍)
  for (let y = 4; y <= 19; y++) for (let x = 17; x <= 23; x++) {
    const r = dist(x * 1.6, y, 19.5 * 1.6, 11.5)
    if (r <= 8) g.set(x, y, r <= 5.5 ? 'K' : 'U')
  }
  // 잎 무늬
  g.rect(6, 10, 11, 13, 'g'); g.rect(7, 9, 10, 9, 'g'); g.rect(7, 14, 10, 14, 'g'); g.line(5, 12, 11, 11, 'v')
  g.outline('k')
  return g.done({ ...WOOD, ...LEAF, K: '#2a1d16' })
}

/** 날아가는 잎(48×8, 오른쪽으로): 올라탈 수 있는 판 */
function leaf(f: number): Px {
  const g = new Grid(48, 8)
  for (let x = 2; x < 47; x++) {
    const k = (x - 2) / 44
    const half = Math.round(3.6 * Math.sin(Math.PI * Math.pow(k, 0.8)))
    for (let y = 4 - half; y <= 3 + half; y++) g.set(x, y, y <= 2 ? 'l' : y >= 5 ? 'd' : 'g')
  }
  g.line(3, 4, 44, 3, 'v')
  for (let x = 9; x < 42; x += 7) { g.set(x + 1, 2, 'v'); g.set(x + 1, 5, 'v') }
  g.rect(0, 3 + f, 2, 3 + f, 'd')
  g.outline('k')
  return g.done(LEAF)
}

/** 프로펠러 날개(24×7): 판자 밑 가운데, 두 모습이 번갈아 돈다 */
function prop(f: number): Px {
  const g = new Grid(24, 7)
  g.rect(9, 0, 14, 2, 'm'); g.rect(9, 0, 14, 0, 'h'); g.rect(11, 3, 12, 4, 'd')
  if (f === 0) { g.rect(1, 4, 22, 5, 'l'); g.rect(1, 4, 22, 4, 'h'); g.rect(1, 4, 2, 5, 'r'); g.rect(21, 4, 22, 5, 'r') }
  else { g.rect(6, 4, 17, 5, 'l'); g.rect(6, 4, 17, 4, 'h'); g.rect(6, 4, 7, 5, 'r'); g.rect(16, 4, 17, 5, 'r') }
  g.outline('k')
  return g.done({ ...IRON, ...RED })
}

/** 도는 판자 굴대(24×24) */
function tireHub(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 0, 23, 23, 'u'); g.rect(0, 0, 23, 1, 'w'); g.rect(0, 22, 23, 23, 'U')
  for (let y = 4; y <= 19; y++) for (let x = 4; x <= 19; x++) {
    const r = dist(x, y, 11.5, 11.5)
    if (r <= 7.5) g.set(x, y, r <= 2.5 ? 'h' : r <= 6.2 ? 'm' : 'd')
  }
  for (const [x, y] of [[11, 6], [17, 11], [11, 17], [6, 11]]) g.set(x, y, 'h')
  g.box(0, 0, 23, 23, 'k')
  return g.done({ ...WOOD, ...IRON })
}

/** 도는 판자 팔(24×24, 가로): 굵은 나무 판자, 끝에 쇠 테 */
function tireArm(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 6, 23, 17, 'u'); g.rect(0, 6, 23, 7, 'w'); g.rect(0, 16, 23, 17, 'U')
  g.rect(0, 11, 23, 11, 'n')
  g.rect(20, 6, 21, 17, 'm'); g.rect(20, 6, 21, 6, 'h')
  for (const x of [5, 14]) { g.set(x, 9, 'n'); g.set(x, 14, 'n') }
  g.box(0, 5, 23, 18, 'k')
  return g.done({ ...WOOD, ...IRON })
}

/** 톱니 발판(48×48): 돌림 모습 f(0~7). f가 하나 늘 때마다 화면에서 시계 방향으로 톱니 하나의 4분의 1(9°)씩 돈다(바퀴살 구멍 다섯도 함께, 8모습에 한 바퀴의 5분의 1) */
function gear(f: number): Px {
  const g = new Grid(48, 48)
  const n = 10
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const dx = x - 23.5
    const dy = y - 23.5
    const r = Math.sqrt(dx * dx + dy * dy)
    const a = Math.atan2(dy, dx) / (Math.PI * 2) * n - f / 4
    const tooth = ((a % 1) + 1) % 1 < 0.5
    if (r <= 18.5 || (tooth && r <= 23.5)) {
      let c = 'm'
      if (r > 18.5) c = dx + dy < 0 ? 'h' : 'l'
      else if (r <= 5) c = r <= 2.5 ? 'k' : 'd'
      else if (r <= 8) c = 'l'
      else if (r > 16.5) c = dx + dy < 0 ? 'l' : 'd'
      else if (hash(x >> 1, y >> 1, 9) % 23 === 0) c = 'd'
      g.set(x, y, c)
    }
  }
  // 바퀴살 구멍 다섯(톱니와 같은 각도로 돈다)
  for (let k = 0; k < 5; k++) {
    const a = (k / 5 + f / (4 * n)) * Math.PI * 2 + Math.PI / 4
    const cx = 23.5 + Math.cos(a) * 12
    const cy = 23.5 + Math.sin(a) * 12
    for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if (dist(x, y, cx, cy) <= 2.6) g.set(x, y, 'd')
  }
  g.outline('k')
  return g.done(IRON)
}

/** 깜짝 꽃(24×24, 오른쪽을 본다): 뿌리 덩이에서 줄기, 다문 봉오리. open: 막 벌어진 모습(물기 직전) */
function plant(open: boolean): Px {
  const g = new Grid(24, 24)
  // 뿌리 덩이
  for (let y = 5; y <= 18; y++) for (let x = 0; x <= 7; x++) if (dist(x, y, 2, 11.5) <= 6.5) g.set(x, y, x < 3 ? 'q' : 'p')
  g.rect(6, 10, 10, 13, 'g'); g.rect(6, 10, 10, 10, 'G')
  // 봉오리
  for (let y = 3; y <= 20; y++) for (let x = 9; x <= 23; x++) {
    const r = dist(x, y * 1.15, 16, 11.5 * 1.15)
    if (r <= 7.8) g.set(x, y, y < 10 ? 'P' : y > 13 ? 'q' : 'p')
  }
  if (open) {
    // 입: 오른쪽에 쐐기, 이빨
    for (let x = 15; x <= 23; x++) { const h = Math.round((x - 15) * 0.55); for (let y = 12 - h; y <= 12 + h; y++) g.set(x, y, 'k') }
    for (const x of [17, 20, 23]) { g.set(x, 12 - Math.round((x - 15) * 0.55), 't'); g.set(x, 12 + Math.round((x - 15) * 0.55), 't') }
  } else {
    g.line(15, 12, 23, 12, 'q')
    g.set(14, 8, 'w'); g.set(13, 9, 'w')
  }
  g.outline('k')
  return g.done(FLOWER)
}

/** 깜짝 꽃이 무는 모습(60×24, 오른쪽으로): 줄기가 늘어나 1.5칸 앞까지 */
function plantBite(): Px {
  const g = new Grid(60, 24)
  for (let y = 5; y <= 18; y++) for (let x = 0; x <= 7; x++) if (dist(x, y, 2, 11.5) <= 6.5) g.set(x, y, x < 3 ? 'q' : 'p')
  for (let x = 6; x <= 40; x++) { const y = 11 + Math.round(Math.sin(x / 5) * 1.5); g.set(x, y, 'g'); g.set(x, y + 1, 'g'); g.set(x, y - 1, 'G') }
  for (let x = 38; x <= 59; x++) {
    const k = x - 38
    const top = Math.max(1, 11 - Math.round(k * 0.7)) - (k > 12 ? Math.round((k - 12) * 0.5) : 0)
    for (let y = Math.max(0, top); y <= 9; y++) g.set(x, y, y < 4 ? 'P' : 'p')
    for (let y = 14; y <= Math.min(23, 23 - top + 1); y++) g.set(x, y, y > 19 ? 'q' : 'p')
  }
  for (const x of [44, 49, 54, 58]) { g.set(x, 10, 't'); g.set(x, 13, 't') }
  g.outline('k')
  return g.done(FLOWER)
}

/** 펀치 상자(24×24, 오른쪽으로 친다): 나무 상자, 앞면 둥근 구멍 속 빨간 주먹 */
function boxer(): Px {
  const g = new Grid(24, 24)
  g.rect(0, 1, 21, 22, 'u'); g.rect(0, 1, 21, 2, 'w'); g.rect(0, 21, 21, 22, 'U')
  g.line(2, 4, 19, 19, 'n'); g.line(2, 19, 19, 4, 'n')
  g.rect(20, 3, 23, 20, 'm'); g.rect(20, 3, 23, 3, 'h')
  for (let y = 6; y <= 17; y++) for (let x = 18; x <= 23; x++) if (dist(x, y, 21.5, 11.5) <= 5) g.set(x, y, dist(x, y, 21.5, 11.5) <= 3.5 ? 'r' : 'K')
  g.set(20, 9, 'R')
  g.outline('k')
  return g.done({ ...WOOD, ...IRON, ...RED, K: '#2a1d16' })
}

/** 튀어나온 주먹(52×24): 용수철 2칸 + 장갑 */
function punch(): Px {
  const g = new Grid(52, 24)
  for (let x = 0; x < 38; x++) { const y = 11 + ((x >> 2) % 2 === 0 ? -((x % 4)) + 2 : (x % 4) - 2); g.set(x, y, 'l'); g.set(x, y + 1, 'd') }
  for (let y = 2; y <= 21; y++) for (let x = 36; x <= 51; x++) {
    const r = dist(x, y, 44, 11.5)
    if (r <= 8.5) g.set(x, y, y < 8 ? 'R' : r > 7 ? 'q' : 'r')
  }
  g.rect(38, 15, 42, 16, 'q'); g.set(46, 6, 'w'); g.set(47, 6, 'w')
  g.outline('k')
  return g.done({ ...IRON, ...RED, w: '#ffffff' })
}

/** 벌집(24×24): 꿀색 둥근 집, 줄무늬와 구멍 */
function hive(): Px {
  const g = new Grid(24, 24)
  g.rect(10, 0, 13, 2, 'n')
  for (let y = 2; y <= 23; y++) for (let x = 0; x < 24; x++) {
    const r = dist(x, y * 1.1, 11.5, 13 * 1.1)
    if (r <= 11) {
      const band = Math.floor((y - 2) / 4) % 2
      g.set(x, y, band === 0 ? (x < 9 ? 'O' : 'o') : x > 15 ? 'q' : 'o')
    }
  }
  for (let y = 15; y <= 19; y++) for (let x = 9; x <= 14; x++) if (dist(x, y, 11.5, 17) <= 2.6) g.set(x, y, 'K')
  g.outline('k')
  return g.done({ ...HONEY, n: WOOD.n, K: '#2a1d16' })
}

/** 벌(8×7) */
function bee(f: number): Px {
  const g = new Grid(8, 7)
  g.rect(1, 3, 6, 5, 'y'); g.rect(3, 3, 3, 5, 'k'); g.rect(5, 3, 5, 5, 'k'); g.set(7, 4, 'k')
  if (f === 0) { g.rect(2, 0, 3, 2, 'w'); g.rect(4, 1, 5, 2, 'W') } else { g.rect(1, 1, 3, 2, 'w'); g.rect(4, 2, 6, 2, 'W') }
  g.outline('k')
  return g.done(BEE)
}

/** 물 펌프(24×24, 오른쪽으로 뿜는다): 쇠 통, 손잡이 바퀴, 앞 주둥이 */
function pump(): Px {
  const g = new Grid(24, 24)
  g.rect(1, 6, 15, 21, 'm'); g.rect(1, 6, 15, 7, 'h'); g.rect(1, 20, 15, 21, 'd')
  g.rect(3, 10, 13, 17, 'b'); g.rect(3, 10, 13, 10, 'c')
  g.rect(15, 9, 21, 14, 'l'); g.rect(15, 9, 21, 9, 'h'); g.rect(21, 8, 23, 15, 'm')
  for (let y = 0; y <= 6; y++) for (let x = 4; x <= 12; x++) { const r = dist(x, y, 8, 3); if (r <= 3.6 && r >= 2.2) g.set(x, y, 'r') }
  g.rect(8, 3, 8, 6, 'd')
  g.outline('k')
  return g.done({ ...IRON, b: WATER.b, c: WATER.c, ...RED })
}

/** 구름 발판(48×24): 위는 몽실몽실, 밑은 평평 */
function cloud(): Px {
  const g = new Grid(48, 24)
  for (let y = 0; y < 24; y++) for (let x = 0; x < 48; x++) {
    const blob = dist(x, y, 12, 13) <= 9 || dist(x, y, 24, 10) <= 10 || dist(x, y, 36, 13) <= 9 || (y >= 12 && y <= 20 && x >= 3 && x <= 44)
    if (blob) g.set(x, y, y > 17 ? 'd' : y > 14 ? 's' : 'w')
  }
  g.outline('k')
  return g.done(CLOUD)
}

/** 나무통(24×48, 세로) */
function barrel(): Px {
  const g = new Grid(24, 48)
  for (let y = 0; y < 48; y++) {
    const bulge = Math.round(2 * Math.sin((y / 47) * Math.PI))
    for (let x = 2 - bulge; x <= 21 + bulge; x++) g.set(x, y, x < 7 ? 'w' : x > 17 ? 'U' : 'u')
  }
  for (const y of [3, 4, 21, 22, 25, 26, 43, 44]) for (let x = 0; x < 24; x++) if (g.get(x, y) !== '.') g.set(x, y, y % 2 === 1 ? 'h' : 'm')
  for (let x = 8; x <= 16; x += 4) for (let y = 6; y < 42; y++) if (y < 21 || y > 26) g.set(x, y, 'n')
  g.outline('k')
  return g.done({ ...WOOD, ...IRON })
}

/** 금화(24×24): 돌아가는 모습 f(0~3) */
function coin(f: number): Px {
  const g = new Grid(24, 24)
  const rx = [8, 6, 2, 6][f]
  for (let y = 3; y <= 20; y++) for (let x = 0; x < 24; x++) {
    const dx = (x - 11.5) / Math.max(1, rx)
    const dy = (y - 11.5) / 8.5
    const r = dx * dx + dy * dy
    if (r <= 1) g.set(x, y, r > 0.62 ? (x < 11.5 ? 'l' : 'd') : 'g')
  }
  if (f === 0) { g.rect(10, 7, 13, 16, 'l'); g.rect(8, 9, 15, 10, 'l'); g.rect(11, 8, 12, 15, 'w') }
  if (f !== 2) { g.set(9, 6, 'w'); g.set(8, 7, 'w') }
  g.outline('k')
  return g.done(GOLD)
}

/** 로켓 배낭(24×24): 빨간 통 둘, 끈, 밑 주둥이 */
function jetpack(): Px {
  const g = new Grid(24, 24)
  for (const x0 of [4, 13]) {
    g.rect(x0, 4, x0 + 6, 17, 'r'); g.rect(x0, 4, x0 + 1, 17, 'R'); g.rect(x0 + 5, 4, x0 + 6, 17, 'q')
    g.rect(x0 + 1, 2, x0 + 5, 3, 'R')
    g.rect(x0 + 1, 18, x0 + 5, 20, 'm'); g.rect(x0 + 2, 21, x0 + 4, 21, 'd')
  }
  g.rect(10, 7, 13, 9, 'n'); g.rect(10, 12, 13, 14, 'n')
  g.outline('k')
  return g.done({ ...RED, ...IRON, n: WOOD.n })
}

/** 모래시계(24×24) */
function watch(): Px {
  const g = new Grid(24, 24)
  g.rect(4, 1, 19, 3, 'u'); g.rect(4, 1, 19, 1, 'w'); g.rect(4, 20, 19, 22, 'u'); g.rect(4, 22, 19, 22, 'U')
  for (let y = 4; y <= 19; y++) {
    const half = Math.max(1, Math.round(Math.abs(y - 11.5) * 0.85))
    for (let x = 12 - half; x <= 11 + half; x++) g.set(x, y, 'a')
    g.set(12 - half, y, 'b'); g.set(11 + half, y, 'b')
  }
  for (let y = 15; y <= 19; y++) { const half = Math.max(1, Math.round((y - 11.5) * 0.85)) - 1; for (let x = 12 - half; x <= 11 + half; x++) g.set(x, y, 's') }
  for (let y = 5; y <= 8; y++) { const half = Math.max(0, Math.round((11.5 - y) * 0.85) - 1); for (let x = 12 - half; x <= 11 + half; x++) g.set(x, y, 's') }
  g.rect(11, 9, 12, 14, 's')
  g.rect(5, 4, 5, 19, 'n'); g.rect(18, 4, 18, 19, 'n')
  g.outline('k')
  return g.done({ ...WOOD, a: ICE.a, b: ICE.l, s: GOLD.l })
}

/** 고드름(12×22): 위가 넓고 끝이 뾰족 */
function icicle(): Px {
  const g = new Grid(12, 22)
  for (let y = 0; y < 22; y++) {
    const half = Math.max(0, Math.round(5.5 * (1 - y / 21)))
    for (let x = 6 - half; x <= 5 + half; x++) g.set(x, y, x < 5 ? 'w' : x > 7 ? 'l' : 'a')
  }
  g.outline('k')
  return g.done(ICE)
}

/** 광차(72×48, 3×2칸): 쇠 수레, 광석 더미, 바퀴 넷 */
function cart(f: number): Px {
  const g = new Grid(72, 48)
  // 광석
  for (let y = 4; y < 16; y++) for (let x = 8; x < 64; x++) {
    const top = 15 - Math.round(9 * Math.sin(((x - 8) / 56) * Math.PI))
    if (y >= top) g.set(x, y, hash(x >> 2, y >> 2, 5) % 5 === 0 ? 'o' : hash(x >> 1, y >> 1, 3) % 3 === 0 ? 'S' : 's')
  }
  // 수레 몸통(아래로 좁아진다)
  for (let y = 14; y <= 37; y++) {
    const ins = Math.round((y - 14) / 5)
    for (let x = 2 + ins; x <= 69 - ins; x++) g.set(x, y, y <= 16 ? 'h' : y >= 35 ? 'd' : 'm')
  }
  for (const x of [14, 35, 56]) for (let y = 17; y <= 34; y++) g.set(x, y, 'd')
  for (const x of [4, 67]) for (let y = 18; y <= 33; y += 5) g.set(x, y, 'h')
  // 바퀴
  for (const cx of [14, 26, 46, 58]) {
    for (let y = 36; y < 48; y++) for (let x = cx - 6; x <= cx + 6; x++) {
      const r = dist(x, y, cx, 41.5)
      if (r <= 5.8) g.set(x, y, r <= 1.6 ? 'h' : r > 4.4 ? 'K' : 'd')
    }
    const a = f * Math.PI / 4
    g.set(cx + Math.round(Math.cos(a) * 3), 41 + Math.round(Math.sin(a) * 3), 'h')
  }
  g.outline('k')
  return g.done({ ...IRON, ...ROCK, o: GOLD.g, K: '#24252e' })
}

/** 꿀(v15, 24×24): 벌집 무늬가 비치는 꿀 덩어리, 아래로 흘러내림. 끈끈이(2칸 물결)와 구별되게 육각 칸을 넣었다 */
/** 꿀(v15): 블록 위에 덧칠하는 접착제. 가운데 덩어리에서 네 변 가운데로 꿀이 뻗어 이웃 칸과 붙는다(블록이 비쳐 보이게 나머지는 빈칸) */
function honey(): Px {
  const g = new Grid(24, 24)
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const dx = x - 11.5
      const dy = y - 11
      if (dx * dx + dy * dy <= 30) g.set(x, y, 'o')
    }
  }
  // 네 변으로 뻗는 꿀(이웃과 붙는 자리)
  g.rect(10, 0, 13, 23, 'o')
  g.rect(0, 10, 23, 12, 'o')
  // 흘러내림
  g.rect(7, 13, 8, 17, 'o'); g.set(7, 18, 'o')
  g.rect(15, 13, 16, 15, 'o')
  g.outline('k')
  // 빛
  for (const [x, y] of [[9, 7], [10, 7], [8, 8], [11, 2], [2, 10], [20, 10], [10, 6]] as const) if (g.get(x, y) === 'o') g.set(x, y, 'O')
  g.set(9, 8, 'w'); g.set(10, 8, 'w')
  for (const [x, y] of [[13, 14], [14, 13], [12, 20], [21, 12]] as const) if (g.get(x, y) === 'o') g.set(x, y, 'q')
  return g.done(HONEY)
}

/** 꿀 테두리(v15): 칸 사이 테두리를 따라 칠한 꿀 띠. vertical: 세로 테두리(10×26), 아니면 가로 테두리(26×10, 아래로 흘러내림) */
function honeyEdge(vertical: boolean): Px {
  const W = vertical ? 10 : 26
  const Hh = vertical ? 26 : 10
  const g = new Grid(W, Hh)
  // 띠(끝은 둥글게), 군데군데 부푼 덩어리
  for (let i = 1; i < 25; i++) {
    const bulge = i % 8 === 4 ? 1 : 0
    for (let j = 3 - bulge; j <= 6 + bulge; j++) vertical ? g.set(j, i, 'o') : g.set(i, j - 1, 'o')
  }
  // 흘러내림(가로 테두리는 아래로, 세로 테두리는 띠 아래 끝으로)
  if (vertical) { g.rect(4, 25, 5, 25, 'o') } else { g.rect(7, 6, 8, 8, 'o'); g.rect(18, 6, 18, 7, 'o') }
  g.outline('k')
  for (let i = 3; i < 23; i += 5) vertical ? (g.get(4, i) === 'o' && g.set(4, i, 'O')) : (g.get(i, 2) === 'o' && g.set(i, 2, 'O'))
  vertical ? g.set(4, 6, 'w') : g.set(5, 2, 'w')
  return g.done(HONEY)
}

export const ART13 = {
  crossbow: crossbow(),
  arrow: arrowShot(),
  sling: sling(false),
  slingPull: sling(true),
  stone: stoneShot(),
  gliderTube: gliderTube(),
  leaf: [0, 1].map(leaf),
  prop: [0, 1].map(prop),
  tireHub: tireHub(),
  tireArm: tireArm(),
  gear: [0, 1, 2, 3, 4, 5, 6, 7].map(gear),
  plant: plant(false),
  plantOpen: plant(true),
  plantBite: plantBite(),
  boxer: boxer(),
  punch: punch(),
  hive: hive(),
  bee: [0, 1].map(bee),
  pump: pump(),
  cloud: cloud(),
  barrel: barrel(),
  coin: [0, 1, 2, 3].map(coin),
  jetpack: jetpack(),
  watch: watch(),
  icicle: icicle(),
  cart: [0, 1, 2, 3].map(cart),
  honey: honey(),
  honeyV: honeyEdge(true),
  honeyH: honeyEdge(false),
}

/** 물줄기 색(반투명은 그릴 때) */
export const STREAM = { a: 'rgba(76,157,209,0.55)', b: 'rgba(166,220,242,0.8)', w: '#ffffff' }
/** 철길 색 */
export const RAIL = { tie: '#6b4a2e', tieL: '#8e6440', rail: '#8d91a3', railL: '#c3c7d3', railK: '#1e1f28' }
