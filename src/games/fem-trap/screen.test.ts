// 펨트랩 화면 도우미(그림·효과·카메라·키) 시험. 판정과 무관한 화면 코드라 물리 시험과 나눠 둔다.
import { describe, expect, test } from 'vitest'
import { ART } from './art.ts'
import { ART3 } from './itemArt.ts'
import { ART13 } from './itemArt13.ts'
import { H_U, POSE_CODE, W_U, fitCam, hiRes, placeCam, placeFits, poseHeight, poseOf, scale2x } from './draw.ts'
import { playerSprites } from '../fishing/outfit.ts'
import { DEFAULT_OUTFIT } from '../fishing/wardrobe.ts'
import type { Px } from './art.ts'
import { Effects, HOW_CODE, fatePose } from './fx.ts'
import { keyAction } from './Game.tsx'
import { getMap } from './maps.ts'
import { CORPSE_HOW, H, HC, spawn, type How } from './physics.ts'

const ALL_HOW: How[] = ['goal', 'time', 'quit', 'water', 'fall', 'spike', 'saw', 'bullet', 'ball', 'flip', 'flame', 'spin', 'hole', 'door', 'trig', 'wreck', 'arrow', 'stone', 'prop', 'bite', 'bee', 'crush', 'icicle', 'cart', 'punch']

describe('캐릭터 2배 해상도', () => {
  const src = playerSprites(DEFAULT_OUTFIT, 'none')['player-idle-side'] as Px
  const O = 'a' // 기본 옷차림 외곽선 글자
  const count = (p: Px, ch: string) => p.rows.join('').split(ch).length - 1
  test('모양(칠한 칸)은 Scale2x와 같고 외곽선은 1픽셀로 얇아진다', () => {
    const big = scale2x(src)
    const hi = hiRes(src)
    expect([hi.w, hi.h]).toEqual([32, 48])
    expect(hi.rows.map((r) => r.replace(/[^.]/g, '#'))).toEqual(big.rows.map((r) => r.replace(/[^.]/g, '#')))
    expect(count(hi, O)).toBeLessThan(count(big, O) * 0.6)
    // 몸 가운데 줄: 왼쪽 끝 외곽선 바로 안쪽은 외곽선이 아니다
    for (const y of [16, 24, 30]) {
      const x0 = hi.rows[y].search(/[^.]/)
      expect(hi.rows[y][x0]).toBe(O)
      expect(hi.rows[y][x0 + 1]).not.toBe(O)
    }
  })
  test('눈은 세로 1×2', () => {
    const hi = hiRes(src)
    // 원래 그림의 눈(8행 10열) → 2배 16·17행 20열만 외곽선, 21열은 피부
    expect([hi.rows[16][20], hi.rows[17][20]]).toEqual([O, O])
    expect([hi.rows[16][21], hi.rows[17][21]]).not.toContain(O)
  })
  test('키 43줄: 뺄 줄을 빼도 얇은 선이 남는다', () => {
    const hi = hiRes(src, new Set([5, 9, 27, 31, 39]))
    expect(hi.h).toBe(43)
    for (const r of hi.rows) {
      const x0 = r.search(/[^.]/)
      if (x0 >= 0) expect(r[x0]).toBe(O)
    }
  })
})

describe('그림', () => {
  test('톱니 발판 그림은 모습 번호가 늘면 화면에서 시계 방향으로 돈다(돌림 0 = 물리의 시계 방향)', () => {
    // 각도 θ(화면 좌표, y 아래)에 있는 칸이 칠해졌는지: 톱니 고리(반지름 21)와 바퀴살 구멍 고리(반지름 12)
    const ring = (p: Px, r: number, ch: (c: string) => boolean) =>
      Array.from({ length: 360 }, (_, d) => {
        const a = (d * Math.PI) / 180
        const x = Math.round(23.5 + Math.cos(a) * r)
        const y = Math.round(23.5 + Math.sin(a) * r)
        return ch(p.rows[y][x])
      })
    // a를 s도만큼 돌리면 b와 가장 잘 맞는 s(-20~20도)
    const shift = (a: boolean[], b: boolean[]) => {
      let best = 0
      let bestHit = -1
      for (let s = -20; s <= 20; s++) {
        let hit = 0
        for (let d = 0; d < 360; d++) if (a[d] === b[(d + s + 360) % 360]) hit++
        if (hit > bestHit) { bestHit = hit; best = s }
      }
      return best
    }
    const frames = ART13.gear
    for (let f = 0; f < frames.length; f++) {
      const a = frames[f]
      const b = frames[(f + 1) % frames.length]
      const teeth = shift(ring(a, 21, (c) => c !== '.'), ring(b, 21, (c) => c !== '.'))
      const holes = shift(ring(a, 12, (c) => c === 'd'), ring(b, 12, (c) => c === 'd'))
      expect(teeth, `톱니 ${f}→${f + 1}`).toBeGreaterThan(0)
      // 픽셀 반올림 때문에 1~2도는 어긋날 수 있다
      expect(Math.abs(holes - teeth), `바퀴살 ${f}→${f + 1}: ${holes}° / 톱니 ${teeth}°`).toBeLessThanOrEqual(2)
    }
  })

  test('새 사물 그림은 칸 크기에 맞고 팔레트에 없는 글자가 없다', () => {
    const one = [ART3.spikeball, ART3.flipBlock, ART3.flameNozzle, ART3.spinHub, ART3.trig, ART3.trigArmed, ART3.wreckMount, ART3.wreckBall, ...ART3.fan, ...ART3.tnt, ...ART3.megabomb, ...ART3.flame, ...ART3.flameTip]
    for (const p of one) expect([p.w, p.h]).toEqual([24, 24])
    for (const p of [ART3.portalFrame, ART3.doorFrame, ART3.gate]) expect([p.w, p.h]).toEqual([24, 48])
    expect([ART3.stairs.w, ART3.stairs.h]).toEqual([72, 72])
    expect([ART3.scaffold.w, ART3.scaffold.h]).toEqual([72, 24])
    expect([ART3.hay.w, ART3.hay.h]).toEqual([48, 48])
    expect([ART3.launcher.w, ART3.launcher.h]).toEqual([48, 48])
    expect([ART3.flameNozzleDiag.w, ART3.flameNozzleDiag.h]).toEqual([24, 24])
    for (const p of [...ART3.flameDiag, ...ART3.flameDiagTip]) expect([p.w, p.h]).toEqual([40, 40])
    const all = [...Object.values(ART3).flat(), ...ART.crumble.flat()]
    for (const p of all) {
      expect(p.rows).toHaveLength(p.h)
      for (const r of p.rows) {
        expect(r).toHaveLength(p.w)
        for (const ch of r) if (ch !== '.') expect(p.palette[ch], `글자 ${ch}`).toMatch(/^#[0-9a-f]{6}$/)
      }
    }
  })
  test('무너지는 발판은 단계마다 금이 늘어난다(멀쩡함과 마지막 단계가 다르다)', () => {
    for (const seeds of ART.crumble) {
      expect(seeds).toHaveLength(4)
      expect(seeds[0].rows.join('')).not.toBe(seeds[3].rows.join(''))
      const dark = (i: number) => seeds[i].rows.join('').split('').filter((c) => c === 'n' || c === 'k').length
      expect(dark(1)).toBeGreaterThan(dark(0))
      expect(dark(2)).toBeGreaterThan(dark(1))
    }
  })
  test('Scale2x는 크기를 두 배로 하고 빈칸은 빈칸으로 둔다', () => {
    const p = { w: 2, h: 2, rows: ['a.', '.a'], palette: { a: '#000000' } }
    const q = scale2x(p)
    expect([q.w, q.h]).toEqual([4, 4])
    expect(q.rows[0][0]).toBe('a')
    expect(q.rows[3][0]).toBe('.')
  })
  test('이름표 높이는 몸 높이와 같다(1.8칸 · 웅크리면 1칸)', () => {
    expect(poseHeight('idle')).toBe(H / 256)
    expect(poseHeight('crouch')).toBe(HC / 256)
  })
})

describe('자세', () => {
  test('자세 번호는 앞의 다섯을 그대로 두고 뒤에 더했다', () => {
    expect(POSE_CODE.slice(0, 5)).toEqual(['idle', 'walk', 'air', 'crouch', 'dead'])
    expect(new Set(POSE_CODE).size).toBe(POSE_CODE.length)
  })
  test('벽에 미끄러지면 벽 자세, 떨어지면 낙하 자세', () => {
    const b = spawn(getMap('quarry'))
    expect(poseOf(b)).toBe('idle')
    b.ground = false
    b.vy = 100
    expect(poseOf(b)).toBe('fall')
    b.slide = true
    expect(poseOf(b)).toBe('wall')
    b.slide = false
    b.vy = -100
    expect(poseOf(b)).toBe('air')
  })
})

describe('효과', () => {
  test('끝난 까닭 번호는 모든 까닭을 한 번씩 담는다', () => {
    expect([...HOW_CODE].sort()).toEqual([...ALL_HOW].sort())
  })
  test('죽음 연출은 끝나면 몸을 감춘다(골인·시체는 남는다)', () => {
    for (const how of ALL_HOW) {
      const early = fatePose({ how, at: 0, x: 0, y: 0, face: 1 }, 30)
      expect(Number.isFinite(early.dx + early.dy + early.sx + early.sy + early.alpha)).toBe(true)
      const late = fatePose({ how, at: 0, x: 0, y: 0, face: 1 }, 5000)
      if (how === 'goal' || CORPSE_HOW.has(how)) expect(late.hide).toBe(false)
      else expect(late.hide).toBe(true)
    }
  })
  test('연출은 좌석마다 한 번만 시작하고 새 라운드에 지워진다', () => {
    const fx = new Effects()
    fx.fate(1, 'spike', 0, 0, 1, 100)
    fx.fate(1, 'water', 0, 0, 1, 200)
    expect(fx.fates.get(1)?.how).toBe('spike')
    fx.reset()
    expect(fx.fates.size).toBe(0)
  })
  test('착지하면 잠깐 납작해졌다가 돌아온다', () => {
    const fx = new Effects()
    fx.event({ k: 'land', x: 0, y: 0, d: 2400 }, 1000)
    const [sx, sy] = fx.bodyScale(1000)
    expect(sx).toBeGreaterThan(1)
    expect(sy).toBeLessThan(1)
    expect(fx.bodyScale(1300)).toEqual([1, 1])
  })
})

describe('카메라·키', () => {
  test('넓은 화면은 맵 전체, 좁은 화면은 키워서 밀고 맵 밖은 보이지 않는다', () => {
    expect(placeFits(4000, 1200)).toBe(true)
    expect(placeCam(4000, 1200, 0, 0)).toEqual(fitCam(4000, 1200))
    expect(placeFits(390, 300)).toBe(false)
    const left = placeCam(390, 300, -9999, -9999)
    expect(left.x).toBe(0)
    expect(left.y).toBe(0)
    const right = placeCam(390, 300, 99999, 99999)
    expect(right.x + 390 / right.scale).toBeCloseTo(W_U, 5)
    expect(right.y + 300 / right.scale).toBeCloseTo(H_U, 5)
    expect(left.scale * 24).toBeGreaterThanOrEqual(18)
  })
  test('K는 기권, 한글 입력에서도 자판 자리로 읽는다', () => {
    expect(keyAction('KeyK')).toBe('quit')
    expect(keyAction('KeyA')).toBe('l')
    expect(keyAction('KeyQ')).toBe(null)
    expect(keyAction('ShiftLeft')).toBe('s')
    expect(keyAction('ShiftRight')).toBe('s')
  })
})
