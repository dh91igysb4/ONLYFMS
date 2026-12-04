import { describe, expect, it } from 'vitest'
import { templateOf } from './floors.ts'
import { arrival, castArea, floorLabel, ladderDown } from './nav.ts'
import { newMine } from './state.ts'

describe('광산 화면 도우미', () => {
  it('사다리 내려가기: 처음 가는 층은 서버에 먼저 알린다', () => {
    expect(ladderDown(4, { ...newMine(), deepest: 4 }, 1)).toEqual({ go: 5, descend: true })
    expect(ladderDown(4, { ...newMine(), deepest: 9 }, 1)).toEqual({ go: 5, descend: false })
    expect(ladderDown(10, { ...newMine(), deepest: 10 }, 1)).toEqual({ blocked: '곡괭이 2단계가 필요해요' })
    expect(ladderDown(30, { ...newMine(), deepest: 30 }, 3)).toEqual({ blocked: '더 내려갈 수 없어요' })
  })
  it('호수 낚시는 cave로 보낸다', () => {
    expect(castArea('mine')).toBe('cave')
    expect(castArea('lake')).toBe('lake')
  })
  it('도착 자리', () => {
    expect(arrival(7, 'down')).toEqual(templateOf(7).up)
    expect(arrival(7, 'up')).toEqual(templateOf(7).down)
    expect(arrival(10, 'lift')).toEqual(templateOf(10).lift)
    expect(arrival(1, 'lift')).toEqual(templateOf(1).up)
  })
  it('층 이름', () => {
    expect(floorLabel(12)).toBe('광산 12층')
  })
})
