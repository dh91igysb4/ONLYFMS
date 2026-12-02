// 아이템전 숫자(아이템전 설계 §4). 모두 한 곳에 둔다. 바꾸면 logic.version을 올린다.

export const ITEM_IDS = [
  'gear', 'banana', 'banana3', 'bomb', 'blue', 'blue3', 'yellow', 'ice', 'bow', 'orb', 'rocket', 'shield', 'cat', 'gull', 'drone', 'remote',
] as const
export type ItemId = (typeof ITEM_IDS)[number]
/** 1단계에 들어간 아이템(설계 §9) */
export const P1_ITEMS = ['gear', 'banana', 'banana3', 'blue', 'blue3', 'yellow', 'ice', 'bow', 'shield'] as const satisfies readonly ItemId[]

export const ITEM_NAMES: Record<ItemId, string> = {
  gear: '기어', banana: '바나나', banana3: '바나나 ×3', bomb: '폭탄', blue: '푸른 부스터', blue3: '푸른 부스터 ×3',
  yellow: '노란 부스터', ice: '아이스 건', bow: '석궁', orb: '전기구체', rocket: '로켓런처', shield: '실드',
  cat: '로봇고양이', gull: '갈매기', drone: '드론', remote: '전파 방해 리모콘',
}

/** 한 칸에 든 횟수(쏘는 아이템은 탄 수). 없으면 1 */
export const ITEM_USES: Partial<Record<ItemId, number>> = { banana3: 3, blue3: 3, ice: 5, bow: 5, orb: 3 }

// 상태 이상 (s)
export const STUN_SEC = 1.2
export const FREEZE_SEC = 2
/** 기절·빙결이 끝난 뒤 다시 받지 않는 시간 */
export const IMMUNE_SEC = 0.8
/** 기절하면 이 시간 안에 멈춘다 */
export const STUN_STOP_SEC = 0.3

// 아이템
export const SHIELD_SEC = 7
export const SHIELD_TOP = 1.1
export const BLUE_SEC = 2.5
/** 부스터·고양이를 쓰는 순간 앞으로 더하는 속도(m/s, 2026-12-03: 부스터가 약하다) */
export const BOOST_KICK = 8
export const CAT_KICK = 10
export const YELLOW_GAUGE = 6
export const GEAR_PER_USE = 2
export const GEAR_MAX = 10
/** 기어 1개당 최고속도 배율 */
export const GEAR_TOP = 0.01
export const GEAR_LOSS = 3

// 탄·함정
export const BOLT_SPEED = 80
export const BOLT_RANGE = 120
/** 쏘는 자리: 차 앞 이만큼(m), 높이 */
export const BOLT_AHEAD = 3
export const BOLT_HEIGHT = 0.8
export const BOLT_HIT_R = 2.2
/** 한 번 누르면 1발, 이어서 쏘려면 이만큼 쉰다 (s) */
export const SHOT_GAP = 0.25
export const BANANA_BACK = 3
export const BANANA_HIT_R = 1.8
/** 내가 놓은 바나나가 나에게 걸리지 않는 시간 (s) */
export const BANANA_SELF_GRACE = 0.5
/** 사람당 남기는 바나나 수. 넘으면 가장 오래된 것부터 지운다 */
export const BANANA_MAX = 6
/** 길게 눌렀다 떼면 앞으로 던진다(2026-12-03): 이만큼(s) 이상 누르면, 이만큼(m) 앞에 */
export const BANANA_THROW_HOLD = 0.35
export const BANANA_THROW_DIST = 45
/** 앞으로 던진 내 바나나가 나에게 걸리지 않는 시간 (s) */
export const BANANA_THROW_GRACE = 1.5
/** 실드 중인 차에 닿았다고 보는 거리 (m) */
export const SHIELD_TOUCH_R = 3.5
/** 벽 없는 맵에서 탄이 사라지는 도로 가장자리 밖 거리 (m) */
export const BOLT_EDGE_OUT = 8

// 2단계 아이템 (2026-12-03: 석궁·아이스 건 빼고 날리는 것 빠르게 — 폭탄 30→45, 구체 25→40, 로켓 65→95, 드론 75→110)
export const BOMB_SPEED = 45
export const BOMB_FUSE_SEC = 3
export const BOMB_R = 7
export const ORB_SPEED = 40
export const ORB_UP = 9
export const ORB_R = 6
export const GRAVITY = 9.8
export const ROCKET_SPEED = 95
/** 로켓이 표적 쪽으로 도는 최대 각속도 (rad/s) */
export const ROCKET_TURN = 5
export const ROCKET_LIFE_SEC = 6
export const ROCKET_R = 6
/** 로켓이 차에 닿았다고 보는 거리 */
export const ROCKET_HIT_R = 2.5
/** 쏜 직후 이 시간은 쏜 사람에게 닿지 않는다 (s) */
export const OWNER_GRACE_SEC = 0.3
export const DRONE_SPEED = 110
export const DRONE_HEIGHT = 3
export const DRONE_PATH_R = 2.5
export const DRONE_LIFE_SEC = 15
export const CAT_SEC = 5
export const CAT_TOP = 1.8
export const CAT_TOUCH_R = 4
export const GULL_SEC = 3
export const REMOTE_SEC = 4

// 경고(2026-12-03): 나를 향해 오는 것
/** 이 거리 안에서 나를 향해 오는 탄·로켓은 경고한다 (m) */
export const WARN_R = 80
/** 나를 노리는 드론이 코스를 따라 이만큼 안이면 경고한다 (m) */
export const DRONE_WARN = 400

// 상자·뽑기
export const ROULETTE_SEC = 2
export const BOX_GAP = 350
export const BOX_PER_ROW = 4
export const BOX_START_SKIP = 100
export const BOX_END_SKIP = 60
export const BOX_AVOID = 15
/** 상자를 지났다고 보는 거리 (m) */
export const BOX_PICK_R = 2.2
/** 먹은 상자가 모두의 화면에서 숨는 시간(2026-12-03: 1→3초, 다른 사람에게도 숨는다) */
export const BOX_RESPAWN_SEC = 3
export const BOX_HEIGHT = 1.1
/** 점프대 앞뒤로 상자 줄을 두지 않는 거리(코스 거리 m, 2026-12-03: 점프 중이라 못 먹었다) */
export const RAMP_BEFORE = 25
export const RAMP_AFTER = 80

// 패킷
/** 아이템 이벤트(spawn·hit)를 되풀이해 보내는 횟수와 간격 */
export const EVENT_REPEAT = 3
export const EVENT_REPEAT_MS = 250
