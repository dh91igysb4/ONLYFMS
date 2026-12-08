// 광산 화면 순수 도우미: 알림 문구·체력 글·호수 낚시 지역. React·화면 코드를 import하지 않는다.
// (maps/cave.ts를 거쳐 world 함수 번들에 들어가므로 가볍게 둔다)
import type { AreaId } from '../data.ts'
import { MAT_LABEL, type Mats } from '../isleEcon.ts'
import type { TileFacing } from '../map.ts'
import { GEMS, GEM_IDS, MINE_CAST_AREA, type GemId, type Yield } from './data.ts'
import type { MineExit } from './state.ts'

/** 폐광에서 bad_spot(자리가 멀다) 문구. 화면 오류 표의 bad_spot은 가구·꾸미기 문구라 폐광 응답에서만 이 값을 쓴다 */
export const MINE_BAD_SPOT = '조금 더 가까이 가야 합니다'

/** 곡괭이질을 보낸 뒤와 출구가 나온 응답 뒤 내려가기를 무시하는 시간(ms). 바위를 연타하다 막 나온 사다리로 떨어지지 않게 */
export const MINE_DOWN_GUARD_MS = 500

/** 동굴 입구 앞 칸(maps/cave.ts 고정물의 front). 1층 위 사다리로 나오면 여기 선다 */
export const MINE_DOOR_FRONT: TileFacing = { tx: 20, ty: 2, facing: 'up' }

/** 낚시 요청을 보낼 서버 지역: 광산 호수는 cave 자리 */
export function castArea(mapId: AreaId): AreaId {
  return mapId === 'mine' ? (MINE_CAST_AREA as AreaId) : mapId
}

export const floorLabel = (floor: number): string => `폐광 ${floor}층`

/** 화면 위 머리글의 층 이름: 폐광 층 맵에 있을 때만 "폐광 n층", 아니면 null */
export function floorHeader(mapId: AreaId, floor: number): string | null {
  return mapId === 'mine' ? floorLabel(floor) : null
}

/** 곡괭이질 한 번의 알림: "철 +2", "자수정!", 바위의 덤은 "돌 +2 · 철 +1", 나온 게 없으면 null */
export function hitNote(got: Yield): string | null {
  if (got.length === 0) return null
  return got.map((d) => ('gem' in d ? `${GEMS[d.gem].name}!` : `${MAT_LABEL[d.mat]} +${d.n}`)).join(' · ')
}

/** 가방이 넘쳐 버렸을 때 알림 뒤에 붙는 안내 */
const LOST_NOTE = '(가방이 가득 차서 일부를 버렸습니다)'

/** 깬 곡괭이질의 알림: hitNote에 가방이 넘쳐 버린 안내를 붙인다. 아무것도 없으면 null */
export function hitResultNote(r: { got: Yield; lost: boolean }): string | null {
  const base = hitNote(r.got)
  if (!r.lost) return base
  return base ? `${base} ${LOST_NOTE}` : '가방이 가득 차서 버렸습니다'
}

const MAT_ORDER: readonly (keyof Mats)[] = ['stone', 'iron', 'crystal', 'goldOre', 'wood']

/** 폭탄 결과 알림: "돌 +7 · 철 +3", 비면 "아무것도 없었습니다", 가방이 넘쳤으면 뒤에 안내 */
export function bombNote(r: { got: { mats: Partial<Mats>; gems: Partial<Record<GemId, number>> }; lost: boolean }): string {
  const parts: string[] = []
  for (const m of MAT_ORDER) {
    const n = r.got.mats[m] ?? 0
    if (n > 0) parts.push(`${MAT_LABEL[m]} +${n}`)
  }
  for (const g of GEM_IDS) {
    const n = r.got.gems[g] ?? 0
    if (n > 0) parts.push(`${GEMS[g].name} +${n}`)
  }
  const base = parts.length ? parts.join(' · ') : '아무것도 없었습니다'
  return r.lost ? `${base} ${LOST_NOTE}` : base
}

/** 나온 출구 알림. 구멍은 지금 층(floor)에서 몇 층 떨어지는지(e.to − floor) */
export function exitNote(e: MineExit, floor: number): string {
  return e.kind === 'hole' ? `구멍이 나왔습니다! ${e.to - floor}층 아래로 떨어집니다` : '사다리가 나왔습니다'
}

/** 체력 글: "체력 87/300"(소수는 버린다) */
export function energyText(now: number, maxV: number): string {
  return `체력 ${Math.floor(now)}/${Math.floor(maxV)}`
}
