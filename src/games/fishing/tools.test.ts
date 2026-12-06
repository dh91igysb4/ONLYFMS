import { describe, expect, it } from 'vitest'
import { encodeSwing, heldOf, parseSwing, swingPhase, swings, TOOLS, toolFor, withHeld } from './tools.ts'
import { normalizeOutfit } from './outfit.ts'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import { parseShow } from './show.ts'

describe('도구 모듈', () => {
  it('대상별 도구', () => {
    expect(toolFor({ kind: 'fish', spot: 'pier' })).toBe('rod')
    expect(toolFor({ kind: 'drill' })).toBe('rod')
    expect(toolFor({ kind: 'node', id: 'x', res: 'tree' })).toBe('axe')
    expect(toolFor({ kind: 'node', id: 'x', res: 'timber' })).toBe('axe')
    for (const res of ['rock', 'iron', 'crystal', 'goldOre', 'gem'] as const) expect(toolFor({ kind: 'node', id: 'x', res })).toBe('pick')
    expect(toolFor({ kind: 'farm', id: 'bed-3' })).toBe('shovel')
    expect(toolFor({ kind: 'farm', id: 'storage' })).toBeNull()
    expect(toolFor({ kind: 'shop' })).toBeNull()
    expect(toolFor(null)).toBeNull()
  })
  it('휘두르기 박자', () => {
    expect([0, 149, 150, 299, 300, -1].map(swingPhase)).toEqual(['raise', 'raise', 'strike', 'strike', null, null])
    expect(TOOLS.filter((t) => swings(t.id)).map((t) => t.id)).toEqual(['axe', 'pick'])
    expect(TOOLS.map((t) => `${t.key}${t.name}`)).toEqual(['1낚싯대', '2도끼', '3곡괭이', '4삽'])
  })
  it('들고 있는 도구 전송: rod는 붙이지 않고, 모르는 값은 rod', () => {
    expect(withHeld(DEFAULT_OUTFIT, 'rod')).toEqual(DEFAULT_OUTFIT)
    expect(heldOf(JSON.parse(JSON.stringify(withHeld(DEFAULT_OUTFIT, 'axe'))))).toBe('axe')
    for (const bad of [null, 'axe', {}, { held: 'sword' }, { held: 3 }]) expect(heldOf(bad)).toBe('rod')
    expect(normalizeOutfit(withHeld(DEFAULT_OUTFIT, 'pick'))).toEqual(DEFAULT_OUTFIT) // 옷 해석은 held를 무시
  })
  it('휘두르기 show', () => {
    expect(parseSwing(encodeSwing('axe'))).toBe('axe')
    expect(parseSwing(encodeSwing('pick'))).toBe('pick')
    for (const bad of [undefined, '', 'w:', 'w:rod', 'w:sword', 'b:x:1:0']) expect(parseSwing(bad)).toBeNull()
    expect(parseShow(encodeSwing('axe'))).toBeNull() // 자랑·이모트 해석은 w:를 무시
  })
})
