// 내 농장(개인 농장 설계 docs/superpowers/specs/2026-12-04-personal-farm-design.md §8). 순수 모듈.
// 내 섬 선착장의 농장행 배로만 오가는 작은 섬(40×31). 왼쪽에 이랑 3줄(6칸씩, 처음엔 1줄만 갈려 있다), 위쪽에 설비 5곳,
// 오른쪽에 우리 3곳, 아래에 출하함·창고·선착장(섬행 배). 이랑·시설 자리·출하함·창고는 못 걷는 칸(x)이고
// 그림은 장면이 농장 상태로 덧그린다(scene.ts farm). 앞 칸에서 위를 보면 farm 상호작용(id).
import { BED_SIZE, CROPS, type CropId, type FacilityId } from '../farm/data.ts'
import type { FarmState, Plot } from '../farm/state.ts'
import { defineMap, type Fixture, type Rect, type TileFacing } from '../map.ts'

export const FARM_ROWS: readonly string[] = [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~..............................~~~~~',
  '~~~~..xx,,xx,,xx,,,,,,,,xx,,xx,,,,..~~~~',
  '~~~..,xx,,xx,,xx,,,,,,,,xx,,xx,,,,,..~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,,,,,,,,,,,,,,.~~~',
  '~~~.,,,,,,,,=================,,,,,,,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,,,,,,,,,,,,,T.~~~',
  '~~~.T,,,,,,,,,,,,,,,=,,,,,,,,xxxx,,,.~~~',
  '~~~.,,xxxxxx,,,,,,,,=,,,,,,,,xxxx,,,.~~~',
  '~~~.,,,,,,,,,,,,f,,,=,,,f,,,,xxxx,,,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,,,,,,,,,,,,,,.~~~',
  '~~~.T,,,,,,,,T,,,,,,=,,,,,T,,,,,,,,T.~~~',
  '~~~.,,xxxxxx,,,,,,,,=,,,,,,,,xxxx,,,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,,,,,,,xxxx,,,.~~~',
  '~~~.,,,,,,,,,,,,f,,,=,,,,,,,,xxxx,,,.~~~',
  '~~~.f,,,,,,,,,,,,,,,=,,,,,T,,,,,,,,,.~~~',
  '~~~.,,xxxxxx,,,,,,,,=,,,,,,,,,,,,,,T.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,,,,,,,xxxx,,,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,xx,,,,xxxx,,,.~~~',
  '~~~.,,,,,,,,,,,,,x,,=,,xx,,,,xxxx,,,.~~~',
  '~~~.,,,,,f,,,===============,,,,,,f,.~~~',
  '~~~..,,,,,,,,,,,,,,,=,,,,,,,,,,,,,,..~~~',
  '~~~~..,,,,,,,,,,,,,,=,,,,,,,,,,,,,..~~~~',
  '~~~~~..............................~~~~~',
  '~~~~~~~~~~~~~~~~~~~~K~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~K~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~K~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
]

/** 이랑 i의 칸(1줄 × 6칸). 칸 j = (tx + j, ty) */
export const FARM_BEDS: readonly Rect[] = [
  { tx: 6, ty: 10, w: BED_SIZE, h: 1 },
  { tx: 6, ty: 14, w: BED_SIZE, h: 1 },
  { tx: 6, ty: 18, w: BED_SIZE, h: 1 },
]
/** 시설 자리. 밭 확장 2개는 이랑 1·2 자리(고정물은 bed-1·bed-2) */
export const FARM_SITES: Readonly<Record<FacilityId, Rect>> = {
  stove: { tx: 6, ty: 4, w: 2, h: 2 },
  oven: { tx: 10, ty: 4, w: 2, h: 2 },
  mill: { tx: 14, ty: 4, w: 2, h: 2 },
  dairy: { tx: 24, ty: 4, w: 2, h: 2 },
  smoker: { tx: 28, ty: 4, w: 2, h: 2 },
  coop: { tx: 29, ty: 9, w: 4, h: 3 },
  barn: { tx: 29, ty: 14, w: 4, h: 3 },
  pen: { tx: 29, ty: 19, w: 4, h: 3 },
  field12: FARM_BEDS[1],
  field18: FARM_BEDS[2],
}
/** 밭 확장이 아닌 시설 8개(자리마다 고정물 site-<id>) */
export const FARM_SITE_IDS: readonly FacilityId[] = ['stove', 'oven', 'mill', 'dairy', 'smoker', 'coop', 'barn', 'pen']
export const FARM_BIN: Rect = { tx: 17, ty: 21, w: 1, h: 1 }
export const FARM_STORAGE: Rect = { tx: 23, ty: 20, w: 2, h: 2 }
/** 내 섬에서 배로 닿는 칸: 선착장 뿌리의 모래, 농장 쪽을 본다 */
export const FARM_ARRIVAL: TileFacing = { tx: 20, ty: 25, facing: 'up' }
/** 농장에서 배로 내 섬에 닿는 칸: 섬 선착장 판자(농장행 배 front 바로 위), 섬 쪽을 본다 */
export const ISLE_FROM_FARM: TileFacing = { tx: 24, ty: 31, facing: 'up' }

/** 사각형 아래 줄 바로 아래 칸에서 위를 본다. dx: 사각형 왼쪽에서 몇 칸 */
const below = (r: Rect, dx = 0): TileFacing => ({ tx: r.tx + dx, ty: r.ty + r.h, facing: 'up' })
const FIXTURES: Fixture[] = [
  // 이랑 앞 6칸 어디서나 그 이랑
  ...FARM_BEDS.flatMap((r, i) => Array.from({ length: r.w }, (_, j): Fixture => ({ front: below(r, j), act: { kind: 'farm', id: `bed-${i}` } }))),
  // 우리(4칸 폭)는 가운데 왼쪽, 설비(2칸 폭)는 왼쪽 칸 앞
  ...FARM_SITE_IDS.map((id): Fixture => ({ front: below(FARM_SITES[id], FARM_SITES[id].w > 2 ? 1 : 0), act: { kind: 'farm', id: `site-${id}` } })),
  { front: below(FARM_BIN), act: { kind: 'farm', id: 'bin' } },
  { front: below(FARM_STORAGE), act: { kind: 'farm', id: 'storage' } },
]

export const FARM_MAP = defineMap('farm', FARM_ROWS, {
  // 선착장 끝에서 아래 배를 보면 내 섬으로 돌아간다
  docks: [{ front: { tx: 20, ty: 28, facing: 'down' }, target: 'isle', entry: ISLE_FROM_FARM, boat: { tx: 20, ty: 29 } }],
  fixtures: FIXTURES,
  onWorldMap: false,
})

/** 갈린 이랑 수(= 밭 칸 / 6) */
export function farmBeds(farm: Pick<FarmState, 'plots'>): number {
  return Math.floor(farm.plots.length / BED_SIZE)
}

/** 고정물 id → 이랑 번호(bed-0..2), 아니면 null */
export function bedOfFixture(id: string): number | null {
  const m = /^bed-([0-2])$/.exec(id)
  return m ? Number(m[1]) : null
}

/** 고정물 id → 시설 자리(site-<id>), 아니면 null */
export function siteOfFixture(id: string): FacilityId | null {
  const m = /^site-(.+)$/.exec(id)
  return m && (FARM_SITE_IDS as readonly string[]).includes(m[1]) ? (m[1] as FacilityId) : null
}

export type CropStage = 0 | 1 | 2 | 3
/** 작물 성장 단계 0(씨앗)·1(새싹)·2(자람)·3(다 자람): 남은 시간 비율이 ⅔ 넘으면 0, ⅓ 넘으면 1, 남았으면 2, 다 자라면 3 */
export function cropStage(plot: NonNullable<Plot>, now: number): CropStage {
  const left = plot.readyAt - now
  if (left <= 0) return 3
  const total = CROPS[plot.crop].minutes * 60_000
  const r = left / total
  return r > 2 / 3 ? 0 : r > 1 / 3 ? 1 : 2
}

export type FarmCropCell = { tx: number; ty: number; crop: CropId; stage: CropStage }
/** 심은 칸마다 그릴 자리와 단계(이랑 i의 칸 j = 밭 칸 i×6+j) */
export function farmCropCells(farm: Pick<FarmState, 'plots'>, now: number): FarmCropCell[] {
  const out: FarmCropCell[] = []
  farm.plots.forEach((p, i) => {
    const bed = FARM_BEDS[Math.floor(i / BED_SIZE)]
    if (!p || !bed) return
    out.push({ tx: bed.tx + (i % BED_SIZE), ty: bed.ty, crop: p.crop, stage: cropStage(p, now) })
  })
  return out
}

/** 다 자란 칸 수(들어올 때 알림) */
export function readyPlots(farm: Pick<FarmState, 'plots'>, now: number): number {
  return farm.plots.filter((p) => p !== null && p.readyAt <= now).length
}
