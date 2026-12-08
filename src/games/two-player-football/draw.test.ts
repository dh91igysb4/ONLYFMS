import { describe, expect, test } from 'vitest'
import { mix, powerColor } from './draw.ts'

describe('draw helpers', () => {
  test('mix_colors', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('rgb(128,128,128)')
    expect(mix('#ff0000', '#000000', 0)).toBe('rgb(255,0,0)')
  })

  test('power_color_ramps', () => {
    expect(powerColor(0)).toBe('rgb(80,220,70)')
    expect(powerColor(1)).toBe('rgb(255,70,70)')
    expect(powerColor(5)).toBe(powerColor(1))
  })
})
