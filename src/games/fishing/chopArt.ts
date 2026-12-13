// 벌목 미니게임 그림(v51, 화면 전용). 밸리 픽셀 그림(1픽셀 = 그림 1칸)으로 작은 캔버스(CHOP_W × CHOP_H)에 정수 좌표로 그리고,
// 화면이 정수 배율로 키운다. 나무 색은 숲 나무 타일(sprites.ts TREE)과 같은 계열, 캐릭터는 각자 옷 입힌 밸리 캐릭터(도끼 든 옆모습).
import { drawSprite, drawSpriteData, type Sprite } from './sprites.ts'
import { branchAt, type Side } from './chopGame.ts'

export const CHOP_W = 112
export const CHOP_H = 144
/** 마디 높이(px) */
export const SEG_H = 12
const LOG_W = 18
const LOG_X = (CHOP_W - LOG_W) / 2
/** 맨 아래 마디 윗변 */
const BOTTOM_Y = 102
const GROUND_Y = 118

const sp = (palette: Record<string, string>, rows: string[]): Sprite => ({ w: rows[0].length, h: rows.length, rows, palette })

const BARK = { k: '#2a1a0e', b: '#7a4e30', B: '#5a3822', q: '#9a6a40', r: '#e2c48e', R: '#c49a5e' }
const LEAF = { k: '#1f3a2c', t: '#2f6b45', T: '#3f8a4f', L: '#5aa85a', h: '#8cc86c', ...{ b: BARK.b, B: BARK.B, q: BARK.q, w: BARK.k } }

/** 기둥 마디 둘(결·옹이 자리가 달라 쌓으면 이어진 나무처럼 보인다). 맨 아래 줄은 마디 사이 어두운 금 */
const LOG_A = sp(BARK, [
  'kqbbqbbbbbbqbbBBBk',
  'kqbbqbbbBbbqbbBBBk',
  'kqbbbbbbBbbqbbBBBk',
  'kqbbqbbbBbbbbbBBBk',
  'kqbbqbbbbbbqbbBBBk',
  'kqbbqbbkkbbqbbBBBk',
  'kqbbqbkBBkbqbbBBBk',
  'kqbbbbbkkbbqbbBBBk',
  'kqbbqbbbbbbbbbBBBk',
  'kqbbqbbbBbbqbbBBBk',
  'kqbbqbbbBbbqbbBBBk',
  'kBqbBbbBbbBbbBBBBk',
])
const LOG_B = sp(BARK, [
  'kqbbbbqbbbbbbqBBBk',
  'kqbbbbqbbBbbbqBBBk',
  'kqbbbbqbbBbbbbBBBk',
  'kqbbbbbbbBbbbqBBBk',
  'kqbbbbqbbbbbbqBBBk',
  'kqbbbbqbbbbbbqBBBk',
  'kqbBbbqbbbbbbqBkBk',
  'kqbBbbbbbbbbbqBkBk',
  'kqbbbbqbbbbbbqBBBk',
  'kqbbbbqbbBbbbbBBBk',
  'kqbbbbqbbBbbbqBBBk',
  'kBbbBbbBqbbBbbBBBk',
])
/** 오른쪽으로 뻗은 가지(기둥 오른쪽 변에 붙인다, 왼쪽은 뒤집기). 굵은 가지 끝에 잎 뭉치 */
const BRANCH = sp(LEAF, [
  '..............kkkkk.....',
  '...........kkkLLLLTkk...',
  '..........kTLhhLLTTTTk..',
  '.........kTLhhLLTTTTttk.',
  '........kTLLhLTTTTkTttk.',
  '........ktTLLTTTTTTTttk.',
  'wwwww...kttTTTTTTTTttk..',
  'qqqqbwwwwkttTTTTkttkk...',
  'bbbbbbbbbbwkttttkk......',
  'bbbbbbbbbBBwkkkk........',
  'BBBBBBBBBBw.............',
  'wwwwwwwwww..............',
])
/** 밑동: 뿌리가 땅으로 퍼진다 */
const BASE = sp({ ...BARK, g: '#4f8f34', x: '#1f2a1c55' }, [
  '......kqbbqbbbbbbqbbBBBk......',
  '.....kqbbbqbbbbbbqbbBBBBk.....',
  '....kqbbbbqbbbbbbqbbBBBBBk....',
  '..kkqbbbkqbbbbbbbqbkBBBBBkk...',
  '.kqbbbkk.kqbbbbbbk.kkBBBBBBk..',
  'kqbbkk....kkkkkkk....kkBBBBBk.',
  'xkkkxxxxxxxxxxxxxxxxxxxxkkkkxx',
])
/** 잘린 면(날아가는 토막 위에) */
const CUT_FACE = sp(BARK, ['krrRrrRrrrRrrRrrrk'])
/** 멈칫 별(노랑) */
const STAR = sp({ y: '#ffd36a', Y: '#fff3d0', k: '#2a2135' }, ['..k..', '.kyk.', 'kyYyk', '.kyk.', '..k..'])

/** 맨 아래 마디가 기둥 아래(k = 지금까지 벤 횟수)부터 몇 칸 위에 있는지와 함께 그릴 상태 */
export type ChopPose = 'idle' | 'raise' | 'strike'
export type ChopFly = { side: Side; born: number; k: number }
export type ChopDraw = {
  seed: number
  /** 벤 횟수(맨 아래 마디 번호) */
  cuts: number
  /** 캐릭터가 선 쪽(0 왼쪽, 1 오른쪽) */
  side: Side
  pose: ChopPose
  /** 0..1, 방금 벤 뒤 기둥이 내려앉는 중이면 1에서 0으로 */
  drop: number
  /** 멈칫 중이면 true(별·붉은 깜빡임) */
  stunned: boolean
  /** 날아가는 토막(벤 쪽 반대로) */
  flies: readonly ChopFly[]
  /** ms(애니메이션 시계) */
  now: number
  /** 캐릭터 옆모습 그림: idle·raise·strike(오른쪽을 본다) */
  hero: Record<ChopPose, Sprite>
}

const FLY_MS = 320

/** 배경: 하늘·먼 숲·풀밭 */
function drawBack(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#a9d8e6'
  ctx.fillRect(0, 0, CHOP_W, CHOP_H)
  ctx.fillStyle = '#c9ebf2'
  ctx.fillRect(0, 0, CHOP_W, 20)
  // 구름 두 조각
  ctx.fillStyle = '#ffffff'
  for (const [x, y] of [[10, 14], [74, 28]] as const) {
    ctx.fillRect(x + 2, y, 14, 3)
    ctx.fillRect(x, y + 2, 20, 3)
    ctx.fillRect(x + 6, y - 2, 6, 2)
  }
  // 먼 숲: 숲 나무 타일을 뒤에 줄지어 세운다
  for (let i = -1; i < 8; i++) drawSprite(ctx, 'tile-tree', i * 15 + (i % 2 ? 4 : 0), GROUND_Y - 32 + (i % 2 ? -4 : 0), 1)
  for (let x = 0; x < CHOP_W; x += 16) for (let y = GROUND_Y; y < CHOP_H; y += 16) drawSprite(ctx, 'tile-grass', x, y, 1)
}

/** 한 장면 */
export function drawChop(ctx: CanvasRenderingContext2D, d: ChopDraw): void {
  ctx.imageSmoothingEnabled = false
  drawBack(ctx)
  // 기둥: 맨 아래 마디(cuts)부터 화면 위까지. 막 벴으면 한 칸 위에서 내려앉는다
  const lift = Math.round(d.drop * SEG_H)
  for (let i = 0; BOTTOM_Y - i * SEG_H - lift > -SEG_H; i++) {
    const k = d.cuts + i
    const y = BOTTOM_Y - i * SEG_H - lift
    drawSpriteData(ctx, k % 2 ? LOG_B : LOG_A, LOG_X, y, 1)
    const b = branchAt(d.seed, k)
    if (b === 1) drawSpriteData(ctx, BRANCH, LOG_X + LOG_W - 1, y - 1, 1)
    else drawSpriteData(ctx, BRANCH, LOG_X + 1 - BRANCH.w, y - 1, 1, { flipX: true })
  }
  drawSpriteData(ctx, BASE, LOG_X - 6, BOTTOM_Y + SEG_H, 1)
  // 날아가는 토막: 벤 쪽 반대로 밀려 나가며 살짝 떠오르고 사라진다
  for (const f of d.flies) {
    const t = (d.now - f.born) / FLY_MS
    if (t < 0 || t >= 1) continue
    const dir = f.side === 0 ? 1 : -1
    const x = Math.round(LOG_X + dir * (6 + t * 70))
    const y = Math.round(BOTTOM_Y - 10 * t + 30 * t * t)
    ctx.globalAlpha = 1 - t * t
    drawSpriteData(ctx, f.k % 2 ? LOG_B : LOG_A, x, y, 1)
    drawSpriteData(ctx, CUT_FACE, x, y, 1)
    ctx.globalAlpha = 1
  }
  // 캐릭터: 기둥 옆에 서서 기둥을 본다(왼쪽에 서면 오른쪽을 보고, 오른쪽에 서면 뒤집는다)
  const hero = d.hero[d.pose]
  const hx = d.side === 0 ? LOG_X - hero.w - 1 : LOG_X + LOG_W + 1
  const hy = GROUND_Y + 4 - hero.h
  drawSpriteData(ctx, hero, hx, hy, 1, { flipX: d.side === 1 })
  if (d.stunned) {
    // 머리 위를 도는 별 셋
    for (let i = 0; i < 3; i++) {
      const a = d.now / 160 + (i * Math.PI * 2) / 3
      drawSpriteData(ctx, STAR, Math.round(hx + 5 + Math.cos(a) * 7), Math.round(hy - 6 + Math.sin(a) * 2), 1)
    }
    // 잘못 친 가지 마디에 붉은 깜빡임
    if (Math.floor(d.now / 90) % 2 === 0) {
      ctx.fillStyle = '#ff6a4a66'
      ctx.fillRect(LOG_X, BOTTOM_Y - lift, LOG_W, SEG_H)
    }
  }
}

export const CHOP_FLY_MS = FLY_MS
