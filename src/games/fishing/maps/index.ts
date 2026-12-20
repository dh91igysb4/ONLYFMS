// 지역 → 맵 등록부. 순수 모듈. 모든 지역에 맵이 있다(안 연 지역은 문·선착장이 막는다).
// 내 섬(isle)·집 안(home)은 주인 상태마다 맵이 달라 여기 없고 mapFor가 상태로 고른다. 내 농장(farm)은 모두 같은 맵이다.
import type { AreaId } from '../data.ts'
import { isleDoorFront, isleMap, type IsleShape } from '../isle.ts'
import { homeMap } from '../home.ts'
import { mineMapOf, type FloorView } from '../mine/floors.ts'
import type { MapDef } from '../map.ts'
import { regionOn } from '../regions.ts'
import { CAPE } from './cape.ts'
import { CAVE } from './cave.ts'
import { FARM_MAP } from './farm.ts'
import { FLOE } from './floe.ts'
import { FOREST } from './forest.ts'
import { GORGE } from './gorge.ts'
import { HALL } from './hall.ts'
import { HALL2 } from './hall2.ts'
import { ISLAND } from './island.ts'
import { LAKE } from './lake.ts'
import { RIVER } from './river.ts'
import { SUMMIT } from './summit.ts'
import { SWAMP } from './swamp.ts'
import { TIDEFLAT } from './tideflat.ts'
import { VILLAGE } from './village.ts'
import { WRECK } from './wreck.ts'

export const MAPS: Readonly<Partial<Record<AreaId, MapDef>>> = {
  village: VILLAGE, river: RIVER, forest: FOREST, lake: LAKE, cave: CAVE, island: ISLAND, tideflat: TIDEFLAT, swamp: SWAMP, summit: SUMMIT, wreck: WRECK, hall: HALL, hall2: HALL2, farm: FARM_MAP,
  // 안개 계곡(기능 플래그 REGION_FLAGS.gorge): 꺼져 있으면 맵도 없다
  ...(regionOn('gorge') ? { gorge: GORGE } : {}),
  // 등대 갯바위(기능 플래그 REGION_FLAGS.cape)
  ...(regionOn('cape') ? { cape: CAPE } : {}),
  // 유빙 바다(기능 플래그 REGION_FLAGS.floe)
  ...(regionOn('floe') ? { floe: FLOE } : {}),
}

/** 지역의 맵. 광산(mine)은 서버가 만든 층(mineFloor, view의 here)이 있을 때만 그 맵. 내 섬·집 안은 섬 상태(shape)가 있을 때만 그 맵(집 0단계면 집 안 없음), 다른 지역은 shape를 무시한다. 맵이 없으면 null. */
export function mapFor(area: AreaId, shape?: IsleShape | null, mineFloor?: FloorView | null): MapDef | null {
  if (area === 'mine') return mineFloor ? mineMapOf(mineFloor) : null
  if (area === 'isle') return shape ? isleMap(shape.layout, shape.cleared, shape.house, shape.deco, shape.farmDock, { house: shape.housePos, bench: shape.benchPos }) : null
  if (area === 'home') return shape ? homeMap(shape.layout, shape.house ?? 0, shape.placed, isleDoorFront(shape)) : null
  return MAPS[area] ?? null
}
