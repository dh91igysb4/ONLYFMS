// 같은 지역 친구 이름표(온라인 설계 §4.3). 캔버스 픽셀 글꼴에 한글이 없어 HTML 글자로 캔버스 위에 띄운다.
// 프레임마다 부르므로 React 렌더 없이 DOM을 직접 맞춘다.
// 자랑 카드(이름 아래 한 줄)와 이모트(이름 위)도 여기서 붙인다(설계 2026-11-25-fishing-brag-discard).
import type { Rarity } from './data.ts'

/** x·y는 프레임(.fish-frame) 기준 CSS px, 이름표 기준점(머리 위 가운데) */
export type Tag = {
  id: string
  handle: string
  x: number
  y: number
  visible: boolean
  /** 자랑 카드 한 줄과 희귀도(전설·신화 강조 색) */
  card?: { text: string; tone: Rarity }
  /** 이모트 글자 */
  emote?: string
  /** 말풍선(맨 위) */
  say?: string
  /** 칭호(이름 바로 아래) */
  title?: string
  /** 동상 명판: 기준점 아래로 붙는 이름 한 줄(받침대 앞) */
  plate?: true
}

/** 자식 하나를 있으면 맞추고 없으면 지운다. 새로 만들 때는 before 앞(없으면 맨 끝)에 넣는다 */
function part(host: HTMLElement, cls: string, text: string | undefined, before: Element | null): HTMLElement | null {
  let el = host.querySelector<HTMLElement>(`:scope > .${cls}`)
  if (text === undefined) {
    el?.remove()
    return null
  }
  if (!el) {
    el = document.createElement('span')
    el.className = cls
    host.insertBefore(el, before)
  }
  if (el.textContent !== text) el.textContent = text
  return el
}

type Label = { el: HTMLElement; x: number; y: number }

// Read sizes together, then write transforms. Lift the rear label when
// two silhouettes cross. Leave a statue's plaque fixed to its pedestal.
function stackLabels(entries: Label[], width: number) {
  const labels = entries.map(({ el, x, y }) => {
    const half = el.offsetWidth / 2
    return { el, x: Math.max(half, Math.min(width - half, x)), y, half, height: el.offsetHeight }
  }).sort((a, b) => b.y - a.y)
  for (let i = 0; i < labels.length; i++) {
    const a = labels[i]
    for (let j = 0; j < i; j++) {
      const b = labels[j]
      if (Math.abs(a.x - b.x) < a.half + b.half + 3) a.y = Math.min(a.y, b.y - b.height - 3)
    }
    a.el.style.transform = `translate(${Math.round(a.x)}px, ${Math.round(Math.max(a.height, a.y))}px)`
  }
}

export function syncTags(container: HTMLElement, tags: Tag[], width?: number): void {
  const entries: Label[] = []
  container.toggleAttribute('data-world', width !== undefined)
  const keep = new Set(tags.map((t) => t.id))
  for (const el of [...container.querySelectorAll<HTMLSpanElement>('span.fish-peer-tag')]) {
    if (!keep.has(el.dataset.id ?? '')) el.remove()
  }
  for (const t of tags) {
    let el = container.querySelector<HTMLSpanElement>(`span.fish-peer-tag[data-id="${CSS.escape(t.id)}"]`)
    if (!el) {
      el = document.createElement('span')
      el.className = 'fish-peer-tag'
      el.dataset.id = t.id
      container.appendChild(el)
    }
    // 위에서 아래로: 말풍선 · 이모트 · 이름 · 칭호 · 자랑 카드
    const name = part(el, 'fish-peer-name', t.handle, null)!
    const emote = part(el, 'fish-peer-emote', t.emote, name)
    part(el, 'fish-peer-say', t.say, emote ?? name)
    part(el, 'fish-peer-title', t.title, name.nextElementSibling)
    const card = part(el, 'fish-peer-card', t.card?.text, null)
    if (card && t.card && card.dataset.tone !== t.card.tone) card.dataset.tone = t.card.tone
    if (t.plate) el.dataset.kind = 'plate'
    else delete el.dataset.kind
    el.hidden = !t.visible
    if (width !== undefined && t.visible && !t.plate) entries.push({ el, x: t.x, y: t.y })
    else el.style.transform = `translate(${Math.round(t.x)}px, ${Math.round(t.y)}px)`
  }
  if (width !== undefined && entries.length) stackLabels(entries, width)
}
