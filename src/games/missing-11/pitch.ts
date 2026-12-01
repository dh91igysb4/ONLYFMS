// 경기장 배치·골키퍼 색 (설계 §6). 화면 전용 순수 함수.
import type { SlotCode } from './data.ts'

type Pt = { x: number; y: number }

/**
 * 자리 코드마다 고정 좌표. 0~1, y=0이 상대 골대 쪽(공격수 위, GK 아래).
 * 아래에서 위로 공격하는 팀을 뒤에서 보므로 R 자리는 오른쪽(x 큼).
 * 줄: GK .92 · 수비 .745–.78 · 윙백 .62 · 수비형 .61 · 중앙 .46 · 공격형 .31 · 윙 .21 · 투톱 .12 · 원톱 .08
 */
const SPOT: Record<SlotCode, Pt> = {
  GK: { x: 0.5, y: 0.92 },
  RB: { x: 0.89, y: 0.745 },
  RCB: { x: 0.7, y: 0.78 },
  CB: { x: 0.5, y: 0.78 },
  LCB: { x: 0.3, y: 0.78 },
  LB: { x: 0.11, y: 0.745 },
  RWB: { x: 0.9, y: 0.62 },
  LWB: { x: 0.1, y: 0.62 },
  RDM: { x: 0.67, y: 0.62 },
  CDM: { x: 0.5, y: 0.62 },
  LDM: { x: 0.33, y: 0.62 },
  RM: { x: 0.89, y: 0.46 },
  RCM: { x: 0.69, y: 0.47 },
  CM: { x: 0.5, y: 0.47 },
  LCM: { x: 0.31, y: 0.47 },
  LM: { x: 0.11, y: 0.46 },
  RAM: { x: 0.7, y: 0.31 },
  CAM: { x: 0.5, y: 0.31 },
  LAM: { x: 0.3, y: 0.31 },
  RW: { x: 0.88, y: 0.21 },
  LW: { x: 0.12, y: 0.21 },
  RF: { x: 0.69, y: 0.12 },
  CF: { x: 0.5, y: 0.1 },
  LF: { x: 0.31, y: 0.12 },
  ST: { x: 0.5, y: 0.08 },
}

export function layout(slots: SlotCode[]): Pt[] {
  return slots.map((s) => ({ ...(SPOT[s] ?? { x: 0.5, y: 0.5 }) }))
}

// 골키퍼 셔츠 후보(실제 GK 유니폼에 흔한 색). 팀 셔츠와 가장 먼 색을 고른다.
const GK_SHIRTS = ['#1fb84a', '#f2d400', '#ff7a1a', '#8e3fd6', '#14b8d4', '#e83f8a', '#222222']

function rgb(hex: string): [number, number, number] {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1] ?? '808080'
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

// 사람 눈에 가까운 가중 거리("redmean")
function dist(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  const rm = (r1 + r2) / 2
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2)
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** 팀 셔츠색과 대비되는 GK [셔츠, 등번호] */
export function gkKit(kit: [string, string]): [string, string] {
  let best = GK_SHIRTS[0]
  for (const c of GK_SHIRTS) if (dist(c, kit[0]) > dist(best, kit[0])) best = c
  return [best, luminance(best) > 0.4 ? '#111111' : '#ffffff']
}
