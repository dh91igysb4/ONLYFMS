// 내 농장(개인 농장 설계 docs/superpowers/specs/2026-12-04-personal-farm-design.md §8). 순수 모듈.
// 내 섬 선착장의 농장행 배로만 오가는 작은 섬(40×31). 왼쪽에 이랑 6줄(2열 × 3줄, 6칸씩, 처음엔 위 2줄만 갈려 있고
// 밭 확장마다 2줄씩), 위쪽에 설비 5곳(3×2칸), 오른쪽에 우리 3곳(6×4칸)과 창고(3×3칸), 아래에 선착장(섬행 배).
// 그림은 자리보다 위로 솟는다(farmBuildings.ts). 이랑·시설 자리·창고는 못 걷는 칸(x)이고
// 그림은 장면이 농장 상태로 덧그린다(scene.ts farm). 앞 칸에서 위를 보면 farm 상호작용(id).
import { BED_SIZE, CROPS, type CropId, type FacilityId } from '../farm/data.ts'
import type { FarmState, Plot } from '../farm/state.ts'
import { defineMap, type Fixture, type Rect, type TileFacing } from '../map.ts'

export const FARM_ROWS: readonly string[] = [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~..............................~~~~~',
  '~~~~..,,,,,,,,,,,,,,,,,,,,,,,,,,,,..~~~~',
  '~~~..,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..~~~',
  '~~~.,xxx,,xxx,,xxx,,,,,xxx,,xxx,,,,,.~~~',
  '~~~.,xxx,,xxx,,xxx,,,,,xxx,,xxx,,,,,.~~~',
  '~~~.,=============================,,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,,,,,,,,,,,,,T.~~~',
  '~~~.T,,,,,,,,,,,,,,,=,,,,,,,,,,,,,,,.~~~',
  '~~~.,xxxxxx,xxxxxx,,=,xxxxxx,xxxxxx,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,xxxxxx,xxxxxx,.~~~',
  '~~~.,,,,,,,f,,,,,,f,=,xxxxxx,xxxxxx,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,xxxxxx,xxxxxx,.~~~',
  '~~~.,xxxxxx,xxxxxx,,=,,,,,,,,,,,,,,,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,,,,,,,,,,,,,f.~~~',
  '~~~.T,,,,,,,,,,,,,,,=,,,,,,f,,,,,,,,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,,,,,,,xxxxxx,.~~~',
  '~~~.,xxxxxx,xxxxxx,,=,,xxx,,,xxxxxx,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,xxx,,,xxxxxx,.~~~',
  '~~~.,,,,,,,,,,,,,,,,=,,xxx,,,xxxxxx,.~~~',
  '~~~.,==============================,.~~~',
  '~~~..,,,,,,,,,,,,,,,=,,,,,,,,,,,,,,..~~~',
  '~~~~..,,f,,,,,,,,,,,=,,,,,,,,,,,f,..~~~~',
  '~~~~~...............=..............~~~~~',
  '~~~~~~~~~~~~~~~~~~~~K~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~K~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~K~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
]

/** 이랑 i의 칸(1줄 × 6칸). 칸 j = (tx + j, ty). 2줄씩(왼쪽·오른쪽) 위에서부터 열린다 */
export const FARM_BEDS: readonly Rect[] = [11, 15, 19].flatMap((ty) => [
  { tx: 5, ty, w: BED_SIZE, h: 1 },
  { tx: 12, ty, w: BED_SIZE, h: 1 },
])
/** 시설 자리. 밭 확장 2개는 그 확장이 여는 첫 이랑 자리(field12 → 이랑 2·3, field18 → 이랑 4·5) */
export const FARM_SITES: Readonly<Record<FacilityId, Rect>> = {
  stove: { tx: 5, ty: 6, w: 3, h: 2 },
  oven: { tx: 10, ty: 6, w: 3, h: 2 },
  mill: { tx: 15, ty: 6, w: 3, h: 2 },
  dairy: { tx: 23, ty: 6, w: 3, h: 2 },
  smoker: { tx: 28, ty: 6, w: 3, h: 2 },
  coop: { tx: 22, ty: 11, w: 6, h: 4 },
  barn: { tx: 29, ty: 11, w: 6, h: 4 },
  pen: { tx: 29, ty: 18, w: 6, h: 4 },
  field12: FARM_BEDS[2],
  field18: FARM_BEDS[4],
}
/** 밭 확장이 아닌 시설 8개(자리마다 고정물 site-<id>) */
export const FARM_SITE_IDS: readonly FacilityId[] = ['stove', 'oven', 'mill', 'dairy', 'smoker', 'coop', 'barn', 'pen']
export const FARM_STORAGE: Rect = { tx: 23, ty: 19, w: 3, h: 3 }
/** 내 섬에서 배로 닿는 칸: 선착장 뿌리의 모래, 농장 쪽을 본다 */
export const FARM_ARRIVAL: TileFacing = { tx: 20, ty: 25, facing: 'up' }
/** 농장에서 배로 내 섬에 닿는 칸: 섬 선착장 판자(농장행 배 front 바로 위), 섬 쪽을 본다 */
export const ISLE_FROM_FARM: TileFacing = { tx: 24, ty: 31, facing: 'up' }

/** 사각형 아래 줄 바로 아래 칸에서 위를 본다. dx: 사각형 왼쪽에서 몇 칸 */
const below = (r: Rect, dx = 0): TileFacing => ({ tx: r.tx + dx, ty: r.ty + r.h, facing: 'up' })
const FIXTURES: Fixture[] = [
  // 이랑 앞 6칸 어디서나 그 이랑
  ...FARM_BEDS.flatMap((r, i) => Array.from({ length: r.w }, (_, j): Fixture => ({ front: below(r, j), act: { kind: 'farm', id: `bed-${i}` } }))),
  // 설비(3칸 폭)·창고는 가운데 칸, 우리(6칸 폭)는 문 칸(왼쪽에서 셋째) 앞
  ...FARM_SITE_IDS.map((id): Fixture => ({ front: below(FARM_SITES[id], Math.floor((FARM_SITES[id].w - 1) / 2)), act: { kind: 'farm', id: `site-${id}` } })),
  { front: below(FARM_STORAGE, 1), act: { kind: 'farm', id: 'storage' } },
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

/** 고정물 id → 이랑 번호(bed-0..5), 아니면 null */
export function bedOfFixture(id: string): number | null {
  const m = /^bed-([0-5])$/.exec(id)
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
