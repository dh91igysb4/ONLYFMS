import { describe, expect, it } from 'vitest'
import { MINE_DOOR_FRONT, bombNote, castArea, energyText, exitNote, floorHeader, floorLabel, hitNote, hitResultNote } from './nav.ts'

describe('광산 화면 도우미', () => {
  it('호수 낚시는 cave로 보낸다', () => {
    expect(castArea('mine')).toBe('cave')
    expect(castArea('lake')).toBe('lake')
  })
  it('층 이름·머리글(광산 층에서만)', () => {
    expect(floorLabel(12)).toBe('폐광 12층')
    expect(floorHeader('mine', 12)).toBe('폐광 12층')
    expect(floorHeader('cave', 12)).toBeNull()
  })
  it('입구 앞 칸', () => {
    expect(MINE_DOOR_FRONT).toEqual({ tx: 20, ty: 2, facing: 'up' })
  })
  it('곡괭이질 알림: 재료·보석·없음', () => {
    expect(hitNote([{ mat: 'iron', n: 2 }])).toBe('철 +2')
    expect(hitNote([{ gem: 'amethyst' }])).toBe('자수정!')
    expect(hitNote([{ mat: 'stone', n: 2 }, { mat: 'iron', n: 1 }])).toBe('돌 +2 · 철 +1')
    expect(hitNote([{ mat: 'stone', n: 1 }, { gem: 'ruby' }])).toBe('돌 +1 · 루비!')
    expect(hitNote([])).toBeNull()
  })
  it('깨진 곡괭이질 알림: 가방이 넘치면 버렸다는 안내를 붙인다', () => {
    expect(hitResultNote({ got: [{ mat: 'stone', n: 1 }], lost: false })).toBe('돌 +1')
    expect(hitResultNote({ got: [], lost: false })).toBeNull()
    expect(hitResultNote({ got: [{ mat: 'iron', n: 1 }], lost: true })).toBe('철 +1 (가방이 가득 차서 일부를 버렸습니다)')
    expect(hitResultNote({ got: [], lost: true })).toBe('가방이 가득 차서 버렸습니다')
  })
  it('폭탄 알림: 재료 합계·빈손·버림', () => {
    expect(bombNote({ got: { mats: { stone: 7, iron: 3 }, gems: {} }, lost: false })).toBe('돌 +7 · 철 +3')
    expect(bombNote({ got: { mats: { stone: 2 }, gems: { ruby: 1, amethyst: 2 } }, lost: false })).toBe('돌 +2 · 자수정 +2 · 루비 +1')
    expect(bombNote({ got: { mats: {}, gems: {} }, lost: false })).toBe('아무것도 없었습니다')
    expect(bombNote({ got: { mats: { stone: 1 }, gems: {} }, lost: true })).toBe('돌 +1 (가방이 가득 차서 일부를 버렸습니다)')
    expect(bombNote({ got: { mats: {}, gems: {} }, lost: true })).toBe('아무것도 없었습니다 (가방이 가득 차서 일부를 버렸습니다)')
  })
  it('출구 알림', () => {
    expect(exitNote({ tx: 1, ty: 1, kind: 'ladder', to: 4 }, 3)).toBe('사다리가 나왔습니다')
    // 구멍은 떨어지는 층 수(도착 층 7 − 지금 층 4)
    expect(exitNote({ tx: 1, ty: 1, kind: 'hole', to: 7 }, 4)).toBe('구멍이 나왔습니다! 3층 아래로 떨어집니다')
  })
  it('체력 글', () => {
    expect(energyText(87.6, 300)).toBe('체력 87/300')
    expect(energyText(0, 360)).toBe('체력 0/360')
  })
})
