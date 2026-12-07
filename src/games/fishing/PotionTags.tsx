// 지금 켜진 포션(행운·금전·안정)과 남은 시간(분) 꼬리표. 캔버스 위 가운데에 겹쳐 그린다.
// 남은 시간은 낚시 중에만 줄고 서버 응답마다 바뀌므로 초 단위로 세지 않는다.
import { POTION_IDS, type Gallery, type PotionId } from './gallery.ts'

const SHORT: Record<PotionId, string> = { luck: '행운', gold: '금전', calm: '안정' }

export type ActivePotion = { id: PotionId; label: string; minutes: number }

/** on: 포션 기능 플래그(alchemy). 꺼져 있으면 빈 목록 */
export function activePotions(g: Pick<Gallery, 'potions'>, on: boolean): ActivePotion[] {
  if (!on) return []
  return POTION_IDS.filter((id) => (g.potions[id] ?? 0) > 0).map((id) => ({ id, label: SHORT[id], minutes: Math.ceil(g.potions[id]! / 60_000) }))
}

/** HUD 시계가 hudTop 아래에서 차지하는 띠(논리 px): scene.ts CLOCK_MARGIN 3 + CLOCK_H 12 + 틈 2 */
export const CLOCK_BAND = 17

/** 꼬리표 맨 위(CSS px): 시계 띠 아래라 좁은 화면에서도 좌우 끝의 시계와 겹치지 않는다 */
export const potionTagsTop = (hudTop: number, scale: number): number => (hudTop + CLOCK_BAND) * Math.max(1, scale)

/** top: 캔버스 위에서 띄울 거리(CSS px). 터치 안내 줄 아래에 둔다 */
export function PotionTags({ gallery, on, top }: { gallery: Pick<Gallery, 'potions'>; on: boolean; top: number }) {
  const list = activePotions(gallery, on)
  if (list.length === 0) return null
  return (
    <ul className="fish-potions" aria-label="켜진 포션" style={{ top }}>
      {list.map((p) => (
        <li key={p.id} className="fish-potion" data-potion={p.id}>{`${p.label} ${p.minutes}분`}</li>
      ))}
    </ul>
  )
}
