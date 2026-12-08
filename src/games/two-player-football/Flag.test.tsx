import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { TEAMS } from './teams.ts'
import { Flag, hasFlag } from './Flag.tsx'

describe('Flag', () => {
  it('every_team_has_a_flag', () => {
    for (const t of TEAMS) expect(hasFlag(t.id), t.id).toBe(true)
  })
  it('renders_svg_for_team', () => {
    const { container } = render(<Flag id="kor" />)
    const svg = container.querySelector('svg[data-flag="kor"]')
    expect(svg).not.toBeNull()
    expect(svg!.querySelectorAll('rect,circle,path,polygon').length).toBeGreaterThan(3)
  })
  it('unknown_id_renders_nothing', () => {
    const { container } = render(<Flag id="zzz" />)
    expect(container.firstChild).toBeNull()
  })
})
