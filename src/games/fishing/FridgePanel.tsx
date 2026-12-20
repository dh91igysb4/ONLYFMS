// 마을회관 1번 방 냉장고 창(마을회관 설계 §5): 가방 물고기를 넣고, 냉장고 물고기를 꺼낸다. 보관만 한다(팔기·버리기는 가방에서).
import { ItemIcon } from './ItemIcon.tsx'
import { bagSize, FRIDGES, fridgeSize, SPECIES, type BuffId } from './data.ts'
import { sellPrice, type Fish, type View } from './logic.ts'
import { fishDisplayName } from './fishName.ts'
import { FishIcon } from './FishIcon.tsx'

const speciesName = (id: string) => SPECIES.find((s) => s.id === id)?.name ?? id
const known = (id: string) => SPECIES.some((s) => s.id === id)
/** 판매 예상가(가방 상점 표시와 같은 sellPrice, 버프 포함). 모르는 어종이면 null(sellPrice는 모르는 id에 throw한다) */
const fishPrice = (f: Fish, buffs: readonly BuffId[]): number | null => (known(f.species) ? sellPrice(f, buffs) : null)

type Props = { models?: boolean; view: View; busy: boolean; onStore(index: number): void; onTakeOut(index: number): void; onBuyFridge(tier: number): void }

function FishRow({ f, models, buffs, verb, disabled, onClick }: { f: Fish; models?: boolean; buffs: readonly BuffId[]; verb: '넣기' | '꺼내기'; disabled: boolean; onClick(): void }) {
  const price = fishPrice(f, buffs)
  const priceText = price === null ? null : `${price.toLocaleString('ko-KR')} JWD`
  return (
    <li className="fish-cell-slot">
      <button
        type="button"
        className={`fish-cell${f.locked ? ' fish-cell-locked' : ''}`}
        title={f.shiny ? fishDisplayName(speciesName(f.species), true) : undefined}
        aria-label={`${fishDisplayName(speciesName(f.species), f.shiny)} ${f.sizeCm}cm ${verb}${priceText === null ? '' : `, 예상 ${priceText}`}`}
        disabled={disabled}
        onClick={onClick}
      >
        {f.locked && <span className="fish-cell-lock" aria-hidden="true" />}
        {known(f.species) && <FishIcon id={f.species} models={models} shiny={f.shiny} />}
        <span className="fish-cell-size">{f.shiny && <span className="fish-cell-shiny">다른 색</span>}{f.sizeCm}cm</span>
        {priceText !== null && <span className="fish-cell-price">{priceText}</span>}
      </button>
    </li>
  )
}

export function FridgePanel({ view, models, busy, onStore, onTakeOut, onBuyFridge }: Props) {
  // 옛 서버 응답(v17 이하)에는 냉장고가 없다
  const fridge = view.fridge ?? []
  // 옛 서버 응답(buffs 없음)은 빈 목록
  const buffs = view.buffs ?? []
  const off = busy || view.pending !== null
  const size = fridgeSize(view.fridgeTier)
  const fridgeFull = fridge.length >= size
  // 다음 냉장고 단계(v48). 옛 서버 응답(fridgeTier 없음)도 1단계로 보고 다음 단계를 보여 준다
  const next = FRIDGES.find((f) => f.tier === (view.fridgeTier ?? 1) + 1)
  const bagFull = view.bag.length >= bagSize(view.bagTier)
  return (
    <section className="fish-panel-body fish-fridge" aria-label="냉장고">
      <h3 className="fish-panel-sub"><ItemIcon id={`fridge-${view.fridgeTier ?? 1}`} models={models} />{`냉장고 ${fridge.length}/${size}`}</h3>
      {next ? (
        <button type="button" className="btn btn-primary btn-sm" disabled={off || view.gold < next.price} onClick={() => onBuyFridge(next.tier)}>
          {`냉장고 늘리기 · ${next.size}칸 · ${next.price.toLocaleString('ko-KR')} JWD`}
        </button>
      ) : (
        <p className="fish-shop-note">냉장고를 가장 크게 늘렸습니다</p>
      )}
      {view.pending !== null && <p className="fish-shop-note">낚시를 마친 뒤에 쓸 수 있습니다</p>}
      {fridgeFull && <p className="fish-shop-note">냉장고가 가득 찼습니다</p>}
      {fridge.length === 0 ? (
        <p className="muted">냉장고가 비어 있습니다</p>
      ) : (
        <ul className="fish-bag">
          {fridge.map((f, i) => <FishRow models={models} key={i} f={f} buffs={buffs} verb="꺼내기" disabled={off || bagFull} onClick={() => onTakeOut(i)} />)}
        </ul>
      )}
      {bagFull && fridge.length > 0 && <p className="fish-shop-note">가방이 가득 차서 꺼낼 수 없습니다</p>}
      <h3 className="fish-panel-sub"><ItemIcon id={`bag-${view.bagTier}`} models={models} />{`가방 ${view.bag.length}/${bagSize(view.bagTier)}`}</h3>
      {view.bag.length === 0 ? (
        <p className="muted">가방이 비어 있습니다</p>
      ) : (
        <ul className="fish-bag">
          {view.bag.map((f, i) => <FishRow models={models} key={i} f={f} buffs={buffs} verb="넣기" disabled={off || fridgeFull} onClick={() => onStore(i)} />)}
        </ul>
      )}
    </section>
  )
}
