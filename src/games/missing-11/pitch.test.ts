import { describe, expect, test } from 'vitest'
import { MATCHES, type SlotCode } from './data.ts'
import { gkKit, layout } from './pitch.ts'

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
