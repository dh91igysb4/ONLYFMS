// 고를 수 있는 차(설계 §5·§6). 순수 모듈: React·외부 의존 없음(Deno 호환).
// 차는 차체 판정 모양만 다르다: 바퀴 반지름·축거·질량·가속·회전은 모든 차가 같다.
// 지붕 = 두 바퀴 중점에서 차의 윗방향 headOffset 높이, 앞뒤 ±headHalf 선분에 반지름 headR을 두른 캡슐(지붕 높이 = 축선 위 headOffset + headR).
// 차대 = 두 바퀴 중심 선분을 차의 윗방향으로 bodyDY 올린 선분, 반지름 bodyR인 캡슐.
// 지붕 높이 순서(pickup > coupe > buggy > sports > f1 > skate)와 옛 6대 가격은 그대로 둔다.
// 낮은 차 지붕은 쿠페보다 지붕 바닥(headOffset - headR)이 낮으면 쿠페가 지나는 마루에 걸린다(cars.test.ts 쿠페 기준 비교). 그래서 지붕 높이(headOffset + headR)는 두고 중심을 올려 반지름을 줄였다.
import { BODY_DY, BODY_R, HEAD_HALF, HEAD_OFFSET, HEAD_R, MM } from './constants.ts'

/** 길이는 u. price는 골드. */
// 지붕 판정은 축 가운데 위 headOffset 높이, 앞뒤로 ±headHalf인 선분을 반지름 headR로 두른 캡슐(A~C필러)이다. 땅에 닿으면 죽는 것은 이 캡슐뿐이다.
export type CarDef = { id: string; label: string; price: number; headOffset: number; headR: number; headHalf: number; bodyDY: number; bodyR: number }

export const DEFAULT_CAR = 'coupe'

const BASES: Record<string, Pick<CarDef, 'headOffset' | 'headR' | 'headHalf' | 'bodyDY' | 'bodyR'>> = {
  coupe: { headOffset: HEAD_OFFSET, headR: HEAD_R, headHalf: HEAD_HALF, bodyDY: BODY_DY, bodyR: BODY_R }, // 지붕 580 mm
  pickup: { headOffset: 570 * MM, headR: 130 * MM, headHalf: 200 * MM, bodyDY: 210 * MM, bodyR: 190 * MM }, // 지붕 700 mm
  buggy: { headOffset: 410 * MM, headR: 110 * MM, headHalf: 200 * MM, bodyDY: 130 * MM, bodyR: 170 * MM }, // 지붕 520 mm
  sports: { headOffset: 380 * MM, headR: 100 * MM, headHalf: 190 * MM, bodyDY: 150 * MM, bodyR: 150 * MM }, // 지붕 480 mm
  f1: { headOffset: 320 * MM, headR: 45 * MM, headHalf: 60 * MM, bodyDY: 70 * MM, bodyR: 130 * MM }, // 지붕 365 mm
}

export const CARS: readonly CarDef[] = [
  // v8(2026-11-28): 바퀴 220 mm. 지붕 판정은 A~C 필러를 덮는 캡슐(축 방향 ±headHalf)이고, 그 아래(차 바닥)는 지형에 닿아도 죽지 않는다.
  // 지붕 캡슐 아래 끝은 바퀴를 길에 붙인 어떤 자세에서도 쿠페가 안 닿는 지형에 안 닿게 잡는다(cars.test 쿠페 기준 비교). 스케이트보드는 지붕이 없어 보드 위 빈 자리(서 있는 사람 높이)에 둔다.
  // 2026-12-08: 그림은 carArt.ts(직접 그린 원본에서 딴 것)로 바꿨다. 아래 6대는 id·판정·가격을 그대로 두고 이름·그림만 바꿨다(산 품목은 그대로 남는다).
  // 그림은 판정보다 크다(날개·지느러미·앞뒤 범퍼는 판정 밖 장식). 지붕 판정 꼭대기만 그림 지붕보다 높지 않게 짝지었다(render.test).
  { id: 'coupe', label: '머슬', price: 0, ...BASES.coupe }, // 지붕 580 mm
  { id: 'pickup', label: 'SUV', price: 5000, ...BASES.pickup }, // 지붕 700 mm
  { id: 'buggy', label: '로빈', price: 15000, ...BASES.buggy }, // 지붕 520 mm
  { id: 'sports', label: '스포일리', price: 30000, ...BASES.sports }, // 지붕 480 mm
  { id: 'f1', label: '로켓', price: 60000, ...BASES.f1 }, // 지붕 365 mm
  { id: 'skate', label: '스케이트보드', price: 100000, headOffset: 340 * MM, headR: 40 * MM, headHalf: 0, bodyDY: 40 * MM, bodyR: 120 * MM }, // 판정 380 mm
  // 아래 8대는 새 품목. 판정 치수는 바탕 차(BASES)를 그대로 쓴다: 같은 바탕의 차는 시뮬 결과가 같다.
  // 가격은 바탕 차 등급을 따른 첫 안(쿠페형 8,000·버기형 20,000·스포츠형 40,000·F1형 80,000).
  { id: 'spitfire', label: '스핏파이어', price: 20000, ...BASES.buggy },
  { id: 'batt', label: '배트', price: 40000, ...BASES.sports },
  { id: 'shell', label: '셸', price: 80000, ...BASES.f1 },
  { id: 'hawk', label: '호크', price: 8000, ...BASES.coupe },
  { id: 'decall', label: '데칼', price: 8000, ...BASES.coupe },
  { id: 'blitz', label: '블리츠', price: 8000, ...BASES.coupe },
  { id: 'bullet', label: '불릿', price: 40000, ...BASES.sports },
  { id: 'drift', label: '드리프트', price: 40000, ...BASES.sports },
]

/** id의 차. 모르는 id·undefined는 기본 차(쿠페). */
export function carById(id: string | undefined): CarDef {
  return CARS.find((c) => c.id === id) ?? (CARS.find((c) => c.id === DEFAULT_CAR) as CarDef)
}

/** 어느 차든 지붕 원·차대 캡슐이 축선(바퀴 중심)에서 닿는 최대 거리. 판정 후보를 거르는 여유값에 쓴다. */
export const CAR_REACH_MAX = CARS.reduce((m, c) => Math.max(m, c.headOffset + c.headR + c.headHalf, c.bodyDY + c.bodyR), 0)

/** 지붕 캡슐을 덮는 원들의 (축 방향 위치, 반지름): 캡슐 중심선 위에 간격 ≤ headR로 원을 놓는다(위 가장자리 처짐 ≤ headR·(1 − √3/2)). */
export function headStops(car: CarDef): number[] {
  if (car.headHalf <= 0) return [0]
  const n = Math.max(1, Math.ceil((2 * car.headHalf) / car.headR))
  const out: number[] = []
  for (let i = 0; i <= n; i++) out.push(-car.headHalf + Math.floor((2 * car.headHalf * i) / n))
  return out
}
