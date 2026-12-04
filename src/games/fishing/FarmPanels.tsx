// 내 농장 창(개인 농장 설계 docs/superpowers/specs/2026-12-04-personal-farm-design.md §4.3·§4.7·§5·§8).
// 이랑 창: 다 자란 칸 모두 거두기, 빈 칸(또는 고른 칸) 모두 심기, 칸별 남은 시간. 출하함 창: 창고 품목별·전체 판매와 오늘 이익 한도.
// 창고 창: 목록만. 금액 계산(sellQuote)은 서버와 같은 순수 함수라 화면이 본 금액을 seen으로 보낸다.
import { useEffect, useState } from 'react'
import { farmMarginCap } from '../economy.ts'
import { BED_SIZE, CROPS, GOODS, RECIPES, itemLabel, type CropId, type ItemId } from './farm/data.ts'
import { marginLeft, sellQuote } from './farm/sell.ts'
import type { FarmState } from './farm/state.ts'
import { readyPlots } from './maps/farm.ts'

const jwd = (n: number) => `${n.toLocaleString('ko-KR')} JWD`
const CROP_IDS = Object.keys(CROPS) as CropId[]
/** 창고 품목 순서: 작물 → 축산물 → 요리(사료 제외) */
const ITEM_ORDER = [...CROP_IDS, ...Object.keys(GOODS), ...Object.keys(RECIPES).filter((k) => !RECIPES[k as keyof typeof RECIPES].feed)] as ItemId[]

/** 남은 시간: "1시간 35분", "12분", 1분 미만은 "1분" */
export function leftText(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60_000))
  const h = Math.floor(min / 60)
  const m = min % 60
  return h > 0 ? (m > 0 ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`
}

/** 1초마다 now()를 다시 읽는다(남은 시간·오늘 한도) */
function useTicking(now: () => number): number {
  const [t, setT] = useState(now)
  useEffect(() => {
    const id = setInterval(() => setT(now()), 1000)
    return () => clearInterval(id)
  }, [now])
  return t
}

const FARM_MESSAGES: Readonly<Record<string, string>> = {
  stock_full: '창고가 가득 찼어요',
  nothing_ready: '다 자란 작물이 없어요',
  bed_full: '빈 칸이 없어요',
  plot_busy: '이미 심은 칸이에요. 다시 골라 주세요',
  crop_locked: '밭을 넓혀야 심을 수 있어요',
  seed_full: '씨앗이 가득 찼어요(최대 999)',
  price_mismatch: '금액이 바뀌었어요. 다시 확인해 주세요',
  bad_items: '창고가 바뀌었어요. 다시 골라 주세요',
  no_farm: '농장을 먼저 시작해 주세요',
  already_started: '이미 농장이 있어요',
  bad_bed: '이랑이 바뀌었어요. 새로고침해 주세요',
  bad_plots: '칸이 바뀌었어요. 다시 골라 주세요',
}
/** 농장 행동 오류의 화면 문구. 농장 고유 코드가 아니면 null(낚시 공통 문구를 쓴다) */
export function farmMessage(code: string): string | null {
  return FARM_MESSAGES[code] ?? null
}

/** 농장에 들어올 때 알림 한 줄. 알릴 것이 없으면 null (뒤 단계가 달걀·요리를 덧붙인다) */
export function farmArrivalNote(farm: FarmState, now: number): string | null {
  const parts: string[] = []
  const ready = readyPlots(farm, now)
  if (ready > 0) parts.push(`다 자란 작물 ${ready}칸`)
  return parts.length ? parts.join(', ') : null
}

type BedProps = {
  farm: FarmState
  /** 이랑 번호(0부터) */
  bed: number
  /** 서버 시각(ms) */
  now: () => number
  gold: number
  busy: boolean
  onHarvest: (bed: number) => void
  /** plots: 이랑 안 칸 번호(0..5), 없으면 이랑의 빈 칸 모두 */
  onPlant: (bed: number, crop: CropId, plots?: number[]) => void
}

/** 이랑 창: 한 번 누르기로 이랑 전체(거두기·심기), 칸을 골라 그 칸만 심을 수도 있다 */
export function FarmBedPanel({ farm, bed, now, gold, busy, onHarvest, onPlant }: BedProps) {
  const t = useTicking(now)
  const [crop, setCrop] = useState<CropId | null>(null)
  const [picked, setPicked] = useState<readonly number[]>([])
  const start = bed * BED_SIZE
  const plots = farm.plots.slice(start, start + BED_SIZE)
  const ready = plots.filter((p) => p !== null && p.readyAt <= t).length
  const empty = plots.flatMap((p, j) => (p === null ? [j] : []))
  // 고른 칸 중 그새 심긴 칸은 뺀다
  const chosen = picked.filter((j) => plots[j] === null)
  const targets = chosen.length > 0 ? chosen.length : empty.length
  const open = CROP_IDS.filter((c) => CROPS[c].plots <= farm.plots.length)
  const have = crop ? farm.seeds[crop] ?? 0 : 0
  const use = Math.min(have, targets)
  const cost = crop ? (targets - use) * CROPS[crop].seed : 0
  const short = cost > gold
  const toggle = (j: number) => setPicked((ps) => (ps.includes(j) ? ps.filter((x) => x !== j) : [...ps, j].sort((a, b) => a - b)))
  const plant = () => {
    if (!crop) return
    onPlant(bed, crop, chosen.length > 0 ? chosen : undefined)
    setPicked([])
  }
  return (
    <section className="fish-panel-body fish-farm" aria-label="이랑">
      <ul className="fish-farm-plots" aria-label={`이랑 ${bed + 1}`}>
        {plots.map((p, j) => (
          <li key={j} className="fish-farm-plot">
            {p === null ? (
              <button type="button" className={`btn btn-ghost btn-sm${chosen.includes(j) ? ' fish-farm-on' : ''}`} aria-pressed={chosen.includes(j)} disabled={busy} onClick={() => toggle(j)}>
                {`칸 ${j + 1} 빈 칸`}
              </button>
            ) : (
              <>
                <span>{`칸 ${j + 1} ${CROPS[p.crop].label}`}</span>
                <span className={p.readyAt <= t ? 'fish-farm-ready' : 'muted'}>{p.readyAt <= t ? '다 자람' : leftText(p.readyAt - t)}</span>
              </>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || ready === 0} onClick={() => onHarvest(bed)}>
        {`다 자란 칸 모두 거두기 (${ready}칸)`}
      </button>
      <div className="fish-farm-crops" role="group" aria-label="작물 고르기">
        {open.map((c) => (
          <button key={c} type="button" className={`btn btn-ghost btn-sm${crop === c ? ' fish-farm-on' : ''}`} aria-pressed={crop === c} disabled={busy} onClick={() => setCrop(c)}>
            {`${CROPS[c].label} · 씨앗 ${farm.seeds[c] ?? 0}개 · ${leftText(CROPS[c].minutes * 60_000)}`}
          </button>
        ))}
      </div>
      {crop && targets > 0 && (
        <p className="muted">{[use > 0 ? `씨앗 ${use}개 사용` : '', cost > 0 ? `씨앗 ${targets - use}개 구매 ${jwd(cost)}` : ''].filter(Boolean).join(' · ')}</p>
      )}
      {crop && short && targets > 0 && <p className="fish-shop-note" role="status">JWD가 부족해요</p>}
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || !crop || targets === 0 || short} onClick={plant}>
        {chosen.length > 0 ? `고른 칸 심기 (${chosen.length}칸)` : '빈 칸 모두 심기'}
      </button>
    </section>
  )
}

type BinProps = {
  farm: FarmState
  now: () => number
  /** 내 하루 충전량(서버 econRate와 같은 값, my_wallet daily_charge) */
  econRate: number
  busy: boolean
  onSell: (items: Partial<Record<ItemId, number>>, seen: number) => void
}

const stockList = (farm: FarmState): [ItemId, number][] => ITEM_ORDER.flatMap((id) => (farm.stock[id] ? [[id, farm.stock[id]!] as [ItemId, number]] : []))

/** 출하함 창: 품목별·전체 판매. 한도를 넘은 작물은 씨앗값만(§5) */
export function FarmBinPanel({ farm, now, econRate, busy, onSell }: BinProps) {
  const t = useTicking(now)
  const items = stockList(farm)
  const cap = farmMarginCap(econRate)
  const all = Object.fromEntries(items) as Partial<Record<ItemId, number>>
  const allQuote = sellQuote(farm, all, t, econRate)
  // 누르는 순간의 서버 시각으로 다시 센다(날이 바뀌면 한도도 바뀐다)
  const sell = (what: Partial<Record<ItemId, number>>) => onSell(what, sellQuote(farm, what, now(), econRate).pay)
  return (
    <section className="fish-panel-body fish-farm" aria-label="출하함">
      <p className="muted">{`오늘 농장 이익 한도 ${marginLeft(farm, t, econRate).toLocaleString('ko-KR')} / ${cap.toLocaleString('ko-KR')} JWD`}</p>
      {items.length === 0 ? (
        <p className="muted">창고가 비었어요</p>
      ) : (
        <>
          <ul className="fish-workbench-list">
            {items.map(([id, n]) => {
              const pay = sellQuote(farm, { [id]: n }, t, econRate).pay
              return (
                <li key={id} className="fish-farm-row">
                  <span>{`${itemLabel(id)} ${n}개`}</span>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`${itemLabel(id)} ${n}개 팔기 ${jwd(pay)}`} disabled={busy} onClick={() => sell({ [id]: n })}>
                    {`팔기 ${jwd(pay)}`}
                  </button>
                </li>
              )
            })}
          </ul>
          {allQuote.capped && <p className="fish-shop-note">한도를 넘은 작물은 씨앗값만 받아요</p>}
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => sell(all)}>{`전체 팔기 ${jwd(allQuote.pay)}`}</button>
        </>
      )}
    </section>
  )
}

/** 창고 창: 창고 품목과 씨앗 목록 */
export function FarmStoragePanel({ farm }: { farm: FarmState }) {
  const items = stockList(farm)
  const seeds = CROP_IDS.flatMap((c) => (farm.seeds[c] ? [[c, farm.seeds[c]!] as const] : []))
  return (
    <section className="fish-panel-body fish-farm" aria-label="창고">
      <p className="muted">품목마다 최대 999개</p>
      {items.length === 0 ? <p className="muted">창고가 비었어요</p> : (
        <ul className="fish-workbench-list">
          {items.map(([id, n]) => <li key={id}>{`${itemLabel(id)} ${n}개`}</li>)}
        </ul>
      )}
      {seeds.length > 0 && (
        <ul className="fish-workbench-list" aria-label="씨앗">
          {seeds.map(([c, n]) => <li key={c}>{`${CROPS[c].label} 씨앗 ${n}개`}</li>)}
        </ul>
      )}
    </section>
  )
}
