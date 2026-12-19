// 광산 창(광산 설계 docs/superpowers/specs/2026-12-04-mine-design.md §6).
// 보수 창: 동굴 갱도 입구에서 처음 한 번 나무로 보수한다. 층 고르기 창: 갱도 입구·엘리베이터에서 1층과 도달한 엘리베이터 층.
// 보석 팔기: 마을 상점 창 안의 한 구역. 금액은 서버 mineSellGems와 같은 GEMS 가격으로 세어 seen으로 보낸다.
import { ItemIcon } from './ItemIcon.tsx'
import { ENTER_ENERGY, GEMS, GEM_IDS, REPAIR_WOOD, liftFloors, type GemId } from './mine/data.ts'
import { energyText } from './mine/nav.ts'
import type { MineState } from './mine/state.ts'

const jwd = (n: number) => `${n.toLocaleString('ko-KR')} JWD`

type RepairProps = { wood: number; hasIsle: boolean; busy?: boolean; onRepair(): void }

/** 갱도 보수 창: 내 섬이 없으면 안내만, 나무가 모자라면 버튼이 꺼진다 */
export function MineRepairPanel({ wood, hasIsle, busy = false, onRepair }: RepairProps) {
  if (!hasIsle) {
    return (
      <section className="fish-panel-body fish-mine" aria-label="갱도 보수">
        <p className="muted">오래전에 버려진 폐광입니다. 무너진 갱도를 내 섬의 나무로 보수할 수 있습니다</p>
        <p className="fish-shop-note">내 섬을 먼저 골라야 합니다</p>
      </section>
    )
  }
  const short = wood < REPAIR_WOOD
  return (
    <section className="fish-panel-body fish-mine" aria-label="갱도 보수">
      <p className="muted">오래전에 버려진 폐광입니다. 무너진 갱도를 보수하면 들어갈 수 있습니다. 안에는 남은 돌과 광석이 있습니다</p>
      <p className={short ? 'fish-shop-note' : 'muted'}>
        {short ? `나무 ${REPAIR_WOOD}이 필요합니다 (지금 ${wood})` : `나무 ${REPAIR_WOOD}을 씁니다 (지금 ${wood})`}
      </p>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || short} onClick={onRepair}>갱도 보수하기</button>
    </section>
  )
}

type FloorProps = {
  deepest: number
  here: 'door' | number
  /** 머무는 층이 있으면 그 층(맨 앞에 "n층 이어 하기") */
  resume?: number | null
  busy?: boolean
  onGo(to: number | 'door' | 'resume'): void
}

/** 층 고르기 창: 1층 + 도달한 엘리베이터 층(지금 층은 뺀다). 엘리베이터 층에서는 광산 입구로 돌아가기도. 층을 고르면 체력 ENTER_ENERGY(v44) */
export function MineFloorPanel({ deepest, here, resume = null, busy = false, onGo }: FloorProps) {
  const floors = liftFloors(deepest).filter((f) => f !== here)
  return (
    <section className="fish-panel-body fish-mine" aria-label="층 고르기">
      <div className="fish-boat-dests">
        {resume != null && (
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onGo('resume')}>{`${resume}층 이어 하기`}</button>
        )}
        {here !== 'door' && (
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onGo('door')}>폐광 입구로</button>
        )}
        {floors.map((f) => (
          <button key={f} type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onGo(f)}>{`${f}층`}</button>
        ))}
      </div>
      {floors.length > 0 && <p className="muted">{`층을 고르면 체력 ${ENTER_ENERGY}이 듭니다${resume != null ? ' (이어 하기는 그대로)' : ''}`}</p>}
    </section>
  )
}

type GemProps = { gems: MineState['gems']; busy?: boolean; onSell(items: Partial<Record<GemId, number>>, seen: number): void }

/** 상점 창의 보석 팔기: 종류마다 개수·단가·합계, 모두 팔기. 보석이 없으면 그리지 않는다 */
export function GemSellSection({ gems, busy = false, onSell }: GemProps) {
  const rows = GEM_IDS.flatMap((id) => {
    const n = gems[id] ?? 0
    return n > 0 ? [{ id, n, price: GEMS[id].price }] : []
  })
  if (rows.length === 0) return null
  const items = Object.fromEntries(rows.map((r) => [r.id, r.n])) as Partial<Record<GemId, number>>
  const total = rows.reduce((s, r) => s + r.n * r.price, 0)
  return (
    <>
      <h3 className="fish-panel-sub">보석</h3>
      <ul className="fish-workbench-list">
        {rows.map((r) => (
          <li key={r.id} className="fish-farm-row">
            <span><ItemIcon id={`gem-${r.id}`} />{`${GEMS[r.id].name} ${r.n}개 · 개당 ${jwd(r.price)} · ${jwd(r.n * r.price)}`}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onSell(items, total)}>{`모두 팔기 ${jwd(total)}`}</button>
    </>
  )
}

/** 폐광 안 체력 막대(HUD): 글 "체력 87/300"과 채움 */
export function EnergyBar({ energy, max }: { energy: number; max: number }) {
  const now = Math.max(0, Math.min(max, energy))
  const pct = max > 0 ? Math.round((now / max) * 100) : 0
  return (
    <div className="fish-energy" role="meter" aria-label="체력" aria-valuemin={0} aria-valuemax={Math.floor(max)} aria-valuenow={Math.floor(now)} aria-valuetext={energyText(now, max)}>
      <div className="fish-energy-fill" style={{ width: `${pct}%` }} />
      <span className="fish-energy-text">{energyText(now, max)}</span>
    </div>
  )
}
