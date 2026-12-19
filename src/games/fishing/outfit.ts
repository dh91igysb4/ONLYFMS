// 캐릭터 옷 합성(설계 2026-11-24-fishing-wardrobe §4). 순수 모듈: DOM·Date.now·Math.random 없음.
// 지금 sprites.ts의 캐릭터 25장(대각 10장 포함) 위에 옷차림을 입혀 같은 Sprite 형식으로 돌려준다. 기본 옷차림은 원래 그림과 픽셀이 같다.
// 순서: 색 바꾸기 → 상의·하의 무늬 → (비니가 아니면) 비니 벗기기 → 머리 모양 덧그림 → 모자 덧그림 → 낚싯대 다시 칠하기(또는 든 도구 칠하기).
// 화면은 playerSprites(옷차림, 든 도구)로 25장을 한 번에 받아 캐시한다(옷차림·도구가 바뀔 때만 다시 합성).
// 도구를 들면 낚싯대 칸을 먼저 몸 그림으로 메운 뒤(rodless) 같은 순서로 입히고, 마지막에 toolArt.ts 덧그림을 칠한다.
// 낚싯대도 서기·걷기 그림에서는 같은 길로 원래 대를 지우고 손에 쥔 덧그림(ROD_HOLD)을 칠한다. 던지기·감기는 원래 그림 그대로(줄 끝 ROD_TIP).
import { SPRITES, type Sprite } from './sprites.ts'
import { isFaceCode } from './portrait.ts'
import { BOTTOM_ART, HAIR_ART, HAIR_COLORS, HAT_ART, ROD_ART, TOP_ART, type Dir, type DirLayers, type Layer, type Pattern } from './wearArt.ts'
import { DEFAULT_OUTFIT, WEAR_SLOTS, wearItem, type Outfit } from './wardrobe.ts'
import { ROD_HOLD, TOOL_ART, TOOL_COLORS, type ToolPose } from './toolArt.ts'
import type { HeldTool } from './tools.ts'

/** 자세별 방향과 대기 그림 대비 머리 이동(px). 옆 걷기 0·위 던지기는 몸이 1px 내려가고, 옆 던지기는 머리를 젖혀 1px 앞이다 */
export const POSE_FRAMES: Readonly<Record<string, { dir: Dir; dx: number; dy: number }>> = {
  'player-idle': { dir: 'down', dx: 0, dy: 0 },
  'player-idle-down': { dir: 'down', dx: 0, dy: 0 },
  'player-walk-down-0': { dir: 'down', dx: 0, dy: 0 },
  'player-walk-down-1': { dir: 'down', dx: 0, dy: 0 },
  'player-cast': { dir: 'down', dx: 0, dy: 0 },
  'player-reel': { dir: 'down', dx: 0, dy: 0 },
  'player-idle-up': { dir: 'up', dx: 0, dy: 0 },
  'player-walk-up-0': { dir: 'up', dx: 0, dy: 0 },
  'player-walk-up-1': { dir: 'up', dx: 0, dy: 0 },
  'player-cast-up': { dir: 'up', dx: 0, dy: 1 },
  'player-reel-up': { dir: 'up', dx: 0, dy: 0 },
  'player-idle-side': { dir: 'side', dx: 0, dy: 0 },
  'player-walk-side-0': { dir: 'side', dx: 0, dy: 1 },
  'player-walk-side-1': { dir: 'side', dx: 0, dy: 0 },
  'player-cast-side': { dir: 'side', dx: 1, dy: 0 },
  'player-reel-side': { dir: 'side', dx: 0, dy: 0 },
  'player-idle-dr': { dir: 'dr', dx: 0, dy: 0 },
  'player-walk-dr-0': { dir: 'dr', dx: 0, dy: 0 },
  'player-walk-dr-1': { dir: 'dr', dx: 0, dy: 0 },
  'player-cast-dr': { dir: 'dr', dx: 0, dy: 0 },
  'player-reel-dr': { dir: 'dr', dx: 0, dy: 0 },
  'player-idle-ur': { dir: 'ur', dx: 0, dy: 0 },
  'player-walk-ur-0': { dir: 'ur', dx: 0, dy: 0 },
  'player-walk-ur-1': { dir: 'ur', dx: 0, dy: 0 },
  'player-cast-ur': { dir: 'ur', dx: 0, dy: 1 },
  'player-reel-ur': { dir: 'ur', dx: 0, dy: 0 },
}
export const POSES: readonly string[] = Object.keys(POSE_FRAMES)

/** 머리(비니) 맨 윗줄. 이 줄보다 위의 비니 외곽선·방울은 벗길 때 지운다 */
const HEAD_TOP = 3
/** 머리 모양 덧그림에서 이 줄 위쪽은 모자에 가려진다 */
const HAT_LINE = 7
const TOP_LETTERS = new Set(['j', 'J', 'z'])
const ROD_LETTERS = new Set(['r', 'R', 'g'])

function patternOn(p: Pattern, x: number, y: number): boolean {
  if (p === 'stripeH') return y % 2 === 0
  if (p === 'stripeV') return x % 2 === 0
  return (((x >> 1) + (y >> 1)) & 1) === 1
}

/** 잘못된 값은 부위마다 기본값. 품목 목록과 그림 자료가 둘 다 있는 id만 남긴다(소유는 보지 않는다 — 서버가 지킨다) */
export function normalizeOutfit(raw: unknown): Outfit {
  const o: Outfit = { ...DEFAULT_OUTFIT }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return o
  const r = raw as Record<string, unknown>
  const art: Record<keyof Outfit, Readonly<Record<string, unknown>>> = {
    hat: HAT_ART, top: TOP_ART, bottom: BOTTOM_ART, hair: HAIR_ART, hairColor: HAIR_COLORS, rodSkin: ROD_ART,
  }
  for (const slot of WEAR_SLOTS) {
    const id = Object.prototype.hasOwnProperty.call(r, slot) ? r[slot] : undefined
    if (typeof id === 'string' && wearItem(slot, id) && Object.prototype.hasOwnProperty.call(art[slot], id)) o[slot] = id
  }
  return o
}

/** 프로필, 순위표와 동상 모두 같은 공개 기록을 읽는다. 옛 기록은 얼굴 코드가 없다. */
export function decodeAvatar(data: string) {
  let raw: Record<string, unknown> = {}
  try {
    const value = JSON.parse(data)
    if (value && typeof value === 'object' && !Array.isArray(value)) raw = value
  } catch { /* 기본 외형 */ }
  return {
    outfit: normalizeOutfit(raw),
    faceCode: isFaceCode(raw.faceCode) ? raw.faceCode : undefined,
    title: typeof raw.title === 'string' && raw.title.length > 0 && raw.title.length <= 24 ? raw.title : null,
  }
}

export function decodeOutfit(data: string): Outfit {
  return decodeAvatar(data).outfit
}

export const outfitKey = (o: Outfit): string => WEAR_SLOTS.map((s) => o[s]).join('|')

/** 칸 값: '.' 투명, 글자(원래 팔레트 글자, 옷 색으로 풀린다), '#rrggbb' 정한 색 */
type Grid = string[][]

function stamp(g: Grid, layer: Layer, dx: number, dy: number, token: (ch: string, y: number) => string, skipAbove = -1, keep: ((x: number, y: number) => boolean) | null = null): void {
  layer.rows.forEach((row, i) => {
    const y0 = layer.y + i
    if (y0 < skipAbove) return
    const y = y0 + dy
    if (y < 0 || y >= g.length) return
    for (let col = 0; col < row.length; col++) {
      const ch = row[col]
      const x = col + dx
      if (ch === '.' || x < 0 || x >= g[y].length || keep?.(x, y)) continue
      g[y][x] = token(ch, y)
    }
  })
}

const IDLE_OF: Readonly<Record<Dir, string>> = { down: 'player-idle-down', up: 'player-idle-up', side: 'player-idle-side', dr: 'player-idle-dr', ur: 'player-idle-ur' }

/** 대각 덧그림이 없을 때 빌려 쓰는 방향: 앞대각은 앞, 뒤대각은 뒤 */
const FALLBACK: Readonly<Partial<Record<Dir, Dir>>> = { dr: 'down', ur: 'up' }
const SKIN = new Set(['s', 'S', 'e', 'o', 'm'])

/** 그 방향 덧그림과 빌려 온 방향(직접 그린 덧그림이면 null). 빌려 온 방향 덧그림도 없으면 down */
function layerOf(ls: DirLayers, dir: Dir): [Layer, Dir | null] {
  const own = ls[dir]
  if (own) return [own, null]
  const fb = FALLBACK[dir]
  return fb ? [ls[fb] ?? ls.down, fb] : [ls.down, null]
}

/**
 * 빌려 온 덧그림이 대각 얼굴을 덮지 않게: 대각 그림에서 피부인데 빌려 온 방향 대기 그림 같은 자리는 피부가 아니던 칸(뒤대각의 뺨 등)은 그대로 둔다.
 * 빌려 오지 않았으면 null(모두 칠한다)
 */
function keepFace(orig: readonly string[], from: Dir | null, dx: number, dy: number): ((x: number, y: number) => boolean) | null {
  if (!from) return null
  const ref = SPRITES[IDLE_OF[from]].rows
  return (x, y) => SKIN.has(orig[y]?.[x] ?? '.') && !SKIN.has(ref[y - dy]?.[x - dx] ?? '.')
}

/** 자세 이름 → 도구 자세. 던지기 그림은 들어 올리기, 감기 그림은 내려치기, 나머지(서기·걷기)는 들기 */
const toolPoseOf = (name: string): ToolPose => (name.startsWith('player-cast') ? 'raise' : name.startsWith('player-reel') ? 'strike' : 'hold')

/**
 * 낚싯대를 뺀 기본 그림. 낚싯대 칸은 그 방향 대기 그림(머리 이동만큼 옮긴 자리)의 글자로 메운다 — 낚싯대가 머리·다리를 가로지르던 자리에 구멍이 나지 않게.
 * 대기 그림에서도 그 칸(옮긴 자리 또는 같은 자리)이 낚싯대면 몸 밖이라 비운다.
 */
function rodless(name: string, dir: Dir, dx: number, dy: number): string[] {
  const ref = SPRITES[IDLE_OF[dir]].rows
  const at = (x: number, y: number): string => ref[y]?.[x] ?? '.'
  return SPRITES[name].rows.map((row, y) =>
    [...row].map((ch, x) => {
      if (!ROD_LETTERS.has(ch)) return ch
      const under = at(x - dx, y - dy)
      return ROD_LETTERS.has(under) || ROD_LETTERS.has(at(x, y)) ? '.' : under
    }).join(''),
  )
}

/**
 * 낚싯대를 쥔 옆 그림(서기·걷기 1)은 걷기 0처럼 팔을 앞으로 뻗어 몸 앞에서 대를 든다(손 x10, 17·18행).
 * 몸통 13~18행을 걷기 0의 줄로 바꾸고 다리는 그대로 둔다 — 걸어도 쥔 팔은 흔들지 않는다.
 */
const ARM_FORWARD_POSES = new Set(['player-idle-side', 'player-walk-side-1'])
/** 이 자세의 줄 → 걷기 0의 줄. 걷기 0은 몸이 1px 내려가 있어 13행(옷깃 아래 첫 줄)은 걷기 0의 14행을 한 번 더 쓴다 */
const ARM_FORWARD_ROWS: Readonly<Record<number, number>> = { 13: 14, 14: 14, 15: 15, 16: 16, 17: 17, 18: 18 }

function armForward(name: string, rows: string[]): string[] {
  if (!ARM_FORWARD_POSES.has(name)) return rows
  const src = rodless('player-walk-side-0', 'side', POSE_FRAMES['player-walk-side-0'].dx, POSE_FRAMES['player-walk-side-0'].dy)
  return rows.map((row, y) => (ARM_FORWARD_ROWS[y] === undefined ? row : src[ARM_FORWARD_ROWS[y]]))
}

/** 한 자세에 옷을 입힌 그림. held가 낚싯대가 아니면 낚싯대 대신 그 도구를 든다(동상·프로필은 기본값 낚싯대). 'none'은 빈손(다른 게임이 캐릭터만 빌려 쓸 때) */
export function composePose(name: string, outfit: Outfit, held: HeldTool | 'none' = 'rod'): Sprite {
  const base = SPRITES[name]
  const frame = POSE_FRAMES[name]
  if (!base || !frame) throw new Error(`unknown pose: ${name}`)
  const { dir, dx, dy } = frame
  // 낚싯대 들기(서기·걷기)도 원래 대를 지우고(옆은 팔을 앞으로) 마지막에 손에 쥔 덧그림을 칠한다. 던지기·감기 낚싯대는 원래 그림 그대로
  const rodHold = held === 'rod' && toolPoseOf(name) === 'hold'
  const orig = held === 'rod' && !rodHold ? base.rows : rodHold ? armForward(name, rodless(name, dir, dx, dy)) : rodless(name, dir, dx, dy)
  const g: Grid = orig.map((r) => [...r])
  const P: Record<string, string> = { ...base.palette }

  // 1. 색 바꾸기
  const hc = HAIR_COLORS[outfit.hairColor]
  if (hc) [P.a, P.A] = hc
  const rod = ROD_ART[outfit.rodSkin] ?? null
  if (rod) Object.assign(P, { r: rod.r, R: rod.R, g: rod.g })
  const bottom = BOTTOM_ART[outfit.bottom] ?? null
  if (bottom) {
    P.l = bottom.main
    P.L = bottom.shade
    if (bottom.shoes) P.b = bottom.shoes
  }
  const top = TOP_ART[outfit.top] ?? null
  if (top) {
    P.j = top.body
    P.J = top.shade
    P.z = top.zip ?? top.body
  }

  // 2. 무늬
  if (top) {
    const rows: number[] = []
    for (let y = 0; y < orig.length; y++) {
      const xs = [...orig[y]].flatMap((ch, x) => (TOP_LETTERS.has(ch) ? [x] : []))
      if (xs.length === 0) continue
      rows.push(y)
      if (top.pattern && top.alt) {
        for (const x of xs) if (orig[y][x] !== 'z' && patternOn(top.pattern, x - dx, y - dy)) g[y][x] = orig[y][x] === 'J' ? top.alt[1] : top.alt[0]
      }
    }
    if (top.sleeve) {
      const sleeve = top.sleeve
      // 앞·뒤: 줄마다 맨 왼쪽·오른쪽(어깨·팔). 옆: 줄마다 첫 J~마지막 J(팔). 밑단 줄은 뺀다
      for (const y of rows.slice(0, -1)) {
        const xs = [...orig[y]].flatMap((ch, x) => (TOP_LETTERS.has(ch) ? [x] : []))
        let cells = [xs[0], xs[xs.length - 1]]
        if (dir === 'side') {
          const js = xs.filter((x) => orig[y][x] === 'J')
          cells = js.length === 0 ? [] : xs.filter((x) => x >= js[0] && x <= js[js.length - 1])
        }
        for (const x of cells) g[y][x] = orig[y][x] === 'J' ? sleeve[1] : sleeve[0]
      }
    }
    if (top.collar && rows.length > 0) {
      const y = rows[0]
      const xs = [...orig[y]].flatMap((ch, x) => (TOP_LETTERS.has(ch) ? [x] : []))
      const l = xs[0]
      const r = xs[xs.length - 1]
      for (const x of xs) if (top.collarFull || (x >= l + 2 && x <= r - 2)) g[y][x] = top.collar
    }
    if (top.hem && rows.length > 0) {
      const y = rows[rows.length - 1]
      for (let x = 0; x < orig[y].length; x++) if (TOP_LETTERS.has(orig[y][x])) g[y][x] = top.hem
    }
  }
  if (bottom) {
    if (bottom.pattern && bottom.alt) {
      for (let y = 0; y < orig.length; y++) {
        for (let x = 0; x < orig[y].length; x++) {
          const ch = orig[y][x]
          if ((ch === 'l' || ch === 'L') && patternOn(bottom.pattern, x - dx, y - dy)) g[y][x] = ch === 'L' ? bottom.alt[1] : bottom.alt[0]
        }
      }
    }
    if (bottom.shorts) {
      for (let x = 0; x < 16; x++) {
        for (let y = orig.length - 1; y >= 0; y--) {
          const ch = orig[y][x]
          if (ch === 'l' || ch === 'L') {
            g[y][x] = ch === 'L' ? 'S' : 's'
            break
          }
        }
      }
    }
  }

  // 3. 모자: 비니 계열은 원래 그림(색만), 아니면 벗긴다
  const hat = HAT_ART[outfit.hat] ?? HAT_ART[DEFAULT_OUTFIT.hat]
  if (hat.kind === 'beanie') {
    if (hat.palette) Object.assign(P, hat.palette)
  } else {
    const fresh: [number, number][] = []
    for (let y = 0; y < g.length; y++) {
      for (let x = 0; x < g[y].length; x++) {
        const ch = orig[y][x]
        if (ch === 'h' || ch === 'H' || ch === 'c') {
          g[y][x] = 'a'
          fresh.push([x, y])
        } else if (ch === 'p' || (ch === 'k' && y < HEAD_TOP + dy)) g[y][x] = '.'
      }
    }
    for (const [x, y] of fresh) if (y > 0 && g[y - 1][x] === '.') g[y - 1][x] = 'k'
  }

  // 4. 머리 모양
  const hair = HAIR_ART[outfit.hair] ?? null
  if (hair) {
    if (hat.kind !== 'none' && hair.hatted) {
      const [layer, from] = layerOf(hair.hatted, dir)
      stamp(g, layer, dx, dy, (ch) => ch, -1, keepFace(orig, from, dx, dy))
    } else {
      const [layer, from] = layerOf(hair, dir)
      stamp(g, layer, dx, dy, (ch) => ch, hat.kind === 'none' ? -1 : hair.under ?? HAT_LINE, keepFace(orig, from, dx, dy))
    }
  }
  // 비니는 머리 위에 다시 얹는다(비니 칸과 그 둘레 외곽선). 옆으로 부푸는 머리가 비니를 덮지 않게
  if (hat.kind === 'beanie' && hair) {
    const isBeanie = (x: number, y: number) => y >= 0 && y < orig.length && x >= 0 && x < 16 && 'hHpc'.includes(orig[y][x])
    for (let y = 0; y < HAT_LINE + dy; y++) {
      for (let x = 0; x < 16; x++) {
        const ch = orig[y][x]
        if ('hHpc'.includes(ch)) g[y][x] = ch
        else if (ch === 'k' && (isBeanie(x - 1, y) || isBeanie(x + 1, y) || isBeanie(x, y - 1) || isBeanie(x, y + 1))) g[y][x] = 'k'
      }
    }
  }

  // 5. 모자 덧그림
  if (hat.kind === 'overlay') {
    const [layer, from] = layerOf(hat.layers, dir)
    stamp(g, layer, dx, dy, (ch) => (ch === 'k' ? 'k' : hat.palette[ch] ?? 'k'), -1, keepFace(orig, from, dx, dy))
  }

  // 6. 낚싯대(또는 든 도구)는 늘 맨 위(줄 끝 ROD_TIP 칸이 가려지지 않게)
  const rodCell = (ch: string, y: number): string =>
    ch === 'r' && rod?.rainbow ? rod.rainbow[(((y - dy) % rod.rainbow.length) + rod.rainbow.length) % rod.rainbow.length] : ch
  if (rodHold) {
    // 손에 쥔 낚싯대: 대·손잡이·릴은 스킨 색, 주먹(s)·외곽선(k)은 몸 색
    stamp(g, ROD_HOLD[dir], 0, 0, rodCell)
  } else if (held === 'rod') {
    for (let y = 0; y < orig.length; y++) {
      for (let x = 0; x < orig[y].length; x++) {
        const ch = orig[y][x]
        if (ROD_LETTERS.has(ch)) g[y][x] = rodCell(ch, y)
      }
    }
  } else if (held !== 'none') {
    const pose = toolPoseOf(name)
    // 들기는 대기 그림 좌표라 머리 이동만큼 옮기고, 들어 올리기·내려치기는 그 자세 그림 좌표 그대로
    const [ox, oy] = pose === 'hold' ? [dx, dy] : [0, 0]
    stamp(g, TOOL_ART[held][pose][dir], ox, oy, (ch) => {
      if (ch === 'k') return 'k'
      const c = TOOL_COLORS[ch]
      if (c === undefined) throw new Error(`no tool color for ${ch}`)
      return c
    })
  }

  return toSprite(g, P)
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

function toSprite(g: Grid, P: Record<string, string>): Sprite {
  const byColor = new Map<string, string>()
  const palette: Record<string, string> = {}
  const rows = g.map((row) =>
    row.map((t) => {
      if (t === '.') return '.'
      const color = t.startsWith('#') ? t : P[t]
      if (color === undefined) throw new Error(`no color for ${t}`)
      let ch = byColor.get(color)
      if (ch === undefined) {
        ch = LETTERS[byColor.size]
        if (ch === undefined) throw new Error('too many colors')
        byColor.set(color, ch)
        palette[ch] = color
      }
      return ch
    }).join(''),
  )
  return { w: rows[0].length, h: rows.length, rows, palette }
}

// 친구마다 든 도구가 달라도 매 프레임 다시 합성하지 않도록 넉넉히 둔다
const CACHE_MAX = 32
const cache = new Map<string, Readonly<Record<string, Sprite>>>()

/** 옷차림·든 도구(빈손 'none' 포함) 하나의 25장(자세 이름 → Sprite). 키마다 한 번만 합성하고 최근 CACHE_MAX개를 둔다 */
export function playerSprites(outfit: Outfit, held: HeldTool | 'none' = 'rod'): Readonly<Record<string, Sprite>> {
  const key = outfitKey(outfit) + '|' + held
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const set: Record<string, Sprite> = {}
  for (const name of POSES) set[name] = composePose(name, outfit, held)
  cache.set(key, set)
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!)
  return set
}
