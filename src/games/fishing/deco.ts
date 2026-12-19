// 내 섬 바깥 꾸미기(D단계, 설계 docs/superpowers/specs/2026-11-26-my-isle-d-design.md §4.2). 순수 모듈.
import type { Cost } from './isleEcon.ts'
import { ONE, rotSpan, spanCovers, type Rot, type Span } from './span.ts'

export type DecoId = 'path' | 'stonePath' | 'lawn' | 'flowers' | 'fence' | 'bench' | 'lamp' | 'mailbox' | 'pot' | 'flag' | 'statue' | 'fountain' | 'crystalLamp' | 'memorialLamp' | 'cherryTree' | 'parasol' | 'mapleTree' | 'snowman'
export type Deco = { id: DecoId; name: string; cost: Cost }
/** 섬에 놓을 수 있는 꾸미기 수(최고 단계) */
export const DECO_MAX = 150

export const DECOS: readonly Deco[] = [
  // 흙길(id path)은 v46까지 이름이 돌길이었다. 회색 돌길은 stonePath(v47)
  { id: 'path', name: '흙길', cost: { wood: 0, stone: 0, iron: 0, gold: 100 } },
  { id: 'stonePath', name: '돌길', cost: { wood: 0, stone: 2, iron: 0, gold: 150 } },
  { id: 'lawn', name: '잔디밭', cost: { wood: 0, stone: 0, iron: 0, gold: 100 } },
  { id: 'flowers', name: '꽃밭', cost: { wood: 0, stone: 0, iron: 0, gold: 200 } },
  { id: 'fence', name: '울타리', cost: { wood: 2, stone: 0, iron: 0, gold: 150 } },
  { id: 'bench', name: '벤치', cost: { wood: 6, stone: 0, iron: 1, gold: 2000 } },
  { id: 'lamp', name: '가로등', cost: { wood: 0, stone: 0, iron: 4, gold: 3000 } },
  { id: 'mailbox', name: '우체통', cost: { wood: 3, stone: 0, iron: 1, gold: 1500 } },
  { id: 'pot', name: '큰 화분', cost: { wood: 0, stone: 3, iron: 0, gold: 500 } },
  { id: 'flag', name: '깃발', cost: { wood: 2, stone: 0, iron: 0, gold: 800 } },
  { id: 'statue', name: '석상', cost: { wood: 0, stone: 20, iron: 0, gold: 15000 } },
  { id: 'fountain', name: '분수', cost: { wood: 0, stone: 30, iron: 10, gold: 30000 } },
  { id: 'crystalLamp', name: '수정 등', cost: { wood: 0, stone: 0, iron: 1, crystal: 3, gold: 2500 } },
  { id: 'memorialLamp', name: '기념 등불', cost: { wood: 2, stone: 2, iron: 1, gold: 3000 } },
  // 계절 꾸미기(v54): 그 계절 도감(seasonDex.ts)을 한 번 완성하면 만들 수 있다
  { id: 'cherryTree', name: '벚나무', cost: { wood: 4, stone: 0, iron: 0, gold: 3000 } },
  { id: 'parasol', name: '파라솔', cost: { wood: 2, stone: 0, iron: 1, gold: 3000 } },
  { id: 'mapleTree', name: '단풍나무', cost: { wood: 4, stone: 0, iron: 0, gold: 3000 } },
  { id: 'snowman', name: '눈사람', cost: { wood: 1, stone: 1, iron: 0, gold: 3000 } },
]
export const isDecoId = (v: unknown): v is DecoId => typeof v === 'string' && DECOS.some((d) => d.id === v)
/** 밟고 지나가는 꾸미기(땅 그림만 바뀐다) */
export const decoWalkable = (id: DecoId): boolean => id === 'path' || id === 'flowers' || id === 'stonePath' || id === 'lawn'

/** 놓인 꾸미기. rot 1은 90° 돌려 놓은 것(v50, 돌릴 수 있는 것만, 0이면 적지 않는다) */
export type DecoPlaced = { id: DecoId; tx: number; ty: number; rot?: 1 }

/** 꾸미기가 차지하는 칸 [가로, 세로](없으면 1×1). (tx, ty)가 왼쪽 위 칸(v45) */
export const DECO_SPAN: Readonly<Partial<Record<DecoId, Span>>> = { fountain: [2, 2], bench: [2, 1] }
/** 돌려 놓을 수 있는 꾸미기(v50): 벤치는 세로(1×2)로도 놓는다. 그림은 deco-<id>-r */
export const DECO_ROTATES: ReadonlySet<DecoId> = new Set<DecoId>(['bench'])
/** 돌림을 넣은 칸 수(돌릴 수 없는 것은 rot를 무시한다) */
export const decoSpan = (id: DecoId, rot?: Rot): Span => rotSpan(DECO_SPAN[id] ?? ONE, DECO_ROTATES.has(id) ? rot : 0)
/** 놓인 꾸미기의 그림 이름 */
export const decoSprite = (d: { id: DecoId; rot?: Rot }): string => `deco-${d.id}${d.rot === 1 && DECO_ROTATES.has(d.id) ? '-r' : ''}`
/** 칸 (x, y)를 덮고 있는 놓인 꾸미기 */
export const decoAt = (deco: readonly DecoPlaced[], x: number, y: number): DecoPlaced | undefined =>
  deco.find((d) => spanCovers(d.tx, d.ty, decoSpan(d.id, d.rot), x, y))
