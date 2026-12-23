import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { AimFields } from './AimFields.tsx'
import { reticleArt } from './reticle.ts'
import { DEFAULTS, sanitize } from './sens.ts'
import type { Settings } from './sens.ts'

const base: Settings = { ...DEFAULTS, crosshair: 'crosshairs', xThick: 1, xLen: 5, xGap: 3, xDotSize: 0, xOutOp: 0 }

describe('조준선 모양', () => {
  it('외곽선·점이 없으면 팔은 중앙 간격에서 시작해 길이만큼 간다', () => {
    const a = reticleArt(base, 1080)
    expect(a.lines).toContain('M3.5 -0.5H8.5V0.5H3.5Z')
    expect(a.linesOutline).toBe('')
    expect(a.dot).toBe('')
  })
  it('외곽선 두께 1·이동 1은 선 바로 바깥 1픽셀, 이동 0은 선 위에 겹친다', () => {
    expect(reticleArt({ ...base, xOutOp: 100 }, 1080).linesOutline).toContain('M3.5 -1.5H10.5V1.5H3.5ZM4.5 -0.5H9.5V0.5H4.5Z')
    expect(reticleArt({ ...base, xThick: 4, xOutOp: 100, xOutShift: 0 }, 1080).linesOutline).toContain('M3 -2H8V2H3ZM4 -1H7V1H4Z')
  })
  it('원의 반지름은 중앙 간격이고, 원형 및 십자선은 원 바깥에서 팔이 나온다', () => {
    expect(reticleArt({ ...base, crosshair: 'circle', xGap: 20 }, 1080).lines).toContain('A20 20')
    expect(reticleArt({ ...base, crosshair: 'both', xGap: 20 }, 1080).lines).toContain('M21.5 -0.5H26.5')
  })
  it('해상도에 맞게 크기 조정: 1440p에서는 1080p의 4/3배, 끄면 그대로', () => {
    const s = { ...base, crosshair: 'dot' as const, xDotSize: 6 }
    expect(reticleArt(s, 1440).dot).toContain('A4 4')
    expect(reticleArt({ ...s, xScale: false }, 1440).dot).toContain('A3 3')
  })
  it('점 종류는 저마다 다른 모양이다', () => {
    const d = (['circle', 'ring', 'square', 'triangle', 'cross', 'heart'] as const).map((t) => reticleArt({ ...base, crosshair: 'dot', xDotSize: 8, xDotType: t }, 1080).dot)
    expect(new Set(d).size).toBe(6)
  })
})

describe('조준선 설정 저장', () => {
  it('옛 설정(점·십자)은 비슷한 모양으로 옮기고 색을 지킨다', () => {
    expect(sanitize({ crosshair: 'dot', color: '#ff4d4d' })).toMatchObject({ crosshair: 'dot', color: '#ff4d4d', xDotSize: 4 })
    expect(sanitize({ crosshair: 'cross' })).toMatchObject({ crosshair: 'crosshairs', xThick: 2, xLen: 7, xGap: 0, xDotSize: 0 })
  })
  it('범위 밖·틀린 값은 바로잡고, 바로잡은 값은 다시 바뀌지 않는다', () => {
    const s = sanitize({ crosshair: 'x', color: 'red', xThick: -1, xOp: 500, xDotType: 'star' })
    expect(s).toMatchObject({ crosshair: 'dot', color: DEFAULTS.color, xThick: 0, xOp: 100, xDotType: 'circle' })
    expect(sanitize(s)).toEqual(s)
  })
  it('종류에 맞는 항목만 보이고, 바꾸면 값이 들어간다', () => {
    let last = DEFAULTS
    function Host() {
      const [s, setS] = useState(DEFAULTS)
      last = s
      return <AimFields s={s} set={(k, v) => setS((o) => ({ ...o, [k]: v }))} spray={false} custom={false} />
    }
    render(<Host />)
    expect(screen.queryByLabelText('십자선 길이')).toBeNull()
    fireEvent.change(screen.getByLabelText('조준선 종류'), { target: { value: 'both' } })
    fireEvent.change(screen.getByLabelText('십자선 길이'), { target: { value: '7.5' } })
    fireEvent.change(screen.getByLabelText('중앙 간격'), { target: { value: '20' } })
    expect(last).toMatchObject({ crosshair: 'both', xLen: 7.5, xGap: 20 })
  })
})
