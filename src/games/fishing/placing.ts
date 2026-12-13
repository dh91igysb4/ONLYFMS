// 꾸미기 도면 편집(2026-12-13): 캐릭터가 걸어가 놓는 대신 칸을 눌러 만들기·편집·삭제한다. 화면 전용 순수 모듈.
// 규칙은 서버와 같은 canDecorate·canPlace·canMoveTo를 쓴다(서버 행동 decorate·place·moveDeco·moveFurn·moveHouse·moveBench·undecorate·pickUp).
import { DECOS, DECO_ROTATES, decoAt, decoSpan, decoSprite, decoWalkable, type DecoId, type DecoPlaced } from './deco.ts'
import { FURNITURE, FURN_ROTATES, canPlace, furnAt, furnSpan, furnSprite, type FurnId, type Placed } from './home.ts'
import { HOUSE_SPAN, canDecorate, canMoveTo, isleDefaults, type IsleShape, type TilePos } from './isle.ts'
import { ONE, spanCovers, type Rot, type Span } from './span.ts'

/** 편집 탭: 만들기(보관함 물건을 칸에 놓기), 편집(놓인 것을 골라 옮기기·돌리기), 삭제(누른 것을 보관함으로) */
export type EditTab = 'build' | 'edit' | 'delete'

/** 편집하는 장소: 내 섬 바깥(꾸미기, 집·작업대) 또는 내 집 안(가구) */
export type EditPlace = { where: 'isle'; shape: IsleShape } | { where: 'home'; level: number; placed: readonly Placed[] }

/** 만들기 붓: 보관함의 꾸미기·가구와 돌림 */
export type Brush = { kind: 'deco'; id: DecoId; rot: Rot } | { kind: 'furn'; id: FurnId; rot: Rot }

/** 칸에 있는 편집 대상: 놓인 꾸미기·가구(왼쪽 위 칸과 돌림), 집, 작업대 */
export type Target =
  | { kind: 'deco'; id: DecoId; tx: number; ty: number; rot: Rot }
  | { kind: 'furn'; id: FurnId; tx: number; ty: number; rot: Rot }
  | { kind: 'house'; tx: number; ty: number }
  | { kind: 'bench'; tx: number; ty: number }

/** 편집 탭에서 고른 것: 대상과 옮길 자리(왼쪽 위 칸)·돌림(아직 서버에 보내지 않은 미리보기) */
export type Selection = { target: Target; at: TilePos; rot: Rot }

/** 미리보기: 왼쪽 위 칸·칸 수·놓을 수 있는가·덧그릴 그림(바닥만 바꾸는 꾸미기와 집·작업대는 null) */
export type Ghost = { at: TilePos; span: Span; ok: boolean; sprite: string | null }

const rotOf = (rotates: boolean, rot: Rot | undefined): Rot => (rotates && rot === 1 ? 1 : 0)

export const brushRotates = (b: Brush | null): boolean =>
  !!b && (b.kind === 'deco' ? DECO_ROTATES.has(b.id) : FURN_ROTATES.has(b.id))
export const targetRotates = (t: Target): boolean =>
  (t.kind === 'deco' && DECO_ROTATES.has(t.id)) || (t.kind === 'furn' && FURN_ROTATES.has(t.id))

export function brushName(b: Brush): string {
  return b.kind === 'deco' ? DECOS.find((d) => d.id === b.id)?.name ?? b.id : FURNITURE.find((f) => f.id === b.id)?.name ?? b.id
}
export function targetName(t: Target): string {
  if (t.kind === 'house') return '집'
  if (t.kind === 'bench') return '작업대'
  return brushName({ kind: t.kind, id: t.id, rot: 0 } as Brush)
}

/** 붓의 그림(바닥만 바꾸는 꾸미기는 null) */
export function brushSprite(b: Brush): string | null {
  if (b.kind === 'furn') return furnSprite(b)
  return decoWalkable(b.id) && b.id !== 'stonePath' ? null : decoSprite(b)
}
const brushSpan = (b: Brush): Span => (b.kind === 'deco' ? decoSpan(b.id, b.rot) : furnSpan(b.id, b.rot))

/** 걸어 다니는 바닥 꾸미기(연속 칠하기에 알맞다) */
export const brushFloor = (b: Brush | null): boolean => b?.kind === 'deco' && decoWalkable(b.id)

/** 집·작업대의 지금 자리 */
const housePos = (s: IsleShape): TilePos => s.housePos ?? isleDefaults(s.layout).house
const benchPos = (s: IsleShape): TilePos => s.benchPos ?? isleDefaults(s.layout).bench

/** 칸 (tx, ty)에 있는 편집 대상. 섬은 꾸미기 → 작업대 → 집(집이 있을 때) 순서, 집 안은 가구 */
export function targetAt(p: EditPlace, tx: number, ty: number): Target | null {
  if (p.where === 'home') {
    const f = furnAt(p.placed, tx, ty)
    return f ? { kind: 'furn', id: f.id, tx: f.tx, ty: f.ty, rot: rotOf(FURN_ROTATES.has(f.id), f.rot) } : null
  }
  const s = p.shape
  const d = decoAt(s.deco ?? [], tx, ty)
  if (d) return { kind: 'deco', id: d.id, tx: d.tx, ty: d.ty, rot: rotOf(DECO_ROTATES.has(d.id), d.rot) }
  const b = benchPos(s)
  if (b.tx === tx && b.ty === ty) return { kind: 'bench', tx, ty }
  const h = housePos(s)
  if (spanCovers(h.tx, h.ty, HOUSE_SPAN, tx, ty)) return { kind: 'house', tx: h.tx, ty: h.ty }
  return null
}

/** 대상이 지금 차지한 칸 수 */
export function targetSpan(t: Target, rot: Rot = t.kind === 'deco' || t.kind === 'furn' ? t.rot : 0): Span {
  if (t.kind === 'house') return HOUSE_SPAN
  if (t.kind === 'bench') return ONE
  return t.kind === 'deco' ? decoSpan(t.id, rot) : furnSpan(t.id, rot)
}

/** 막는 물건이 캐릭터가 선 칸 me를 덮는가(덮으면 갇히므로 화면이 막는다. 바닥 꾸미기는 밟고 서도 된다) */
function coversMe(blocks: boolean, at: TilePos, span: Span, me: TilePos | null): boolean {
  return blocks && !!me && spanCovers(at.tx, at.ty, span, me.tx, me.ty)
}

/** 만들기: 붓을 왼쪽 위 칸 at에 놓을 때. me는 캐릭터가 선 칸 */
export function buildGhost(p: EditPlace, b: Brush, at: TilePos, me: TilePos | null = null): Ghost {
  const span = brushSpan(b)
  const ok = (p.where === 'isle'
    ? b.kind === 'deco' && canDecorate(p.shape, at.tx, at.ty, b.id, b.rot)
    : b.kind === 'furn' && canPlace(p.level, p.placed, at.tx, at.ty, b.id, b.rot)) && !coversMe(!brushFloor(b), at, span, me)
  return { at, span, ok, sprite: brushSprite(b) }
}

/** 고른 것을 처음 고를 때: 지금 자리·돌림 그대로 */
export function select(t: Target): Selection {
  return { target: t, at: { tx: t.tx, ty: t.ty }, rot: t.kind === 'deco' || t.kind === 'furn' ? t.rot : 0 }
}

/**
 * 편집: 고른 것을 sel.at·sel.rot으로 옮길 때. 집은 me(캐릭터가 선 칸)를 덮으면 안 된다.
 * 제자리·같은 돌림이면 ok가 아니다(옮길 것이 없다)
 */
export function moveGhost(p: EditPlace, sel: Selection, me: TilePos | null = null): Ghost {
  const t = sel.target
  const same = sel.at.tx === t.tx && sel.at.ty === t.ty && sel.rot === (t.kind === 'deco' || t.kind === 'furn' ? t.rot : 0)
  const span = targetSpan(t, sel.rot)
  const blocks = !(t.kind === 'deco' && decoWalkable(t.id))
  const g = (ok: boolean, sprite: string | null): Ghost => ({ at: sel.at, span, ok: ok && !same && !coversMe(blocks, sel.at, span, me), sprite })
  if (t.kind === 'furn') {
    if (p.where !== 'home') return g(false, null)
    const rest = p.placed.filter((f) => !(f.tx === t.tx && f.ty === t.ty))
    return g(canPlace(p.level, rest, sel.at.tx, sel.at.ty, t.id, sel.rot), furnSprite({ id: t.id, rot: sel.rot }))
  }
  if (p.where !== 'isle') return g(false, null)
  const s = p.shape
  if (t.kind === 'deco') {
    const rest = (s.deco ?? []).filter((d) => !(d.tx === t.tx && d.ty === t.ty))
    const b: Brush = { kind: 'deco', id: t.id, rot: sel.rot }
    return g(canDecorate({ ...s, deco: rest }, sel.at.tx, sel.at.ty, t.id, sel.rot), brushSprite(b))
  }
  if (t.kind === 'bench') return g(canMoveTo(s, { bench: sel.at }), null)
  return g(canMoveTo(s, { house: sel.at }), null)
}

/** 편집 미리보기를 한 칸 민다 */
export const nudge = (sel: Selection, dx: number, dy: number): Selection => ({ ...sel, at: { tx: sel.at.tx + dx, ty: sel.at.ty + dy } })

/** 편집 미리보기를 돌린다(돌릴 수 없는 것은 그대로) */
export const turn = (sel: Selection): Selection => (targetRotates(sel.target) ? { ...sel, rot: sel.rot === 1 ? 0 : 1 } : sel)

/** 편집에서 칸을 누르면 미리보기가 그 칸으로 간다(집은 누른 칸이 문 자리, 그 밖은 왼쪽 위 칸) */
export function moveTo(sel: Selection, tx: number, ty: number): Selection {
  if (sel.target.kind === 'house') return { ...sel, at: { tx: tx - 2, ty: ty - (HOUSE_SPAN[1] - 1) } }
  return { ...sel, at: { tx, ty } }
}

/** 보관함에 있는 붓 후보(섬은 꾸미기, 집 안은 가구)와 개수 */
export function brushList(p: EditPlace, decoBox: Partial<Record<DecoId, number>>, furniture: Partial<Record<FurnId, number>>): { brush: Brush; count: number }[] {
  return p.where === 'isle'
    ? DECOS.filter((d) => (decoBox[d.id] ?? 0) > 0).map((d) => ({ brush: { kind: 'deco', id: d.id, rot: 0 } as Brush, count: decoBox[d.id] ?? 0 }))
    : FURNITURE.filter((f) => (furniture[f.id] ?? 0) > 0).map((f) => ({ brush: { kind: 'furn', id: f.id, rot: 0 } as Brush, count: furniture[f.id] ?? 0 }))
}

/** 놓인 꾸미기·가구의 대상(테스트·화면 공용) */
export const decoTarget = (d: DecoPlaced): Target => ({ kind: 'deco', id: d.id, tx: d.tx, ty: d.ty, rot: rotOf(DECO_ROTATES.has(d.id), d.rot) })
