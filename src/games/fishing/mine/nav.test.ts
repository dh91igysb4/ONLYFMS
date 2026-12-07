import { describe, expect, it } from 'vitest'
import { templateOf } from './floors.ts'
import { MINE_DOOR_FRONT, arrival, castArea, digNote, dugToday, floorLabel, floorHeader, descendAction, ladderDown, ladderUp } from './nav.ts'
import { newMine } from './state.ts'

describe('광산 화면 도우미', () => {
  it('사다리 내려가기: 처음 가는 층은 서버에 먼저 알린다', () => {
    expect(ladderDown(3, { ...newMine(), deepest: 3 }, 1)).toEqual({ go: 4, descend: true })
    expect(ladderDown(3, { ...newMine(), deepest: 5 }, 1)).toEqual({ go: 4, descend: false })
    expect(ladderDown(5, { ...newMine(), deepest: 5 }, 1)).toEqual({ blocked: '곡괭이 2단계가 필요해요' })
    expect(ladderDown(10, { ...newMine(), deepest: 10 }, 2)).toEqual({ blocked: '곡괭이 3단계가 필요해요' })
    expect(ladderDown(15, { ...newMine(), deepest: 15 }, 3)).toEqual({ blocked: '더 내려갈 수 없어요' })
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
    expect(floorLabel(12)).toBe('폐광 12층')
  })
  it('사다리 올라가기: 1층은 동굴 갱도 입구 앞, 아니면 위층 아래 사다리 앞', () => {
    expect(ladderUp(1)).toEqual({ area: 'cave', entry: MINE_DOOR_FRONT })
    expect(ladderUp(8)).toEqual({ area: 'mine', floor: 7, entry: templateOf(7).down })
  })
  it('오늘 캔 바위: 날짜가 오늘(KST)일 때만', () => {
    // 2026-12-04 15:30 UTC = 2026-12-05 00:30 KST
    const now = Date.UTC(2026, 11, 4, 15, 30)
    expect(dugToday({ ...newMine(), gathered: { day: '2026-12-05', ids: ['f1r0'] } }, now)).toEqual(['f1r0'])
    expect(dugToday({ ...newMine(), gathered: { day: '2026-12-04', ids: ['f1r0'] } }, now)).toEqual([])
    expect(dugToday(null, now)).toEqual([])
  })
  it('캐기 알림', () => {
    expect(digNote({ mat: 'iron', n: 3 })).toBe('철 +3')
    expect(digNote({ gem: 'amethyst' })).toBe('자수정!')
  })
  it('머리글 층 이름: 광산 층에서만', () => {
    expect(floorHeader('mine', 12)).toBe('폐광 12층')
    expect(floorHeader('cave', 12)).toBeNull()
  })
})

describe('descendAction', () => {
  it('서버 mineDescend는 내려가는 출발 층을 받는다(목적지보다 1 작다)', () => {
    expect(descendAction({ go: 5 })).toEqual({ type: 'mineDescend', floor: 4 })
    expect(descendAction({ go: 2 })).toEqual({ type: 'mineDescend', floor: 1 })
  })
})
