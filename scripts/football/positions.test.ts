// 포지션 보충 (positions.ts)
import { describe, expect, test } from 'vitest'
import { applyManualPositions, infoboxPosition } from './positions.ts'

describe('infoboxPosition', () => {
  test('first_link_label_of_position_field', () => {
    const t = `{{Infobox football biography
| name = Kevin De Bruyne
| position = [[Midfielder#Attacking midfielder|Attacking midfielder]], [[Midfielder#Central midfielder|central midfielder]]
| currentclub = [[SSC Napoli|Napoli]]
}}`
    expect(infoboxPosition(t)).toBe('Attacking midfielder')
  })
  test('link_without_label_plain_text_and_nowrap', () => {
    expect(infoboxPosition('|position=[[Goalkeeper (association football)]]')).toBe('Goalkeeper')
    expect(infoboxPosition('| position = Centre-back<br>Right-back')).toBe('Centre-back')
    expect(infoboxPosition('| position = {{nowrap|[[Forward (association football)#Centre-forward|Striker]]}}')).toBe('Striker')
    expect(infoboxPosition('| position = {{hlist|[[Left winger]]|[[Forward (association football)|forward]]}}')).toBe('Left winger')
    expect(infoboxPosition('| name = X\n| height = 1.8 m')).toBe('')
  })
})

describe('applyManualPositions', () => {
  test('fills_only_blank_positions', () => {
    const players = [
      { id: 'Q1', position: '', position_detail: '' },
      { id: 'Q2', position: 'FW', position_detail: 'ST' },
    ]
    const n = applyManualPositions(players, [
      { player_id: 'Q1', position: 'MF', position_detail: 'AM' },
      { player_id: 'Q2', position: 'DF', position_detail: '' },
    ])
    expect(n).toBe(1)
    expect(players).toEqual([{ id: 'Q1', position: 'MF', position_detail: 'AM' }, { id: 'Q2', position: 'FW', position_detail: 'ST' }])
  })
})
