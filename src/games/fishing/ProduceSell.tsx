// 농산물 팔기: 상점 창의 한 구역. 농장 창고의 품목을 품목별(개수를 골라)·전체로 판다(예전 농장 출하함 창의 내용).
// 개수 칸은 처음에 가진 개수 전부이고, 1~가진 개수가 아니면 팔기 단추가 꺼진다. 서버 farmSell은 원래 품목별 개수를 받는다.
// 금액 계산(sellQuote)은 서버와 같은 순수 함수라 화면이 본 금액을 seen으로 보낸다. 한도를 넘은 작물은 씨앗값만(§5).
import { ItemIcon } from './ItemIcon.tsx'
import { useState } from 'react'
import { farmMarginCap } from '../economy.ts'
import { itemLabel, type ItemId } from './farm/data.ts'
import { marginLeft, sellQuote } from './farm/sell.ts'
import type { FarmState } from './farm/state.ts'
import { stockList, useTicking } from './FarmPanels.tsx'

const jwd = (n: number) => `${n.toLocaleString('ko-KR')} JWD`

type Props = {
  farm: FarmState
  now: () => number
  /** 내 하루 충전량(서버 econRate와 같은 값, my_wallet daily_charge) */
  econRate: number
  busy: boolean
  onSell: (items: Partial<Record<ItemId, number>>, seen: number) => void
}

export function ProduceSell({ farm, now, econRate, busy, onSell }: Props) {
  const t = useTicking(now)
  // 품목별로 고친 개수 칸 글자. 없으면 가진 개수 전부.
  const [qty, setQty] = useState<Partial<Record<ItemId, string>>>({})
  const items = stockList(farm)
  if (items.length === 0) return null
  const cap = farmMarginCap(econRate)
  const all = Object.fromEntries(items) as Partial<Record<ItemId, number>>
  const allQuote = sellQuote(farm, all, t, econRate)
  // 누르는 순간의 서버 시각으로 다시 센다(날이 바뀌면 한도도 바뀐다)
  const sell = (what: Partial<Record<ItemId, number>>) => {
    onSell(what, sellQuote(farm, what, now(), econRate).pay)
    setQty({})
  }
  return (
    <section aria-labelledby="produce-sell-title">
      <h3 id="produce-sell-title" className="fish-panel-sub">농산물 팔기</h3>
      <p className="muted">{`오늘 농장 이익 한도 ${marginLeft(farm, t, econRate).toLocaleString('ko-KR')} / ${cap.toLocaleString('ko-KR')} JWD`}</p>
      <ul className="fish-workbench-list">
        {items.map(([id, n]) => {
          const text = qty[id] ?? String(n)
          const k = /^\d+$/.test(text) ? Number(text) : Number.NaN
          const ok = Number.isInteger(k) && k >= 1 && k <= n
          const pay = ok ? sellQuote(farm, { [id]: k }, t, econRate).pay : 0
          return (
            <li key={id} className="fish-farm-row">
              <span><ItemIcon id={`farm-${id}`} />{`${itemLabel(id)} ${n}개`}</span>
              <span className="fish-sell-qty">
                <input
                  className="input input-sm"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={n}
                  step={1}
                  aria-label={`${itemLabel(id)} 팔 개수`}
                  value={text}
                  onChange={(e) => setQty((q) => ({ ...q, [id]: e.target.value }))}
                />
                <button type="button" className="btn btn-ghost btn-sm" aria-label={ok ? `${itemLabel(id)} ${k}개 팔기 ${jwd(pay)}` : `${itemLabel(id)} 팔기`} disabled={busy || !ok} onClick={() => sell({ [id]: k })}>
                  {ok ? `팔기 ${jwd(pay)}` : '팔기'}
                </button>
              </span>
            </li>
          )
        })}
      </ul>
      {allQuote.capped && <p className="fish-shop-note">한도를 넘은 작물(요리 재료 포함)은 씨앗값만 쳐 줍니다</p>}
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => sell(all)}>{`모두 팔기 ${jwd(allQuote.pay)}`}</button>
    </section>
  )
}
