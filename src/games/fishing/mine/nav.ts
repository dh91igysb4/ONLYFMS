// 광산 화면 순수 도우미: 층 사이 이동 계산·도착 자리·호수 낚시 지역. React·화면 코드를 import하지 않는다.
import type { AreaId } from '../data.ts'
import { MAT_LABEL, type Mats } from '../isleEcon.ts'
import type { TileFacing } from '../map.ts'
import { kstDayOf } from '../stats.ts'
import { GEMS, MINE_CAST_AREA, MINE_FLOORS, pickNeeded, type GemId } from './data.ts'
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

/** 처음 가는 층으로 내려갈 때 서버에 보낼 행동. 서버 mineDescend의 floor는 내려가는 출발 층(deepest 이하)이라 목적지(go)보다 1 작다 */
export const descendAction = (r: { go: number }): { type: 'mineDescend'; floor: number } => ({ type: 'mineDescend', floor: r.go - 1 })

/** 낚시 요청을 보낼 서버 지역: 광산 호수는 cave 자리 */
export function castArea(mapId: AreaId): AreaId {
  return mapId === 'mine' ? (MINE_CAST_AREA as AreaId) : mapId
}

export const floorLabel = (floor: number): string => `폐광 ${floor}층`

/** 사다리로 올라가기: 1층이면 동굴 갱도 입구 앞, 아니면 위층의 아래 사다리 앞 */
export function ladderUp(floor: number): { area: 'cave'; entry: TileFacing } | { area: 'mine'; floor: number; entry: TileFacing } {
  if (floor <= 1) return { area: 'cave', entry: MINE_DOOR_FRONT }
  return { area: 'mine', floor: floor - 1, entry: arrival(floor - 1, 'up') }
}

/** 오늘(KST) 캔 바위 id: 층 맵에서 뺄 바위. 날짜가 지났거나 광산이 없으면 빈 목록(서버 mineDig와 같은 하루) */
export function dugToday(mine: MineState | null | undefined, now: number): readonly string[] {
  return mine && mine.gathered.day === kstDayOf(now) ? mine.gathered.ids : []
}

/** 캐기 결과 알림: "철 +3", "자수정!" */
export function digNote(got: { mat: keyof Mats; n: number } | { gem: GemId }): string {
  return 'gem' in got ? `${GEMS[got.gem].name}!` : `${MAT_LABEL[got.mat]} +${got.n}`
}

/** 화면 위 머리글의 층 이름: 폐광 층 맵에 있을 때만 "폐광 n층", 아니면 null */
export function floorHeader(mapId: AreaId, floor: number): string | null {
  return mapId === 'mine' ? floorLabel(floor) : null
}
