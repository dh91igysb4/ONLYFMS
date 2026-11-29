// FM 스타일 파생 색(theme.css :root의 color-mix)이 모든 팔레트에서 읽히는지 본다(설계 2026-11-28-fm-ui §4.1).
import { describe, expect, it } from 'vitest'
import css from './theme.css?raw'
import walletCss from '../platform/wallet/wallet.css?raw'
import lbCss from '../platform/leaderboard/leaderboard.css?raw'
import valleySrc from '../platform/layout/ValleyButton.tsx?raw'
import { PALETTES, PALETTE_IDS, type Mode } from './palettes.ts'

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
/** color-mix(in srgb, a, b p) — sRGB 채널별 선형 섞기 */
function mix(a: string, b: string, p: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16)
  return '#' + [1, 3, 5].map((i) => Math.round(ch(a, i) * (1 - p) + ch(b, i) * p).toString(16).padStart(2, '0')).join('')
}

const MODES: Mode[] = ['dark', 'light']

/** (min|max-width: Npx)를 and·쉼표로 이은 미디어 조건만 계산한다. 그 밖의 조건(pointer·prefers-* 등)은 거짓으로 본다 */
function mediaMatches(text: string, width: number): boolean {
  return text.split(',').some((q) => q.trim().split(/\s+and\s+/).every((p) => {
    if (p === 'all' || p === 'screen') return true
    const m = p.match(/^\((max|min)-width:\s*(\d+)px\)$/)
    return !!m && (m[1] === 'max' ? width <= Number(m[2]) : width >= Number(m[2]))
  }))
}
/** 선택자 구체성(id·class/속성/가상 클래스·태그)을 한 수로. 괄호 안(:not 인자 등)은 세지 않는 단순 계산이다 */
function specificity(sel: string): number {
  const s = sel.replace(/\([^()]*\)/g, '').replace(/::[\w-]+/g, ' ')
  const ids = s.match(/#[\w-]+/g)?.length ?? 0
  const classes = s.match(/\[[^\]]*\]|\.[\w-]+|:[\w-]+/g)?.length ?? 0
  const tags = s.replace(/\[[^\]]*\]|[#.:][\w-]+/g, ' ').match(/[a-z][\w-]*/gi)?.length ?? 0
  return ids * 10000 + classes * 100 + tags
}
/** 앞 자리부터 비교해 a가 b보다 크면 true */
function beats(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}
/** 폭이 width인 화면에서 theme.css가 el에 주는 prop 값(!important·구체성·순서로 이긴 규칙). jsdom은 미디어 쿼리를 계산하지 않아 직접 고른다 */
function cascadeValue(el: Element, width: number, prop: string): string | undefined {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  let best: { rank: number[]; value: string } | undefined
  let order = 0
  const visit = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      const r = rule as CSSMediaRule & CSSStyleRule
      if (r.media && r.cssRules) { if (mediaMatches(r.media.mediaText, width)) visit(r.cssRules); continue }
      if (!r.selectorText || !r.style) continue
      order++
      const value = r.style.getPropertyValue(prop)
      if (!value) continue
      const specs = r.selectorText.split(',').filter((sel) => { try { return el.matches(sel) } catch { return false } }).map(specificity)
      if (specs.length === 0) continue
      const rank = [r.style.getPropertyPriority(prop) === 'important' ? 1 : 0, Math.max(...specs), order]
      if (!best || beats(rank, best.rank)) best = { rank, value }
    }
  }
  try {
    visit(style.sheet!.cssRules)
  } finally {
    style.remove()
  }
  return best?.value
}

describe('fm contrast', () => {
  it('fm contrast: 판 제목 띠·내 줄 바탕·판 위 승무패 칸 글자가 모든 팔레트·모드에서 4.5 이상', () => {
    for (const id of PALETTE_IDS) for (const mode of MODES) {
      const t = PALETTES[id][mode]
      const head = mix(t.panel, t.ink, 0.06)
      const me = mix(t.panel, t.accentStrong, 0.12)
      const checks: [string, string, string][] = [
        ['muted on head', t.muted, head], ['ink on head', t.ink, head], ['ink on me', t.ink, me],
        ['win on panel', t.winText, t.panel], ['lose on panel', t.loseText, t.panel], ['muted on panel', t.muted, t.panel],
      ]
      for (const [name, fg, bg] of checks) {
        const v = contrast(fg, bg)
        expect(v, `${id}/${mode}/${name}: ${v.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('theme.css에 fm 파생 변수 식이 그대로 있다', () => {
    expect(css).toContain('--fm-head: color-mix(in srgb, var(--panel), var(--ink) 6%)')
    expect(css).toContain('--fm-line: color-mix(in srgb, var(--panel), var(--ink) 12%)')
    expect(css).toContain('--fm-me: color-mix(in srgb, var(--panel), var(--accent-strong) 12%)')
  })

  it('내 줄 바탕(fm-me) 위에는 흐린 글자를 두지 않는다: 순위 칸·줄 hover 보조 글자는 ink로', () => {
    expect(lbCss.replace(/\s+/g, ' ')).toContain('.lb-table tr.is-me td.rank { color: var(--ink); }')
    expect(css.replace(/\s+/g, ' ')).toContain('a.fm-row:hover .fm-row-sub, a.fm-row:hover .fm-row-go { color: var(--ink); }')
  })

  it('머리글이 좁은 폰에서 넘치지 않게: 430px 이하에서 지갑 글자를 숨긴다', () => {
    const flat = (x: string) => x.replace(/\s+/g, ' ')
    expect(flat(walletCss)).toMatch(/@media \(max-width: 430px\) \{[^}]*\.wallet-badge-label \{ display: none; \}/)
  })

  describe('머리글 밸리 버튼: 같은 버튼의 .btn·.btn-sm 값을 실제로 이긴다', () => {
    // 클래스는 컴포넌트 원문에서 읽는다
    const className = valleySrc.match(/className="([^"]*\bvalley-btn\b[^"]*)"/)![1]
    const withButton = (check: (a: HTMLAnchorElement) => void) => {
      const a = document.createElement('a')
      a.className = className
      document.body.append(a)
      try { check(a) } finally { a.remove() }
    }

    it('버튼은 .btn .btn-sm이기도 하다(덮일 수 있는 규칙이 있다)', () => {
      expect(className.split(' ')).toEqual(expect.arrayContaining(['btn', 'btn-sm', 'valley-btn']))
    })

    it('폰(≤430px)에서는 숨는다: 홈의 밸리 판이 같은 입구이고 잔액이 잘리지 않게', () => withButton((a) => {
      expect(cascadeValue(a, 390, 'display')).toBe('none')
      expect(cascadeValue(a, 430, 'display')).toBe('none')
      expect(cascadeValue(a, 431, 'display')).toBe('inline-flex')
      expect(cascadeValue(a, 1280, 'display')).toBe('inline-flex')
    }))

    it('보일 때 크기는 .valley-btn 값(머리글용으로 .btn-sm보다 작게)', () => withButton((a) => {
      for (const width of [431, 1280]) {
        expect(cascadeValue(a, width, 'min-height')).toBe('32px')
        expect(cascadeValue(a, width, 'padding-left')).toBe('10px')
        expect(cascadeValue(a, width, 'padding-right')).toBe('10px')
        expect(cascadeValue(a, width, 'font-size')).toBe('13px')
        expect(cascadeValue(a, width, 'gap')).toBe('4px')
      }
    }))
  })

  it('버튼 글자는 가운데: 링크로 된 .btn도 가로·세로 가운데, 밑줄 없음', () => {
    const btn = css.replace(/\s+/g, ' ').match(/\.btn \{([^}]*)\}/)![1]
    for (const rule of ['display: inline-flex;', 'align-items: center;', 'justify-content: center;', 'text-decoration: none;']) {
      expect(btn).toContain(rule)
    }
  })
})
