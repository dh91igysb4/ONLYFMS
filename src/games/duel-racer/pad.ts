// 게임패드 → 차 조작 (사용자 요청 2026-12-03). 브라우저 Gamepad API의 "standard" 배치(Xbox 기준 이름) 기준.
// RT·A 가속, LT·B 브레이크(후진), 왼쪽 스틱·십자키 조향, RB·LB 드리프트, X 니트로(아이템전 1번 칸), Y 아이템 2번 칸,
// Back(View·Share) 복귀, Start(Menu·Options) 레이스 시작·다시 달리기. 공중 처리는 키보드(input.ts)와 같다.
// 버튼은 키 설정(keymap.ts, 2026-12-03)을 따른다. 왼쪽 스틱은 늘 조향.
import { NO_CONTROLS, type Controls } from './physics/controls.ts'
import type { Action, KeyMap } from './keymap.ts'

/** 표준 배치 버튼 번호 */
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const
/** 스틱 중앙 놀이(이 안은 0, 밖은 0..1로 다시 편다) */
export const PAD_DEAD = 0.18
/** 버튼 눌림으로 보는 값 */
const PRESS = 0.5

/** 한 순간의 패드: 버튼 값 0..1, 축 -1..1 */
export type PadInput = { buttons: number[]; axes: number[] }

/** 연결된 첫 패드(표준 배치가 있으면 그것). API가 없거나 막혀 있으면 null */
export function readPad(): PadInput | null {
  let list: ArrayLike<Gamepad | null>
  try {
    const nav = (globalThis as { navigator?: Navigator }).navigator
    if (!nav || typeof nav.getGamepads !== 'function') return null
    list = nav.getGamepads()
  } catch {
    return null
  }
  let pick: Gamepad | null = null
  for (let i = 0; i < list.length; i++) {
    const g = list[i]
    if (!g || !g.connected) continue
    if (g.mapping === 'standard') { pick = g; break }
    pick ??= g
  }
  if (!pick) return null
  return {
    // 아날로그 트리거는 반쯤 당겨도 pressed가 켜지므로 값이 있으면 값, 값 없이 눌림만 오면 1
    buttons: Array.from(pick.buttons, (b) => (b.value > 0 ? b.value : b.pressed ? 1 : 0)),
    axes: Array.from(pick.axes),
  }
}

const btn = (p: PadInput, i: number) => p.buttons[i] ?? 0
const on = (p: PadInput, i: number) => btn(p, i) >= PRESS
function dead(v: number): number {
  const a = Math.abs(v)
  if (!Number.isFinite(v) || a <= PAD_DEAD) return 0
  return Math.sign(v) * Math.min(1, (a - PAD_DEAD) / (1 - PAD_DEAD))
}

/** 동작에 묶인 버튼 중 가장 센 값(트리거면 아날로그, 다른 버튼은 눌림 0·1) */
function level(p: PadInput, map: KeyMap['pad'], a: Action): number {
  let v = 0
  for (const i of map[a]) v = Math.max(v, i === PAD.LT || i === PAD.RT ? btn(p, i) : on(p, i) ? 1 : 0)
  return v
}

export function padControls(p: PadInput, airborne: boolean, map: KeyMap['pad']): Controls {
  const has = (a: Action) => map[a].some((i) => on(p, i))
  // 십자 위·아래는 기본 설정에 없어도 가속·브레이크(조향 십자처럼 늘 쓰는 자리라서)
  const throttle = Math.max(level(p, map, 'up'), map.up.includes(PAD.UP) || isFree(map, PAD.UP) ? (on(p, PAD.UP) ? 1 : 0) : 0)
  const brake = Math.max(level(p, map, 'down'), map.down.includes(PAD.DOWN) || isFree(map, PAD.DOWN) ? (on(p, PAD.DOWN) ? 1 : 0) : 0)
  const dpad = (has('right') ? 1 : 0) - (has('left') ? 1 : 0)
  const lr = dpad !== 0 ? dpad : dead(p.axes[0] ?? 0)
  const nitro = has('nitro')
  return {
    ...NO_CONTROLS,
    throttle,
    brake,
    steer: airborne ? 0 : lr,
    nitro,
    airX: airborne ? lr : 0,
    airZ: airborne ? throttle - brake : 0,
    drift: has('drift'),
    item1: nitro || has('item1'),
    item2: has('item2'),
  }
}

/** 어느 동작에도 묶이지 않은 버튼 */
function isFree(map: KeyMap['pad'], i: number): boolean {
  return !Object.values(map).some((l) => l.includes(i))
}

const stronger = (a = 0, b = 0) => (Math.abs(b) > Math.abs(a) ? b : a)

/** 키보드(화면 버튼)와 패드를 합친다: 값은 더 센 쪽, 버튼은 어느 한쪽 */
export function mergeControls(a: Controls, b: Controls | null): Controls {
  if (!b) return a
  return {
    ...a,
    throttle: Math.max(a.throttle, b.throttle),
    brake: Math.max(a.brake, b.brake),
    steer: stronger(a.steer, b.steer),
    nitro: a.nitro || b.nitro,
    pitch: stronger(a.pitch, b.pitch),
    yaw: stronger(a.yaw, b.yaw),
    drift: a.drift || b.drift,
    airX: stronger(a.airX, b.airX),
    airZ: stronger(a.airZ, b.airZ),
    item1: !!a.item1 || !!b.item1,
    item2: !!a.item2 || !!b.item2,
  }
}

/** 이번에 새로 누른 시작·복귀 버튼(한 번 누름에 한 번). back = 복귀 */
export function padEdges(prev: PadInput | null, cur: PadInput | null, map: KeyMap['pad']): { start: boolean; back: boolean } {
  if (!cur) return { start: false, back: false }
  const fresh = (a: Action) => map[a].some((i) => on(cur, i) && !(prev && on(prev, i)))
  return { start: fresh('start'), back: fresh('reset') }
}

/** 이번에 새로 누른 버튼 하나(키 설정에서 버튼 고르기). 없으면 null */
export function newButton(prev: PadInput | null, cur: PadInput | null): number | null {
  if (!cur) return null
  for (let i = 0; i < cur.buttons.length; i++) if (on(cur, i) && !(prev && on(prev, i))) return i
  return null
}
