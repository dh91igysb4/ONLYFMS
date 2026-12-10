// 펨트랩 효과(먼지·불똥·파편·물보라·폭발)와 죽음 연출 상태. 화면 전용(판정과 무관, Deno 번들에 들어가지 않는다).
// 좌표는 월드 u(1u = 그림 1픽셀), 시간은 벽시계 ms. 물리가 몸에 쌓아 둔 사건(Fx)과 다른 사람의 자세 변화로 만든다.
// 무작위는 Math.random(보기 전용이라 화면마다 달라도 된다). 캔버스 내부 색은 CLAUDE.md 색 예외.
import { COLS } from './maps.ts'
import { CORPSE_HOW, CRUMBLE_DELAY, H, HW, type Body, type Fx as Ev, type How } from './physics.ts'
import { placedCells, type Placed } from './items.ts'

/** 위치 메시지로 보내는 끝난 까닭 번호 */
export const HOW_CODE: readonly How[] = ['goal', 'time', 'quit', 'water', 'fall', 'spike', 'saw', 'bullet', 'ball', 'flip', 'flame', 'spin', 'hole', 'door', 'trig', 'wreck', 'arrow', 'stone', 'prop', 'bite', 'bee', 'crush', 'icicle', 'cart', 'punch']
/** 시체가 남는 죽음(v13): 연출은 그 자리에 뒤집힌 채 남고, 시체 자리는 물리가 옮긴다 */
export const CORPSE_FATES = CORPSE_HOW

type Kind = 'dot' | 'star' | 'ring' | 'puff'
type P = { k: Kind; x: number; y: number; vx: number; vy: number; g: number; drag: number; age: number; life: number; c: string; s: number }

const DUST = ['#f4ead6', '#d9c6a2', '#b89f7a']
const SPARK = ['#fff6d8', '#ffd36a', '#f28c3a']
const STAR = ['#fff3c4', '#ffffff', '#ffd36a']
const SMOKE = ['#6b6573', '#8f8993', '#b8b2ba']
const WATER = ['#ffffff', '#a6dcf2', '#4c9dd1']
const VOIDC = ['#e6d4ff', '#a77bd6', '#6b3fa0']
const SAND = ['#e7cb98', '#d6b27a', '#bb955e', '#9e7b4d']
const ASH = ['#2a2135', '#4a3b4f', '#6b6573']
const CONFETTI = ['#f27d5e', '#58a3b0', '#eaa53c', '#78b85c', '#b48cd9', '#fff3c4']
const PORTALC = ['#a8eef0', '#3fb3b9', '#ffffff']

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** 한 사람의 죽음(또는 골인·기권) 연출 */
export type Fate = { how: How; at: number; x: number; y: number; face: 1 | -1 }

export class Effects {
  private ps: P[] = []
  private last = 0
  private springs = new Map<number, number>()
  private squashAt = 0
  private squashKind: 'land' | 'jump' | 'spring' = 'land'
  private squashK = 1
  private broke = new Set<number>()
  private slideAt = 0
  /** 좌석별 죽음·골인 연출 */
  readonly fates = new Map<number, Fate>()
  /** 다른 사람의 지난 자세(먼지 만들기용) */
  private peerPose = new Map<number, number>()

  /** 새 라운드 */
  reset() {
    this.ps = []
    this.springs.clear()
    this.broke.clear()
    this.fates.clear()
    this.peerPose.clear()
    this.squashAt = 0
  }

  private add(k: Kind, x: number, y: number, vx: number, vy: number, c: string, s: number, life: number, g = 0, drag = 0.96) {
    if (this.ps.length > 700) this.ps.shift()
    this.ps.push({ k, x, y, vx, vy, g, drag, age: 0, life, c, s })
  }

  /** 먼지 뭉치 n개: 옆으로 퍼지며 살짝 뜬다 */
  private dust(x: number, y: number, n: number, spread = 1, up = 0.25) {
    for (let i = 0; i < n; i++) {
      const d = i % 2 === 0 ? 1 : -1
      this.add('puff', x + d * rnd(1, 4), y - rnd(0, 2), d * rnd(0.3, 1.1) * spread, -rnd(0.05, up), pick(DUST), Math.random() < 0.4 ? 4 : 3, rnd(280, 440), 0, 0.92)
    }
  }

  private burst(x: number, y: number, n: number, colors: readonly string[], speed: number, o: { k?: Kind; g?: number; life?: number; s?: number; up?: number } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-0.3, 0.3)
      const v = speed * rnd(0.5, 1)
      this.add(o.k ?? 'dot', x, y, Math.cos(a) * v, Math.sin(a) * v - (o.up ?? 0), pick(colors), o.s ?? 2, o.life ?? rnd(350, 650), o.g ?? 0, 0.95)
    }
  }

  /** 물리 사건 하나(내 몸에서) */
  event(e: Ev, now: number) {
    const x = e.x / 256
    const y = e.y / 256
    switch (e.k) {
      case 'jump':
        this.dust(x, y, 4, 0.8, 0.15)
        this.squash(now, 'jump', 1)
        break
      case 'land': {
        const k = Math.min(1, (e.d ?? 0) / 2400)
        this.dust(x, y, 4 + Math.round(k * 6), 0.8 + k, 0.3)
        this.squash(now, 'land', 0.4 + k * 0.6)
        break
      }
      case 'walljump': {
        const d = e.d ?? 1
        for (let i = 0; i < 6; i++) this.add('puff', x, y + rnd(-10, 10), -d * rnd(0.4, 1.2), rnd(-0.6, 0.2), pick(DUST), 2, rnd(250, 400), 0, 0.92)
        this.squash(now, 'jump', 0.8)
        break
      }
      case 'spring': {
        const d = e.d ?? 0
        const [cx, cy] = d === 0 ? [Math.floor(x / 24), Math.floor(y / 24)] : d === 2 ? [Math.floor(x / 24), Math.floor((y - 1) / 24)] : d === 1 ? [Math.floor((x - 1) / 24), Math.floor(y / 24)] : [Math.floor(x / 24), Math.floor(y / 24)]
        this.springs.set(cy * COLS + cx, now)
        this.burst(x, y, 8, STAR, 1.6, { k: 'star', life: 320 })
        this.squash(now, 'spring', 1)
        break
      }
      case 'launch':
        for (let i = 0; i < 10; i++) this.add('puff', x + rnd(-4, 4), y - rnd(0, 8), -(e.d ?? 1) * rnd(0.1, 0.8), rnd(0.1, 0.8), pick(SMOKE), 3, rnd(400, 700), 0, 0.93)
        this.burst(x, y - 10, 8, SPARK, 1.8, { life: 300 })
        this.squash(now, 'spring', 1)
        break
      case 'enter':
        this.dust(x, y, 5, 0.6, 0.4)
        break
      case 'portal':
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2
          this.add('star', x + Math.cos(a) * 10, y + Math.sin(a) * 14, Math.cos(a) * 0.4, Math.sin(a) * 0.4, pick(PORTALC), 2, rnd(300, 500), 0, 0.97)
        }
        break
      case 'crumble':
        for (let i = 0; i < 4; i++) this.add('dot', e.x * 24 + rnd(2, 22), e.y * 24 + 23, rnd(-0.2, 0.2), rnd(0, 0.4), pick(SAND), 2, 500, 0.06)
        break
      case 'trig':
        for (let i = 0; i < 5; i++) this.add('dot', e.x * 24 + 3 + i * 4, e.y * 24, rnd(-0.2, 0.2), -rnd(0.2, 0.6), '#e0584a', 1, 260, 0.03)
        break
    }
  }

  private squash(now: number, kind: 'land' | 'jump' | 'spring', k: number) {
    this.squashAt = now
    this.squashKind = kind
    this.squashK = k
  }

  /** 내 캐릭터 찌그러짐 배율 [가로, 세로] */
  bodyScale(now: number): [number, number] {
    const ms = now - this.squashAt
    if (ms > 180) return [1, 1]
    const f = 1 - ms / 180
    const a = f * f * this.squashK
    if (this.squashKind === 'land') return [1 + 0.22 * a, 1 - 0.2 * a]
    return [1 - 0.14 * a, 1 + 0.16 * a]
  }

  /** 스프링이 눌린 뒤 지난 ms(없으면 큰 값) */
  springMs(cx: number, cy: number, now: number): number {
    const at = this.springs.get(cy * COLS + cx)
    return at === undefined ? 1e9 : now - at
  }

  /** 벽에 미끄러지는 동안 손·발 자리에서 먼지 */
  slide(b: Body, now: number) {
    if (!b.slide || now - this.slideAt < 70) return
    this.slideAt = now
    const x = (b.x + b.touch * HW) / 256
    const y = b.y / 256 - rnd(4, H / 256 - 8)
    this.add('puff', x, y, -b.touch * rnd(0.1, 0.4), -rnd(0.1, 0.4), pick(DUST), 2, rnd(240, 360), 0, 0.92)
  }

  /** 무너지는 발판: 흔들리는 동안 모래가 흘러내리고, 사라지는 순간 조각이 쏟아진다 */
  crumbles(b: Body, placed: readonly Placed[], t: number) {
    for (const key of Object.keys(b.crumble)) {
      const id = Number(key)
      const el = t - b.crumble[id]
      const p = placed.find((q) => q.id === id)
      if (!p || el < 0) continue
      const cells = placedCells(p)
      if (el < CRUMBLE_DELAY) {
        if (Math.random() < 0.35) {
          const [cx, cy] = pick(cells)
          this.add('dot', cx * 24 + rnd(2, 22), cy * 24 + 23, rnd(-0.1, 0.1), rnd(0.1, 0.5), pick(SAND), 1 + (Math.random() < 0.3 ? 1 : 0), 420, 0.05)
        }
      } else if (!this.broke.has(id)) {
        this.broke.add(id)
        for (const [cx, cy] of cells) {
          for (let i = 0; i < 9; i++) {
            this.add('dot', cx * 24 + rnd(2, 22), cy * 24 + rnd(2, 22), rnd(-0.9, 0.9), rnd(-1.4, 0.2), pick(SAND), Math.random() < 0.5 ? 3 : 2, rnd(600, 900), 0.09, 0.99)
          }
          this.dust(cx * 24 + 12, cy * 24 + 20, 4, 0.8, 0.2)
        }
      }
    }
  }

  /** 다른 사람 자세가 바뀌면(공중 ↔ 땅) 먼지 */
  peer(seat: number, pose: number, x: number, y: number) {
    const prev = this.peerPose.get(seat)
    this.peerPose.set(seat, pose)
    if (prev === undefined || prev === pose) return
    const AIR = 2
    const FALL = 5
    const wasAir = prev === AIR || prev === FALL
    const isAir = pose === AIR || pose === FALL
    if (!wasAir && isAir) this.dust(x / 256, y / 256, 3, 0.7, 0.15)
    else if (wasAir && !isAir) this.dust(x / 256, y / 256, 5, 1, 0.25)
  }

  /** 죽음·골인·기권 연출 시작(좌석마다 한 번) */
  fate(seat: number, how: How, x: number, y: number, face: 1 | -1, now: number, h = H) {
    const was = this.fates.get(seat)
    // 시체는 밀려 움직인다(v13): 자리만 따라가고, 골에 닿으면(사후 골인) 골인 연출로 바꾼다
    if (was && !(how === 'goal' && was.how !== 'goal')) { if (CORPSE_FATES.has(was.how)) { was.x = x; was.y = y } return }
    this.fates.set(seat, { how, at: now, x, y, face })
    const px = x / 256
    const py = y / 256
    const mid = py - h / 512
    switch (how) {
      case 'goal':
        for (let i = 0; i < 36; i++) this.add('dot', px + rnd(-6, 6), py - rnd(10, 30), rnd(-1.6, 1.6), -rnd(1, 3.2), pick(CONFETTI), 2, rnd(900, 1500), 0.06, 0.985)
        this.burst(px, mid, 10, STAR, 1.4, { k: 'star', life: 500 })
        break
      case 'spike': case 'saw': case 'ball': case 'flip': case 'spin': case 'wreck': case 'trig': case 'door':
      case 'arrow': case 'stone': case 'prop': case 'bite': case 'bee': case 'crush': case 'icicle': case 'cart': case 'punch':
        this.burst(px, mid, 12, STAR, 2.2, { k: 'star', life: 420 })
        this.burst(px, mid, 8, ['#f27d5e', '#f59a7f', '#fff3c4'], 1.4, { life: 380 })
        break
      case 'bullet':
        this.burst(px, mid, 14, SPARK, 2.6, { life: 360 })
        for (let i = 0; i < 8; i++) this.add('puff', px + rnd(-6, 6), mid + rnd(-8, 8), rnd(-0.4, 0.4), -rnd(0.1, 0.5), pick(SMOKE), 3, rnd(500, 800), 0, 0.94)
        break
      case 'flame':
        for (let i = 0; i < 16; i++) this.add('puff', px + rnd(-7, 7), mid + rnd(-14, 14), rnd(-0.2, 0.2), -rnd(0.3, 0.9), pick(SMOKE), 3, rnd(700, 1100), -0.004, 0.97)
        this.burst(px, mid, 10, SPARK, 1.5, { life: 400 })
        break
      case 'hole':
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2
          this.add('star', px + Math.cos(a) * 18, mid + Math.sin(a) * 18, -Math.cos(a) * 0.9 - Math.sin(a) * 0.6, -Math.sin(a) * 0.9 + Math.cos(a) * 0.6, pick(VOIDC), 2, 520, 0, 0.97)
        }
        break
      case 'water':
        for (let i = 0; i < 22; i++) this.add('dot', px + rnd(-8, 8), py - h / 256 + 4, rnd(-1.3, 1.3), -rnd(1.2, 3), pick(WATER), 2, rnd(500, 800), 0.1, 0.99)
        break
      case 'quit': case 'time':
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2
          this.add('puff', px + Math.cos(a) * 6, mid + Math.sin(a) * 10, Math.cos(a) * 0.9, Math.sin(a) * 0.9 - 0.2, pick(['#ffffff', '#efe9f2', '#d7cfdc']), 3, rnd(450, 700), 0, 0.92)
        }
        break
      case 'fall':
        break
    }
  }

  /** 불탄 몸이 재로 부스러질 때(연출 중간에 한 번) */
  ash(x: number, y: number, h = H) {
    for (let i = 0; i < 26; i++) this.add('dot', x / 256 + rnd(-7, 7), y / 256 - rnd(0, h / 256), rnd(-0.4, 0.4), rnd(-0.6, 0.1), pick(ASH), 2, rnd(600, 1000), 0.05, 0.98)
  }

  /** 물속 거품 */
  bubble(x: number, y: number) {
    this.add('dot', x / 256 + rnd(-6, 6), y / 256, rnd(-0.1, 0.1), -rnd(0.3, 0.7), '#d8f2fb', 1, rnd(300, 600), -0.005, 0.99)
  }

  /** 폭탄(칸 좌표 가운데, 반지름 r칸) */
  explode(cx: number, cy: number, r: number) {
    const x = cx * 24 + 12
    const y = cy * 24 + 12
    const R = (r + 0.5) * 24
    this.add('ring', x, y, 0, 0, '#fff3c4', R, 360)
    this.burst(x, y, 24 + r * 12, SPARK, 2.4 + r, { life: 500 })
    for (let i = 0; i < 14 + r * 8; i++) this.add('puff', x + rnd(-R, R) * 0.6, y + rnd(-R, R) * 0.6, rnd(-0.6, 0.6), -rnd(0.2, 0.9), pick(SMOKE), 3, rnd(700, 1200), -0.003, 0.95)
    for (let i = 0; i < 10 + r * 6; i++) this.add('dot', x, y, rnd(-2.4, 2.4), -rnd(1, 3.5), pick(['#c8925a', '#a2703f', '#636779', '#8d91a3']), 3, rnd(700, 1000), 0.1, 0.99)
  }

  /** 시간을 now까지 흘린다 */
  update(now: number) {
    const dt = this.last === 0 ? 16.7 : Math.min(50, Math.max(0, now - this.last))
    this.last = now
    const k = dt / 16.7
    const out: P[] = []
    for (const p of this.ps) {
      p.age += dt
      if (p.age >= p.life) continue
      p.vy += p.g * k
      const d = Math.pow(p.drag, k)
      p.vx *= d
      p.vy *= d
      p.x += p.vx * k
      p.y += p.vy * k
      out.push(p)
    }
    this.ps = out
  }

  draw(g: CanvasRenderingContext2D) {
    g.save()
    for (const p of this.ps) {
      const f = p.age / p.life
      g.globalAlpha = f > 0.6 ? Math.max(0, (1 - f) / 0.4) : 1
      g.fillStyle = p.c
      const x = Math.round(p.x)
      const y = Math.round(p.y)
      if (p.k === 'star') {
        g.fillRect(x - 1, y, 3, 1)
        g.fillRect(x, y - 1, 1, 3)
      } else if (p.k === 'ring') {
        const r = p.s * (0.3 + 0.7 * Math.sqrt(f))
        const n = Math.max(12, Math.round(r * 1.6))
        g.globalAlpha = 1 - f
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2
          g.fillRect(Math.round(p.x + Math.cos(a) * r) - 1, Math.round(p.y + Math.sin(a) * r) - 1, 2, 2)
        }
      } else if (p.k === 'puff') {
        const s = Math.max(1, Math.round(p.s * (1 - f * 0.6)))
        g.fillRect(x - (s >> 1), y - (s >> 1), s, s)
      } else {
        g.fillRect(x, y, p.s, p.s)
      }
    }
    g.restore()
  }
}

/** 죽음 연출 한 장면: 몸 그림을 어디에 어떻게 그릴지(u) */
export type FatePose = { dx: number; dy: number; sx: number; sy: number; alpha: number; upside: boolean; char: boolean; hide: boolean }

/** 끝난 뒤 ms가 지났을 때의 몸 그림 */
export function fatePose(f: Fate, ms: number): FatePose {
  const base: FatePose = { dx: 0, dy: 0, sx: 1, sy: 1, alpha: 1, upside: false, char: false, hide: false }
  const s = ms / 1000
  switch (f.how) {
    case 'goal': {
      // 제자리에서 두 번 깡충
      const hop = Math.abs(Math.sin(Math.min(s, 0.9) * Math.PI * 2.2)) * 10 * Math.max(0, 1 - s / 0.9)
      return { ...base, dy: -hop }
    }
    case 'spike': case 'saw': case 'ball': case 'flip': case 'spin': case 'wreck': case 'trig': case 'bullet':
    case 'arrow': case 'stone': case 'prop': case 'bite': case 'bee': case 'icicle': case 'cart': case 'punch':
      // 시체(v13): 뒤집힌 채 그 자리에 남는다(튀어 오르고 밀리는 것은 물리가 옮긴다)
      return { ...base, upside: true }
    case 'door': case 'crush':
      return { ...base, sx: 1.45, sy: 0.22, alpha: s > 1 ? Math.max(0, 1 - (s - 1) / 0.5) : 1, hide: s > 1.5 }
    case 'flame':
      return { ...base, char: true, dy: 0, alpha: s < 0.7 ? 1 : 0, hide: s >= 0.7 }
    case 'hole': {
      const k = Math.max(0, 1 - s / 0.6)
      return { ...base, sx: k, sy: k, dy: -(1 - k) * 12, hide: k <= 0 }
    }
    case 'water':
      return { ...base, dy: Math.min(30, s * 40), alpha: Math.max(0, 1 - s / 0.9), hide: s > 0.9 }
    case 'fall':
      return { ...base, dy: 200 * s * s, hide: s > 1.5 }
    case 'quit': case 'time':
      return { ...base, hide: ms > 60 }
  }
}
