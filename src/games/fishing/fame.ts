// 마을회관 명예의 전당: 액자 칸(맵 fixtures의 FameSlot) ↔ 게시판, 장면에 그릴 액자 목록. 순수 모듈.
// 박제와 낚시 기록은 x16~20. 게임 액자 14개는 기존 진열장, 다음 액자는 서쪽 끝 북벽에 단다.
// 게임 액자는 게시판마다가 아니라 게임마다 하나다(레이싱 타임어택 코스 여럿 = 액자 하나, 패널에서 넘겨 본다).
import type { FameBoard, HallOfFame } from '../../platform/world/hallOfFame.ts'
import { SPECIES } from './data.ts'
import type { FameSlot } from './map.ts'

import { FAME_ROW, FAME_SITE_PLACES } from './maps/hall.ts'
export { FAME_ROW, FAME_SITE_TX, FAME_SITE_PLACES } from './maps/hall.ts'
export const FAME_SITE_MAX = FAME_SITE_PLACES.length
const RECORD_FRAMES: readonly { tx: number; key: string }[] = [{ tx: 18, key: 'total_earned' }, { tx: 19, key: 'dex' }, { tx: 20, key: 'challenges' }]
const MOUNT = { tx: 16, key: 'biggest' }

export type FameFrame = { tx: number; ty?: number; look: 'mount' | 'frame'; species: string | null; avatar: string | null; empty: boolean; caption?: string }

/** 패널에서 넘겨 볼 통합 목록: 이 게임의 기록 게시판(manifest 순서) + 사이트 게시판 */
export function allBoards(hof: HallOfFame, gameId: string): FameBoard[] {
  return [...hof.records.filter((b) => b.gameId === gameId), ...hof.site]
}

/** 사이트 게시판을 게임(gameId·group)마다 묶은 첫 게시판 위치들. 액자 i = 묶음 i */
export function siteGroups(site: readonly FameBoard[]): number[] {
  const out: number[] = []
  site.forEach((b, i) => {
    const prev = site[i - 1]
    if (!prev || prev.gameId !== b.gameId || prev.group !== b.group) out.push(i)
  })
  return out
}

/** 액자 칸이 통합 목록에서 몇 번째인가(게임 액자는 그 게임의 첫 게시판). 없으면 null */
export function boardIndexFor(hof: HallOfFame, gameId: string, slot: FameSlot): number | null {
  const own = hof.records.filter((b) => b.gameId === gameId)
  if (slot.group === 'record') {
    const i = own.findIndex((b) => b.key === slot.key)
    return i < 0 ? null : i
  }
  const first = siteGroups(hof.site)[slot.index]
  return first === undefined ? null : own.length + first
}

/** 장면에 그릴 액자들. hof가 없으면(아직 못 불러옴) 낚시 자리만 빈 액자로 */
export function fameFrames(hof: HallOfFame | null, gameId: string): FameFrame[] {
  const top = (key: string) => hof?.records.find((b) => b.gameId === gameId && b.key === key)?.rows[0] ?? null
  const big = top(MOUNT.key)
  const fish = SPECIES.find((s) => s.name === big?.detail)
  const out: FameFrame[] = [{
    tx: MOUNT.tx, look: 'mount', species: fish?.id ?? null, avatar: big?.avatar ?? null, empty: !big,
    caption: big ? [fish?.name, big.text, big.handle].filter(Boolean).join(' · ') : undefined,
  }]
  for (const { tx, key } of RECORD_FRAMES) {
    const r = top(key)
    out.push({ tx, look: 'frame', species: null, avatar: r?.avatar ?? null, empty: !r, caption: r?.handle })
  }
  const site = hof?.site ?? []
  for (const [i, first] of siteGroups(site).slice(0, FAME_SITE_MAX).entries()) {
    const r = site[first].rows[0] ?? null
    const { tx, ty } = FAME_SITE_PLACES[i]
    out.push({ tx, ...(ty === FAME_ROW ? {} : { ty }), look: 'frame', species: null, avatar: r?.avatar ?? null, empty: !r, caption: r?.handle })
  }
  return out
}
