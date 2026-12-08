// 마을회관 명예의 전당: 액자 칸(맵 fixtures의 FameSlot) ↔ 게시판, 장면에 그릴 액자 목록. 순수 모듈.
// 칸 자리는 maps/hall.ts와 같다: 박제(최대어) tx 16~17, 낚시 액자 tx 18·19·20, 게임 액자 tx 22+i(최대 13개), 모두 1줄(ty 1).
// 게임 액자는 게시판마다가 아니라 게임마다 하나다(레이싱 타임어택 코스 여럿 = 액자 하나, 패널에서 넘겨 본다).
import type { FameBoard, HallOfFame } from '../../platform/world/hallOfFame.ts'
import { SPECIES } from './data.ts'
import type { FameSlot } from './map.ts'

export const FAME_ROW = 1
export const FAME_SITE_TX = 22
export const FAME_SITE_MAX = 13
const RECORD_FRAMES: readonly { tx: number; key: string }[] = [{ tx: 18, key: 'total_earned' }, { tx: 19, key: 'dex' }, { tx: 20, key: 'challenges' }]
const MOUNT = { tx: 16, key: 'biggest' }

export type FameFrame = { tx: number; look: 'mount' | 'frame'; species: string | null; avatar: string | null; empty: boolean }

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
  const out: FameFrame[] = [{
    tx: MOUNT.tx, look: 'mount', species: SPECIES.find((s) => s.name === big?.detail)?.id ?? null, avatar: big?.avatar ?? null, empty: !big,
  }]
  for (const { tx, key } of RECORD_FRAMES) {
    const r = top(key)
    out.push({ tx, look: 'frame', species: null, avatar: r?.avatar ?? null, empty: !r })
  }
  const site = hof?.site ?? []
  for (const [i, first] of siteGroups(site).slice(0, FAME_SITE_MAX).entries()) {
    const r = site[first].rows[0] ?? null
    out.push({ tx: FAME_SITE_TX + i, look: 'frame', species: null, avatar: r?.avatar ?? null, empty: !r })
  }
  return out
}
