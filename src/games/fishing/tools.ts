// 도구 칸(낚싯대·도끼·곡괭이·삽): 대상별 자동 바꿔 들기, 휘두르기 박자, 친구에게 보내는 형식. 화면 전용 순수 모듈(서버 판정과 무관).
import type { Interaction } from './map.ts'
import type { Outfit } from './wardrobe.ts'

export type HeldTool = 'rod' | 'axe' | 'pick' | 'shovel'

export const TOOLS: readonly { id: HeldTool; name: string; key: '1' | '2' | '3' | '4' }[] = [
  { id: 'rod', name: '낚싯대', key: '1' },
  { id: 'axe', name: '도끼', key: '2' },
  { id: 'pick', name: '곡괭이', key: '3' },
  { id: 'shovel', name: '삽', key: '4' },
]

/** 앞 대상에 맞는 도구. 맞는 도구가 없으면 null(지금 든 것을 그대로 둔다) */
export function toolFor(i: Interaction): HeldTool | null {
  if (i === null) return null
  if (i.kind === 'fish' || i.kind === 'drill') return 'rod'
  if (i.kind === 'node') return i.res === 'tree' || i.res === 'timber' ? 'axe' : 'pick'
  if (i.kind === 'farm') return /^bed-\d+$/.test(i.id) ? 'shovel' : null
  return null
}

/** 캘 때 휘두르는 도구(도끼·곡괭이) */
export const swings = (tool: HeldTool): boolean => tool === 'axe' || tool === 'pick'

/** 한 박자(ms): 들어 올리기 → 내려치기 */
export const SWING_BEAT_MS = 150

export function swingPhase(elapsedMs: number): 'raise' | 'strike' | null {
  if (elapsedMs < 0) return null
  if (elapsedMs < SWING_BEAT_MS) return 'raise'
  if (elapsedMs < SWING_BEAT_MS * 2) return 'strike'
  return null
}

/** 친구에게 보내는 outfit JSON에 들고 있는 도구를 얹는다(낚싯대면 넣지 않는다) */
export const withHeld = (outfit: Outfit, held: HeldTool): Record<string, unknown> => (held === 'rod' ? outfit : { ...outfit, held })

/** 받은 outfit JSON 객체의 held. 모르는 값은 낚싯대 */
export function heldOf(raw: unknown): HeldTool {
  if (typeof raw !== 'object' || raw === null) return 'rod'
  const h = (raw as { held?: unknown }).held
  return h === 'axe' || h === 'pick' || h === 'shovel' ? h : 'rod'
}

export const encodeSwing = (tool: 'axe' | 'pick'): string => `w:${tool}`

export function parseSwing(s: string | undefined): 'axe' | 'pick' | null {
  return s === 'w:axe' ? 'axe' : s === 'w:pick' ? 'pick' : null
}
