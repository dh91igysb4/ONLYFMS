// 내 농장 창(개인 농장 설계 docs/superpowers/specs/2026-12-04-personal-farm-design.md §4.3·§4.7·§5·§8).
// 이랑 창: 다 자란 칸 모두 거두기, 빈 칸(또는 고른 칸) 모두 심기, 칸별 남은 시간. 출하함 창: 창고 품목별·전체 판매와 오늘 이익 한도.
// 창고 창: 목록만. 금액 계산(sellQuote)은 서버와 같은 순수 함수라 화면이 본 금액을 seen으로 보낸다.
// 공사 예정지 창(§4.4): 비용·재료·조건과 안 되는 이유, 짓기. 우리 창(§4.5): 마리별 상태, 모두 수거하고 먹이 주기, 가축 사기.
// 설비 창(§4.6): 대기열 2칸, 다 된 것 꺼내기, 품목 넣기(꺼냄·넣기 가능 여부는 서버와 같은 runMachine으로 미리 센다).
import { useEffect, useState } from 'react'
import { farmMarginCap } from '../economy.ts'
import type { Mats } from './isleEcon.ts'
import {
  ANIMALS, ANIMAL_LABELS, BED_SIZE, CROPS, GOODS, QUEUE_SLOTS, RECIPES, itemLabel,
  type AnimalId, type CropId, type FacilityId, type ItemId, type RecipeId,
} from './farm/data.ts'
import { animalReady } from './farm/animals.ts'
import { canBuild, facilityOf } from './farm/build.ts'
import { runMachine } from './farm/machines.ts'
import { marginLeft, sellQuote } from './farm/sell.ts'
import type { AnimalSlot, FarmState } from './farm/state.ts'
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
  bad_facility: '시설이 바뀌었어요. 새로고침해 주세요',
  built: '이미 지은 시설이에요',
  needs: '먼저 지어야 할 시설이 있어요',
  harvest_days: '수확한 날이 더 필요해요',
  not_enough_mats: '재료가 부족해요',
  no_facility: '시설을 먼저 지어야 해요',
  full: '우리가 가득 찼어요',
  no_animals: '가축이 없어요',
  bad_animal: '가축이 바뀌었어요. 새로고침해 주세요',
  bad_recipe: '요리가 바뀌었어요. 새로고침해 주세요',
  queue_full: '빈 칸이 없어요',
  no_inputs: '재료가 부족해요',
}
/** 농장 행동 오류의 화면 문구. 농장 고유 코드가 아니면 null(낚시 공통 문구를 쓴다) */
export function farmMessage(code: string): string | null {
  return FARM_MESSAGES[code] ?? null
}

/** 받침에 맞춘 목적격 조사("무를", "밀을") */
export function withObject(word: string): string {
  const c = word.charCodeAt(word.length - 1) - 0xac00
  return `${word}${c >= 0 && c < 11172 && c % 28 !== 0 ? '을' : '를'}`
}

/** 농장에 들어올 때 알림 한 줄(작물·가축·다 된 요리·사료). 알릴 것이 없으면 null */
export function farmArrivalNote(farm: FarmState, now: number): string | null {
  const parts: string[] = []
  const ready = readyPlots(farm, now)
  if (ready > 0) parts.push(`다 자란 작물 ${ready}칸`)
  const sum = (kind: AnimalId) => farm.animals.reduce((n, a) => n + (a.kind === kind ? animalReady(a, now) : 0), 0)
  const eggs = sum('chicken')
  const milk = sum('cow')
  const pigs = farm.animals.filter((a) => a.kind === 'pig' && animalReady(a, now) > 0).length
  if (eggs > 0) parts.push(`수거할 달걀 ${eggs}개`)
  if (milk > 0) parts.push(`우유 ${milk}개`)
  if (pigs > 0) parts.push(`출하할 돼지 ${pigs}마리`)
  // 설비에서 다 된 것: 요리는 개수, 사료는 나올 사료 개수(작업당 3~4개)로 따로
  let dishes = 0
  let feed = 0
  for (const jobs of Object.values(farm.queues)) {
    for (const j of jobs ?? []) {
      if (j.doneAt > now) continue
      const def = RECIPES[j.recipe]
      if (def.feed) feed += def.qty
      else dishes += def.qty
    }
  }
  if (dishes > 0) parts.push(`다 된 요리 ${dishes}개`)
  if (feed > 0) parts.push(`다 된 사료 ${feed}개`)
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
  /** plots: 이랑 안 칸 번호(0..5), 없으면 이랑의 빈 칸 모두. 서버가 받아 주면 true(그때만 고른 칸을 지운다) */
  onPlant: (bed: number, crop: CropId, plots?: number[]) => Promise<boolean>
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
  const plant = async () => {
    if (!crop) return
    if (await onPlant(bed, crop, chosen.length > 0 ? chosen : undefined)) setPicked([])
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
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || !crop || targets === 0 || short} onClick={() => void plant()}>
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
          {allQuote.capped && <p className="fish-shop-note">한도를 넘은 작물(요리 재료 포함)은 씨앗값만 쳐 줘요</p>}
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

const MAT_LABELS: Readonly<Record<keyof Mats, string>> = { wood: '나무', stone: '돌', iron: '철' }

/** 지을 수 없는 이유(화면 문구). 지을 수 있으면 null. 순서는 서버 canBuild와 같고 마지막에 JWD */
export function siteReason(farm: FarmState, mats: Mats, id: FacilityId, gold: number): string | null {
  const f = facilityOf(id)
  if (!f) return null
  const c = canBuild(farm, { mats }, id)
  if ('error' in c) {
    if (c.error === 'built') return '이미 지었어요'
    if (c.error === 'needs') {
      const miss = f.needs.find((n) => !farm.built.includes(n))
      return `${withObject(facilityOf(miss!)!.label)} 먼저 지어야 해요`
    }
    if (c.error === 'harvest_days') return `수확한 날이 ${f.harvestDays - farm.harvestDays}일 더 필요해요`
    return '재료가 부족해요'
  }
  return gold < f.gold ? 'JWD가 부족해요' : null
}

type SiteProps = {
  farm: FarmState
  /** 섬 재료(isle.mats) */
  mats: Mats
  id: FacilityId
  gold: number
  busy: boolean
  /** seen: 화면이 본 시설 JWD */
  onBuild: (id: FacilityId, seen: number) => void
}

/** 공사 예정지 창: 비용·재료·조건, 안 되면 이유, 짓기 */
export function FarmSitePanel({ farm, mats, id, gold, busy, onBuild }: SiteProps) {
  const f = facilityOf(id)
  if (!f) return null
  const reason = siteReason(farm, mats, id, gold)
  const need = (Object.keys(MAT_LABELS) as (keyof Mats)[]).filter((k) => f[k] > 0)
  return (
    <section className="fish-panel-body fish-farm" aria-label="공사 예정지">
      <p>비용 <strong>{jwd(f.gold)}</strong></p>
      {need.length > 0 && (
        <ul className="fish-workbench-list" aria-label="재료">
          {need.map((k) => <li key={k} className={mats[k] < f[k] ? 'fish-shop-note' : undefined}>{`${MAT_LABELS[k]} ${f[k]}개 (가진 것 ${mats[k]})`}</li>)}
        </ul>
      )}
      {(f.needs.length > 0 || f.harvestDays > 0) && (
        <ul className="fish-workbench-list" aria-label="조건">
          {f.needs.map((n) => <li key={n}>{`${facilityOf(n)!.label} ${farm.built.includes(n) ? '지음' : '필요'}`}</li>)}
          {f.harvestDays > 0 && <li>{`수확한 날 ${farm.harvestDays}/${f.harvestDays}일`}</li>}
        </ul>
      )}
      {reason && <p className="fish-shop-note" role="status">{reason}</p>}
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || reason !== null} onClick={() => onBuild(id, f.gold)}>
        {`짓기 (${jwd(f.gold)})`}
      </button>
    </section>
  )
}

/** 우리 안 한 마리 상태: 거둘 것 → 먹는 중(남은 시간) → 배고파요 */
function animalStatus(a: AnimalSlot, t: number): { text: string; ready: boolean } {
  const def = ANIMALS[a.kind]
  const ships = def.cycles > 1
  const r = animalReady(a, t)
  if (r > 0) return { text: ships ? `출하 준비 (${GOODS[def.goods].label} ${r}개)` : `${GOODS[def.goods].label} ${r}개 수거 대기`, ready: true }
  if (a.fedAt !== null) {
    const end = a.fedAt + def.minutes * 60_000
    if (t < end) return { text: `먹는 중 · ${leftText(end - t)}${ships ? ` (${a.cycles + 1}/${def.cycles}번째)` : ''}`, ready: false }
  }
  return { text: '배고파요', ready: false }
}

type PenProps = {
  farm: FarmState
  /** 닭장·외양간·돼지우리 */
  facility: FacilityId
  now: () => number
  gold: number
  busy: boolean
  onTend: (facility: FacilityId) => void
  /** seen: 화면이 본 한 마리 값 */
  onBuy: (kind: AnimalId, seen: number) => void
}

/** 우리 창: 마리별 상태·남은 시간, 모두 수거하고 먹이 주기, 가축 사기 */
export function FarmPenPanel({ farm, facility, now, gold, busy, onTend, onBuy }: PenProps) {
  const t = useTicking(now)
  const kind = (Object.keys(ANIMALS) as AnimalId[]).find((k) => ANIMALS[k].facility === facility)
  if (!kind) return null
  const def = ANIMALS[kind]
  const label = ANIMAL_LABELS[kind]
  const mine = farm.animals.filter((a) => a.kind === kind).sort((x, y) => x.id - y.id)
  const full = mine.length >= def.limit
  return (
    <section className="fish-panel-body fish-farm" aria-label="우리">
      {mine.length === 0 ? <p className="muted">아직 가축이 없어요</p> : (
        <ul className="fish-workbench-list" aria-label={label}>
          {mine.map((a, i) => {
            const st = animalStatus(a, t)
            return (
              <li key={a.id} className="fish-farm-row">
                <span>{`${label} ${i + 1}`}</span>
                <span className={st.ready ? 'fish-farm-ready' : 'muted'}>{st.text}</span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="muted">{`${label} 사료 ${farm.feed[kind] ?? 0}개 · 없으면 한 마리 ${jwd(def.feedPrice)}`}</p>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || mine.length === 0} onClick={() => onTend(facility)}>모두 수거하고 먹이 주기</button>
      <p className="muted">{`${label} ${mine.length}/${def.limit}마리`}</p>
      {full ? <p className="fish-shop-note">우리가 가득 찼어요</p> : gold < def.price && <p className="fish-shop-note">JWD가 부족해요</p>}
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy || full || gold < def.price} onClick={() => onBuy(kind, def.price)}>
        {`${label} 사기 (${jwd(def.price)})`}
      </button>
    </section>
  )
}

/** 품목이 내는 것: 요리는 판매가, 사료는 나오는 사료 개수("닭 사료 3개") */
const recipeOut = (r: RecipeId): string => {
  const def = RECIPES[r]
  return def.feed ? `${def.label} ${def.qty}개` : `판매가 ${jwd(def.sale)}`
}
const MACHINE_REASONS: Readonly<Record<string, string>> = { queue_full: '빈 칸이 없어요', no_inputs: '재료가 부족해요', not_enough_gold: 'JWD가 부족해요' }

type MachineProps = {
  farm: FarmState
  /** 조리대·오븐·유제품 가공기·훈제기·사료 분쇄기 */
  facility: FacilityId
  now: () => number
  gold: number
  busy: boolean
  /** 다 된 것 꺼내고 load를 빈 칸에 넣는다(load가 비면 꺼내기만) */
  onRun: (facility: FacilityId, load: RecipeId[]) => void
}

/** 설비 창: 대기열 2칸(품목·남은 시간), 다 된 것 꺼내기, 품목 목록(재료·수수료·판매가, 못 넣으면 꺼짐) */
export function FarmMachinePanel({ farm, facility, now, gold, busy, onRun }: MachineProps) {
  const t = useTicking(now)
  const jobs = farm.queues[facility] ?? []
  // 꺼내기만 했을 때 빠지는 작업 수(창고·사료가 999면 남는 작업은 세지 않는다)
  const out = runMachine(farm, facility, [], t, gold)
  const takes = 'error' in out ? 0 : jobs.length - (out.farm.queues[facility]?.length ?? 0)
  const recipes = (Object.keys(RECIPES) as RecipeId[]).filter((r) => RECIPES[r].machine === facility)
  const reasons = recipes.map((r) => {
    const res = runMachine(farm, facility, [r], t, gold)
    return 'error' in res ? res.error : null
  })
  const full = reasons.length > 0 && reasons.every((e) => e === 'queue_full')
  return (
    <section className="fish-panel-body fish-farm" aria-label="설비">
      <ul className="fish-workbench-list" aria-label="대기열">
        {Array.from({ length: QUEUE_SLOTS }, (_, i) => {
          const j = jobs[i]
          if (!j) return <li key={i} className="fish-farm-row muted">{`칸 ${i + 1} 빈 칸`}</li>
          const done = j.doneAt <= t
          return (
            <li key={i} className="fish-farm-row">
              <span>{`칸 ${i + 1} ${RECIPES[j.recipe].label}`}</span>
              <span className={done ? 'fish-farm-ready' : 'muted'}>{done ? '다 됨' : leftText(j.doneAt - t)}</span>
            </li>
          )
        })}
      </ul>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || takes === 0} onClick={() => onRun(facility, [])}>
        {`다 된 것 꺼내기 (${takes}개)`}
      </button>
      {full && <p className="fish-shop-note" role="status">빈 칸이 없어요</p>}
      <ul className="fish-workbench-list" aria-label="품목">
        {recipes.map((r, i) => {
          const def = RECIPES[r]
          const short = Object.entries(def.inputs).some(([k, n]) => (farm.stock[k as ItemId] ?? 0) < (n ?? 0))
          const inputs = Object.entries(def.inputs).map(([k, n]) => `${itemLabel(k as ItemId)} ${n} (가진 것 ${farm.stock[k as ItemId] ?? 0})`).join(' · ')
          const why = reasons[i]
          return (
            <li key={r} className="fish-farm-row">
              <span>
                <strong>{def.label}</strong>
                <br />
                <span className={short ? 'fish-shop-note' : 'muted'}>{`${inputs} · ${leftText(def.minutes * 60_000)} · 수수료 ${jwd(def.fee)} · ${recipeOut(r)}`}</span>
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={`${def.label} 넣기`}
                title={why ? MACHINE_REASONS[why] ?? undefined : undefined}
                disabled={busy || why !== null}
                onClick={() => onRun(facility, [r])}
              >
                넣기
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
