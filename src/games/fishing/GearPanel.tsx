// 채비 창(UI 정리 2026-12-23): 낚시하기 전에 고르는 것을 한 창에 모은다. 찌·신화의 힘 / 미끼·연구 / 포션.
// 가방에는 가진 물건만 두고, 전시관에는 전시와 확장만 둔다. 미끼·포션 탭은 Game이 기능 플래그가 켜졌을 때만 넘긴다.
import { useState, type ReactNode } from 'react'
import { ItemIcon } from './ItemIcon.tsx'
import { BUFFS, TACKLES, tackleSlots, type BuffId, type TackleId } from './data.ts'
import type { View } from './logic.ts'

export type GearTab = 'tackle' | 'bait' | 'potion'

type Props = {
  view: View
  busy: boolean
  onEquip(ids: TackleId[]): void
  /** 미끼·연구 영역(플래그 bait) */
  bait?: ReactNode
  /** 포션 영역(플래그 alchemy) */
  potion?: ReactNode
  tab?: GearTab
  onTab?(t: GearTab): void
}

export function GearPanel({ view, busy, onEquip, bait, potion, tab: tabProp, onTab }: Props) {
  const [tabState, setTabState] = useState<GearTab>('tackle')
  const tabs: { id: GearTab; label: string; body: ReactNode }[] = [
    { id: 'tackle', label: '찌', body: <><Tackles view={view} busy={busy} onEquip={onEquip} /><BuffList buffs={view.buffs ?? []} /></> },
    ...(bait ? [{ id: 'bait' as const, label: '미끼', body: bait }] : []),
    ...(potion ? [{ id: 'potion' as const, label: '포션', body: potion }] : []),
  ]
  const now = tabs.find((t) => t.id === (tabProp ?? tabState)) ?? tabs[0]
  return (
    <section className="fish-panel-body" aria-label="채비">
      <div className="fish-dex-tabs" role="tablist" aria-label="채비 종류">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t === now} className={`fish-dex-tab${t === now ? ' fish-dex-tab-on' : ''}`} onClick={() => (onTab ? onTab(t.id) : setTabState(t.id))}>
            {t.label}
          </button>
        ))}
      </div>
      {now.body}
    </section>
  )
}

function Tackles({ view, busy, onEquip }: Pick<Props, 'view' | 'busy' | 'onEquip'>) {
  const slots = tackleSlots(view.rodTier)
  const fishing = view.pending !== null
  // 옛 서버 응답(찌 필드 없음)에도 죽지 않게 빈 목록으로 읽는다
  const owned = view.tackles ?? []
  const equipped = view.equipped ?? []
  const full = equipped.length >= slots
  const toggle = (id: TackleId) => onEquip(equipped.includes(id) ? equipped.filter((x) => x !== id) : [...equipped, id])
  return (
    <div className="fish-gear" role="group" aria-label="장비">
      <h3 className="fish-panel-sub">{slots > 0 ? `낀 찌 ${equipped.length}/${slots}` : '낀 찌'}</h3>
      {fishing && <p className="fish-shop-note">낚시 중에는 바꿀 수 없습니다</p>}
      {slots === 0 && <p className="muted">카본 낚싯대부터 낄 수 있습니다</p>}
      <ul className="fish-slots" aria-label="낀 찌">
        {Array.from({ length: slots }, (_, i) => {
          const id = equipped[i]
          return (
            <li key={i} data-testid="fish-slot" className={`fish-slot${id ? '' : ' fish-slot-empty'}`}>
              {id && <ItemIcon id={`tackle-${id}`} sprite={`tackle-${id}`} />}
            </li>
          )
        })}
      </ul>
      {owned.length === 0 && <p className="muted">찌는 마을회관 상점에서 삽니다</p>}
      <ul className="fish-rods" aria-label="보유 찌">
        {TACKLES.filter((t) => owned.includes(t.id)).map((t) => {
          const on = equipped.includes(t.id)
          return (
            <li key={t.id} className={`fish-rod${on ? ' fish-rod-owned' : ''}`}>
              <ItemIcon id={`tackle-${t.id}`} sprite={`tackle-${t.id}`} />
              <div className="fish-rod-info">
                <strong>{t.name}</strong>
                <span className="muted">{t.desc}</span>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                aria-label={t.name}
                aria-pressed={on}
                disabled={busy || fishing || slots === 0 || (!on && full)}
                onClick={() => toggle(t.id)}
              >
                {on ? '빼기' : '끼우기'}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** "신화의 힘": 얻은 버프는 그림·이름·설명, 못 얻은 칸은 자물쇠 + "???"(이름·효과 숨김) */
function BuffList({ buffs }: { buffs: readonly BuffId[] }) {
  const owned = BUFFS.filter((b) => buffs.includes(b.id)).length
  return (
    <div className="fish-buffs" role="group" aria-label="신화의 힘">
      <h3 className="fish-panel-sub">{`신화의 힘 ${owned}/${BUFFS.length}`}</h3>
      <ul className="fish-rods">
        {BUFFS.map((b, i) =>
          buffs.includes(b.id) ? (
            <li key={b.id} className="fish-rod fish-rod-owned">
              <ItemIcon className="fish-buff-icon" id={`buff-${b.id}`} sprite={`buff-${b.id}`} />
              <div className="fish-rod-info">
                <strong>{b.name}</strong>
                <span className="muted">{b.desc}</span>
              </div>
            </li>
          ) : (
            <li key={`locked-${i}`} className="fish-rod fish-buff-locked">
              <span className="fish-buff-lock" aria-hidden="true" />
              <div className="fish-rod-info">
                <strong className="muted">???</strong>
                <span className="muted">신화를 잡으면 얻습니다</span>
              </div>
            </li>
          ),
        )}
      </ul>
    </div>
  )
}
