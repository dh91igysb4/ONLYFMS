// 펨트랩 달리기 물리(설계 §5.4). 순수 함수, 외부 의존 없음(Deno 번들).
// 결정성: 좌표·속도는 정수(1u = 256 sub)이고 정수 사칙연산과 Math.trunc·floor·min·max·abs·sqrt(정수 제곱근으로 바로잡는다)만 쓴다.
// 회전하는 사물은 아래 정수 사인 표만 쓴다(Math.sin은 엔진마다 끝자리가 다를 수 있다).
// 고정 걸음 1/60초. 움직이는 사물(톱·대포 탄·문·불꽃…)은 출발 뒤 걸음 수 t의 함수로만 움직인다. 좌석끼리 몸 충돌이 없어 좌석마다 독립으로 재생한다.
import { COLS, ROWS, T_ROCK, T_WATER, type MapDef } from './maps.ts'
import { GLIDER_MAX, HONEY_DIRS, HONEY_STICK, HONEY_TRAPS, ITEMS, MOVER_LEN, placedCells, portalPairs, type Placed } from './items.ts'

export const SUB = 256
/** 칸 크기(sub) */
export const C = 24 * SUB
export const HW = 8 * SUB
/** 키 1.8칸(43u), 웅크리면 1칸 */
export const H = 43 * SUB
export const HC = 24 * SUB
export const HZ = 60
/** 달리기 시간제한은 없다. 입력 기록 길이의 안전 상한(5분): 넘으면 'time'으로 끝난다 */
export const RUN_TICKS = 5 * 60 * HZ

// 손맛 수치(sub/걸음, sub/걸음²). u/s → sub/걸음은 × 256 / 60
/** 걷기 최고 속도: v4의 640(150u/s)에서 1.5배(v5). 가속은 그대로 */
export const WALK_MAX = 960 // 225u/s
/** 달리기(Shift) 최고 속도: 걷기의 1.15배(v4). 공중에서도 Shift를 누르고 있으면 이 속도까지 */
export const RUN_MAX = (WALK_MAX * 115) / 100
/** 공중 좌우 최고 속도: v3 걷기(640)의 1.5배(v4) = v5 걷기와 같다. 가속은 그대로 */
export const AIR_MAX = 960
/** 좌우 가속: v5(땅 110·공중 60)의 1.5배(v6). 멈출 때 감속·얼음은 그대로 */
export const ACC_GROUND = 165
const DEC_GROUND = 120
export const ACC_AIR = 90
const DEC_AIR = 20
const ACC_ICE = 12
const DEC_ICE = 3
/** 중력: v5의 115(v2 128의 0.9배)에서 0.6배(v6). 뛰어오르는 속도는 높이가 v5와 같게 맞췄다(physics.test), 체공은 약 1.29배 */
export const GRAV = 69
const GRAV_RELEASE = 208 // 올라가는 중 점프를 떼면(v5 346의 0.6배라 짧은 점프 높이도 같다)
export const JUMP_V = 1668 // 높이 약 75u
export const GLUE_JUMP_V = 1177 // 높이 약 37u
/** 낙하 최고 속도: v6(1536 = v5 2560의 0.6배)의 1.3배(v7) */
export const FALL_MAX = 1997 // 약 468u/s
const SLIDE_MAX = 384 // 90u/s
/** 벽 점프 가로 속도: 세로 WALLJUMP_VY와 합쳐 수평에서 65°(v5부터). 높이는 그대로 */
export const WALLJUMP_VX = 652
/** 벽 점프 세로 속도(높이 약 53u) */
export const WALLJUMP_VY = 1399
/** 웅크린 채 머리 위가 막혀 일어설 수 없을 때만 기어간다 */
const CRAWL_MAX = 192
const WALL_LOCK = 10
/** 스프링(위) 튀는 높이: v5(약 160u)의 60%(약 96u = 4칸, v6) */
export const SPRING_V = 1875
/** 옆 스프링 가로 속도(v5 그대로)와 작은 뜀(높이 약 31u, v5 그대로) */
export const SPRING_SIDE_VX = 3125
export const SPRING_SIDE_VY = 1088
const BELT_PUSH = 340
const COYOTE = 6
const BUFFER = 6
/** 무너지는 발판: 밟고 사라질 때까지(그동안 흔들리며 금이 간다) */
export const CRUMBLE_DELAY = 30
/** 무너지는 발판·블록은 이만큼 밟히면 무너진다(v12, 원작처럼 3번). 밟힌 수는 라운드를 넘어 남는다(Placed.hits) */
export const CRUMBLE_HITS = 3
/** 톱: 레일 4칸을 2.5초에 왕복 */
export const SAW_PERIOD = 150
const SAW_R = 10 * SUB
/** 대포: 출발 1초 뒤 첫 발, 2초 간격 */
export const CANNON_FIRST = 60
export const CANNON_EVERY = 120
export const BULLET_V = 768 // 180u/s
const BULLET_R = 5 * SUB
const SPIKE_INSET = 4 * SUB
/** 가시 공 반지름 */
const BALL_R = 9 * SUB
/** 뒤집개 가시: 2초마다 가시 면이 반대로 */
export const FLIP_PERIOD = 120
const FLIP_DEPTH = 8 * SUB
/** 화염 분사기: 3초 주기에서 1~2.5초에 불, 최대 3칸 */
export const FLAME_PERIOD = 180
export const FLAME_ON = 60
export const FLAME_OFF = 150
export const FLAME_LEN = 3
/** 회전 톱: 가운데에서 2칸 떨어진 톱이 3.3초에 한 바퀴 */
export const SPIN_PERIOD = 200
export const SPIN_R = 2 * C
const SPIN_BLADE = 10 * SUB
/** 소용돌이: 4칸 안을 끌어당기고(가운데 1칸 남짓 안에서는 중력보다 세다) 가운데 10u에 닿으면 탈락 */
export const HOLE_R = 4 * C
export const HOLE_PULL = 170
const HOLE_CORE = 10 * SUB
/**
 * 소용돌이가 거리 d(sub)에서 끌어당기는 힘(걸음마다 속도에 더한다). 가운데 HOLE_PULL, HOLE_R에서 0.
 * v14: 1 − (d/R)²(가운데 근처는 거의 그대로, 멀어질수록 천천히 줄다가 끝에서 0). v13까지는 1 − d/R(곧게 줄었다)
 */
export function holePull(d: number): number {
  if (d >= HOLE_R) return 0
  return tdiv(HOLE_PULL * (HOLE_R * HOLE_R - d * d), HOLE_R * HOLE_R)
}
/** 선풍기: 최대 6칸 바람 */
export const FAN_LEN = 6
/** 바람 세기: v4까지(100, 1100, 200, 1200, 80)의 2배(v5). 미는 힘과 최고 속도 모두 */
export const WIND_H = 200
export const WIND_VX_MAX = 2200
export const WIND_UP = 400
export const WIND_UP_MAX = 2400
export const WIND_DOWN = 400 // v12: 밑에서 반 칸도 못 뛴다(위로 미는 힘과 같다, v11까지 160)
/** 여닫이 문: 3초 주기, 처음 1.7초 닫힘 */
export const DOOR_PERIOD = 180
export const DOOR_SHUT = 100
/** 캐논: 들어가 0.5초 뒤 대각선으로 */
export const LAUNCH_HOLD = 30
/** 캐논이 날려 보내는 속도: v5(1725, 3750)와 같은 높이·같은 각도가 되게 중력 0.6배에 맞췄다(v6) */
export const LAUNCH_VX = 2253
export const LAUNCH_VY = 2253
const LAUNCH_LOCK = 24
/** 순간이동 문: 4초 주기에서 3초 열림(닫히면 그냥 지나간다) */
export const PORTAL_PERIOD = 240
export const PORTAL_OPEN = 180
/** 쇠공 추: 받침 아래 3칸 사슬 끝 쇠공이 좌우 약 62°로 2.7초에 한 번 흔들린다 */
export const WRECK_PERIOD = 160
export const WRECK_L = 3 * C
const WRECK_AMP = 44
const WRECK_R = 11 * SUB
/** 숨은 가시: 밟고 0.35초 뒤 솟아 1초 */
export const TRIG_DELAY = 21
export const TRIG_UP = 60
const TRIG_H = 10 * SUB
/** 쇠뇌(v13): 출발 0.5초 뒤부터 1초마다 화살, 빠르고 곧게(소용돌이·캐논·한쪽 문은 대포 탄과 같다) */
export const ARROW_FIRST = 30
export const ARROW_EVERY = 60
export const ARROW_V = 1280
const ARROW_R = 4 * SUB
/** 돌팔매(v13): 0.6초 떨며 알린 뒤 아주 빠른 돌, 3초마다 */
export const STONE_FIRST = 120
export const STONE_EVERY = 180
export const STONE_WARN = 36
export const STONE_V = 2304
const STONE_R = 5 * SUB
/** 나뭇잎 글라이더(v13): 2.5초마다 하나가 앞으로 날아간다. 윗면에 올라탈 수 있고, 막히거나 최대 거리에서 사라진다 */
export const GLIDER_FIRST = 30
export const GLIDER_EVERY = 150
export const GLIDER_V = 360
export { GLIDER_MAX }
export const GLIDER_W = 2 * C
/** 프로펠러 발판(v13): 판자 밑 가운데 1칸 폭 날개에 닿으면 탈락 */
export const PROP_H = 7 * SUB
/** 도는 판자(v13): 2초마다 가로·세로가 바뀐다(가운데 칸은 늘 단단하다) */
export const TIRE_PERIOD = 120
/** 톱니 발판(v13): 윗면은 도는 쪽으로 밀고, 옆면에 매달리면 올리거나 내린다 */
const GEAR_PUSH = 300
const GEAR_CLIMB = 520
/**
 * 깜짝 꽃(v14, 원작식): 둘레 PLANT_NEAR칸 안에 오면(앞뒤 가리지 않는다) 깜짝 놀랐다가 0.5초 뒤 0.2초 동안 앞 PLANT_REACH칸을 후려친다.
 * 놀란 때부터 2초 동안은 다시 놀라지 않는다(치고 난 뒤 비는 틈). 사람마다 따로 켜진다
 */
export const PLANT_NEAR = 2
export const PLANT_REACH = 2
export const PLANT_DELAY = 30
export const PLANT_HIT = 12
export const PLANT_CD = 120
/**
 * 펀치 상자(v14, 원작식): 주먹 쪽을 뺀 양옆 두 면(주먹이 가로면 윗면·밑면, 세로면 왼쪽·오른쪽)이 발판이다. 누가 발판을 건드리면
 * BOX_DELAY 뒤 주먹이 나가 BOX_HIT 동안 앞 BOX_REACH칸을 친다(맞으면 탈락, 시체는 날아간다). 발판 기록은 무너지는 발판처럼 함께 쓴다(Body.hitAt)
 */
export const BOX_DELAY = 8
export const BOX_HIT = 6
export const BOX_REACH = 2
export const BOX_SHOW = 40
export const BOX_CD = 60
/** 주먹에 맞거나(산 몸) 시체가 꽃·주먹에 맞으면 날아가는 속도 */
export const FLING_X = 1600
export const FLING_Y = 1500
/** 벌집(v13): 건드린 사람을 벌이 쫓는다(걷기보다 느리고 벽을 지나간다) */
export const BEE_V = 560
export const BEE_R = 6 * SUB
/** 벌집(v14): 벌 여섯 마리가 둘레 여섯 자리에서 조금씩 엇갈려 나오고 빠르기도 조금씩 다르다(한 덩어리로 겹치지 않게). 한 번 나오면 그 라운드 동안 빈 벌집 */
export const BEE_COUNT = 6
const BEE_FROM: readonly [number, number, number, number][] = [
  // [시작 x, 시작 y(sub, 벌집 가운데 기준), 늦게 출발(걸음), 빠르기(%)]
  [-10 * SUB, -6 * SUB, 0, 100], [10 * SUB, -6 * SUB, 4, 94], [0, -12 * SUB, 8, 106],
  [-12 * SUB, 6 * SUB, 12, 90], [12 * SUB, 6 * SUB, 16, 98], [0, 12 * SUB, 20, 86],
]
/** 물 펌프(v13): 4초 주기에서 1~3초에 물, 최대 4칸. 물줄기 안에서는 뛰지도 벽 점프도 못 한다 */
export const PUMP_PERIOD = 240
export const PUMP_ON = 60
export const PUMP_OFF = 180
export const PUMP_LEN = 4
const PUMP_UP = 520
const PUMP_UP_MAX = 600
const PUMP_H = 320
const PUMP_VX_MAX = 2600
const PUMP_DOWN = 400
/** 로켓 배낭(v13): 공중에서 점프를 누르는 동안 위로, 연료 1.5초(다 쓰면 약 10칸 높이) */
export const JET_FUEL = 90
const JET_ACC = 150
const JET_MAX = 720
/** 모래시계(v13): 주운 사람 둘레의 함정·움직이는 사물이 5초 동안 반 속도 */
export const WATCH_TICKS = 300
/** 시체(v13): 죽은 뒤 멈출 때까지(최대 8초) 떨어지고 밀린다. 골에 닿으면 사후 골인 */
export const CORPSE_TICKS = 480
const CORPSE_POP = 900
const CORPSE_STILL = 20
/** 고드름(맵 장치, v13): 자리마다 4초에 한 번, 1초씩 엇갈려 떨어진다. 떨어지기 0.5초 전부터 떤다 */
export const ICICLE_FIRST = 60
export const ICICLE_EVERY = 240
export const ICICLE_WARN = 30
const ICICLE_R = 6 * SUB
/** 광차(맵 장치, v13): 3칸 × 2칸 수레가 맵을 가로지른다 */
export const CART_V = 1100
export const CART_W = 3 * C
/** 낮은 중력 구역(맵 장치, v13): 중력 40% */
const GRAV_LOW = 28

export const KEY_L = 1
export const KEY_R = 2
export const KEY_J = 4
export const KEY_D = 8
/** 기권: 누르면 그 자리에서 탈락(시간제한이 없어서 막힌 사람이 끝낼 수 있게) */
export const KEY_X = 16
/** 달리기(Shift): 땅에서 최고 속도가 RUN_MAX */
export const KEY_S = 32

// 칸 종류(세계 격자)
const K_EMPTY = 0
const K_ROCK = 1
const K_WATER = 2
const K_SOLID = 10
const K_ICE = 12
const K_BELT_R = 13
const K_BELT_L = 14
const K_GLUE = 15
const K_CRUMBLE = 16
const K_DOOR = 17
const K_TRIG = 18
const K_LAUNCH = 19
const K_SPRING = 20 // + 방향(0 위·1 오른쪽·2 아래·3 왼쪽)
/** 한쪽 문: 오른쪽으로만(왼쪽으로 가면 막힌다) · 왼쪽으로만. 위아래와 탄은 지나간다 */
const K_GATE_R = 24
const K_GATE_L = 25
/** 눕힌 한쪽 문(v9): 아래로만(밑에서 올라오면 막힌다) · 위로만(위에서 내려오면 막힌다 = 올라서는 발판). 옆과 탄은 지나간다 */
const K_GATE_D = 27
const K_GATE_U = 28
/** 계단: 걸어 올라간다(발 높이의 계단 칸은 한 칸 위로 올라선다) */
const K_STAIR = 26
/** 도는 판자(v13): 걸음마다 kindAt이 단단한 칸·빈칸으로 바꾼다 */
const K_TIRE = 29
/** 톱니 발판(v13): 시계·반시계 */
const K_GEAR_CW = 30
const K_GEAR_CCW = 31
const isGear = (k: number) => k === K_GEAR_CW || k === K_GEAR_CCW
const isGate = (k: number) => k === K_GATE_R || k === K_GATE_L || k === K_GATE_D || k === K_GATE_U

/** 256 걸음 한 바퀴 사인 × 1024의 4분의 1(0..64) */
const QSIN = [
  0, 25, 50, 75, 100, 125, 150, 175, 200, 224, 249, 273, 297, 321, 345, 369, 392, 415, 438, 460, 483, 505, 526, 548, 569, 590,
  610, 630, 650, 669, 688, 706, 724, 742, 759, 775, 792, 807, 822, 837, 851, 865, 878, 891, 903, 915, 926, 936, 946, 955, 964,
  972, 980, 987, 993, 999, 1004, 1009, 1013, 1016, 1019, 1021, 1023, 1024, 1024,
]
export function isin(i: number): number {
  const a = ((i % 256) + 256) % 256
  if (a < 64) return QSIN[a]
  if (a < 128) return QSIN[128 - a]
  if (a < 192) return 0 - QSIN[a - 128]
  return 0 - QSIN[256 - a]
}
export const icos = (i: number) => isin(i + 64)

/** 정수 제곱근(내림) */
export function isqrt(n: number): number {
  if (n <= 0) return 0
  let r = Math.floor(Math.sqrt(n))
  while (r * r > n) r--
  while ((r + 1) * (r + 1) <= n) r++
  return r
}

export type Saw = { x0: number; y0: number; dx: number; dy: number; by: number; id?: number }
/**
 * 대포. max: 곧게 닿는 거리(미리보기 범위). path: 쏜 뒤 걸음마다 탄 자리(x, y). 탄은 소용돌이에 끌려가고(가운데에 닿으면 사라진다),
 * 캐논에 들어가면 잠시 뒤 캐논 방향으로 다시 날아간다(그때부터 중력). 모든 탄이 같은 길이라 대포마다 한 번만 계산한다(v4).
 * caps: 탄이 캐논 안에 있는 걸음 [캐논 id, 처음, 끝)
 */
export type Cannon = {
  id: number; mx: number; my: number; dx: number; dy: number; max: number; by: number; path: Int32Array; caps: [number, number, number][]
  /** 쏘는 것(v13): 대포 탄·쇠뇌 화살·돌팔매 돌. 첫 발·간격·속도·반지름 */
  kind: ShotKind; first: number; every: number; v: number; r: number
}
export type ShotKind = 'ball' | 'arrow' | 'stone'
/** 줍는 것(v13): 금화·로켓 배낭·모래시계 */
export type PickKind = 'coin' | 'jet' | 'watch'
/** 고드름 자리(맵 장치): 떨어지는 길(걸음마다 y), 자리 번호(엇갈림) */
export type Icicle = { x: number; y: number; k: number; path: Int32Array }
/** 칸 좌표(x,y)와 놓은 좌석. 방향이 있는 것은 dir(0 오른쪽·1 아래·2 왼쪽·3 위), len은 닿는 칸 수 */
export type Spot = { id: number; x: number; y: number; by: number; dir: number; len: number }
export type World = {
  map: MapDef
  kind: Uint8Array
  /** 칸의 놓인 사물 id(무너지는 발판·문·숨은 가시·캐논 추적), 없으면 -1 */
  owner: Int32Array
  spikes: { id: number; x: number; y: number; by: number }[]
  saws: Saw[]
  cannons: Cannon[]
  balls: Spot[]
  /** 뒤집개 가시: dir 짝수 = 위·아래로, 홀수 = 왼쪽·오른쪽으로. 2 이상이면 반대쪽부터(v9) */
  flips: Spot[]
  /** 화염 분사기: dir은 flameDir 돌림(0..7, 짝수는 가로·세로, 홀수는 대각선) */
  flames: Spot[]
  /** 회전 톱: dir 짝수 시계, 홀수 반시계. 2 이상이면 날이 반대쪽에서 출발(v9) */
  spins: Spot[]
  holes: Spot[]
  fans: Spot[]
  /** 문 칸들(놓인 사물 id별) */
  doors: Spot[]
  /** 순간이동 문: 짝 id(-1이면 짝 없음) */
  portals: (Spot & { pair: number })[]
  /** 캐논(2×2칸, 왼쪽 위 칸 기준): dir 0 오른쪽 위, 1 오른쪽 아래, 2 왼쪽 아래, 3 왼쪽 위(v9, launchDir) */
  launchers: Spot[]
  triggers: Spot[]
  wrecks: Spot[]
  /** 움직이는 단단한 것(v10 판자, v15 모든 면이 단단하고 꿀로 붙은 칸도): 올라탄 몸을 함께 옮기고 부딪친 몸을 민다 */
  movers: Mover[]
  /** 꿀로 움직이는 발판에 붙은 놓인 사물(v15, 꿀 자신·함정도): 사물 id → 붙은 발판 */
  carry: Map<number, Mover>
  /** 판자 바로 밑에 꿀로 붙은 칸(그림: 판자와의 틈을 꿀 줄기로 잇는다) */
  strands: { x: number; y: number; host: Mover }[]
  /** 무너지는 발판·블록(v12): 사물 id → 앞으로 몇 번 더 밟히면 무너지나 */
  hp: Record<number, number>
  /** 구름 발판(v13): 무너지는 발판처럼 한 번 밟으면 사라지지만 다음 라운드에 돌아온다 */
  temp: Set<number>
  /** 깜짝 꽃·펀치 상자·벌집·물 펌프·도는 판자(v13). dir은 치는·뿜는 쪽(cannonDir), 도는 판자는 처음 가로(0)·세로(1) */
  plants: Spot[]
  boxers: Spot[]
  hives: Spot[]
  pumps: Spot[]
  tires: Spot[]
  /** 톱니 발판(v13): 칸 → 시계(1)·반시계(-1)는 kind로 */
  picks: (Spot & { kind: PickKind })[]
  /** 맵 장치(v13): 고드름, 낮은 중력 구역(sub 사각형), 광차 */
  icicles: Icicle[]
  low: [number, number, number, number] | null
  cart: { row: number; every: number } | null
}

/**
 * 움직이는 단단한 것 하나. key: 몸이 올라탄 번호(회전 발판은 굴대 하나에 넷), w: 폭(sub).
 * cell(v15): 꿀로 host 발판에 붙은 칸 하나(x, y는 처음 칸, h = 한 칸, surf = 밟은 면 종류)
 */
export type Mover = {
  id: number; key: number; kind: 'line' | 'wheel' | 'copter' | 'glider' | 'cell'; x: number; y: number; dir: number; k: number; w: number; by: number
  len?: number; h?: number; surf?: number; host?: Mover
}
/** 움직이는 발판: 오가는 거리(칸)·한 번 오가는 걸음 */
export { MOVER_LEN }
export const MOVER_PERIOD = 300
/** 회전 발판: 반지름(sub)·한 바퀴 걸음·발판 폭 */
export const WHEEL_R = 2 * C + C / 2
export const WHEEL_PERIOD = 600
export const WHEEL_W = 2 * C
/** 발판 두께(그림·판정, sub) */
export const PLAT_H = 8 * SUB

/** 걸음 t의 발판 왼쪽 끝·윗면(sub) */
export function moverAt(m: Mover, t: number): [number, number] {
  if (m.kind === 'cell') {
    const h = m.host!
    const [hx, hy] = moverAt(h, t)
    return [m.x * C + hx - h.x * C, m.y * C + hy - h.y * C]
  }
  if (m.kind === 'glider') {
    // 나뭇잎 글라이더(v13): 쏜 뒤 걸음 p만큼 앞으로. 살아 있지 않을 때도 마지막 자리를 돌려준다(moverLive로 가린다)
    const p = Math.max(0, mod(t - GLIDER_FIRST, GLIDER_EVERY))
    const d = m.dir % 2 === 1 ? -1 : 1
    const x0 = d > 0 ? (m.x + 1) * C : m.x * C - GLIDER_W
    return [x0 + d * Math.min(m.len ?? 0, p * GLIDER_V), m.y * C + C / 2 - PLAT_H / 2]
  }
  if (m.kind === 'line' || m.kind === 'copter') {
    const p = mod(t, MOVER_PERIOD)
    const half = MOVER_PERIOD / 2
    const off = tdiv(MOVER_LEN * C * (p < half ? p : MOVER_PERIOD - p), half)
    const [dx, dy] = cannonDir(m.dir)
    return [m.x * C + dx * off, m.y * C + dy * off]
  }
  // 회전 발판: 돌림 짝수 시계·홀수 반시계, 2 이상이면 45° 비켜 출발. 발판은 늘 가로(관람차처럼)
  const a = tdiv(mod(t, WHEEL_PERIOD) * 256, WHEEL_PERIOD) * (m.dir % 2 === 1 ? -1 : 1) + m.k * 64 + (m.dir >= 2 ? 32 : 0)
  const cx = m.x * C + C / 2 + tdiv(WHEEL_R * icos(a), 1024)
  const cy = m.y * C + C / 2 + tdiv(WHEEL_R * isin(a), 1024)
  return [cx - tdiv(m.w, 2), cy]
}

/** 걸음 t에 그 발판이 있는가(글라이더만 나타났다 사라진다). b를 주면 그 몸에 막혀 사라진 나뭇잎(v15)도 뺀다 */
export function moverLive(m: Mover, t: number, b?: Body | null): boolean {
  if (m.kind !== 'glider') return true
  if (t < GLIDER_FIRST || !m.len) return false
  if (b?.cut && b.cut[m.key] === gliderRound(t)) return false
  return mod(t - GLIDER_FIRST, GLIDER_EVERY) * GLIDER_V <= m.len
}
/** 걸음 t의 나뭇잎이 몇 번째로 쏜 것인가 */
const gliderRound = (t: number) => Math.floor((t - GLIDER_FIRST) / GLIDER_EVERY)

/** 꿀로 붙은 사물이 걸음 t에 처음 자리에서 옮겨 간 거리(sub, v15): 붙은 발판이 움직인 만큼 */
export function carryOffset(host: Mover, t: number): [number, number] {
  const [x, y] = moverAt(host, t)
  return [x - host.x * C, y - host.y * C]
}

/** 걸음 t의 움직이는 단단한 것 사각형(sub, 왼쪽·위·오른쪽·아래, v15) */
export function moverRect(m: Mover, t: number): [number, number, number, number] {
  const [l, top] = moverAt(m, t)
  return [l, top, l + m.w, top + (m.h ?? PLAT_H)]
}

/** 대포·선풍기 방향: 돌림 0 오른쪽 · 1 아래 · 2 왼쪽 · 3 위 */
export function cannonDir(rot: number): [number, number] {
  return ([[1, 0], [0, 1], [-1, 0], [0, -1]] as [number, number][])[((rot % 4) + 4) % 4]
}

/** 캐논이 날리는 쪽(v9): [가로 1·-1, 위로 날리면 true] */
export function launchDir(dir: number): [number, boolean] {
  const r = ((dir % 4) + 4) % 4
  return [r <= 1 ? 1 : -1, r === 0 || r === 3]
}

/** 숨은 가시가 솟는 쪽(돌림 0 위·1 오른쪽·2 아래·3 왼쪽, v9) */
export function trigDir(rot: number): [number, number] {
  return ([[0, -1], [1, 0], [0, 1], [-1, 0]] as [number, number][])[((rot % 4) + 4) % 4]
}

/** 화염 분사기 방향(45° 단위, v5): 돌림 0 오른쪽부터 시계 방향으로 0 →, 1 ↘, 2 ↓, 3 ↙, 4 ←, 5 ↖, 6 ↑, 7 ↗ */
export function flameDir(rot: number): [number, number] {
  return ([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as [number, number][])[((rot % 8) + 8) % 8]
}

/** 톱날 레일의 톱 길(sub, v9): 돌림 짝수 가로·홀수 세로, 2 이상이면 반대 끝에서 출발 */
export function sawRail(x: number, y: number, rot: number): { x0: number; y0: number; dx: number; dy: number } {
  const r = ((rot % 4) + 4) % 4
  const vert = r % 2 === 1
  const back = r >= 2
  const x0 = x * C + C / 2 + (back && !vert ? 3 * C : 0)
  const y0 = y * C + C / 2 + (back && vert ? 3 * C : 0)
  const len = back ? -3 * C : 3 * C
  return { x0, y0, dx: vert ? 0 : len, dy: vert ? len : 0 }
}

export function buildWorld(map: MapDef, placed: readonly Placed[]): World {
  const kind = new Uint8Array(COLS * ROWS)
  const owner = new Int32Array(COLS * ROWS).fill(-1)
  for (let i = 0; i < kind.length; i++) kind[i] = map.tiles[i] === T_ROCK ? K_ROCK : map.tiles[i] === T_WATER ? K_WATER : K_EMPTY
  const w: World = {
    map, kind, owner, spikes: [], saws: [], cannons: [], balls: [], flips: [], flames: [], spins: [], holes: [], fans: [],
    doors: [], portals: [], launchers: [], triggers: [], wrecks: [], movers: [], carry: new Map(), strands: [], hp: {},
    temp: new Set(), plants: [], boxers: [], hives: [], pumps: [], tires: [], picks: [],
    icicles: [], low: null, cart: null,
  }
  const spot = (p: Placed, dir = p.rot, len = 0): Spot => ({ id: p.id, x: p.x, y: p.y, by: p.by, dir, len })
  for (const p of placed) {
    let k = K_SOLID
    switch (p.item) {
      case 'ice': k = K_ICE; break
      // 컨베이어(v9): 0 가로 →, 1 세로(윗면 →), 2 가로 ←, 3 세로(윗면 ←)
      case 'belt': k = p.rot % 4 < 2 ? K_BELT_R : K_BELT_L; break
      case 'glue': k = K_GLUE; break
      case 'honey': continue
      case 'crumble': k = K_CRUMBLE; w.hp[p.id] = Math.max(1, CRUMBLE_HITS - (p.hits ?? 0)); break
      case 'spring': k = K_SPRING + (p.rot % 4); break
      case 'door': k = K_DOOR; w.doors.push(spot(p)); break
      case 'trigger': k = K_TRIG; w.triggers.push(spot(p)); break
      case 'launcher': k = K_LAUNCH; w.launchers.push(spot(p)); break
      case 'flipper': w.flips.push(spot(p)); break
      case 'wrecking': w.wrecks.push(spot(p)); break
      case 'gate': k = [K_GATE_R, K_GATE_D, K_GATE_L, K_GATE_U][p.rot % 4]; break
      case 'stairs': k = K_STAIR; break
      case 'spinsaw': w.spins.push(spot(p)); break
      case 'spikes': w.spikes.push({ id: p.id, x: p.x, y: p.y, by: p.by }); continue
      case 'spikeball': w.balls.push(spot(p)); continue
      case 'hole': w.holes.push(spot(p)); continue
      case 'portal': w.portals.push({ ...spot(p), pair: -1 }); continue
      case 'sawrail': {
        w.saws.push({ ...sawRail(p.x, p.y, p.rot), by: p.by, id: p.id })
        continue
      }
      case 'bomb': case 'tnt': case 'megabomb': continue
      case 'brick': k = K_CRUMBLE; w.hp[p.id] = Math.max(1, CRUMBLE_HITS - (p.hits ?? 0)); break
      case 'mover':
        w.movers.push({ id: p.id, key: p.id * 4, kind: 'line', x: p.x, y: p.y, dir: p.rot % 4, k: 0, w: 3 * C, by: p.by })
        continue
      // v13 사물
      case 'copter':
        w.movers.push({ id: p.id, key: p.id * 4, kind: 'copter', x: p.x, y: p.y, dir: p.rot % 4, k: 0, w: 3 * C, by: p.by })
        continue
      case 'cloud': k = K_CRUMBLE; w.hp[p.id] = 1; w.temp.add(p.id); break
      case 'tire': k = K_TIRE; w.tires.push({ ...spot(p, p.rot % 2), x: p.x + 1, y: p.y + 1 }); break
      case 'gear': k = p.rot % 2 === 0 ? K_GEAR_CW : K_GEAR_CCW; break
      case 'plant': w.plants.push(spot(p, p.rot % 4)); break
      case 'boxer': w.boxers.push(spot(p, p.rot % 4)); break
      case 'hive': w.hives.push(spot(p)); break
      case 'pump': break
      case 'coin': w.picks.push({ ...spot(p), kind: 'coin' }); continue
      case 'jetpack': w.picks.push({ ...spot(p), kind: 'jet' }); continue
      case 'watch': w.picks.push({ ...spot(p), kind: 'watch' }); continue
      case 'wheel':
        for (let k = 0; k < 4; k++) w.movers.push({ id: p.id, key: p.id * 4 + k, kind: 'wheel', x: p.x, y: p.y, dir: p.rot % 4, k, w: WHEEL_W, by: p.by })
        continue
      default: k = K_SOLID
    }
    for (const [x, y] of placedCells(p)) {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue
      kind[y * COLS + x] = k
      owner[y * COLS + x] = p.id
    }
  }
  attachHoney(w, placed)
  const pairs = portalPairs(placed)
  for (const pt of w.portals) pt.pair = pairs.get(pt.id)?.id ?? -1
  // 직선으로 닿는 칸 수: 다음 칸부터 단단한 칸(무너지는 발판·문은 있는 것으로 친다)이나 맵 밖까지, 최대 max칸
  const reach = (x: number, y: number, dx: number, dy: number, max: number) => {
    let n = 0
    let cx = x + dx
    let cy = y + dy
    while (n < max && cx >= -1 && cx <= COLS && cy >= -1 && cy <= ROWS) {
      if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) {
        const k = kind[cy * COLS + cx]
        if (k === K_ROCK || (k >= K_SOLID && !isGate(k))) break
      }
      n++
      cx += dx
      cy += dy
    }
    return n
  }
  for (const p of placed) {
    if (p.item === 'cannon' || p.item === 'arrow' || p.item === 'sling') {
      const [dx, dy] = cannonDir(p.rot)
      const n = reach(p.x, p.y, dx, dy, COLS + ROWS)
      const my = p.y * C + C / 2 + (dy * C) / 2
      const shot = p.item === 'arrow'
        ? { kind: 'arrow' as const, first: ARROW_FIRST, every: ARROW_EVERY, v: ARROW_V, r: ARROW_R }
        : p.item === 'sling'
          ? { kind: 'stone' as const, first: STONE_FIRST, every: STONE_EVERY, v: STONE_V, r: STONE_R }
          : { kind: 'ball' as const, first: CANNON_FIRST, every: CANNON_EVERY, v: BULLET_V, r: BULLET_R }
      w.cannons.push({ id: p.id, mx: p.x * C + C / 2 + (dx * C) / 2, my, dx, dy, max: n * C, by: p.by, path: new Int32Array(0), caps: [], ...shot })
    } else if (p.item === 'glider') {
      // 나뭇잎 글라이더: 2칸 폭이 막히기 전까지(최대 GLIDER_MAX칸) 날아간다
      const d = p.rot % 2 === 1 ? -1 : 1
      const n = reach(p.x, p.y, d, 0, GLIDER_MAX)
      w.movers.push({ id: p.id, key: p.id * 4, kind: 'glider', x: p.x, y: p.y, dir: p.rot % 2, k: 0, w: GLIDER_W, by: p.by, len: Math.max(0, n * C - GLIDER_W) })
    } else if (p.item === 'pump') {
      const [dx, dy] = cannonDir(p.rot)
      w.pumps.push(spot(p, p.rot % 4, reach(p.x, p.y, dx, dy, PUMP_LEN)))
    } else if (p.item === 'flame') {
      const [dx, dy] = flameDir(p.rot)
      w.flames.push(spot(p, ((p.rot % 8) + 8) % 8, reach(p.x, p.y, dx, dy, FLAME_LEN)))
    } else if (p.item === 'fan') {
      // 선풍기(2칸, v6): 칸마다 바람 줄 하나(막힌 길이가 다를 수 있다)
      const [dx, dy] = cannonDir(p.rot)
      for (const [x, y] of placedCells(p)) w.fans.push({ ...spot(p, p.rot % 4, reach(x, y, dx, dy, FAN_LEN)), x, y })
    }
  }
  for (const c of w.cannons) simBullet(w, c)
  // 맵 장치(v13)
  ;(map.icicles ?? []).forEach(([x, y], k) => {
    const out: number[] = []
    let yy = y * C + C / 2
    let vy = 0
    for (let i = 0; i < 400; i++) {
      vy = Math.min(FALL_MAX, vy + GRAV)
      yy += vy
      const cy = floorDiv(yy + ICICLE_R, C)
      if (cy >= ROWS) break
      const kk = cy >= 0 ? kind[cy * COLS + x] : K_EMPTY
      if (kk === K_ROCK || kk === K_WATER || (kk >= K_SOLID && !isGate(kk))) break
      out.push(yy)
    }
    w.icicles.push({ x, y, k, path: Int32Array.from(out) })
  })
  if (map.low) { const [x0, y0, x1, y1] = map.low; w.low = [x0 * C, y0 * C, (x1 + 1) * C, (y1 + 1) * C] }
  if (map.cart) w.cart = { ...map.cart }
  return w
}

/**
 * 꿀(v15): 칸을 차지하지 않는 접착제. 블록·움직이는 발판 칸의 한 테두리에 칠하고, 그 테두리를 사이에 둔 두 칸의 것
 * (블록 HONEY_STICK·함정 HONEY_TRAPS·움직이는·프로펠러 발판 판자)을 한 덩어리로 붙인다(꿀끼리 이어지면 덩어리도 이어진다).
 * 덩어리에 발판이 있으면 나머지가 그 발판을 따라 움직인다(발판이 둘이면 먼저 놓인 발판). 붙은 사물의 칸은 고정 칸에서 빠져
 * 발판을 따라 움직이는 칸(cell)이 되고, 함정의 판정은 carryOffset만큼 옮겨서 한다(offOf)
 */
function attachHoney(w: World, placed: readonly Placed[]) {
  const honeys = placed.filter((p) => p.item === 'honey')
  if (honeys.length === 0) return
  const inMap = (x: number, y: number) => x >= 0 && x < COLS && y >= 0 && y < ROWS
  const glue = (p: Placed) => HONEY_STICK.has(p.item) || HONEY_TRAPS.has(p.item)
  const item = new Map<number, Placed>()
  for (const p of placed) if (glue(p)) for (const [x, y] of placedCells(p)) if (inMap(x, y)) item.set(y * COLS + x, p)
  const hostAt = new Map<number, Mover>()
  for (const m of w.movers) {
    if (m.kind !== 'line' && m.kind !== 'copter') continue
    const host = placed.find((p) => p.id === m.id)
    if (host) for (const [x, y] of placedCells(host)) if (inMap(x, y) && !hostAt.has(y * COLS + x)) hostAt.set(y * COLS + x, m)
  }
  const parent = new Map<string, string>()
  const find = (a: string): string => { let r = a; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(a, r); return r }
  const add = (a: string) => { if (!parent.has(a)) parent.set(a, a) }
  const keyAt = (x: number, y: number): string | null => {
    if (!inMap(x, y)) return null
    const m = hostAt.get(y * COLS + x)
    if (m) return `m${m.key}`
    const p = item.get(y * COLS + x)
    return p ? `p${p.id}` : null
  }
  const glued = new Map<number, string>()
  for (const h of honeys) {
    const [dx, dy] = HONEY_DIRS[((h.rot % 4) + 4) % 4]
    const a = keyAt(h.x, h.y)
    const c = keyAt(h.x + dx, h.y + dy)
    const ks = [a, c].filter((k): k is string => k !== null)
    if (ks.length === 0) continue
    for (const k of ks) add(k)
    if (ks.length === 2) { const ra = find(ks[0]); const rc = find(ks[1]); if (ra !== rc) parent.set(rc, ra) }
    glued.set(h.id, ks[0])
  }
  const hostOf = new Map<string, Mover>()
  for (const m of w.movers) {
    const k = `m${m.key}`
    if ((m.kind === 'line' || m.kind === 'copter') && parent.has(k) && !hostOf.has(find(k))) hostOf.set(find(k), m)
  }
  let key = 1 << 20
  for (const p of placed) {
    const k = `p${p.id}`
    const m = glue(p) && parent.has(k) ? hostOf.get(find(k)) : undefined
    if (!m) continue
    w.carry.set(p.id, m)
    for (const [x, y] of placedCells(p)) {
      if (!inMap(x, y)) continue
      const i = y * COLS + x
      // 칸을 차지한 것(블록, 함정의 받침)만 움직이는 칸이 된다. 칸이 없는 함정(가시 줄·가시 공·톱날 레일)은 판정만 옮긴다
      if (w.owner[i] !== p.id) continue
      w.movers.push({ id: p.id, key: key++, kind: 'cell', x, y, dir: 0, k: 0, w: C, h: C, by: p.by, surf: w.kind[i], host: m })
      w.kind[i] = w.map.tiles[i] === T_ROCK ? K_ROCK : w.map.tiles[i] === T_WATER ? K_WATER : K_EMPTY
      w.owner[i] = -1
    }
  }
  for (const h of honeys) {
    const g = glued.get(h.id)
    const m = g ? hostOf.get(find(g)) : undefined
    if (!m) continue
    w.carry.set(h.id, m)
    // 판자 칸과 그 바로 밑 칸 사이 테두리에 칠했으면 판자와 밑 칸의 틈을 꿀 줄기로 잇는다
    const r = ((h.rot % 4) + 4) % 4
    const upper = r === 1 ? h.y : r === 3 ? h.y - 1 : -1
    if (upper === m.y && h.x >= m.x && h.x <= m.x + 2 && hostAt.get(upper * COLS + h.x) === m && !w.strands.some((q) => q.x === h.x && q.y === upper + 1)) {
      w.strands.push({ x: h.x, y: upper + 1, host: m })
    }
  }
}

/** 놓인 사물 id가 꿀로 발판에 붙어 걸음 t에 옮겨 간 거리(sub, 붙지 않았으면 0) */
function offOf(w: World, id: number, t: number): [number, number] {
  const m = w.carry.size > 0 ? w.carry.get(id) : undefined
  return m ? carryOffset(m, t) : [0, 0]
}
/** 붙은 함정의 판정용: 몸을 함정이 옮겨 간 만큼 거꾸로 옮긴 사본(함정의 처음 자리 기준으로 재면 된다) */
function rel(w: World, b: Body, id: number): Body {
  const [ox, oy] = offOf(w, id, b.wt)
  return ox === 0 && oy === 0 ? b : { ...b, x: b.x - ox, y: b.y - oy }
}

/** 탄 하나의 수명 상한(걸음) */
const BULLET_LIFE = 600
/** 캐논 안에 숨은 탄의 자리 표시 */
const HIDDEN = -(2 ** 30)

/** 대포 탄의 길을 미리 계산한다(정수 셈, 놓인 사물만 본다: 문·무너지는 발판은 있는 것으로 친다) */
function simBullet(w: World, c: Cannon) {
  const out: number[] = []
  let x = c.mx
  let y = c.my
  let vx = c.dx * c.v
  let vy = c.dy * c.v
  let grav = false
  let hold = 0
  let holdIn: Spot | null = null
  let skip = -1 // 막 빠져나온 캐논(벗어날 때까지 다시 들어가지 않는다)
  const inLauncher = (l: Spot, px: number, py: number) => px >= l.x * C && px < (l.x + 2) * C && py >= l.y * C && py < (l.y + 2) * C
  for (let k = 0; k < BULLET_LIFE; k++) {
    if (holdIn) {
      if (--hold > 0) { out.push(HIDDEN, HIDDEN); continue }
      const [d, up] = launchDir(holdIn.dir)
      x = holdIn.x * C + C + d * (C / 2)
      y = up ? holdIn.y * C - BULLET_R : (holdIn.y + 2) * C + BULLET_R
      vx = d * LAUNCH_VX
      vy = up ? -LAUNCH_VY : LAUNCH_VY
      grav = true
      skip = holdIn.id
      c.caps[c.caps.length - 1][2] = k
      holdIn = null
      out.push(x, y)
      continue
    }
    // 소용돌이: 몸과 같은 끌어당김
    for (const o of w.holes) {
      const ox = o.x * C + C / 2 - x
      const oy = o.y * C + C / 2 - y
      const d = isqrt(ox * ox + oy * oy)
      if (d >= HOLE_R || d === 0) continue
      const a = holePull(d)
      vx += tdiv(a * ox, d)
      vy += tdiv(a * oy, d)
    }
    if (grav) vy = Math.min(FALL_MAX, vy + GRAV)
    // 한 걸음을 8u 이하로 쪼개 벽을 뚫지 않게
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(vx), Math.abs(vy)) / (8 * SUB)))
    let dead = false
    const x0 = x
    const y0 = y
    for (let i = 1; i <= n && !dead && !holdIn; i++) {
      x = x0 + tdiv(vx * i, n)
      y = y0 + tdiv(vy * i, n)
      // 맵 밖: 캐논에서 나온 탄(중력)만 위로 높이 나갔다가 돌아올 수 있다
      if (x < -C || x > (COLS + 1) * C || y > (ROWS + 1) * C || y < (grav ? -40 * C : -C)) { dead = true; break }
      for (const o of w.holes) {
        const ox = o.x * C + C / 2 - x
        const oy = o.y * C + C / 2 - y
        if (ox * ox + oy * oy < HOLE_CORE * HOLE_CORE) dead = true
      }
      if (dead) break
      for (const l of w.launchers) {
        if (!inLauncher(l, x, y)) { if (l.id === skip) skip = -1; continue }
        if (l.id === skip) continue
        holdIn = l
        hold = 1 // 탄은 캐논 안에서 기다리지 않는다(v12, 사람만 LAUNCH_HOLD)
        c.caps.push([l.id, k, BULLET_LIFE])
        break
      }
      if (holdIn) break
      const cx = floorDiv(x, C)
      const cy = floorDiv(y, C)
      if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) continue
      const i2 = cy * COLS + cx
      const kd = w.kind[i2]
      if (w.owner[i2] === c.id || kd === K_LAUNCH) continue
      if (kd === K_ROCK || (kd >= K_SOLID && !isGate(kd))) dead = true
      // 한쪽 문은 탄도 정한 쪽으로 갈 때만 지나간다(v12)
      else if (kd === K_GATE_R ? vx <= 0 : kd === K_GATE_L ? vx >= 0 : kd === K_GATE_D ? vy <= 0 : kd === K_GATE_U ? vy >= 0 : false) dead = true
    }
    if (dead) break
    out.push(holdIn ? HIDDEN : x, holdIn ? HIDDEN : y)
  }
  c.path = Int32Array.from(out)
}

/** 걸음 t에 캐논 id 안에 대포 탄이 들어 있는가(그림: 캐논이 흔들린다) */
export function launcherLoaded(w: World, id: number, t: number): boolean {
  for (const c of w.cannons) {
    if (c.caps.length === 0 || t < c.first) continue
    const last = c.first + Math.floor((t - c.first) / c.every) * c.every
    for (let f = last; f >= c.first && t - f < BULLET_LIFE; f -= c.every) {
      const k = t - f
      for (const [lid, k0, k1] of c.caps) if (lid === id && k >= k0 && k < k1) return true
    }
  }
  return false
}

/** 끝난 까닭(그리기·효과용, 점수는 by만 본다) */
export type How =
  | 'goal' | 'time' | 'quit' | 'water' | 'fall'
  | 'spike' | 'saw' | 'bullet' | 'ball' | 'flip' | 'flame' | 'spin' | 'hole' | 'door' | 'trig' | 'wreck'
  /** v13: 화살·돌·프로펠러·꽃·벌·끼임(도는 판자)·고드름·광차 */
  | 'arrow' | 'stone' | 'prop' | 'bite' | 'bee' | 'crush' | 'icicle' | 'cart' | 'punch'
export type EndKind = 'goal' | 'dead' | 'time'
/** 효과용 사건(판정과 무관): 화면이 몸에 ev 배열을 달아 두면 step이 채운다 */
export type Fx =
  | { k: 'jump' | 'land' | 'walljump' | 'spring' | 'launch' | 'portal' | 'enter'; x: number; y: number; d?: number }
  | { k: 'crumble' | 'trig'; id: number; x: number; y: number }
  | { k: 'pick'; id: number; x: number; y: number; d: number }
  | { k: 'punch' | 'hive'; id: number; x: number; y: number }
/** 달리기 시작부터 최대 3초. 첫 이탈 즉시 끝나고 되돌아와도 다시 켜지지 않는다. */
export const START_GUARD_TICKS = 3 * HZ
export type Body = {
  startGuard: boolean
  x: number
  y: number
  vx: number
  vy: number
  ground: boolean
  coyote: number
  buf: number
  prevJ: boolean
  /** 닿은 벽 쪽(-1 왼쪽, 1 오른쪽, 0 없음)과 미끄러지는 중인지 */
  touch: number
  slide: boolean
  lock: number
  /** 스프링·캐논에 튕겨 올라가는 중(점프를 떼도 덜 올라가지 않는다) */
  boost: boolean
  /** 웅크림(땅에서 아래 키): 키가 HC로 줄고 움직이지 못한다 */
  crouch: boolean
  /** 발밑 칸 종류 */
  surf: number
  t: number
  /** 무너지는 발판 id → 밟은 걸음 */
  crumble: Record<number, number>
  /** 무너지는 발판이 밟힌 걸음(v12): 사물 id → 걸음 목록(오름차순, 남이 밟은 것도 든다). hp번째 걸음이 crumble[id]가 된다 */
  hitAt: Record<number, number[]>
  /** 내가 밟은 것만: [id, 걸음, id, 걸음, …] (위치 메시지로 남에게 알린다) */
  mine: number[]
  /** 지난 걸음에 딛고 있던 무너지는 발판 id(새로 디딘 것만 밟은 수로 센다) */
  on: number[]
  /** 숨은 가시 id → 밟은 걸음 */
  trig: Record<number, number>
  /** 캐논 안(id, 들어간 걸음) */
  inside: { id: number; t: number; dir: number } | null
  /** 순간이동 문을 다시 탈 수 있는가(문 밖으로 나오면 다시 켜진다) */
  armed: boolean
  /** post: 시체가 골에 닿은 사후 골인(v13). by는 죽인 사람 그대로 */
  end: { kind: EndKind; t: number; by: number | null; how: How; post?: boolean } | null
  /** 시체로 더 움직일 걸음(v13, 0이면 끝). 죽은 뒤에도 이 값이 0이 될 때까지 걸음을 돌린다 */
  corpse: number
  /** 시체가 멈춰 있던 걸음 수 */
  still: number
  /** 세계 시계(v13): 함정·움직이는 사물은 이 걸음으로 움직인다. 모래시계를 주우면 반 속도 */
  wt: number
  slow: number
  /** 로켓 배낭 연료(걸음)와 이번 걸음에 뿜었는지 */
  jet: number
  thrust: boolean
  /** 주운 것(사물 id, 주운 차례) */
  got: number[]
  /** 쫓아오는 벌(벌집 id, sub 자리) */
  bees: { id: number; x: number; y: number; t: number; v: number }[]
  /** 지난 걸음에 물줄기 안이었다(뛰지 못한다) */
  wet: boolean
  /** 그리기용: 바라보는 쪽 */
  face: 1 | -1
  /** 올라타 있는 움직이는 발판(Mover.key), 없으면 -1(v10) */
  ride?: number
  /** 이 몸에 막혀 사라진 나뭇잎(v15): Mover.key → 몇 번째로 쏜 것 */
  cut?: Record<number, number>
  /** 효과 사건(있으면 채운다) */
  ev?: Fx[]
}

export function spawn(map: MapDef): Body {
  return {
    startGuard: !!map.startZone,
    x: map.start.x * C + C / 2, y: (map.start.y + 1) * C, vx: 0, vy: 0, ground: true, coyote: 0, buf: 0, prevJ: false,
    touch: 0, slide: false, lock: 0, boost: false, crouch: false, surf: K_ROCK, t: 0, crumble: {}, hitAt: {}, mine: [], on: [], trig: {}, inside: null, armed: true,
    end: null, face: 1, corpse: 0, still: 0, wt: 0, slow: 0, jet: 0, thrust: false, got: [], bees: [], wet: false,
  }
}

const tdiv = (a: number, b: number) => Math.trunc(a / b)
const floorDiv = (a: number, b: number) => Math.floor(a / b)
const mod = (a: number, b: number) => ((a % b) + b) % b

/** 문이 걸음 t에 닫혀 있는가 */
export const doorShut = (t: number) => mod(t, DOOR_PERIOD) < DOOR_SHUT
/** 화염이 걸음 t에 나오는가 */
export const flameOn = (t: number) => { const p = mod(t, FLAME_PERIOD); return p >= FLAME_ON && p < FLAME_OFF }
/** 순간이동 문이 걸음 t에 열려 있는가 */
export const portalOpen = (t: number) => mod(t, PORTAL_PERIOD) < PORTAL_OPEN
/** 뒤집개 가시 면: 0 = 처음 면(위·왼쪽은 dir에 따라), 1 = 반대 면 */
export const flipSide = (t: number) => Math.floor(t / FLIP_PERIOD) % 2

/** 그 칸이 지금(걸음 t) 무엇인가. 맵 좌우 밖은 벽, 위·아래 밖은 빈칸 */
function kindAt(w: World, b: Body, cx: number, cy: number): number {
  if (cx < 0 || cx >= COLS) return K_ROCK
  if (cy < 0 || cy >= ROWS) return K_EMPTY
  const i = cy * COLS + cx
  const k = w.kind[i]
  if (k === K_CRUMBLE) {
    const at = b.crumble[w.owner[i]]
    if (at !== undefined && b.t >= at + CRUMBLE_DELAY) return K_EMPTY
  } else if (k === K_DOOR && !doorShut(b.wt)) return K_EMPTY
  else if (k === K_TIRE) return tireSolid(w, w.owner[i], cx, cy, b.wt) ? K_SOLID : K_EMPTY
  return k
}

/** 도는 판자(v13): 가운데 칸은 늘, 팔은 지금 방향(가로·세로) 쪽만 단단하다 */
export function tireSolid(w: World, id: number, cx: number, cy: number, t: number): boolean {
  const q = w.tires.find((r) => r.id === id)
  if (!q) return false
  if (cx === q.x && cy === q.y) return true
  return (Math.floor(t / TIRE_PERIOD) + q.dir) % 2 === 0 ? cy === q.y : cx === q.x
}
/** 걸음 t의 도는 판자 방향(0 가로·1 세로) */
export const tirePhase = (q: { dir: number }, t: number) => (Math.floor(t / TIRE_PERIOD) + q.dir) % 2
/** 다음 걸음의 세계 시계(모래시계: 두 걸음에 한 번만 간다) */
const nextWt = (b: Body) => (b.slow > 0 && (b.slow & 1) === 1 ? b.wt : b.wt + 1)
/** 걸음을 하나 넘긴다(몸 걸음과 세계 시계) */
function tickOn(b: Body) {
  b.t++
  b.wt = nextWt(b)
  if (b.slow > 0) b.slow--
}
const isSolid = (k: number) => k === K_ROCK || (k >= K_SOLID && !isGate(k))
/** 지금 키(웅크리면 HC) */
export const heightOf = (b: Body) => (b.crouch ? HC : H)

/** 웅크렸다 일어설 자리가 있는가(머리 위 HC~H 사이에 단단한 칸이 없다) */
function canStand(w: World, b: Body): boolean {
  const l = floorDiv(b.x - HW, C)
  const r = floorDiv(b.x + HW - 1, C)
  const top = floorDiv(b.y - H, C)
  const bot = floorDiv(b.y - HC - 1, C)
  for (let cy = top; cy <= bot; cy++) for (let cx = l; cx <= r; cx++) if (isSolid(kindAt(w, b, cx, cy))) return false
  // 움직이는 단단한 것(v15)
  const t1 = nextWt(b)
  for (const m of w.movers) {
    if (!moverLive(m, t1, b)) continue
    const rc = moverRect(m, t1)
    if (b.x - HW < rc[2] && b.x + HW > rc[0] && b.y - H < rc[3] && b.y - HC > rc[1]) return false
  }
  return true
}

/** 닿은 벽 칸 종류(없으면 0) */
function wallKind(w: World, b: Body, side: number): number {
  const top = floorDiv(b.y - heightOf(b), C)
  const bot = floorDiv(b.y - 1, C)
  const col = side > 0 ? floorDiv(b.x + HW, C) : floorDiv(b.x - HW - 1, C)
  for (let cy = top; cy <= bot; cy++) { const k = kindAt(w, b, col, cy); if (isSolid(k)) return k }
  return 0
}

/** (x, y)에 키 h인 몸이 들어갈 자리가 있는가 */
function fits(w: World, b: Body, x: number, y: number, h: number): boolean {
  for (let cy = floorDiv(y - h, C); cy <= floorDiv(y - 1, C); cy++) {
    for (let cx = floorDiv(x - HW, C); cx <= floorDiv(x + HW - 1, C); cx++) if (isSolid(kindAt(w, b, cx, cy))) return false
  }
  return true
}

/** 계단 오르기: 막은 칸이 발 높이의 계단이면 한 칸 위로 올라선다 */
function stairUp(w: World, b: Body, nx: number, col: number, h: number): boolean {
  if (!b.ground) return false
  const row = floorDiv(b.y - 1, C)
  if (kindAt(w, b, col, row) !== K_STAIR) return false
  const ny = row * C
  if (!fitsAt(w, b, nx, ny, h, nextWt(b))) return false
  b.x = nx
  b.y = ny
  return true
}

function approach(v: number, target: number, step: number): number {
  if (v < target) return Math.min(target, v + step)
  if (v > target) return Math.max(target, v - step)
  return v
}

function surfRank(k: number): number {
  if (k === K_SPRING) return 6
  if (k === K_BELT_R || k === K_BELT_L || isGear(k)) return 5
  if (k === K_ICE) return 4
  if (k === K_GLUE) return 3
  if (k === K_CRUMBLE) return 2
  return k === K_EMPTY || k === K_WATER ? 0 : 1
}

function boxHitsRect(b: Body, l: number, t: number, r: number, bt: number): boolean {
  return b.x - HW < r && b.x + HW > l && b.y - heightOf(b) < bt && b.y > t
}
function boxHitsCircle(b: Body, cx: number, cy: number, r: number): boolean {
  const px = Math.max(b.x - HW, Math.min(cx, b.x + HW))
  const py = Math.max(b.y - heightOf(b), Math.min(cy, b.y))
  const dx = px - cx
  const dy = py - cy
  return dx * dx + dy * dy < r * r
}

/** 걸음 t의 톱 중심 */
export function sawPos(s: Saw, t: number): [number, number] {
  const p = t % SAW_PERIOD
  const half = SAW_PERIOD / 2
  const f = p < half ? p : SAW_PERIOD - p
  return [s.x0 + tdiv(s.dx * f, half), s.y0 + tdiv(s.dy * f, half)]
}

/** 걸음 t의 회전 톱 날 중심(sub). 처음엔 가운데 오른쪽 */
export function spinPos(s: { x: number; y: number; dir: number }, t: number): [number, number] {
  const a = tdiv(mod(t, SPIN_PERIOD) * 256, SPIN_PERIOD) * (s.dir % 2 === 1 ? -1 : 1) + (s.dir >= 2 ? 128 : 0)
  return [s.x * C + C / 2 + tdiv(SPIN_R * icos(a), 1024), s.y * C + C / 2 + tdiv(SPIN_R * isin(a), 1024)]
}

/** 걸음 t의 쇠공 중심(sub) */
export function wreckPos(s: { x: number; y: number; dir?: number }, t: number): [number, number] {
  const a = tdiv(WRECK_AMP * isin(tdiv(mod(t, WRECK_PERIOD) * 256, WRECK_PERIOD)), 1024)
  let ox = tdiv(WRECK_L * isin(a), 1024)
  let oy = tdiv(WRECK_L * icos(a), 1024)
  // 돌림(v9): 매달린 쪽을 시계 방향 90°씩(0 아래 · 1 왼쪽 · 2 위 · 3 오른쪽)
  for (let k = 0; k < (((s.dir ?? 0) % 4) + 4) % 4; k++) { const nx = -oy; oy = ox; ox = nx }
  return [s.x * C + C / 2 + ox, s.y * C + C / 2 + oy]
}

/** 걸음 t에 날고 있는 대포 탄 중심들 */
export function bulletsAt(c: Cannon, t: number): [number, number][] {
  const out: [number, number][] = []
  if (t < c.first) return out
  const last = c.first + Math.floor((t - c.first) / c.every) * c.every
  const len = c.path.length >> 1
  for (let f = last; f >= c.first; f -= c.every) {
    const k = t - f
    if (k >= len) break
    const x = c.path[2 * k]
    if (x !== HIDDEN) out.push([x, c.path[2 * k + 1]])
  }
  return out
}

/** 뒤집개 가시의 가시 면 사각형(sub): [왼, 위, 오른, 아래] */
export function flipRect(f: Spot, t: number): [number, number, number, number] {
  const side = flipSide(t) ^ (f.dir >= 2 ? 1 : 0)
  const x0 = f.x * C
  const y0 = f.y * C
  const ins = 2 * SUB
  if (f.dir % 2 === 0) return side === 0 ? [x0 + ins, y0 - FLIP_DEPTH, x0 + C - ins, y0] : [x0 + ins, y0 + C, x0 + C - ins, y0 + C + FLIP_DEPTH]
  return side === 0 ? [x0 - FLIP_DEPTH, y0 + ins, x0, y0 + C - ins] : [x0 + C, y0 + ins, x0 + C + FLIP_DEPTH, y0 + C - ins]
}

/** 바람·불꽃 칸 줄의 사각형(sub): 사물 다음 칸부터 len칸, 가로 폭은 inset만큼 줄인다 */
export function beamRect(s: Spot, inset: number): [number, number, number, number] | null {
  if (s.len <= 0) return null
  const [dx, dy] = cannonDir(s.dir)
  const x0 = s.x * C
  const y0 = s.y * C
  if (dx > 0) return [x0 + C, y0 + inset, x0 + C + s.len * C, y0 + C - inset]
  if (dx < 0) return [x0 - s.len * C, y0 + inset, x0, y0 + C - inset]
  if (dy > 0) return [x0 + inset, y0 + C, x0 + C - inset, y0 + C + s.len * C]
  return [x0 + inset, y0 - s.len * C, x0 + C - inset, y0]
}

/** 대각선 불꽃의 반지름 */
const FLAME_DIAG_R = 8 * SUB

/** 불꽃(켜져 있을 때)에 닿았는가. 가로·세로는 칸 줄 사각형, 대각선은 칸 4분의 1마다 놓은 원 */
function flameHits(b: Body, f: Spot): boolean {
  if (f.len <= 0) return false
  if (f.dir % 2 === 0) {
    const rc = beamRect({ ...f, dir: f.dir / 2 }, 5 * SUB)
    return !!rc && boxHitsRect(b, rc[0], rc[1], rc[2], rc[3])
  }
  const [dx, dy] = flameDir(f.dir)
  const cx = f.x * C + C / 2
  const cy = f.y * C + C / 2
  for (let q = 3; q <= f.len * 4; q++) if (boxHitsCircle(b, cx + (dx * q * C) / 4, cy + (dy * q * C) / 4, FLAME_DIAG_R)) return true
  return false
}

const trigFace = (w: World, id: number) => (w.triggers.find((g) => g.id === id)?.dir ?? 0) % 4

/** 숨은 가시가 솟는 면 바깥 사각형(sub): 가시가 솟는 쪽으로 depth만큼, 옆은 3u씩 안으로 */
export function trigRect(g: Spot, depth: number): [number, number, number, number] {
  const x0 = g.x * C
  const y0 = g.y * C
  const ins = 3 * SUB
  switch (g.dir % 4) {
    case 1: return [x0 + C, y0 + ins, x0 + C + depth, y0 + C - ins]
    case 2: return [x0 + ins, y0 + C, x0 + C - ins, y0 + C + depth]
    case 3: return [x0 - depth, y0 + ins, x0, y0 + C - ins]
    default: return [x0 + ins, y0 - depth, x0 + C - ins, y0]
  }
}

/** 숨은 가시가 걸음 t에 솟아 있는가 */
export function trigUp(b: Body, id: number, t: number): boolean {
  const at = b.trig[id]
  return at !== undefined && t >= at + TRIG_DELAY && t < at + TRIG_DELAY + TRIG_UP
}

const fx = (b: Body, e: Fx) => { if (b.ev) b.ev.push(e) }

/** 무너지는 발판·줍는 것이 걸음 at에 닿았다: 걸음 목록에 차례대로 끼워 넣는다 */
function insertTick(b: Body, id: number, at: number): number[] {
  const arr = (b.hitAt[id] ??= [])
  let i = arr.length
  while (i > 0 && arr[i - 1] > at) i--
  arr.splice(i, 0, at)
  return arr
}

/**
 * 무너지는 발판이 걸음 at에 한 번 밟혔다(v12). 밟힌 걸음을 차례대로 끼워 넣고, hp번째 걸음이 무너지기 시작하는 걸음(crumble[id])이 된다.
 * 줍는 것(v13)은 걸음만 끼워 넣는다(가장 이른 걸음의 사람이 가진다). 돌려주는 값: 무너지기 시작하는 걸음(아직이면 -1)
 */
export function addTouch(w: World, b: Body, id: number, at: number): number {
  const arr = insertTick(b, id, at)
  const hp = w.hp[id]
  if (hp === undefined || arr.length < hp) return -1
  b.crumble[id] = arr[hp - 1]
  return arr[hp - 1]
}

/** 시체가 남는 죽음(v13): 함정에 맞은 것. 물·떨어짐·소용돌이·불·끼임·기권은 남지 않는다. 시체는 밀리고, 골에 밀려 들어가면 사후 골인 */
export const CORPSE_HOW: ReadonlySet<How> = new Set<How>(['spike', 'saw', 'bullet', 'arrow', 'stone', 'ball', 'flip', 'spin', 'wreck', 'trig', 'prop', 'bite', 'bee', 'icicle', 'cart', 'punch'])

function die(b: Body, how: How, by: number | null) {
  b.end = { kind: 'dead', t: b.t, by, how }
  b.bees = []
  b.thrust = false
  if (CORPSE_HOW.has(how) && !b.inside) {
    // 시체: 살짝 튀어 올랐다가 떨어지고, 바람·컨베이어·꽃·주먹에 밀린다
    b.corpse = CORPSE_TICKS
    b.still = 0
    b.vy = Math.min(b.vy, -CORPSE_POP)
    b.vx = -b.face * 300
    b.ground = false
    b.ride = -1
    b.slide = false
  }
}

/** 낮은 중력 구역 안인가(맵 장치) */
const inLow = (w: World, b: Body) => !!w.low && boxHitsRect(b, w.low[0], w.low[1], w.low[2], w.low[3])
/** 발밑이 미는 속도: 컨베이어·톱니 발판 윗면 */
const surfPush = (s: number) => (s === K_BELT_R ? BELT_PUSH : s === K_BELT_L ? -BELT_PUSH : s === K_GEAR_CW ? GEAR_PUSH : s === K_GEAR_CCW ? -GEAR_PUSH : 0)

function updateStartGuard(w: World, b: Body) {
  const z = w.map.startZone
  if (b.startGuard && (!z || b.t >= START_GUARD_TICKS || b.x >= z.right * C || b.y > z.bottom * C || b.y <= z.top * C)) {
    b.startGuard = false
  }
}

/** 한 걸음. b를 바꾼다 */
export function step(w: World, b: Body, bits: number): void {
  if (b.end) {
    if (b.corpse > 0) stepCorpse(w, b)
    return
  }
  // 기권
  if ((bits & KEY_X) !== 0) { tickOn(b); die(b, 'quit', null); return }
  updateStartGuard(w, b)
  // 캐논 안: 잠시 멈췄다가 대각선으로
  if (b.inside) {
    const ins = b.inside
    tickOn(b)
    if (b.t >= ins.t + LAUNCH_HOLD) {
      const [d, up0] = launchDir(ins.dir)
      // 나오는 자리(v11): 바라보는 쪽(위·밑) → 막혔으면 바라보는 옆(방향은 그대로) → 반대쪽(위·밑) → 등 뒤 옆(v15).
      // 다 막혔으면 캐논 안에서 기다린다(v15, 전에는 막힌 칸으로 나와 끼었다)
      const h = heightOf(b)
      const top = b.y
      const below = top + 2 * C + h
      const sideX = b.x + d * (C + HW)
      const backX = b.x - d * (C + HW)
      const t1 = nextWt(b)
      const tries: [number, number, boolean][] = up0
        ? [[b.x, top, true], [sideX, top + 2 * C, true], [b.x, below, false], [backX, top + 2 * C, true]]
        : [[b.x, below, false], [sideX, top + 2 * C, false], [b.x, top, true], [backX, top + 2 * C, false]]
      const out = tries.find(([x, y]) => fitsAt(w, b, x, y, h, t1))
      if (!out) {
        b.prevJ = (bits & KEY_J) !== 0
        judge(w, b)
        return
      }
      b.x = out[0]
      b.y = out[1]
      const up = out[2]
      b.slide = false
      b.touch = 0
      b.inside = null
      b.vx = d * LAUNCH_VX
      b.vy = up ? -LAUNCH_VY : LAUNCH_VY
      b.lock = LAUNCH_LOCK
      b.boost = true
      b.face = d as 1 | -1
      b.ground = false
      b.crouch = false
      fx(b, { k: 'launch', x: b.x, y: b.y, d })
    }
    b.prevJ = (bits & KEY_J) !== 0
    judge(w, b)
    return
  }
  // 움직이는 단단한 것(v15): 태워 옮기고 민다. 밀 데가 없으면 끼어 탈락(원작: 압사도 놓은 사람의 함정 점수)
  const crusher = pushSolids(w, b)
  if (crusher) { tickOn(b); die(b, 'crush', crusher.by); return }
  const L = (bits & KEY_L) !== 0
  const R = (bits & KEY_R) !== 0
  const J = (bits & KEY_J) !== 0
  const D = (bits & KEY_D) !== 0
  const S = (bits & KEY_S) !== 0
  const pressed = J && !b.prevJ
  b.prevJ = J
  if (pressed) b.buf = BUFFER
  else if (b.buf > 0) b.buf--

  // 웅크리기: 땅에서 아래 키. 떼거나 땅을 떠나면 일어선다(머리 위가 막혔으면 웅크린 채)
  if (D && b.ground) b.crouch = true
  else if (b.crouch && canStand(w, b)) b.crouch = false

  // 가로 속도. 웅크리면 움직이지 못한다(일어설 수 없을 때만 기어간다)
  let dir = (R ? 1 : 0) - (L ? 1 : 0)
  if (dir !== 0) b.face = dir as 1 | -1
  if (b.lock > 0) { b.lock--; dir = 0 }
  const crawl = b.crouch && !canStand(w, b)
  if (b.crouch && !crawl) dir = 0
  const s = b.ground ? b.surf : K_EMPTY
  const walk = S ? RUN_MAX : WALK_MAX
  const max = crawl ? CRAWL_MAX : !b.ground ? (S ? RUN_MAX : AIR_MAX) : s === K_GLUE ? walk / 2 : walk
  let acc = b.ground ? ACC_GROUND : ACC_AIR
  let dec = b.ground ? DEC_GROUND : DEC_AIR
  if (s === K_ICE) { acc = ACC_ICE; dec = DEC_ICE }
  if (dir === 0) b.vx = approach(b.vx, 0, dec)
  else b.vx = approach(b.vx, dir * max, Math.abs(b.vx) > max && Math.sign(b.vx) === dir ? dec : acc)

  // 점프·벽 점프(물줄기 안에서는 못 한다, v13)
  b.wet = !b.startGuard && soaked(w, b)
  if (b.buf > 0 && (b.ground || b.coyote > 0) && !b.wet) {
    if (b.crouch && canStand(w, b)) b.crouch = false
    if (!b.crouch) {
      b.vy = -(s === K_GLUE ? GLUE_JUMP_V : JUMP_V)
      b.buf = 0
      b.coyote = 0
      b.ground = false
      fx(b, { k: 'jump', x: b.x, y: b.y })
    }
  } else if (b.buf > 0 && !b.ground && b.touch !== 0 && !b.wet) {
    b.vy = -WALLJUMP_VY
    b.vx = -b.touch * WALLJUMP_VX
    b.face = (-b.touch) as 1 | -1
    b.lock = WALL_LOCK
    b.buf = 0
    fx(b, { k: 'walljump', x: b.x + b.touch * HW, y: b.y - H / 2, d: b.touch })
  }

  // 중력(낮은 중력 구역은 40%, v13)
  const low = inLow(w, b)
  if (b.vy >= 0) b.boost = false
  b.vy += b.vy < 0 && !J && !b.boost ? (low ? tdiv(GRAV_RELEASE * 2, 5) : GRAV_RELEASE) : low ? GRAV_LOW : GRAV
  b.vy = Math.min(b.vy, b.slide ? SLIDE_MAX : FALL_MAX)
  // 로켓 배낭(v13): 공중에서 점프를 누르는 동안 위로
  b.thrust = false
  if (b.jet > 0 && J && !b.ground) { b.vy = Math.max(-JET_MAX, b.vy - JET_ACC); b.jet--; b.thrust = true }

  // 바람·소용돌이·물줄기(속도에 더한다)
  if (!b.startGuard) wind(w, b)

  // 가로 이동
  moveX(w, b, b.vx + (b.ground ? surfPush(s) : 0))

  // 세로 이동
  const wasGround = b.ground
  moveY(w, b, true)
  if (b.ground) b.coyote = COYOTE
  else if (wasGround && b.vy >= 0) b.coyote = COYOTE - 1
  else if (b.coyote > 0) b.coyote--

  // 벽. 톱니 발판 옆면에 매달리면(그쪽으로 누르면) 도는 쪽으로 올라가거나 내려간다(v13)
  if (!b.ground) {
    const wr = wallKind(w, b, 1)
    const wl = wallKind(w, b, -1)
    b.touch = wr ? 1 : wl ? -1 : 0
    b.slide = b.vy > 0 && ((R && !!wr) || (L && !!wl))
    const gear = R && isGear(wr) ? (wr === K_GEAR_CW ? -1 : 1) : L && isGear(wl) ? (wl === K_GEAR_CW ? 1 : -1) : 0
    if (gear !== 0) { b.vy = gear * GEAR_CLIMB; b.slide = false }
  } else {
    b.touch = 0
    b.slide = false
  }

  tickOn(b)
  pickUp(w, b)
  if (enterLauncher(w, b)) return
  portal(w, b)
  judge(w, b)
}

/** 시체 한 걸음(v13): 입력 없이 떨어지고 밀린다. 골에 닿으면 사후 골인, 물·떨어짐·소용돌이나 오래 멈추면 끝 */
function stepCorpse(w: World, b: Body) {
  b.corpse--
  if (pushSolids(w, b)) { b.corpse = 0; return }
  const px = b.x
  const py = b.y
  const s = b.ground ? b.surf : K_EMPTY
  b.vx = approach(b.vx, 0, !b.ground ? DEC_AIR : s === K_ICE ? DEC_ICE : DEC_GROUND)
  b.vy = Math.min(b.vy + (inLow(w, b) ? GRAV_LOW : GRAV), FALL_MAX)
  wind(w, b)
  moveX(w, b, b.vx + (b.ground ? surfPush(s) : 0))
  moveY(w, b, false)
  tickOn(b)
  // 도는 판자가 돌아오면 시체도 밀려나고, 밀 데가 없으면 거기서 끝난다
  if (w.tires.length > 0 && !unstick(w, b)) { b.corpse = 0; return }
  strike(w, b)
  const g = w.map.goal
  if (boxHitsRect(b, g.x * C, g.y * C, (g.x + 2) * C, (g.y + 2) * C)) {
    b.end = { ...b.end!, kind: 'goal', t: b.t, how: 'goal', post: true }
    b.corpse = 0
    return
  }
  if (inWater(w, b) || b.y - heightOf(b) > ROWS * C + C) { b.corpse = 0; return }
  for (const o of w.holes) if (boxHitsCircle(b, o.x * C + C / 2, o.y * C + C / 2, HOLE_CORE)) { b.corpse = 0; return }
  // 멈춤은 자리로 본다(컨베이어·톱니 위에서는 속도가 0이어도 움직인다)
  b.still = b.ground && b.x === px && b.y === py ? b.still + 1 : 0
  if (b.still >= CORPSE_STILL) b.corpse = 0
}

/** 가로 이동(벽·계단·옆 스프링, v15 움직이는 단단한 것의 옆면). ign: 함께 옮기는 중인 발판은 막지 않는다 */
function moveX(w: World, b: Body, dx: number, ign = -1) {
  const bh = heightOf(b)
  if (dx === 0) return
  let blocked = false
  if (w.movers.length > 0) {
    const t1 = nextWt(b)
    for (const m of w.movers) {
      if (m.key === ign || !moverLive(m, t1, b)) continue
      const r = moverRect(m, t1)
      if (b.y - bh >= r[3] || b.y <= r[1]) continue
      if (dx > 0 && r[0] >= b.x + HW && r[0] < b.x + HW + dx) { dx = r[0] - b.x - HW; blocked = true }
      else if (dx < 0 && r[2] <= b.x - HW && r[2] > b.x - HW + dx) { dx = r[2] - b.x + HW; blocked = true }
    }
    if (blocked) b.vx = 0
    if (dx === 0) return
  }
  const top = floorDiv(b.y - bh, C)
  const bot = floorDiv(b.y - 1, C)
  const nx = b.x + dx
  if (dx > 0) {
    const c0 = floorDiv(b.x + HW - 1, C) + 1
    const c1 = floorDiv(nx + HW - 1, C)
    let hit: number | null = null
    let hitK = 0
    for (let cx = c0; cx <= c1 && hit === null; cx++) {
      for (let cy = top; cy <= bot; cy++) { const k = kindAt(w, b, cx, cy); if (isSolid(k) || k === K_GATE_L) { hit = cx; hitK = k; break } }
    }
    if (hit === null) b.x = nx
    else if (stairUp(w, b, nx, hit, bh)) { /* 계단을 올랐다 */ }
    else {
      b.x = hit * C - HW
      b.vx = 0
      if (hitK === K_SPRING + 3) { b.vx = -SPRING_SIDE_VX; b.vy = -SPRING_SIDE_VY; b.lock = WALL_LOCK; b.face = -1; b.boost = true; fx(b, { k: 'spring', x: b.x + HW, y: b.y - bh / 2, d: 3 }) }
    }
  } else {
    const c0 = floorDiv(b.x - HW, C) - 1
    const c1 = floorDiv(nx - HW, C)
    let hit: number | null = null
    let hitK = 0
    for (let cx = c0; cx >= c1 && hit === null; cx--) {
      for (let cy = top; cy <= bot; cy++) { const k = kindAt(w, b, cx, cy); if (isSolid(k) || k === K_GATE_R) { hit = cx; hitK = k; break } }
    }
    if (hit === null) b.x = nx
    else if (stairUp(w, b, nx, hit, bh)) { /* 계단을 올랐다 */ }
    else {
      b.x = (hit + 1) * C + HW
      b.vx = 0
      if (hitK === K_SPRING + 1) { b.vx = SPRING_SIDE_VX; b.vy = -SPRING_SIDE_VY; b.lock = WALL_LOCK; b.face = 1; b.boost = true; fx(b, { k: 'spring', x: b.x - HW, y: b.y - bh / 2, d: 1 }) }
    }
  }
}

/** 세로 이동(내려앉기·머리 박기). touches: 무너지는 발판·숨은 가시를 밟은 것으로 센다(시체는 세지 않는다) */
function moveY(w: World, b: Body, touches: boolean) {
  const wasGround = b.ground
  const fallV = b.vy
  const bh = heightOf(b)
  const t1 = nextWt(b)
  b.ground = false
  b.ride = -1
  const l = floorDiv(b.x - HW, C)
  const r = floorDiv(b.x + HW - 1, C)
  const ny = b.y + b.vy
  const onNow: number[] = []
  if (b.vy > 0) {
    const r0 = floorDiv(b.y - 1, C) + 1
    const r1 = floorDiv(ny - 1, C)
    let land: number | null = null
    let best = K_EMPTY
    for (let cy = r0; cy <= r1 && land === null; cy++) {
      for (let cx = l; cx <= r; cx++) {
        const k = kindAt(w, b, cx, cy)
        if (isSolid(k) || k === K_GATE_U) {
          land = cy
          const kk = isGear(k) ? k : k >= K_SPRING ? (k === K_SPRING ? K_SPRING : K_SOLID) : k
          if (surfRank(kk) > surfRank(best)) best = kk
        }
      }
    }
    // 움직이는 단단한 것의 윗면(v15): 칸보다 높거나 같으면 올라탄다
    let sm: Mover | null = null
    let st = 0
    for (const m of w.movers) {
      if (!moverLive(m, t1, b)) continue
      const rc = moverRect(m, t1)
      if (b.x + HW <= rc[0] || b.x - HW >= rc[2] || rc[1] < b.y || rc[1] >= ny) continue
      if (sm === null || rc[1] < st) { sm = m; st = rc[1] }
    }
    if (sm && (land === null || st <= land * C)) {
      b.y = st
      b.vy = 0
      b.ground = true
      b.surf = sm.surf ?? K_SOLID
      b.ride = sm.key
      if (!wasGround && fallV > GRAV * 4) fx(b, { k: 'land', x: b.x, y: b.y, d: fallV })
    } else if (land === null) b.y = ny
    else {
      b.y = land * C
      b.vy = 0
      b.ground = true
      b.surf = best
      if (!wasGround && fallV > GRAV * 4) fx(b, { k: 'land', x: b.x, y: b.y, d: fallV })
      if (best === K_SPRING) { b.vy = -SPRING_V; b.ground = false; b.boost = true; fx(b, { k: 'spring', x: b.x, y: b.y, d: 0 }) }
      // 밟은 무너지는 발판·숨은 가시
      for (let cx = l; cx <= r && touches; cx++) {
        if (cx < 0 || cx >= COLS || land >= ROWS) continue
        const i = land * COLS + cx
        const k = kindAt(w, b, cx, land)
        const id = w.owner[i]
        if (k === K_CRUMBLE && !onNow.includes(id)) {
          onNow.push(id)
          // 새로 디딘 것만 한 번으로 센다(v12). 이미 무너지기 시작했으면 세지 않는다
          if (!b.on.includes(id) && !(b.crumble[id] <= b.t)) {
            b.mine.push(id, b.t)
            if (addTouch(w, b, id, b.t) === b.t) fx(b, { k: 'crumble', id, x: cx, y: land })
          }
        }
        if (k === K_TRIG && trigFace(w, id) === 0) {
          const at = b.trig[id]
          if (at === undefined || b.t >= at + TRIG_DELAY + TRIG_UP) { b.trig[id] = b.t; fx(b, { k: 'trig', id, x: cx, y: land }) }
        }
      }
    }
  } else if (b.vy < 0) {
    const r0 = floorDiv(b.y - bh, C) - 1
    const r1 = floorDiv(ny - bh, C)
    let hit: number | null = null
    let hitK = 0
    for (let cy = r0; cy >= r1 && hit === null; cy--) {
      for (let cx = l; cx <= r; cx++) { const k = kindAt(w, b, cx, cy); if (isSolid(k) || k === K_GATE_D) { hit = cy; hitK = k; break } }
    }
    // 움직이는 단단한 것의 밑면(v15): 머리를 박는다
    let sb: number | null = null
    for (const m of w.movers) {
      if (!moverLive(m, t1, b)) continue
      const rc = moverRect(m, t1)
      if (b.x + HW <= rc[0] || b.x - HW >= rc[2] || rc[3] > b.y - bh || rc[3] <= ny - bh) continue
      if (sb === null || rc[3] > sb) sb = rc[3]
    }
    if (sb !== null && (hit === null || sb + bh >= (hit + 1) * C + bh)) {
      b.y = sb + bh
      b.vy = 0
    } else if (hit === null) b.y = ny
    else {
      b.y = (hit + 1) * C + bh
      b.vy = hitK === K_SPRING + 2 ? SPRING_SIDE_VY : 0
      if (hitK === K_SPRING + 2) fx(b, { k: 'spring', x: b.x, y: b.y - bh, d: 2 })
    }
  }
  if (touches) b.on = onNow
}

/** 줍는 것(v13): 아직 아무도(나보다 먼저) 줍지 않았으면 내 것 */
function pickUp(w: World, b: Body) {
  for (const q of w.picks) {
    if (b.got.includes(q.id)) continue
    const x0 = q.x * C
    const y0 = q.y * C
    if (!boxHitsRect(b, x0 + 4 * SUB, y0 + 4 * SUB, x0 + C - 4 * SUB, y0 + C - 4 * SUB)) continue
    const arr = b.hitAt[q.id]
    if (arr && arr.length > 0 && arr[0] <= b.t) continue
    insertTick(b, q.id, b.t)
    b.got.push(q.id)
    b.mine.push(q.id, b.t)
    if (q.kind === 'jet') b.jet = JET_FUEL
    else if (q.kind === 'watch') b.slow = WATCH_TICKS
    fx(b, { k: 'pick', id: q.id, x: x0 + C / 2, y: y0 + C / 2, d: q.kind === 'coin' ? 0 : q.kind === 'jet' ? 1 : 2 })
  }
}

/** 걸음 t에 그 줍는 것이 아직 놓여 있는가(내 몸 기준: 내가 줍지 않았고, 아무도 그 전에 줍지 않았다) */
export function pickThere(b: Body | null, id: number, t: number): boolean {
  if (!b) return true
  if (b.got.includes(id)) return false
  const arr = b.hitAt[id]
  return !(arr && arr.length > 0 && arr[0] <= t)
}

/** 걸음 t에 그 벌집에 아직 벌이 있는가(v14, 내 몸 기준: 나도, 아무도 그 전에 건드리지 않았다) */
export function hiveFull(b: Body | null, id: number, t: number): boolean {
  if (!b) return true
  if (b.bees.some((e) => e.id === id)) return false
  const arr = b.hitAt[id]
  return !(arr && arr.length > 0 && arr[0] <= t)
}

/** 사물 앞쪽 len(sub) 사각형: 깜짝 꽃·펀치 상자가 치는 곳 */
export function frontRect(q: { x: number; y: number; dir: number }, len: number): [number, number, number, number] {
  const [dx, dy] = cannonDir(q.dir)
  const x0 = q.x * C
  const y0 = q.y * C
  if (dx > 0) return [x0 + C, y0, x0 + C + len, y0 + C]
  if (dx < 0) return [x0 - len, y0, x0, y0 + C]
  if (dy > 0) return [x0, y0 + C, x0 + C, y0 + C + len]
  return [x0, y0 - len, x0 + C, y0]
}

/** 주먹에 맞거나 시체가 꽃에 맞아 날아간다(가로로 치면 비스듬히 위로) */
function fling(b: Body, d: number[]) {
  const [dx, dy] = d
  if (dx !== 0) { b.vx = dx * FLING_X; b.vy = -FLING_Y; b.face = dx as 1 | -1 }
  else b.vy = dy < 0 ? -tdiv(FLING_Y * 13, 10) : FLING_Y
  b.ground = false
  b.ride = -1
  b.crouch = false
  b.slide = false
  if (b.end) { b.still = 0; b.corpse = Math.max(b.corpse, 60) }
  else { b.lock = WALL_LOCK * 2; b.boost = true; b.coyote = 0 }
}

/** 펀치 상자 발판(v14): 주먹 쪽에 수직인 두 면에 붙은 얇은 띠 */
export function boxerPads(q: { x: number; y: number; dir: number }): [number, number, number, number][] {
  const x0 = q.x * C
  const y0 = q.y * C
  const e = 2 * SUB
  return q.dir % 2 === 0
    ? [[x0, y0 - e, x0 + C, y0], [x0, y0 + C, x0 + C, y0 + C + e]]
    : [[x0 - e, y0, x0, y0 + C], [x0 + C, y0, x0 + C + e, y0 + C]]
}

/** 펀치 상자 주먹이 나가는 걸음들(v14): 함께 쓰는 발판 기록에서, 한 번 나가면 BOX_CD 동안은 다시 나가지 않는다 */
export function boxerFires(b: Body | null, id: number): number[] {
  const arr = b?.hitAt[id]
  if (!arr) return []
  const out: number[] = []
  let last = -Infinity
  for (const at of arr) if (at >= last + BOX_CD) { out.push(at + BOX_DELAY); last = at }
  return out
}

/** 깜짝 꽃(산 몸은 탈락: true, 시체는 날아간다)·펀치 상자(v14: 발판을 누가 건드리면 앞을 친다) */
function strike(w: World, b: Body): boolean {
  const rt = b.t
  const dead = !!b.end
  for (const q of w.plants) {
    const rb = rel(w, b, q.id)
    const x0 = q.x * C
    const y0 = q.y * C
    const n = PLANT_NEAR * C
    const at = b.trig[q.id]
    if (!dead && boxHitsRect(rb, x0 - n, y0 - n, x0 + C + n, y0 + C + n) && (at === undefined || rt >= at + PLANT_CD)) { b.trig[q.id] = rt; fx(b, { k: 'punch', id: q.id, x: q.x, y: q.y }) }
    const a = b.trig[q.id]
    if (a !== undefined && rt >= a + PLANT_DELAY && rt < a + PLANT_DELAY + PLANT_HIT) {
      const h = frontRect(q, PLANT_REACH * C)
      if (boxHitsRect(rb, h[0], h[1], h[2], h[3])) {
        if (!dead) { die(b, 'bite', q.by); return true }
        fling(b, cannonDir(q.dir))
      }
    }
  }
  for (const q of w.boxers) {
    const rb = rel(w, b, q.id)
    // 발판을 건드렸다: 주먹이 다시 나갈 수 있을 때만 기록한다(올라선 채로면 BOX_CD마다 다시)
    if (!dead && !b.inside && boxerPads(q).some((r) => boxHitsRect(rb, r[0], r[1], r[2], r[3]))) {
      const arr = b.hitAt[q.id]
      const last = arr && arr.length > 0 ? arr[arr.length - 1] : -Infinity
      if (rt >= last + BOX_CD) {
        insertTick(b, q.id, rt)
        b.mine.push(q.id, rt)
        fx(b, { k: 'punch', id: q.id, x: q.x, y: q.y })
      }
    }
    const z = frontRect(q, BOX_REACH * C)
    for (const f of boxerFires(b, q.id)) {
      if (rt < f || rt >= f + BOX_HIT || !boxHitsRect(rb, z[0], z[1], z[2], z[3])) continue
      if (!dead) { die(b, 'punch', q.by); fling(b, cannonDir(q.dir)); return true }
      if (rt === f) fling(b, cannonDir(q.dir))
    }
  }
  return false
}

/**
 * 벌집(v13): 건드리면 벌이 0.5초 뒤부터 쫓아온다. 벌에 닿으면 탈락.
 * v14: 벌 BEE_COUNT마리, 처음 건드린 사람(가장 이른 걸음, 같으면 앞 좌석)만 쫓는다. 그 뒤 그 라운드 동안은 빈 벌집이다
 * (줍는 것처럼 Body.hitAt·위치 메시지 c로 함께 쓴다, 다음 라운드에는 다시 찬다)
 */
export const BEE_WAIT = 30
function hiveBees(w: World, b: Body): boolean {
  for (const q of w.hives) {
    if (b.bees.some((e) => e.id === q.id)) continue
    const [ox, oy] = offOf(w, q.id, b.wt)
    const x0 = q.x * C + ox
    const y0 = q.y * C + oy
    if (!boxHitsRect(b, x0 - 2 * SUB, y0 - 2 * SUB, x0 + C + 2 * SUB, y0 + C + 2 * SUB)) continue
    if (!hiveFull(b, q.id, b.t)) continue
    insertTick(b, q.id, b.t)
    b.mine.push(q.id, b.t)
    for (const [ox, oy, late, pct] of BEE_FROM) b.bees.push({ id: q.id, x: x0 + C / 2 + ox, y: y0 + C / 2 + oy, t: b.t + late, v: tdiv(BEE_V * pct, 100) })
    fx(b, { k: 'hive', id: q.id, x: q.x, y: q.y })
  }
  const h = heightOf(b)
  for (const e of b.bees) {
    if (b.t < e.t + BEE_WAIT) continue
    const tx = b.x
    const ty = b.y - tdiv(h, 2)
    const dx = tx - e.x
    const dy = ty - e.y
    const d = isqrt(dx * dx + dy * dy)
    if (d > e.v) { e.x += tdiv(e.v * dx, d); e.y += tdiv(e.v * dy, d) } else { e.x = tx; e.y = ty }
    if (boxHitsCircle(b, e.x, e.y, BEE_R)) { die(b, 'bee', w.hives.find((q) => q.id === e.id)?.by ?? null); return true }
  }
  return false
}

/** 도는 판자가 몸이 있는 칸으로 돌아오면 밀어낸다(위 → 왼쪽 → 오른쪽 → 밑). 밀 데가 없으면 false */
function unstick(w: World, b: Body): boolean {
  const h = heightOf(b)
  let hit: [number, number] | null = null
  for (let cy = floorDiv(b.y - h, C); cy <= floorDiv(b.y - 1, C) && !hit; cy++) {
    for (let cx = floorDiv(b.x - HW, C); cx <= floorDiv(b.x + HW - 1, C); cx++) {
      if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) continue
      const i = cy * COLS + cx
      if (w.kind[i] === K_TIRE && tireSolid(w, w.owner[i], cx, cy, b.wt)) { hit = [cx, cy]; break }
    }
  }
  if (!hit) return true
  const [cx, cy] = hit
  const cands: [number, number][] = [[b.x, cy * C], [cx * C - HW, b.y], [(cx + 1) * C + HW, b.y], [b.x, (cy + 1) * C + h]]
  for (const [nx, ny] of cands) {
    if (!fits(w, b, nx, ny, h)) continue
    if (ny < b.y) b.vy = Math.min(b.vy, 0)
    b.x = nx
    b.y = ny
    return true
  }
  return false
}

/** 걸음 t의 떨어지는 고드름 끝(sub y), 매달려 있으면 null */
export function icicleAt(ic: Icicle, t: number): number | null {
  const first = ICICLE_FIRST + ic.k * 60
  if (t < first) return null
  const k = mod(t - first, ICICLE_EVERY)
  return k < ic.path.length ? ic.path[k] : null
}
/** 고드름이 떨어지기 직전에 떠는가 */
export function icicleShake(ic: Icicle, t: number): boolean {
  const first = ICICLE_FIRST + ic.k * 60
  return mod(t - first, ICICLE_EVERY) >= ICICLE_EVERY - ICICLE_WARN || (t < first && t >= first - ICICLE_WARN)
}
/** 걸음 t의 광차 왼쪽 끝(sub), 맵 밖이면 null */
export function cartX(cart: { every: number }, t: number): number | null {
  const x = -CART_W + mod(t, cart.every) * CART_V
  return x < COLS * C ? x : null
}
/** 물 펌프가 걸음 t에 뿜는가 */
export const pumpOn = (t: number) => { const p = mod(t, PUMP_PERIOD); return t >= PUMP_ON && p >= PUMP_ON && p < PUMP_OFF }
/** 돌팔매가 걸음 t에 쏘기 직전이라 떠는가 */
/** 발사 예고(v14): 돌팔매·나뭇잎 날리개·물 펌프는 쏘기 직전 이만큼 화면에 예고한다(그림만, 판정과 무관) */
export const FIRE_WARN = STONE_WARN
export const stoneWarn = (t: number) => t >= STONE_FIRST - FIRE_WARN && mod(t - STONE_FIRST, STONE_EVERY) >= STONE_EVERY - FIRE_WARN
export const gliderWarn = (t: number) => t >= GLIDER_FIRST - FIRE_WARN && mod(t - GLIDER_FIRST, GLIDER_EVERY) >= GLIDER_EVERY - FIRE_WARN
export const pumpWarn = (t: number) => t >= PUMP_ON - FIRE_WARN && mod(t - PUMP_ON, PUMP_PERIOD) >= PUMP_PERIOD - FIRE_WARN
/** 물속인가 */
function inWater(w: World, b: Body): boolean {
  const l = floorDiv(b.x - HW, C)
  const r = floorDiv(b.x + HW - 1, C)
  const top = floorDiv(b.y - heightOf(b), C)
  const bot = floorDiv(b.y - 1, C)
  for (let cy = Math.max(0, top); cy <= Math.min(ROWS - 1, bot); cy++) {
    for (let cx = Math.max(0, l); cx <= Math.min(COLS - 1, r); cx++) {
      if (w.kind[cy * COLS + cx] === K_WATER) return true
    }
  }
  return false
}

/** 몸 상자(x, y, 키 h)가 사각형(왼쪽·위·오른쪽·아래)과 겹치는가 */
const boxOver = (x: number, y: number, h: number, r: readonly number[]) => x - HW < r[2] && x + HW > r[0] && y - h < r[3] && y > r[1]

/** (x, y)에 키 h인 몸이 칸에도, 걸음 t의 움직이는 단단한 것(ign은 빼고)에도 걸리지 않는가(v15) */
function fitsAt(w: World, b: Body, x: number, y: number, h: number, t: number, ign = -1): boolean {
  if (!fits(w, b, x, y, h)) return false
  for (const m of w.movers) if (m.key !== ign && moverLive(m, t, b) && boxOver(x, y, h, moverRect(m, t))) return false
  return true
}

/**
 * 움직이는 단단한 것이 한 걸음 움직인다(v15). 올라탄 몸은 함께 옮기고(오를 때 머리 위가 막혔으면 끼임),
 * 움직여 겹친 몸은 그 몸이 있던 쪽으로 밀어낸다. 밀어낸 자리가 막혔으면 끼인 것이라 그 사물을 돌려준다.
 * 나뭇잎은 몸을 밀지 않고 그 몸에게서 사라진다(원작 종이비행기: 위 말고 다른 쪽에서 막히면 사라진다)
 */
function pushSolids(w: World, b: Body): Mover | null {
  if (w.movers.length === 0) return null
  const t0 = b.wt
  const t1 = nextWt(b)
  if (t0 === t1) return null
  for (const m of w.movers) {
    if (!moverLive(m, t1, b)) continue
    const r1 = moverRect(m, t1)
    let r0 = r1
    if (moverLive(m, t0, b)) r0 = moverRect(m, t0)
    else if (m.kind === 'glider') { const d = m.dir % 2 === 1 ? GLIDER_V : -GLIDER_V; r0 = [r1[0] + d, r1[1], r1[2] + d, r1[3]] }
    const dx = r1[0] - r0[0]
    const dy = r1[1] - r0[1]
    const h = heightOf(b)
    if (b.ground && b.ride === m.key) {
      if (dy < 0) {
        if (!fitsAt(w, b, b.x, r1[1], h, t1, m.key)) return m
        b.y = r1[1]
      }
      if (dx !== 0) moveX(w, b, dx, m.key)
      if (dy > 0 && fitsAt(w, b, b.x, r1[1], h, t1, m.key)) b.y = r1[1]
      continue
    }
    if (!boxOver(b.x, b.y, h, r1)) continue
    if (m.kind === 'glider') { (b.cut ??= {})[m.key] = gliderRound(t1); continue }
    // 있던 쪽: 위 0 · 아래 1 · 왼쪽 2 · 오른쪽 3. 이미 겹쳐 있었으면(멈춘 판자가 처음 자리에 겹침 등) 조금 밀리는 쪽부터 들어갈 자리를 찾는다
    const to = (sd: number): [number, number] => [sd === 2 ? r1[0] - HW : sd === 3 ? r1[2] + HW : b.x, sd === 0 ? r1[1] : sd === 1 ? r1[3] + h : b.y]
    let side = b.y <= r0[1] ? 0 : b.y - h >= r0[3] ? 1 : b.x + HW <= r0[0] ? 2 : b.x - HW >= r0[2] ? 3 : -1
    if (side < 0) {
      const pen = [b.y - r1[1], r1[3] - (b.y - h), b.x + HW - r1[0], r1[2] - (b.x - HW)]
      side = [0, 1, 2, 3].sort((a, c) => pen[a] - pen[c] || a - c).find((sd) => { const [x, y] = to(sd); return fitsAt(w, b, x, y, h, t1, m.key) }) ?? -1
      if (side < 0) return m
    }
    const [nx, ny] = to(side)
    if (!fitsAt(w, b, nx, ny, h, t1, m.key)) return m
    b.x = nx
    b.y = ny
    if (side === 0) { b.vy = Math.min(b.vy, 0); b.ground = true; b.ride = m.key; b.surf = m.surf ?? K_SOLID }
    else if (side === 1) b.vy = Math.max(b.vy, 0)
    else if (side === 2) b.vx = Math.min(b.vx, 0)
    else b.vx = Math.max(b.vx, 0)
  }
  return null
}

/** 선풍기 바람·소용돌이 끌어당김 */
/** 물 펌프 물줄기 안인가(v13) */
function soaked(w: World, b: Body): boolean {
  if (w.pumps.length === 0 || !pumpOn(b.wt)) return false
  for (const q of w.pumps) { const rc = beamRect(q, 3 * SUB); if (rc && boxHitsRect(rel(w, b, q.id), rc[0], rc[1], rc[2], rc[3])) return true }
  return false
}

function wind(w: World, b: Body) {
  const h = heightOf(b)
  // 물 펌프(v13): 물줄기 안에서는 밀리고 뛰지 못한다. 위로 뿜는 물에는 둥실 올라탄다
  if (w.pumps.length > 0 && pumpOn(b.wt)) {
    for (const q of w.pumps) {
      const rc = beamRect(q, 3 * SUB)
      if (!rc || !boxHitsRect(rel(w, b, q.id), rc[0], rc[1], rc[2], rc[3])) continue
      if (q.dir === 0) b.vx = Math.min(PUMP_VX_MAX, b.vx + PUMP_H)
      else if (q.dir === 2) b.vx = Math.max(-PUMP_VX_MAX, b.vx - PUMP_H)
      else if (q.dir === 3) b.vy = approach(b.vy, -PUMP_UP_MAX, PUMP_UP)
      else b.vy = Math.min(FALL_MAX, b.vy + PUMP_DOWN)
    }
  }
  let blown = -1
  for (const f of w.fans) {
    // 한 선풍기의 두 줄에 함께 걸쳐도 한 번만 민다
    if (f.id === blown) continue
    const rc = beamRect(f, 0)
    if (!rc || !boxHitsRect(rel(w, b, f.id), rc[0], rc[1], rc[2], rc[3])) continue
    blown = f.id
    if (f.dir === 0) b.vx = Math.min(WIND_VX_MAX, b.vx + WIND_H)
    else if (f.dir === 2) b.vx = Math.max(-WIND_VX_MAX, b.vx - WIND_H)
    else if (f.dir === 3) b.vy = Math.max(-WIND_UP_MAX, b.vy - WIND_UP)
    else b.vy = Math.min(FALL_MAX, b.vy + WIND_DOWN)
  }
  for (const o of w.holes) {
    const dx = o.x * C + C / 2 - b.x
    const dy = o.y * C + C / 2 - (b.y - tdiv(h, 2))
    const d = isqrt(dx * dx + dy * dy)
    if (d >= HOLE_R || d === 0) continue
    const a = holePull(d)
    b.vx += tdiv(a * dx, d)
    b.vy += tdiv(a * dy, d)
  }
}

/** 캐논(2×2칸)에 닿았으면 들어간다 */
function enterLauncher(w: World, b: Body): boolean {
  for (const l of w.launchers) {
    const x0 = l.x * C
    const y0 = l.y * C
    if (!boxHitsRect(b, x0 - 1, y0 - 1, x0 + 2 * C + 1, y0 + 2 * C + 1)) continue
    b.inside = { id: l.id, t: b.t, dir: l.dir }
    b.x = x0 + C
    b.y = y0
    b.vx = 0
    b.vy = 0
    b.crouch = false
    fx(b, { k: 'enter', x: b.x, y: b.y })
    return true
  }
  return false
}

/** 순간이동 문: 안쪽에 들어오면 짝 문 바닥으로. 문 밖으로 나와야 다시 탄다 */
function portal(w: World, b: Body) {
  if (w.portals.length === 0) return
  const open = portalOpen(b.wt)
  let inAny = false
  for (const p of w.portals) {
    // 세운 문(돌림 짝수) 1×2칸, 눕힌 문(홀수, v9) 2×1칸
    const flat = p.dir % 2 === 1
    const pw = flat ? 2 : 1
    const ph = flat ? 1 : 2
    const ix = flat ? 4 * SUB : 6 * SUB
    const iy = flat ? 6 * SUB : 4 * SUB
    if (!boxHitsRect(b, p.x * C + ix, p.y * C + iy, (p.x + pw) * C - ix, (p.y + ph) * C - iy)) continue
    inAny = true
    if (!b.armed || p.pair < 0 || !open) continue
    const to = w.portals.find((q) => q.id === p.pair)
    if (!to) continue
    const toFlat = to.dir % 2 === 1
    const nx = to.x * C + (toFlat ? C : C / 2)
    let ny = (to.y + (toFlat ? 1 : 2)) * C
    // 눕힌 문은 한 칸 높이라 몸이 위로 삐져나온다(v11): 위가 막혔으면 머리를 문 윗변에 맞춰 밑으로 나오고, 그것도 막혔으면 타지 않는다
    if (toFlat && !fits(w, b, nx, ny, heightOf(b))) {
      ny = to.y * C + heightOf(b)
      if (!fits(w, b, nx, ny, heightOf(b))) continue
    }
    fx(b, { k: 'portal', x: b.x, y: b.y - tdiv(heightOf(b), 2) })
    b.x = nx
    b.y = ny
    b.armed = false
    fx(b, { k: 'portal', x: b.x, y: b.y - tdiv(heightOf(b), 2) })
    return
  }
  if (!inAny) b.armed = true
}

function judgeTraps(w: World, b: Body): void {
  const t = b.wt
  // 깜짝 꽃·펀치 상자·벌(v13)
  if (strike(w, b) || hiveBees(w, b)) return
  // 함정
  for (const sp of w.spikes) {
    if (boxHitsRect(rel(w, b, sp.id), sp.x * C + SPIKE_INSET, sp.y * C + SPIKE_INSET, (sp.x + 1) * C - SPIKE_INSET, (sp.y + 1) * C - SPIKE_INSET)) return die(b, 'spike', sp.by)
  }
  for (const s of w.saws) {
    const [cx, cy] = sawPos(s, t)
    if (boxHitsCircle(rel(w, b, s.id ?? -1), cx, cy, SAW_R)) return die(b, 'saw', s.by)
  }
  for (const c of w.cannons) {
    for (const [cx, cy] of bulletsAt(c, t)) if (boxHitsCircle(b, cx, cy, c.r)) return die(b, c.kind === 'arrow' ? 'arrow' : c.kind === 'stone' ? 'stone' : 'bullet', c.by)
  }
  for (const o of w.balls) if (boxHitsCircle(rel(w, b, o.id), o.x * C + C / 2, o.y * C + C / 2, BALL_R)) return die(b, 'ball', o.by)
  for (const f of w.flips) {
    const [l, tp, r, bt] = flipRect(f, t)
    if (boxHitsRect(rel(w, b, f.id), l, tp, r, bt)) return die(b, 'flip', f.by)
  }
  if (flameOn(t)) {
    for (const f of w.flames) if (flameHits(rel(w, b, f.id), f)) return die(b, 'flame', f.by)
  }
  for (const s of w.spins) {
    const [cx, cy] = spinPos(s, t)
    if (boxHitsCircle(rel(w, b, s.id), cx, cy, SPIN_BLADE)) return die(b, 'spin', s.by)
  }
  for (const o of w.holes) if (boxHitsCircle(b, o.x * C + C / 2, o.y * C + C / 2, HOLE_CORE)) return die(b, 'hole', o.by)
  for (const k of w.wrecks) {
    const [cx, cy] = wreckPos(k, t)
    if (boxHitsCircle(rel(w, b, k.id), cx, cy, WRECK_R)) return die(b, 'wreck', k.by)
  }
  // 프로펠러 발판 날개(v13)
  for (const m of w.movers) {
    if (m.kind !== 'copter') continue
    const [l, top] = moverAt(m, t)
    if (boxHitsRect(b, l + C, top + PLAT_H, l + 2 * C, top + PLAT_H + PROP_H)) return die(b, 'prop', m.by)
  }
}

function judge(w: World, b: Body): void {
  if (b.inside) return
  const t = b.wt
  // 도는 판자에 끼면 밀려나고, 밀 데가 없으면 탈락(v13)
  if (w.tires.length > 0 && !unstick(w, b)) return die(b, 'crush', null)
  // 이동 직후에도 확인해 경계를 넘은 바로 그 걸음부터 함정 판정을 받는다.
  updateStartGuard(w, b)
  if (!b.startGuard) judgeTraps(w, b)
  if (b.end) return
  // 맵 장치: 고드름·광차(v13, 놓은 사람 없음)
  for (const ic of w.icicles) {
    const y = icicleAt(ic, t)
    if (y !== null && boxHitsCircle(b, ic.x * C + C / 2, y, ICICLE_R)) return die(b, 'icicle', null)
  }
  if (w.cart) {
    const x = cartX(w.cart, t)
    if (x !== null && boxHitsRect(b, x, (w.cart.row - 1) * C + 4 * SUB, x + CART_W, (w.cart.row + 1) * C)) return die(b, 'cart', null)
  }
  const rt = b.t
  for (const g of w.triggers) {
    // 옆·아래로 솟는 숨은 가시(v9)는 그 면에 닿으면 켜진다(위로 솟는 것은 밟을 때)
    if (g.dir % 4 !== 0) {
      const [l0, t0, r0, b0] = trigRect(g, SUB)
      const at = b.trig[g.id]
      if (boxHitsRect(b, l0, t0, r0, b0) && (at === undefined || rt >= at + TRIG_DELAY + TRIG_UP)) { b.trig[g.id] = rt; fx(b, { k: 'trig', id: g.id, x: g.x, y: g.y }) }
    }
    const [l1, t1, r1, b1] = trigRect(g, TRIG_H)
    if (trigUp(b, g.id, rt) && boxHitsRect(b, l1, t1, r1, b1)) return die(b, 'trig', g.by)
  }
  // 닫히는 문에 끼임
  if (doorShut(t) && w.doors.length > 0) {
    const l = floorDiv(b.x - HW, C)
    const r = floorDiv(b.x + HW - 1, C)
    const top = floorDiv(b.y - heightOf(b), C)
    const bot = floorDiv(b.y - 1, C)
    for (let cy = Math.max(0, top); cy <= Math.min(ROWS - 1, bot); cy++) {
      for (let cx = Math.max(0, l); cx <= Math.min(COLS - 1, r); cx++) {
        const i = cy * COLS + cx
        if (w.kind[i] === K_DOOR) return die(b, 'door', w.doors.find((d) => d.id === w.owner[i])?.by ?? null)
      }
    }
  }
  // 물·떨어짐
  if (inWater(w, b)) return die(b, 'water', null)
  if (b.y - heightOf(b) > ROWS * C + C) return die(b, 'fall', null)
  // 골
  const g = w.map.goal
  if (boxHitsRect(b, g.x * C, g.y * C, (g.x + 2) * C, (g.y + 2) * C)) { b.end = { kind: 'goal', t: rt, by: null, how: 'goal' }; return }
  if (rt >= RUN_TICKS) b.end = { kind: 'time', t: rt, by: null, how: 'time' }
}

// ---- 입력 기록(RLE: [비트, 걸음 수, 비트, 걸음 수, …])

export class InputRecorder {
  private out: number[] = []
  push(bits: number) {
    const n = this.out.length
    if (n > 0 && this.out[n - 2] === bits) this.out[n - 1]++
    else this.out.push(bits, 1)
  }
  get rle(): number[] { return this.out.slice() }
  get length(): number {
    let s = 0
    for (let i = 1; i < this.out.length; i += 2) s += this.out[i]
    return s
  }
}

export function validRle(v: unknown): v is number[] {
  if (!Array.isArray(v) || v.length % 2 !== 0 || v.length > RUN_TICKS * 2) return false
  let total = 0
  for (let i = 0; i < v.length; i += 2) {
    const b = v[i]
    const n = v[i + 1]
    if (!Number.isInteger(b) || b < 0 || b > 63 || !Number.isInteger(n) || n < 1) return false
    total += n
    if (total > RUN_TICKS) return false
  }
  return true
}

/** 달리기 결과. post: 사후 골인, coins: 가진 금화 id, drop: 금화를 가진 채 죽은 칸(v13) */
export type RunResult = { end: EndKind; t: number; by: number | null; post?: true; coins?: number[]; drop?: [number, number] }

/** 입력 기록을 처음부터 다시 돌려 결과를 정한다. 기록이 끝나면 아무것도 누르지 않은 채 끝까지 */
export function replay(w: World, rle: readonly number[]): RunResult {
  return replayAll(w, [rle])[0]!
}

/**
 * 모든 좌석의 입력 기록을 한 걸음씩 함께 돌린다(v6). 무너지는 발판은 함께 쓰는 기록이라 누가 밟아도 모두에게 무너진다.
 * 같은 걸음에 몸을 돌리는 순서는 결과에 영향이 없다(밟은 뒤 CRUMBLE_DELAY가 지나야 사라진다). null = 달리지 않은 좌석
 */
export function replayAll(w: World, rles: readonly (readonly number[] | null)[], crumble: Record<number, number> = {}, hitAt: Record<number, number[]> = {}): (RunResult | null)[] {
  const runs = rles.map((rle) => {
    if (!rle) return null
    const b = spawn(w.map)
    b.crumble = crumble
    b.hitAt = hitAt
    return { b, rle, i: 0, left: rle.length > 0 ? rle[1] : 0 }
  })
  for (let alive = true; alive;) {
    alive = false
    for (const r of runs) {
      if (!r || (r.b.end && r.b.corpse <= 0)) continue
      alive = true
      let bits = 0
      if (r.i < r.rle.length) {
        bits = r.rle[r.i]
        if (--r.left === 0) { r.i += 2; r.left = r.i < r.rle.length ? r.rle[r.i + 1] : 0 }
      }
      step(w, r.b, bits)
    }
  }
  return runs.map((r) => (r ? resultOf(w, r.b) : null))
}

/** 끝난 몸의 결과. 금화를 가진 채 죽었으면 떨어뜨린 칸(다음 라운드 금화 자리) */
function resultOf(w: World, b: Body): RunResult | null {
  if (!b.end) return null
  const r: RunResult = { end: b.end.kind, t: b.end.t, by: b.end.by }
  if (b.end.post) r.post = true
  const coins = b.got.filter((id) => w.picks.some((q) => q.id === id && q.kind === 'coin'))
  if (coins.length > 0) {
    r.coins = coins
    if (b.end.kind === 'dead') {
      const cx = floorDiv(b.x, C)
      const cy = floorDiv(b.y - 1, C)
      if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) r.drop = [cx, cy]
    }
  }
  return r
}

/**
 * 이번 달리기에서 무너지는 발판·블록이 닳은 결과(v12). broken: 다 밟혀 부서진 id(v9: 판 끝까지 사라진다),
 * hits: 아직 버티는 것의 이번 라운드에 밟힌 수(다음 라운드로 넘긴다)
 */
export function crumbleWear(w: World, rles: readonly (readonly number[] | null)[]): { broken: Set<number>; hits: Map<number, number>; taken: Set<number> } {
  const touch: Record<number, number[]> = {}
  replayAll(w, rles, {}, touch)
  const broken = new Set<number>()
  const hits = new Map<number, number>()
  // 누가 주운 것(v13): 로켓 배낭은 다시 생기지 않는다
  const taken = new Set<number>()
  for (const key of Object.keys(touch)) {
    const id = Number(key)
    if (w.picks.some((q) => q.id === id)) { if (touch[id].length > 0) taken.add(id); continue }
    // 구름 발판은 다음 라운드에 돌아온다
    if (w.hp[id] === undefined || w.temp.has(id)) continue
    const n = touch[id].length
    if (n >= (w.hp[id] ?? 1)) broken.add(id)
    else if (n > 0) hits.set(id, n)
  }
  return { broken, hits, taken }
}

/**
 * 달리는 중인 내 몸을 입력 기록으로 처음부터 다시 돌린다(v6): 다른 사람이 밟은 무너지는 발판 소식이 늦게 와서
 * 이미 사라졌어야 할 때. known: 다른 사람들이 밟은 걸음(발판 id → 걸음 목록, v12)
 */
export function resimulate(w: World, rle: readonly number[], known: Readonly<Record<number, readonly number[]>>, until = RUN_TICKS): Body {
  const b = spawn(w.map)
  for (const key of Object.keys(known)) for (const at of known[Number(key)]) addTouch(w, b, Number(key), at)
  let i = 0
  let left = rle.length > 0 ? rle[1] : 0
  // 산 몸은 기록 끝까지, 시체(v13)는 멈추거나 걸음 until까지(기록이 끝나면 아무것도 누르지 않은 것으로)
  while (b.end ? b.corpse > 0 && b.t < until : i < rle.length) {
    let bits = 0
    if (i < rle.length) {
      bits = rle[i]
      if (--left === 0) { i += 2; left = i < rle.length ? rle[i + 1] : 0 }
    }
    step(w, b, bits)
  }
  return b
}

/** 함정류 사물인가(점수 규칙용) */
export const isTrapItem = (item: keyof typeof ITEMS) => ITEMS[item].trap

/** 몸이 단단한 칸에 끼어 있는가(시험용): 끼었으면 그 칸 종류, 아니면 0 */
export function stuckIn(w: World, b: Body): number {
  if (b.inside) return 0
  const h = heightOf(b)
  for (let cy = floorDiv(b.y - h, C); cy <= floorDiv(b.y - 1, C); cy++) {
    for (let cx = floorDiv(b.x - HW, C); cx <= floorDiv(b.x + HW - 1, C); cx++) { const k = kindAt(w, b, cx, cy); if (isSolid(k)) return k }
  }
  return 0
}
