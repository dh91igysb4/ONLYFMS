// 광산 화면 순수 도우미: 층 사이 이동 계산·도착 자리·호수 낚시 지역. React·화면 코드를 import하지 않는다.
import type { AreaId } from '../data.ts'
import type { TileFacing } from '../map.ts'
import { MINE_CAST_AREA, MINE_FLOORS, pickNeeded } from './data.ts'
import { templateOf } from './floors.ts'
import type { MineState } from './state.ts'

/** 동굴 입구 앞 칸(maps/cave.ts 고정물의 front). 1층 위 사다리로 나오면 여기 선다 */
export const MINE_DOOR_FRONT: TileFacing = { tx: 20, ty: 2, facing: 'up' }

/** 층에 도착해 설 자리. 내려오면 위 사다리 앞, 올라오면 아래 사다리 앞, 엘리베이터면 엘리베이터 앞(1층은 엘리베이터가 없어 위 사다리 앞) */
export function arrival(floor: number, via: 'down' | 'up' | 'lift'): TileFacing {
  const t = templateOf(floor)
  if (via === 'down') return t.up
  if (via === 'up') return t.down
  return floor === 1 ? t.up : t.lift
}

/** 사다리로 내려가기: 처음 가는 층(deepest 초과)이면 서버 mineDescend를 먼저(descend true) */
export function ladderDown(floor: number, mine: MineState, pick: number): { go: number; descend: boolean } | { blocked: string } {
  const go = floor + 1
  if (go > MINE_FLOORS) return { blocked: '더 내려갈 수 없어요' }
  const need = pickNeeded(go)
  if (pick < need) return { blocked: `곡괭이 ${need}단계가 필요해요` }
  return { go, descend: go > mine.deepest }
}

/** 낚시 요청을 보낼 서버 지역: 광산 호수는 cave 자리 */
export function castArea(mapId: AreaId): AreaId {
  return mapId === 'mine' ? (MINE_CAST_AREA as AreaId) : mapId
}

export const floorLabel = (floor: number): string => `광산 ${floor}층`
