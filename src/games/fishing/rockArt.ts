// 바위 벽 그림(절벽·동굴 벽·폐광 벽, 2026-12-08 그래픽 점검). 순수 모듈, 화면 전용(걷기·판정과 무관).
// 입체 3/4 시점: 벽 앞면은 위가 밝고 아래가 어두운 바위 덩이 띠, 벽 덩이 윗면은 낮은 대비의 어두운 바위.
// 무늬는 128×32 한 장을 가로·세로로 이어지게 만들고 칸마다 (tx mod 8, ty mod 2) 조각을 쓴다(칸 경계에 이음매가 없다).
// 윗턱·밑동 그늘·바닥 그림자는 반투명 덧그림이라 바탕 무늬와 따로 겹친다(scene.ts drawRockWall).

type Sprite = { w: number; h: number; rows: string[]; palette: Record<string, string> }

export type RockTheme = 'cliff' | 'snow' | 'cave' | 'mine'

/** 앞면 k 틈·d 아래 어둠·m 그늘·r 바위·h 윗면·H 빛, 윗면 u 어둠·t 바탕·T 밝은 돌 */
const PALETTES: Readonly<Record<RockTheme, Record<string, string>>> = {
  cliff: { k: '#5e5764', d: '#6a6370', m: '#7c7481', r: '#8e8693', h: '#9f97a4', H: '#aca4b0', u: '#5a535f', t: '#6c6571', T: '#827a87' },
  // 눈 덮인 산(summit): 바위 덩이 윗면에 눈이 얹힌다(빛 두 색을 눈으로)
  snow: { k: '#5e5764', d: '#6a6370', m: '#7c7481', r: '#8e8693', h: '#c3cbd3', H: '#dfe6ec', u: '#5a535f', t: '#6c6571', T: '#827a87' },
  cave: { k: '#2a2532', d: '#332d3c', m: '#433c4e', r: '#51495d', h: '#5d556a', H: '#686076', u: '#17141d', t: '#221e29', T: '#2f2a37' },
  mine: { k: '#2c2219', d: '#392c21', m: '#4b3b2e', r: '#5c4a3b', h: '#6a5646', H: '#766150', u: '#18120d', t: '#241b14', T: '#33271d' },
}

const TW = 128
const TH = 32

/** 시드 고정 난수(mulberry32): 그림이 빌드마다 같다 */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const grid = (w: number, h: number, c: string): string[][] => Array.from({ length: h }, () => Array<string>(w).fill(c))
const wrap = (v: number, n: number) => ((v % n) + n) % n

/**
 * 앞면 무늬: 이어지는 판(128×32) 위에 씨앗 점을 뿌려 가장 가까운 점끼리 묶은 작은 바위 덩이(폭 8~10px, 높이 8px 안팎).
 * 덩이 경계는 틈(k), 덩이마다 위 1px 빛(H·h), 아래 1px 그늘(m), 왼쪽 1px 빛. 몇 덩이는 바탕이 어둡다.
 */
function faceTexture(seed: number, cols: number, rowsN: number, stretch: number): string[][] {
  const r = rng(seed)
  // 씨앗은 흔든 격자(줄마다 반 칸 어긋남): 덩이 크기가 고르게 작다
  const pts: { x: number; y: number; dark: boolean }[] = []
  const cw = TW / cols
  const rh = TH / rowsN
  for (let j = 0; j < rowsN; j++) {
    for (let i = 0; i < cols; i++) {
      pts.push({ x: (i + (j % 2) * 0.5 + 0.2 + r() * 0.6) * cw, y: (j + 0.25 + r() * 0.5) * rh, dark: r() < 0.25 })
    }
  }
  const owner: number[][] = grid(TW, TH, '').map((row, y) => row.map((_, x) => {
    let best = 0
    let bd = Infinity
    pts.forEach((p, i) => {
      let dx = Math.abs(x - p.x)
      let dy = Math.abs(y - p.y)
      dx = Math.min(dx, TW - dx) * stretch
      dy = Math.min(dy, TH - dy)
      const d = dx * dx + dy * dy
      if (d < bd) { bd = d; best = i }
    })
    return best
  }))
  const at = (x: number, y: number) => owner[wrap(y, TH)][wrap(x, TW)]
  const g = grid(TW, TH, 'r')
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const c = at(x, y)
      const same = (dx: number, dy: number) => at(x + dx, y + dy) === c
      let ch = pts[c].dark ? 'm' : 'r'
      if (!same(1, 0) || !same(0, 1)) ch = 'k'
      else if (!same(0, -1)) ch = same(-2, 0) && !pts[c].dark ? 'H' : 'h'
      else if (!same(0, 2)) ch = 'm'
      else if (!same(-1, 0)) ch = 'h'
      g[y][x] = ch
    }
  }
  // 잔 무늬: 바위 속 점과 짧은 금
  for (let n = 0; n < 60; n++) {
    const x = Math.floor(r() * TW)
    const y = Math.floor(r() * TH)
    if (g[y][x] === 'r' || g[y][x] === 'm') g[y][x] = r() < 0.6 ? 'm' : 'h'
  }
  for (let n = 0; n < 4; n++) {
    const x = Math.floor(r() * TW)
    const y = Math.floor(r() * TH)
    for (let j = 0; j < 3; j++) if (g[wrap(y + j, TH)][wrap(x + (j >> 1), TW)] !== 'k') g[wrap(y + j, TH)][wrap(x + (j >> 1), TW)] = j === 2 ? 'd' : 'k'
  }
  return g
}

/** 벽 덩이 윗면 무늬: 어두운 바탕에 둥근 돌 무리(위 빛·아래 어둠)와 잔금. 이어진다 */
function topTexture(seed: number): string[][] {
  const r = rng(seed)
  const g = grid(TW, TH, 't')
  for (let n = 0; n < 68; n++) {
    const cx = Math.floor(r() * TW)
    const cy = Math.floor(r() * TH)
    const rad = 1.5 + r() * 2.2
    for (let j = -4; j <= 4; j++) {
      for (let i = -5; i <= 5; i++) {
        const d = (i * i) / (rad * rad * 1.3) + (j * j) / (rad * rad)
        if (d > 1) continue
        const c = j < -rad * 0.3 ? 'T' : j > rad * 0.45 ? 'u' : 't'
        g[wrap(cy + j, TH)][wrap(cx + i, TW)] = c
      }
    }
  }
  for (let n = 0; n < 80; n++) g[Math.floor(r() * TH)][Math.floor(r() * TW)] = r() < 0.5 ? 'u' : 'T'
  return g
}

function slices(prefix: string, tex: string[][], palette: Record<string, string>): Record<string, Sprite> {
  const out: Record<string, Sprite> = {}
  for (let sy = 0; sy < TH / 16; sy++) {
    for (let sx = 0; sx < TW / 16; sx++) {
      const rows = tex.slice(sy * 16, sy * 16 + 16).map((row) => row.slice(sx * 16, sx * 16 + 16).join(''))
      out[`${prefix}-${sx}-${sy}`] = { w: 16, h: 16, rows, palette }
    }
  }
  return out
}

/** 앞면 윗턱(벽 맨 위 줄): 밝은 턱 두 줄과 턱 밑 들쭉날쭉한 그늘 */
function capSprite(palette: Record<string, string>): Sprite {
  const rows = [
    'HHhHHHHhHHHHHhHH',
    'hhhhhhhhhhhhhhhh',
    'mdmmdmmmmdmmdmmd',
    'd.dd.d.dd..d.d.d',
    '................',
  ]
  while (rows.length < 16) rows.push('................')
  return { w: 16, h: 16, rows, palette }
}

/** 절벽 위가 풀밭일 때: 풀이 턱 너머로 늘어진 가장자리와 그 밑 그늘 */
const GRASS_LIP: Sprite = {
  w: 16,
  h: 16,
  palette: { g: '#78b85c', l: '#9ad172', d: '#5f9e4a', o: '#3f6e34', s: '#00000055' },
  rows: [
    'gglggggglggggglg',
    'gggggdggggggdggg',
    'dgdggddgdgggddgd',
    'ododdoododdooddo',
    'o.oo.o.oo..o.o.o',
    's.ss.s..s.ss.s.s',
    ...Array.from({ length: 10 }, () => '................'),
  ],
}

/** 앞면 밑동: 아래 다섯 줄을 점점 어둡게(반투명) */
const BASE: Sprite = {
  w: 16,
  h: 16,
  palette: { a: '#0000001a', b: '#0000002e', c: '#00000044', e: '#0000005c' },
  rows: [
    ...Array.from({ length: 11 }, () => '................'),
    'aaaaaaaaaaaaaaaa',
    'bbbbbbbbbbbbbbbb',
    'bbbbbbbbbbbbbbbb',
    'cccccccccccccccc',
    'eeeeeeeeeeeeeeee',
  ],
}

/** 벽 바로 아래 바닥 칸 위쪽에 드리운 그림자(반투명, 아래 끝은 들쭉날쭉) */
const SHADOW: Sprite = {
  w: 16,
  h: 16,
  palette: { a: '#00000050', b: '#00000036', c: '#0000001e' },
  rows: [
    'aaaaaaaaaaaaaaaa',
    'aaaaaaaaaaaaaaaa',
    'bbbbbbbbbbbbbbbb',
    'cbcbcccbccbcccbc',
    'c.c..c..c.c..c..',
    ...Array.from({ length: 11 }, () => '................'),
  ],
}

function build(): Record<string, Sprite> {
  const out: Record<string, Sprite> = {}
  const seeds: Record<RockTheme, number> = { cliff: 7, snow: 7, cave: 19, mine: 31 }
  for (const theme of Object.keys(PALETTES) as RockTheme[]) {
    const p = PALETTES[theme]
    Object.assign(out, slices(`rock-${theme}`, faceTexture(seeds[theme], theme === 'cliff' || theme === 'snow' ? 13 : 16, 4, theme === 'cliff' || theme === 'snow' ? 0.6 : 0.75), p))
    Object.assign(out, slices(`rocktop-${theme}`, topTexture(seeds[theme] + 100), p))
    out[`rock-${theme}-cap`] = capSprite(p)
  }
  out['rock-grass-lip'] = GRASS_LIP
  out['rock-base'] = BASE
  out['rock-shadow'] = SHADOW
  return out
}

/** 앞면 조각 rock-<테마>-<0..7>-<0..1>, 윗면 rocktop-…, 윗턱 rock-<테마>-cap, rock-grass-lip·rock-base·rock-shadow */
export const ROCK_ART: Readonly<Record<string, Sprite>> = build()

/** 테마별 벽 가장자리 선 색(옆이 트인 앞면·윗면 테두리): 바깥 틈, 안쪽 빛 */
export const ROCK_EDGE: Readonly<Record<RockTheme, { dark: string; light: string; top: string }>> = {
  // 바깥 선은 덩이 틈보다 짙게: 벽 윤곽이 바닥과 갈린다
  cliff: { dark: '#46404e', light: PALETTES.cliff.h, top: PALETTES.cliff.T },
  snow: { dark: '#46404e', light: PALETTES.snow.h, top: PALETTES.snow.T },
  cave: { dark: '#1c1823', light: PALETTES.cave.h, top: PALETTES.cave.h },
  mine: { dark: '#1e1711', light: PALETTES.mine.h, top: PALETTES.mine.h },
}
