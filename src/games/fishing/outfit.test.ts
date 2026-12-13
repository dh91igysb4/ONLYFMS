import { describe, expect, test } from 'vitest'
import { SPRITES, type Sprite } from './sprites.ts'
import { ROD_TIP } from './scene.ts'
import { composePose, decodeOutfit, normalizeOutfit, outfitKey, playerSprites, POSE_FRAMES, POSES } from './outfit.ts'
import { BOTTOM_ART, HAIR_ART, HAIR_COLORS, HAT_ART, ROD_ART, TOP_ART, type Layer } from './wearArt.ts'
import { DEFAULT_OUTFIT, WEAR, WEAR_SLOTS, type Outfit } from './wardrobe.ts'
import { ROD_HOLD, TOOL_ART, TOOL_COLORS } from './toolArt.ts'

const color = (sp: Sprite, x: number, y: number): string | null => {
  const ch = sp.rows[y]?.[x]
  return ch === undefined || ch === '.' ? null : sp.palette[ch]
}
const ART = { hat: HAT_ART, top: TOP_ART, bottom: BOTTOM_ART, hair: HAIR_ART, hairColor: HAIR_COLORS, rodSkin: ROD_ART } as const
const IDLE = { down: 'player-idle-down', up: 'player-idle-up', side: 'player-idle-side', dr: 'player-idle-dr', ur: 'player-idle-ur' } as const
/** 낚싯대를 손에 쥐는 서기·걷기 그림(던지기·감기 빼고) */
const HOLD_POSES = POSES.filter((n) => !n.startsWith('player-cast') && !n.startsWith('player-reel'))
const RODS = new Set(['r', 'R', 'g'])
const paints = (l: Layer, x: number, y: number): boolean => (l.rows[y - l.y]?.[x] ?? '.') !== '.'

describe('outfit compose', () => {
  test('every pose of the walk/fish animation is covered', () => {
    for (const name of Object.keys(SPRITES).filter((n) => n.startsWith('player-'))) expect(POSES, name).toContain(name)
  })

  test('default outfit is pixel-identical to the original sprites (서기·걷기는 낚싯대 자리만 다르다)', () => {
    for (const name of POSES) {
      const a = SPRITES[name]
      const b = composePose(name, { ...DEFAULT_OUTFIT })
      const hold = HOLD_POSES.includes(name)
      const { dir } = POSE_FRAMES[name]
      for (let y = 0; y < a.h; y++) {
        for (let x = 0; x < a.w; x++) {
          // 서기·걷기: 원래 대 칸, 쥔 대 덧그림 칸, 옆 그림의 팔(13~18행)은 뺀다
          if (hold && (RODS.has(a.rows[y][x]) || paints(ROD_HOLD[dir], x, y) || (dir === 'side' && y >= 13 && y <= 18))) continue
          expect(color(b, x, y), `${name} ${x},${y}`).toBe(color(a, x, y))
        }
      }
    }
  })

  test('every item has art, and every art entry is a catalog item', () => {
    for (const w of WEAR) expect(Object.prototype.hasOwnProperty.call(ART[w.slot], w.id), `${w.slot}:${w.id}`).toBe(true)
    for (const slot of WEAR_SLOTS) for (const id of Object.keys(ART[slot])) expect(WEAR.some((w) => w.slot === slot && w.id === id), `${slot}:${id}`).toBe(true)
  })

  test('every item composes on every pose as 16×24, hats without beanie keep the rod tip', () => {
    for (const w of WEAR) {
      const o: Outfit = { ...DEFAULT_OUTFIT, [w.slot]: w.id }
      for (const name of POSES) {
        const sp = composePose(name, o)
        expect([sp.w, sp.h, sp.rows.length]).toEqual([16, 24, 24])
        for (const r of sp.rows) expect(r.length).toBe(16)
        const tip = ROD_TIP[name]
        if (tip) expect(color(sp, tip[0], tip[1]), `${w.slot}:${w.id} ${name}`).not.toBeNull()
      }
    }
  })

  test('overlay hats cover the top of the head (row 3, x5..10) in all three directions', () => {
    for (const [id, art] of Object.entries(HAT_ART)) {
      if (art.kind !== 'overlay') continue
      for (const name of Object.values(IDLE)) {
        const sp = composePose(name, { ...DEFAULT_OUTFIT, hat: id, hair: 'afro', hairColor: 'pink' })
        const pink = HAIR_COLORS.pink
        for (let x = 5; x <= 10; x++) {
          const c = color(sp, x, 3)
          expect(c, `${id} ${name} x${x}`).not.toBeNull()
          expect(pink, `${id} ${name} x${x}`).not.toContain(c)
        }
      }
    }
  })

  test('without a hat the hair colour shows on top of the head; with a hat the hair above the band is hidden', () => {
    const bare = composePose('player-idle-down', { ...DEFAULT_OUTFIT, hat: 'none', hairColor: 'green' })
    expect(color(bare, 7, 4)).toBe(HAIR_COLORS.green[0])
    const spiky = composePose('player-idle-down', { ...DEFAULT_OUTFIT, hat: 'none', hair: 'spiky' })
    expect(color(spiky, 4, 1)).not.toBeNull()
    const capped = composePose('player-idle-down', { ...DEFAULT_OUTFIT, hat: 'cap', hair: 'spiky' })
    expect(color(capped, 4, 1)).toBeNull()
  })

  test('head offsets: shifting the idle beanie band lands on each pose band', () => {
    for (const name of POSES) {
      const { dir, dx, dy } = POSE_FRAMES[name]
      if (name === 'player-cast-side') continue // 머리를 젖힌 그림이라 띠가 기울어 있다
      const band = (rows: readonly string[]) => rows.flatMap((r, y) => [...r].flatMap((ch, x) => (ch === 'c' ? [`${x},${y}`] : [])))
      const idle = new Set(band(SPRITES[IDLE[dir]].rows).map((k) => k.split(',').map(Number)).map(([x, y]) => `${x + dx},${y + dy}`))
      const here = band(SPRITES[name].rows)
      expect(here.length, name).toBeGreaterThanOrEqual(6)
      for (const k of here) expect(idle.has(k), `${name} ${k}`).toBe(true)
    }
  })

  test('rod skin recolours the rod tip; looks only', () => {
    for (const [name, tip] of Object.entries(ROD_TIP)) {
      if (!POSES.includes(name)) continue
      const sp = composePose(name, { ...DEFAULT_OUTFIT, rodSkin: 'blue' })
      expect(color(sp, tip[0], tip[1]), name).toBe(ROD_ART.blue!.r)
    }
  })

  test('kit tops change the shirt but not face, hair or legs', () => {
    const a = SPRITES['player-idle-down']
    const b = composePose('player-idle-down', { ...DEFAULT_OUTFIT, top: 'kit-stripes' })
    for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) if (x !== 14 && x !== 15) expect(color(b, x, y)).toBe(color(a, x, y))
    for (let y = 19; y < 24; y++) for (let x = 0; x < 16; x++) expect(color(b, x, y)).toBe(color(a, x, y))
    expect(color(b, 5, 14)).not.toBe(color(a, 5, 14))
  })

  test('shorts show bare legs above the shoes', () => {
    const sp = composePose('player-idle-down', { ...DEFAULT_OUTFIT, bottom: 'shorts' })
    expect(color(sp, 5, 21)).toBe(SPRITES['player-idle-down'].palette.s)
  })

  test('playerSprites caches per outfit key and returns the same object', () => {
    const o = { ...DEFAULT_OUTFIT, hat: 'straw' }
    const a = playerSprites(o)
    expect(playerSprites({ ...o })).toBe(a)
    expect(Object.keys(a).sort()).toEqual([...POSES].sort())
    expect(playerSprites({ ...o, hat: 'cap' })).not.toBe(a)
    expect(outfitKey(o)).toBe('straw|windbreaker|jeans|short|brown|bamboo')
  })

  test('normalizeOutfit / decodeOutfit fall back to defaults per slot', () => {
    expect(normalizeOutfit(null)).toEqual(DEFAULT_OUTFIT)
    expect(normalizeOutfit({ hat: 'cap', top: 'zzz', hairColor: 'crown', __proto__: { hat: 'x' } })).toEqual({ ...DEFAULT_OUTFIT, hat: 'cap' })
    expect(decodeOutfit('not json')).toEqual(DEFAULT_OUTFIT)
    expect(decodeOutfit(JSON.stringify({ ...DEFAULT_OUTFIT, rodSkin: 'gold' }))).toEqual({ ...DEFAULT_OUTFIT, rodSkin: 'gold' })
  })
})

describe('리뷰 반영 그림', () => {
  test('빨강·흰 깃 유니폼은 새빨간 유니폼과 맨 윗줄·가운데 선이 다르다', () => {
    const a = composePose('player-idle-down', { ...DEFAULT_OUTFIT, top: 'kit-red' })
    const b = composePose('player-idle-down', { ...DEFAULT_OUTFIT, top: 'kit-redwhite' })
    const diff = a.rows.flatMap((r, y) => [...r].flatMap((_, x) => (color(a, x, y) !== color(b, x, y) ? [1] : []))).length
    expect(diff).toBeGreaterThanOrEqual(12)
  })

  test('옆모습 소매는 앞뒤 가장자리가 아니라 팔 칸', () => {
    const sky = TOP_ART['kit-claret']!.sleeve!
    // 도구를 든 idle-side 팔: 13~17행 x5~8, 앞 가장자리(x11 지퍼 칸)는 소매색이 아니다
    const sp = composePose('player-idle-side', { ...DEFAULT_OUTFIT, top: 'kit-claret' }, 'axe')
    expect(sky).toContain(color(sp, 5, 14))
    expect(sky).not.toContain(color(sp, 11, 14))
    // 낚싯대를 쥐면 팔을 앞으로 뻗는다(걷기 0의 팔: 15행 x7). 지퍼 칸은 그대로 소매색이 아니다
    const rod = composePose('player-idle-side', { ...DEFAULT_OUTFIT, top: 'kit-claret' })
    expect(sky).toContain(color(rod, 7, 15))
    expect(sky).not.toContain(color(rod, 11, 14))
  })

  test('모자를 쓰면 뽀글·양갈래는 얼굴 옆 덧그림(hatted)을 쓰고 모자 높이(4~6행)로 부풀지 않는다', () => {
    for (const hair of ['afro', 'twin']) {
      const sp = composePose('player-idle-down', { ...DEFAULT_OUTFIT, hair, hairColor: 'pink' })
      // x15는 손에 쥔 낚싯대 끝이라 뺀다
      for (let y = 4; y <= 6; y++) for (const x of [0, 1, 14]) expect(color(sp, x, y), `${hair} ${x},${y}`).toBeNull()
      expect(color(sp, 2, 8)).toBe(HAIR_COLORS.pink[0])
    }
  })
})

describe('든 도구 그림', () => {
  const colorsOf = (sp: Sprite): string[] => [...new Set(sp.rows.flatMap((r) => [...r].filter((ch) => ch !== '.').map((ch) => sp.palette[ch])))]
  /** ROD_ART 기본 스킨(없으면 원래 그림)의 r·R·g 색 */
  const rodPaletteOf = (o: Outfit): string[] => {
    const skin = ROD_ART[o.rodSkin]
    const base = SPRITES['player-idle-down'].palette
    return skin ? [skin.r, skin.R, skin.g] : [base.r, base.R, base.g]
  }
  const toolColors = (held: 'axe' | 'pick' | 'shovel'): string[] =>
    [...new Set(Object.values(TOOL_ART[held]).flatMap((byDir) => Object.values(byDir).flatMap((l) => l.rows.flatMap((r) => [...r]))))]
      .filter((ch) => ch !== '.' && ch !== 'k')
      .map((ch) => TOOL_COLORS[ch])

  test('낚싯대가 기본 도구다', () => {
    expect(playerSprites(DEFAULT_OUTFIT, 'rod')).toEqual(playerSprites(DEFAULT_OUTFIT))
  })

  test('던지기·감기 그림의 낚싯대는 원래 그림 그대로다(줄 끝 ROD_TIP) — 스킨은 대 칸 색만 바꾼다', () => {
    const casts = POSES.filter((n) => !HOLD_POSES.includes(n))
    expect(casts).toHaveLength(10)
    for (const [id, skin] of Object.entries(ROD_ART)) {
      const s = playerSprites({ ...DEFAULT_OUTFIT, rodSkin: id }, 'rod')
      for (const name of casts) {
        const base = SPRITES[name]
        const plain = composePose(name, DEFAULT_OUTFIT)
        for (let y = 0; y < 24; y++) {
          for (let x = 0; x < 16; x++) {
            const ch = base.rows[y][x]
            const got = color(s[name], x, y)
            if (!RODS.has(ch)) expect(got, `${id} ${name} ${x},${y}`).toBe(color(plain, x, y))
            else if (!skin) expect(got, `${id} ${name} ${x},${y}`).toBe(base.palette[ch])
            else if (ch === 'r' && skin.rainbow) expect(skin.rainbow, `${id} ${name} ${x},${y}`).toContain(got)
            else expect(got, `${id} ${name} ${x},${y}`).toBe(skin[ch as 'r' | 'R' | 'g'])
          }
        }
      }
    }
  })

  test('서기·걷기에서는 낚싯대를 손에 쥔다: 손잡이 바로 아래 주먹이 팔과 이어지고, 대·주먹이 한 덩어리다', () => {
    expect(HOLD_POSES).toHaveLength(16) // 대각 6장 + player-idle(=idle-down) + 서기 3 + 걷기 6
    const pal = SPRITES['player-idle-down'].palette
    const skin = pal.s
    const rodC = new Set([pal.r, pal.R, pal.g])
    const sp = playerSprites(DEFAULT_OUTFIT, 'rod')
    for (const name of HOLD_POSES) {
      const p = sp[name]
      const at = (x: number, y: number) => color(p, x, y)
      const cells = (pred: (c: string | null) => boolean) => p.rows.flatMap((r, y) => [...r].flatMap((_, x) => (pred(at(x, y)) ? [[x, y] as const] : [])))
      // 주먹: 바로 위가 손잡이(R)인 피부 칸
      const fists = cells((c) => c === skin).filter(([x, y]) => at(x, y - 1) === pal.R)
      expect(fists.length, name).toBeGreaterThan(0)
      // 주먹에서 피부 칸을 따라가면 옷(팔) 칸에 닿는다
      const top = new Set([pal.j, pal.J])
      const seen = new Set<string>()
      const queue = [...fists]
      let arm = false
      while (queue.length > 0) {
        const [x, y] = queue.pop()!
        if (seen.has(`${x},${y}`)) continue
        seen.add(`${x},${y}`)
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
          if (top.has(at(nx, ny)!)) arm = true
          if (at(nx, ny) === skin) queue.push([nx, ny])
        }
      }
      expect(arm, `${name} 주먹이 팔과 이어진다`).toBe(true)
      // 대 칸 + 주먹은 8방향으로 한 덩어리(떠 있는 조각이 없다)
      const rod = cells((c) => c !== null && rodC.has(c))
      const group = new Set([...rod, ...fists].map(([x, y]) => `${x},${y}`))
      const reach = new Set<string>()
      const stack = [`${fists[0][0]},${fists[0][1]}`]
      while (stack.length > 0) {
        const k = stack.pop()!
        if (reach.has(k)) continue
        reach.add(k)
        const [x, y] = k.split(',').map(Number)
        for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) if (group.has(`${x + ddx},${y + ddy}`)) stack.push(`${x + ddx},${y + ddy}`)
      }
      expect(reach.size, name).toBe(group.size)
      // 대는 머리 위로 솟지 않는다(짧게 쥔다): 맨 윗 칸이 5행 아래
      expect(Math.min(...rod.map(([, y]) => y)), name).toBeGreaterThanOrEqual(5)
    }
  })

  test('서기·걷기의 쥔 낚싯대도 스킨(무지개 포함)이 다시 칠한다', () => {
    const base = SPRITES['player-idle-down'].palette
    for (const [id, skin] of Object.entries(ROD_ART)) {
      if (!skin) continue
      const s = playerSprites({ ...DEFAULT_OUTFIT, rodSkin: id }, 'rod')
      for (const name of HOLD_POSES) {
        const cs = colorsOf(s[name])
        if (skin.rainbow) expect(skin.rainbow.filter((c) => cs.includes(c)).length, `${id} ${name}`).toBeGreaterThanOrEqual(3)
        else expect(cs, `${id} ${name}`).toContain(skin.r)
        expect(cs, `${id} ${name}`).toContain(skin.R)
        expect(cs, `${id} ${name}`).toContain(skin.g)
        // 원래 대나무 색은 남지 않는다(스킨 색과 같은 경우 빼고)
        for (const c of [base.r, base.R, base.g]) if (![skin.r, skin.R, skin.g, ...(skin.rainbow ?? [])].includes(c)) expect(cs, `${id} ${name} ${c}`).not.toContain(c)
      }
    }
  })

  test('쥔 낚싯대 덧그림은 16×24 안이고 낚싯대·주먹·외곽선 글자만 쓴다', () => {
    for (const d of ['down', 'side', 'up'] as const) {
      const l = ROD_HOLD[d]
      expect(l.y >= 0 && l.y + l.rows.length <= 24 && l.rows.every((r) => r.length <= 16), d).toBe(true)
      for (const r of l.rows) for (const ch of r) expect('.rRgsk', `${d} ${ch}`).toContain(ch)
    }
  })

  test('다른 도구를 들면 낚싯대 색 픽셀이 없고 도구 픽셀이 있다', () => {
    const rodColors = rodPaletteOf(DEFAULT_OUTFIT)
    for (const held of ['axe', 'pick', 'shovel'] as const) {
      const s = playerSprites(DEFAULT_OUTFIT, held)
      for (const name of ['player-idle-down', 'player-walk-side-0', 'player-cast-up', 'player-reel-side']) {
        expect(colorsOf(s[name]).some((c) => rodColors.includes(c)), `${held} ${name}`).toBe(false)
        expect(colorsOf(s[name]).some((c) => toolColors(held).includes(c)), `${held} ${name}`).toBe(true)
      }
    }
  })

  test('도구 그림은 모든 자세·방향이 있고 16×24 안에 들어간다', () => {
    for (const t of ['axe', 'pick', 'shovel'] as const) for (const p of ['hold', 'raise', 'strike'] as const) for (const d of ['down', 'side', 'up'] as const) {
      const l = TOOL_ART[t][p][d]
      expect(l.y >= 0 && l.y + l.rows.length <= 24 && l.rows.every((r) => r.length <= 16), `${t} ${p} ${d}`).toBe(true)
      for (const r of l.rows) for (const ch of r) expect(ch === '.' || ch === 'k' || Object.prototype.hasOwnProperty.call(TOOL_COLORS, ch), `${t} ${p} ${d} ${ch}`).toBe(true)
    }
  })

  test('도구 색은 낚싯대 색과 겹치지 않는다(어떤 낚싯대 스킨이든)', () => {
    for (const art of Object.values(ROD_ART)) {
      const rod = art ? [art.r, art.R, art.g, ...(art.rainbow ?? [])] : rodPaletteOf(DEFAULT_OUTFIT)
      for (const c of Object.values(TOOL_COLORS)) expect(rod).not.toContain(c)
    }
  })

  test('도구마다 캐시가 따로다', () => {
    expect(playerSprites(DEFAULT_OUTFIT, 'axe')).not.toBe(playerSprites(DEFAULT_OUTFIT, 'pick'))
    expect(playerSprites(DEFAULT_OUTFIT, 'axe')).toBe(playerSprites(DEFAULT_OUTFIT, 'axe'))
  })

  test('도구를 들어도 모든 옷·자세가 16×24로 합성되고, 낚싯대 스킨은 아무 픽셀도 바꾸지 않는다', () => {
    for (const held of ['axe', 'pick', 'shovel'] as const) {
      for (const w of WEAR) {
        const o: Outfit = { ...DEFAULT_OUTFIT, [w.slot]: w.id }
        for (const name of POSES) {
          const sp = composePose(name, o, held)
          expect([sp.w, sp.h, sp.rows.length]).toEqual([16, 24, 24])
          if (w.slot === 'rodSkin') expect(sp, `${held} ${w.id} ${name}`).toEqual(composePose(name, DEFAULT_OUTFIT, held))
        }
      }
    }
  })

  test('낚싯대가 머리를 가로지르던 자리는 머리로 메운다(구멍이 없다)', () => {
    // player-cast의 낚싯대는 비니 (8,3)을 지난다. 도구를 들면 그 칸은 비니 색
    const sp = composePose('player-cast', DEFAULT_OUTFIT, 'pick')
    expect(color(sp, 8, 3)).toBe(SPRITES['player-cast'].palette.h)
    // 모자를 벗으면 같은 칸이 머리카락 색
    const bare = composePose('player-cast', { ...DEFAULT_OUTFIT, hat: 'none' }, 'pick')
    expect(color(bare, 8, 3)).toBe(SPRITES['player-cast'].palette.a)
  })

  test('동상·프로필 경로(composePose 기본값)는 낚싯대 그대로', () => {
    for (const name of POSES) expect(composePose(name, DEFAULT_OUTFIT)).toEqual(composePose(name, DEFAULT_OUTFIT, 'rod'))
  })
})
