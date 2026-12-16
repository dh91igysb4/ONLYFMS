// 키 설정(사용자 요청 2026-12-03, 키보드 동시 입력 한계로 막히는 조합을 피하게): 동작마다 키보드 키 2칸·패드 버튼 2칸.
// 이 브라우저에 저장(localStorage racer.keys). Esc(나가기)·Enter(시작)는 고정이라 고를 수 없다.
// 패드 왼쪽 스틱은 늘 조향이다(버튼만 고른다).
import { PAD } from './pad.ts'

export type Action = 'up' | 'down' | 'left' | 'right' | 'drift' | 'nitro' | 'item1' | 'item2' | 'reset' | 'start'
/** 화면 순서와 이름. start는 패드만(키보드는 Enter) */
export const ACTIONS: { id: Action; label: string; kb: boolean }[] = [
  { id: 'up', label: '가속', kb: true },
  { id: 'down', label: '브레이크', kb: true },
  { id: 'left', label: '왼쪽', kb: true },
  { id: 'right', label: '오른쪽', kb: true },
  { id: 'drift', label: '드리프트', kb: true },
  { id: 'nitro', label: '니트로', kb: true },
  { id: 'item1', label: '아이템 1번 칸', kb: true },
  { id: 'item2', label: '아이템 2번 칸', kb: true },
  { id: 'reset', label: '복귀', kb: true },
  { id: 'start', label: '시작·다시 달리기', kb: false },
]
export const SLOTS = 2

export type KeyMap = { kb: Record<Action, string[]>; pad: Record<Action, number[]> }

export const DEFAULT_KEYMAP: KeyMap = {
  kb: {
    up: ['ArrowUp', 'KeyW'],
    down: ['ArrowDown', 'KeyS'],
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    drift: ['Space'],
    nitro: ['ShiftLeft', 'ShiftRight'],
    item1: ['KeyZ'],
    item2: ['KeyX'],
    reset: ['KeyR'],
    start: [],
  },
  pad: {
    up: [PAD.RT, PAD.A],
    down: [PAD.LT, PAD.B],
    left: [PAD.LEFT],
    right: [PAD.RIGHT],
    drift: [PAD.RB, PAD.LB],
    nitro: [PAD.X],
    item1: [],
    item2: [PAD.Y],
    reset: [PAD.BACK],
    start: [PAD.START],
  },
}

/** 고를 수 없는 키(화면이 따로 쓴다) */
const FIXED = new Set(['Escape', 'Enter'])
const KEY = 'racer.keys'
const MAX_BUTTON = 31

const ACTION_IDS = ACTIONS.map((a) => a.id)
const copy = (m: KeyMap): KeyMap => ({
  kb: Object.fromEntries(ACTION_IDS.map((a) => [a, [...m.kb[a]]])) as KeyMap['kb'],
  pad: Object.fromEntries(ACTION_IDS.map((a) => [a, [...m.pad[a]]])) as KeyMap['pad'],
})

function clean<T>(raw: unknown, ok: (v: unknown) => v is T): T[] | null {
  if (!Array.isArray(raw)) return null
  const out: T[] = []
  for (const v of raw) if (ok(v) && !out.includes(v) && out.length < SLOTS) out.push(v)
  return out
}
const isKey = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9]{1,24}$/.test(v) && !FIXED.has(v)
const isButton = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_BUTTON

export function loadKeyMap(): KeyMap {
  let raw: { kb?: Record<string, unknown>; pad?: Record<string, unknown> } | null = null
  try {
    const s = localStorage.getItem(KEY)
    raw = s ? JSON.parse(s) : null
  } catch {
    raw = null
  }
  const m = copy(DEFAULT_KEYMAP)
  if (!raw || typeof raw !== 'object') return m
  for (const a of ACTION_IDS) {
    const k = clean(raw.kb?.[a], isKey)
    if (k) m.kb[a] = k
    const p = clean(raw.pad?.[a], isButton)
    if (p) m.pad[a] = p
  }
  return m
}

let current: KeyMap | null = null
const listeners = new Set<() => void>()

/** 지금 키 설정(처음 부를 때 저장된 값을 읽는다) */
export function getKeyMap(): KeyMap {
  current ??= loadKeyMap()
  return current
}

/** 바꾼 설정을 저장한다. null이면 기본값으로(저장 지움). save=false는 시험용(캐시만 비움) */
export function setKeyMap(m: KeyMap | null, save = true): boolean {
  let ok = true
  if (save) {
    try {
      if (m) localStorage.setItem(KEY, JSON.stringify(m))
      else localStorage.removeItem(KEY)
    } catch {
      ok = false
    }
  }
  current = m ? copy(m) : save ? copy(DEFAULT_KEYMAP) : null
  for (const f of listeners) f()
  return ok
}

export function subscribeKeyMap(f: () => void): () => void {
  listeners.add(f)
  return () => { listeners.delete(f) }
}

/** 키 고르는 중(그동안 게임은 키·패드 입력을 무시한다) */
let capturing = false
export const isCapturing = () => capturing
export function setCapturing(v: boolean): void {
  capturing = v
}

function bind<T>(lists: Record<Action, T[]>, action: Action, slot: number, v: T): Record<Action, T[]> {
  for (const a of ACTION_IDS) lists[a] = lists[a].filter((x) => x !== v)
  const l = lists[action]
  if (slot >= l.length) l.push(v)
  else l.splice(slot, 0, v)
  lists[action] = l.slice(0, SLOTS)
  return lists
}

/** 키를 칸에 넣는다. 다른 동작(같은 동작의 다른 칸 포함)에 있던 같은 키는 빠진다 */
export function bindKey(m: KeyMap, action: Action, slot: number, code: string): KeyMap {
  const n = copy(m)
  if (!isKey(code)) return n
  const l = n.kb[action]
  if (slot < l.length) l.splice(slot, 1)
  n.kb = bind(n.kb, action, slot, code)
  return n
}

export function bindPad(m: KeyMap, action: Action, slot: number, button: number): KeyMap {
  const n = copy(m)
  if (!isButton(button)) return n
  const l = n.pad[action]
  if (slot < l.length) l.splice(slot, 1)
  n.pad = bind(n.pad, action, slot, button)
  return n
}

export function clearSlot(m: KeyMap, kind: 'kb' | 'pad', action: Action, slot: number): KeyMap {
  const n = copy(m)
  if (kind === 'kb') n.kb[action] = n.kb[action].filter((_, i) => i !== slot)
  else n.pad[action] = n.pad[action].filter((_, i) => i !== slot)
  return n
}

/** 게임이 기본 동작(스크롤 등)을 막을 키 */
export function gameKeys(m: KeyMap): Set<string> {
  return new Set(ACTION_IDS.flatMap((a) => m.kb[a]))
}

const KEY_NAMES: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space',
  ShiftLeft: '왼쪽 Shift', ShiftRight: '오른쪽 Shift', ControlLeft: '왼쪽 Ctrl', ControlRight: '오른쪽 Ctrl',
  AltLeft: '왼쪽 Alt', AltRight: '오른쪽 Alt', MetaLeft: '왼쪽 ⌘', MetaRight: '오른쪽 ⌘', Tab: 'Tab', CapsLock: 'Caps Lock',
  Backspace: '←Back', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
  BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
}
export function keyLabel(code: string): string {
  if (KEY_NAMES[code]) return KEY_NAMES[code]
  let m = /^Key([A-Z])$/.exec(code)
  if (m) return m[1]
  m = /^Digit(\d)$/.exec(code)
  if (m) return m[1]
  m = /^Numpad(.+)$/.exec(code)
  if (m) return `숫자패드 ${m[1]}`
  return code
}

const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '십자 ↑', '십자 ↓', '십자 ←', '십자 →', 'Home']
export function padLabel(i: number): string {
  return PAD_NAMES[i] ?? `버튼 ${i}`
}
