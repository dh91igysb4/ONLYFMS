import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { TEAMS } from './teams.ts'
import { Flag, flagSrc } from './Flag.tsx'

describe('Flag', () => {
  it('every_team_has_a_flag_file', () => {
    for (const t of TEAMS) expect(existsSync(`public${flagSrc(t.id)}`), t.id).toBe(true)
  })
  it('renders_img_for_team', () => {
    const { container } = render(<Flag id="kor" />)
    expect(container.querySelector('img[data-flag="kor"]')?.getAttribute('src')).toBe('/tpf/flags/kor.svg')
  })
  it('unknown_id_renders_nothing', () => {
    const { container } = render(<Flag id="zzz" />)
    expect(container.firstChild).toBeNull()
  })
})
