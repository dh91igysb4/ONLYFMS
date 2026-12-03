// 키보드 → 차 조작 (레이싱 설계 §5.5). 순수 함수. KeyboardEvent.code 기준.
// 키는 키 설정(keymap.ts, 2026-12-03)을 따른다. 기본: 방향키·WASD로 가속·브레이크·조향, Shift 니트로,
// Space 드리프트(마리오카트식, 2026-11-29), Z·X 아이템 칸, R 복귀.
// 화면 터치 버튼은 키 설정과 상관없이 동작 코드("@drift" 등)를 누른다.
// 공중에서는 좌우가 옆으로, 가속·브레이크가 앞뒤로 민다. 조향은 0.
// Escape(나가기)·Enter(시작)는 화면이 따로 처리한다.
import { NO_CONTROLS, type Controls } from './physics/controls.ts'
import { DEFAULT_KEYMAP, gameKeys, type Action, type KeyMap } from './keymap.ts'

/** 기본 키 설정의 게임 키(옛 이름, 시험용) */
export const GAME_KEYS: ReadonlySet<string> = gameKeys(DEFAULT_KEYMAP)

/** 화면 터치 버튼이 누르는 동작 코드 */
export const touchCode = (a: Action) => `@${a}`

/** autoGas: 터치 조작(카트라이더 러쉬플러스처럼, 2026-11-29)은 늘 가속하고 브레이크를 누르는 동안만 가속을 뗀다 */
export function controlsFrom(
  down: ReadonlySet<string>, airborne = false, _airKeys: ReadonlySet<string> = down, autoGas = false, map: KeyMap['kb'] = DEFAULT_KEYMAP.kb,
): Controls {
  const any = (a: Action) => down.has(touchCode(a)) || map[a].some((k) => down.has(k))
  const up = any('up') ? 1 : 0
  const back = any('down') ? 1 : 0
  const lr = (any('right') ? 1 : 0) - (any('left') ? 1 : 0)
  const throttle = autoGas ? 1 - back : up
  return {
    ...NO_CONTROLS,
    throttle,
    brake: back,
    steer: airborne ? 0 : lr,
    nitro: any('nitro'),
    // 공중(2026-11-30): 차는 스스로 수평을 맞춘다(기울기·돌기 입력 없음). 좌우는 옆으로, 가속·브레이크는 앞뒤로 민다
    airX: airborne ? lr : 0,
    airZ: airborne ? throttle - back : 0,
    drift: any('drift'),
    item1: any('item1'),
    item2: any('item2'),
  }
}
