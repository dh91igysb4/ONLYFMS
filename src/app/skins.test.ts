// FM 스킨(설계 2026-11-29-fm-skins): theme.css :root[data-skin=…] 블록의 색 대비와 "게임 안은 색만" 규칙을 본다.
import { describe, expect, it } from 'vitest'
import css from './theme.css?raw'
import { PALETTES, SKIN_IDS } from './palettes.ts'

function lum(hex: string): number {
  const ch = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** :root[data-skin='<id>'] { … } 블록의 --skin-* 값 */
function skinVars(id: string): Record<string, string> {
  const block = new RegExp(`:root\\[data-skin='${id}'\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''
  const vars: Record<string, string> = {}
  for (const m of block.matchAll(/(--skin-[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) vars[m[1]] = m[2].toLowerCase()
  return vars
}

describe('fm skins', () => {
  it('스킨마다 theme.css에 값 블록이 있다', () => {
    for (const id of SKIN_IDS) {
      const v = skinVars(id)
      for (const name of ['--skin-bar', '--skin-bar-2', '--skin-bar-ink', '--skin-bar-muted', '--skin-tab-on', '--skin-select', '--skin-select-ink']) {
        expect(v[name], `${id} ${name}`).toMatch(/^#[0-9a-f]{6}$/)
      }
    }
  })

  it('머리글 글자·고른 칸 글자가 바탕과 4.5 이상', () => {
    for (const id of SKIN_IDS) {
      const v = skinVars(id)
      const t = PALETTES[id].dark
      // 머리글 첫 줄(아이디·지갑 글자)은 --ink, 탭은 bar-muted/bar-ink. FM27은 탭이 둘째 줄(bar-2) 위에 있다
      const navBg = id === 'fm27' ? [v['--skin-bar-2']] : [v['--skin-bar'], v['--skin-bar-2']]
      const navMuted = v['--skin-nav-muted'] ?? v['--skin-bar-muted']
      const checks: [string, string, string][] = [
        ['ink on bar', t.ink, v['--skin-bar']],
        ['bar-ink on bar', v['--skin-bar-ink'], v['--skin-bar']],
        ['bar-muted on bar', v['--skin-bar-muted'], v['--skin-bar']],
        ...navBg.flatMap((bg): [string, string, string][] => [
          ['nav ink on nav bg', v['--skin-bar-ink'], bg],
          ['nav muted on nav bg', navMuted, bg],
        ]),
        ['select-ink on select', v['--skin-select-ink'], v['--skin-select']],
      ]
      for (const [name, fg, bg] of checks) {
        const c = contrast(fg, bg)
        expect(c, `${id}/${name}: ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
      }
      // 고른 탭 밑줄은 머리글 바탕에서 보여야 한다(선이라 3 이상)
      for (const bg of navBg) expect(contrast(v['--skin-tab-on'], bg), `${id}/tab-on`).toBeGreaterThanOrEqual(3)
    }
  })

  it('스킨 규칙은 게임이 함께 쓰는 .btn·.card·.input 모양을 바꾸지 않는다(머리글 밸리 버튼만 예외)', () => {
    const code = css.replace(/\/\*[\s\S]*?\*\//g, '') // 주석 속 글자는 규칙이 아니다
    const rules = [...code.matchAll(/([^{}]*:root\[data-skin[^{}]*)\{/g)].map((m) => m[1].trim())
    expect(rules.length).toBeGreaterThan(5)
    for (const sel of rules) {
      const shared = sel.replace(/\.valley-btn/g, '').match(/\.(btn|card|input)(?![\w-])/)
      expect(shared, sel).toBeNull()
    }
  })

  it('FM27 바탕 무늬는 게임 화면에서 끈다', () => {
    expect(css).toContain(":root[data-skin='fm27']:not(.game-screen) body")
  })
})
