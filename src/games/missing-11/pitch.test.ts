import { describe, expect, test } from 'vitest'
import { MATCHES, type SlotCode } from './data.ts'
import { NAME_MAX, ROW_BAND, gkKit, layout, longestChunk, nameWidths } from './pitch.ts'

const CODES: SlotCode[] = [
  'GK', 'RB', 'RWB', 'RCB', 'CB', 'LCB', 'LB', 'LWB', 'RDM', 'CDM', 'LDM', 'RM', 'RCM', 'CM', 'LCM', 'LM',
  'RAM', 'CAM', 'LAM', 'RW', 'LW', 'RF', 'CF', 'LF', 'ST',
]

const FIXTURES: SlotCode[][] = [
  ['GK', 'RB', 'RCB', 'LCB', 'LB', 'RM', 'RCM', 'LCM', 'LM', 'RF', 'LF'],
  ['GK', 'RCB', 'CB', 'LCB', 'RWB', 'RCM', 'CM', 'LCM', 'LWB', 'RF', 'LF'],
  ['GK', 'RB', 'RCB', 'LCB', 'LB', 'RCM', 'LCM', 'RW', 'CAM', 'LW', 'ST'],
]

describe('missing-11 pitch', () => {
  test('모든 코드에 좌표', () => {
    expect(CODES).toHaveLength(25)
    for (const c of CODES) {
      const [p] = layout([c])
      expect(p.x, c).toBeGreaterThanOrEqual(0)
      expect(p.x, c).toBeLessThanOrEqual(1)
      expect(p.y, c).toBeGreaterThanOrEqual(0)
      expect(p.y, c).toBeLessThanOrEqual(1)
    }
  })

  test('방향: 공격수 위, GK 아래, 오른쪽 선수는 오른쪽', () => {
    const [gk, st, rb, lb] = layout(['GK', 'ST', 'RB', 'LB'])
    expect(st.y).toBeLessThan(gk.y)
    expect(rb.x).toBeGreaterThan(lb.x)
  })

  test('데이터의 모든 팀 배치에서 두 선수 사이 거리 ≥ 0.12', () => {
    const teams = MATCHES.length > 0 ? MATCHES.flatMap((m) => [m.home, m.away]).map((t) => t.players.map((p) => p.slot)) : FIXTURES
    for (const slots of [...teams, ...FIXTURES]) {
      const pts = layout(slots)
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++) {
          const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)
          expect(d, `${slots[i]}–${slots[j]} in ${slots.join(',')}`).toBeGreaterThanOrEqual(0.12)
        }
    }
  })

  test('같은 코드·ST+CF가 한 팀에 있어도 벌려 놓는다', () => {
    for (const slots of [['GK', 'ST', 'CF'], ['GK', 'CB', 'CB', 'CB'], ['GK', 'LB', 'LB', 'LB'], ['GK', 'CM', 'CM']] as SlotCode[][]) {
      const pts = layout(slots)
      for (let i = 0; i < pts.length; i++) {
        expect(pts[i].x).toBeGreaterThanOrEqual(0)
        expect(pts[i].x).toBeLessThanOrEqual(1)
        for (let j = i + 1; j < pts.length; j++)
          expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y), slots.join()).toBeGreaterThanOrEqual(0.12)
      }
    }
  })

  // 화면(390px, 경기장 약 366px)에서 이름 칸: 같은 줄 이웃과 겹치지 않고, 가장 긴 덩어리가 7px 이상 글자로 들어간다.
  // Game.tsx의 글자 크기 식 min(10px, (너비 − 6px) / (longestChunk × 0.68))과 같은 가정
  test('실제 데이터에서 이름 칸이 겹치지 않고 글자가 7px 이상', () => {
    const PITCH_PX = 366
    for (const t of MATCHES.flatMap((m) => [m.home, m.away])) {
      const pts = layout(t.players.map((p) => p.slot))
      const w = nameWidths(pts)
      for (let i = 0; i < pts.length; i++) {
        expect(w[i]).toBeLessThanOrEqual(NAME_MAX)
        expect(pts[i].x - w[i] / 2, `${t.name} ${t.players[i].shirtName}`).toBeGreaterThanOrEqual(-1e-9)
        expect(pts[i].x + w[i] / 2, `${t.name} ${t.players[i].shirtName}`).toBeLessThanOrEqual(1 + 1e-9)
        for (let j = i + 1; j < pts.length; j++) {
          if (Math.abs(pts[i].y - pts[j].y) >= ROW_BAND) continue
          expect(w[i] / 2 + w[j] / 2, `${t.name} ${t.players[i].shirtName}–${t.players[j].shirtName}`).toBeLessThan(Math.abs(pts[i].x - pts[j].x))
        }
        const len = longestChunk(t.players[i].shirtName)
        const font = Math.min(10, (w[i] * PITCH_PX - 6) / (len * 0.68))
        expect(font, `${t.name} ${t.players[i].shirtName}`).toBeGreaterThanOrEqual(7)
      }
    }
  })

  test('longestChunk: 공백과 - 뒤에서 나눈다', () => {
    expect(longestChunk('VAN BRONCKHORST')).toBe(11)
    expect(longestChunk('ALEXANDER-ARNOLD')).toBe(10)
    expect(longestChunk("D'TREZE-GUET")).toBe(8)
    // 정규식 lookbehind 없이도 이전과 같은 덩어리(- 는 앞 덩어리에 붙는다)
    expect(longestChunk('OXLADE-CHAMBERLAIN')).toBe(11)
    expect(longestChunk('A-B-CDE FG')).toBe(3)
  })

  test('gkKit은 팀 셔츠와 다른 색', () => {
    const kits = MATCHES.length > 0 ? MATCHES.flatMap((m) => [m.home.kit, m.away.kit]) : []
    for (const kit of [...kits, ['#ffffff', '#000000'], ['#000000', '#ffffff'], ['#ffff00', '#000000'], ['#00a000', '#ffffff']] as [string, string][]) {
      const gk = gkKit(kit)
      expect(gk[0].toLowerCase(), kit.join()).not.toBe(kit[0].toLowerCase())
      expect(gk[0]).toMatch(/^#[0-9a-f]{6}$/i)
      expect(gk[1]).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })
})
