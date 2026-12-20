// 낚시 메뉴(가방·상점·도감·지역 해금·도전과제·순간이동기). 값과 규칙은 서버 view를 그대로 보여 주고, 행동은 콜백으로만 올린다.
import { ItemIcon } from './ItemIcon.tsx'
import { useEffect, useState, type ReactNode } from 'react'
import { AREAS, FISHING_AREAS, areaHasSpecies, BAGS, bagSize, BUFFS, CHALLENGES, RODS, rodAtLeast, RARITY_NAMES, SHOES, SPECIES, TACKLES, tackleSlots, UNLOCKS, type AreaId, type BuffId, type Species, type TackleId } from './data.ts'
import { SPOT_NAMES } from './spotNames.ts'
import { isOrdinary } from './research.ts'
import { LOW_TIDE_HOURS, SEASON_NAMES, WEATHER_COND_NAMES } from './clock.ts'
import { discardFee, fishSellPrice, sellRatePct, soldToday, teleporterOpen, type DiscardAt, type Fish, type View } from './logic.ts'
import { teleportFee } from './teleport.ts'
import { SeasonTab } from './SeasonTab.tsx'
import { fishDisplayName } from './fishName.ts'
import { FishIcon } from './FishIcon.tsx'
import { FishColors, ShinyBadge } from './FishColors.tsx'
import { extractYield, isMatArea, SHINY_CHANCE, SPECIAL_IDS } from './gallery.ts'
import { FishViewer } from './FishViewer.tsx'
import { GemSellSection } from './MinePanels.tsx'
import type { GemId } from './mine/data.ts'
import { GEMS, GEM_IDS } from './mine/data.ts'
import type { MineState } from './mine/state.ts'
import { ToolBar, type ToolTiers } from './ToolBar.tsx'
import type { HeldTool } from './tools.ts'
import { MAT_KEYS, MAT_LABEL, type Mats } from './isleEcon.ts'
import { itemLabel, itemSale, type ItemId } from './farm/data.ts'
import type { FarmState } from './farm/state.ts'
import { stockList } from './FarmPanels.tsx'
import { ProduceSell } from './ProduceSell.tsx'
import { econRate } from '../economy.ts'

/** 신화를 뺀 어종이 요구하는 가장 높은 낚싯대. 이보다 높은 단계는 "고급 장비"(신화만 그 단계를 요구할 수 있다) */
const PREMIUM_ROD = Math.max(...SPECIES.filter((s) => s.rarity !== 'mythic').map((s) => s.minRod))
/** 같은 단계의 낚싯대가 필요한 지역 해금을 모두 안내한다. */
const areasNeeding = (tier: number) => AREAS.filter((a) => UNLOCKS[a.id]?.minRod === tier)
const gold = (n: number) => `${n.toLocaleString('ko-KR')} JWD`
const speciesName = (id: string) => SPECIES.find((s) => s.id === id)?.name ?? id
/** 이 판에 있는 어종인가. 더 새 서버가 준 모르는 id는 그림·가격 없이 이름(id)만 보인다 */
const knownSpecies = (id: string) => SPECIES.some((s) => s.id === id)
const rarityOf = (id: string) => SPECIES.find((s) => s.id === id)?.rarity
/** 전설(신화 아님)·신화. 모르는 어종(더 새 서버)은 둘 다 아니다 */
const isLegend = (id: string) => rarityOf(id) === 'legend'
const isMythic = (id: string) => rarityOf(id) === 'mythic'
/** 옛 서버 응답(buffs 없음)은 빈 목록으로 읽는다 */
export const buffsOf = (view: Pick<View, 'buffs'>): BuffId[] => view.buffs ?? []
/** 화면용 가격(실제로 팔리는 값, 용왕의 여의주 포함): 모르는 어종이면 null(price는 모르는 id에 throw한다) */
// 연구로 다시 잡은 전설·신화(origin recatch)는 50%(fishSellPrice, v27)
type PricedFish = { species: string; sizeCm: number; perfect: boolean; origin?: Fish['origin'] }
const fishPrice = (f: PricedFish, buffs: readonly BuffId[] = []): number | null =>
  knownSpecies(f.species) ? fishSellPrice(f, buffs) : null
/**
 * 전부 팔기 예상(서버 sell과 같은 규칙, 판매 마릿수 감쇠 v15): 오늘 before마리 판 뒤 가방 순서대로 한 마리씩 배율.
 * 모르는 어종(화면이 서버보다 옛 데이터일 때)은 금액에서 빼고 순서 자리는 그대로 센다
 */
const saleEstimate = (fish: readonly PricedFish[], buffs: readonly BuffId[], before: number): number =>
  fish.reduce((sum, f, i) => {
    const v = fishPrice(f, buffs)
    return v === null ? sum : sum + Math.round((v * sellRatePct(before + i + 1)) / 100)
  }, 0)
const priceLabel = (f: PricedFish, buffs: readonly BuffId[] = []): string => {
  const v = fishPrice(f, buffs)
  return v === null ? '—' : gold(v)
}

/** 도감·지도 칸 테두리: 전설은 한 겹, 신화는 두 겹 */
export const dexItemClass = (s: Species) =>
  `fish-dex-item${s.rarity === 'mythic' ? ' fish-dex-item-mythic' : s.legend ? ' fish-dex-item-legend' : ''}`
/** 이름 옆 등급 배지(전설·신화). 신화는 전설과 색을 뒤집는다 */
export function RarityBadge({ s }: { s: Species }) {
  if (s.rarity === 'mythic') return <span className="fish-dex-mythic">신화</span>
  return s.legend ? <span className="fish-dex-legend">전설</span> : null
}
/** 잡은 신화가 준 힘 한 줄. 신화가 아니면 null */
export function buffLine(s: Species): string | null {
  const b = s.rarity === 'mythic' ? BUFFS.find((x) => x.id === s.legend?.buff) : undefined
  return b ? `신화의 힘: ${b.name} — ${b.desc}` : null
}

/** 가방 창 "신화의 힘": 얻은 버프는 그림·이름·설명, 못 얻은 칸은 자물쇠 + "???"(이름·효과 숨김) */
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

type BagProps = {
  models?: boolean
  view: View
  atShop: boolean
  busy: boolean
  onEquip(ids: TackleId[]): void
  onLock(index: number, locked: boolean): void
  /** 옷장 창 열기 */
  onWardrobe?(): void
  /** 자랑하기: 이 칸의 물고기를 든다(설계 2026-11-25-fishing-brag-discard). 없으면 모드를 보이지 않는다 */
  onBrag?(index: number): void
  /** 버리기(v21 여러 마리): 고른 칸(오름차순), 화면이 본 환경부담금 합계, 버리는 곳 */
  onDiscard?(indices: number[], fee: number, at: DiscardAt): void
  /** 버리는 곳(v18). 'trash'(마을회관 쓰레기통)면 버리기 모드로 열고 부담금 5%. 기본 'bag'(50%) */
  discardAt?: DiscardAt
  /** 어분 만들기(경제 P1, 플래그 bait): 고른 일반 물고기 칸(오름차순). 없으면 어분 모드를 보이지 않는다 */
  onGrind?(indices: number[]): void
  /** 재포획 기증(경제 P2, 플래그 exhibit): 칸 하나 */
  onDonate?(index: number): void
  /** 지역 재료 추출(경제 P2, 플래그 alchemy·첫 신화 전시 뒤): 고른 일반 물고기 칸 */
  onExtract?(indices: number[]): void
  /** 미끼·연구 영역(경제 P1). Game이 플래그가 켜졌을 때만 넘긴다 */
  econ?: ReactNode
  /** 가방 탭(밸리 개편 §4.3). 쓰레기통(`discardAt='trash'`)은 탭 없이 물고기 버리기만 */
  tab?: BagTab
  onTab?(t: BagTab): void
  /** 도구 탭 위의 도구 칸. 셋 다 있을 때만 그린다 */
  held?: HeldTool
  tiers?: ToolTiers
  onPickTool?(t: HeldTool): void
  /** 도구 칸 잠금(아래 줄과 같은 규칙: 낚시 던지기~당기기 동안) */
  toolsLocked?: boolean
}

export type BagTab = 'tools' | 'fish' | 'mats' | 'produce' | 'gems'

type BagMode = 'lock' | 'brag' | 'discard' | 'grind' | 'donate' | 'extract'
const BAG_MODES: readonly { mode: BagMode; label: string }[] = [
  { mode: 'lock', label: '잠금' },
  { mode: 'brag', label: '자랑하기' },
  { mode: 'discard', label: '버리기' },
  { mode: 'grind', label: '어분' },
  { mode: 'extract', label: '추출' },
  { mode: 'donate', label: '기증' },
]
/** 여러 마리 골라 한 번에 하는 모드 */
const MULTI: readonly BagMode[] = ['discard', 'grind', 'extract']
const noMaterialAreas = FISHING_AREAS.filter((a) => !isMatArea(a.id)).map((a) => a.name).join('·')

/** atShop: 상점(마을회관 자판기) 앞에 서 있는가. 아니면 어디서 팔 수 있는지 알려 준다. 칸을 누르면 모드에 따라 잠금·자랑·버리기. */
export function BagPanel({ view, models, atShop, busy, onEquip, onLock, onWardrobe, onBrag, onDiscard, discardAt = 'bag', onGrind, onDonate, onExtract, econ, tab: tabProp, onTab, held, tiers, onPickTool, toolsLocked }: BagProps) {
  const [tabState, setTabState] = useState<BagTab>('fish')
  const trash = discardAt === 'trash'
  const tab: BagTab = trash ? 'fish' : (tabProp ?? tabState)
  const setTab = (t: BagTab) => (onTab ? onTab(t) : setTabState(t))
  const [mode, setMode] = useState<BagMode>(discardAt === 'trash' ? 'discard' : 'lock')
  /** 버리기 모드에서 고른 칸(오름차순). 가방이 바뀌면(버림·다른 탭) 칸이 밀리므로 비운다 */
  const [picked, setPicked] = useState<number[]>([])
  useEffect(() => {
    setPicked([])
  }, [view.bag])
  const togglePick = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i].sort((a, b) => a - b)))
  // 서버와 같은 추출 규칙을 개별 칸·전체 선택·확인에 공통으로 쓴다.
  const canPick = (f: Fish) => {
    if (f.locked) return false
    if (mode === 'extract') return !!extractYield(f.species)
    if (mode === 'grind') return isOrdinary(f.species)
    return knownSpecies(f.species)
  }
  const pickable = view.bag.flatMap((f, i) => canPick(f) ? [i] : [])
  const pickedReady = picked.length > 0 && picked.every((i) => view.bag[i] && canPick(view.bag[i]))
  /** 어분 개수로 고르기 입력칸(1마리 = 어분 1개) */
  const [grindCount, setGrindCount] = useState('')
  /** 고를 수 있는 물고기 가운데 판매가가 낮은 순(같으면 앞 칸)으로 n마리(모자라면 있는 만큼), 칸 오름차순 */
  const pickCheapest = (n: number) =>
    setPicked(
      pickable
        .map((i) => ({ i, p: fishPrice(view.bag[i], buffsOf(view)) ?? 0 }))
        .sort((x, y) => x.p - y.p || x.i - y.i)
        .slice(0, Math.max(0, n))
        .map((x) => x.i)
        .sort((x, y) => x - y),
    )
  const grindN = Math.floor(Number(grindCount))
  const cells = Array.from({ length: bagSize(view.bagTier) }, (_, i) => view.bag[i] ?? null)
  const slots = tackleSlots(view.rodTier)
  const fishing = view.pending !== null
  const locked = busy || fishing
  // 옛 서버 응답(찌 필드 없음)에도 죽지 않게 빈 목록으로 읽는다
  const owned = view.tackles ?? []
  const equipped = view.equipped ?? []
  const full = equipped.length >= slots
  const toggle = (id: TackleId) => onEquip(equipped.includes(id) ? equipped.filter((x) => x !== id) : [...equipped, id])
  // 도구·장비 탭: 옷장·찌·신화의 힘(물고기 탭에는 물고기만 둔다, 밸리 UI 2026-12-08)
  const gearBody = (
    <>
      {onWardrobe && (
        <button type="button" className="btn btn-ghost btn-sm fish-wear-open" disabled={busy} onClick={onWardrobe}>
          옷장
        </button>
      )}
      {(owned.length > 0 || slots > 0) && (
        <div className="fish-gear" role="group" aria-label="장비">
          <h3 className="fish-panel-sub">장비</h3>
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
                    disabled={locked || slots === 0 || (!on && full)}
                    onClick={() => toggle(t.id)}
                  >
                    {on ? '빼기' : '끼우기'}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <BuffList buffs={buffsOf(view)} />
    </>
  )
  const fishBody = (
    <>
      <p className="fish-bag-count">
        <span className="muted">{view.bag.length}/{bagSize(view.bagTier)}칸</span>
        {!atShop && <span className="fish-shop-note">마을회관 상점에서 팔 수 있습니다</span>}
      </p>
      {(onBrag || onDiscard || onGrind || onDonate || onExtract) && view.bag.length > 0 && (
        <div className="fish-bag-modes" role="group" aria-label="물고기를 누르면">
          {BAG_MODES.filter((m) => m.mode === 'lock' || ({ brag: onBrag, grind: onGrind, extract: onExtract, donate: onDonate, discard: onDiscard }[m.mode as Exclude<BagMode, 'lock'>])).map((m) => (
            <button
              key={m.mode}
              type="button"
              className={`btn btn-sm ${mode === m.mode ? 'btn-primary' : 'btn-ghost'}`}
              aria-pressed={mode === m.mode}
              onClick={() => {
                setMode(m.mode)
                setPicked([])
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
      {view.bag.length > 0 && (
        <p className="muted">
          {mode === 'lock' ? '물고기를 누르면 잠가서 팔리지 않게 합니다' : mode === 'brag' ? '들어 올릴 물고기를 고릅니다' : mode === 'grind' ? '어분으로 만들 물고기를 고릅니다 · 잠긴 물고기·전설·신화는 안 됩니다' : mode === 'extract' ? '재료로 바꿀 물고기를 고릅니다 · 그 지역 재료가 흔함 1·드묾 2·희귀 3개 나옵니다' : mode === 'donate' ? '연구로 다시 잡은 물고기를 눌러 전시에 기증합니다(되팔 수 없습니다)' : '버릴 물고기를 고릅니다 · 잠긴 물고기는 못 버립니다'}
        </p>
      )}
      {mode === 'extract' && noMaterialAreas && view.bag.some((f) => isOrdinary(f.species) && !extractYield(f.species)) && (
        <p className="muted">{noMaterialAreas}의 일반 물고기는 지역 재료로 바꿀 수 없습니다. 어분으로는 만들 수 있습니다.</p>
      )}
      {MULTI.includes(mode) && pickable.length > 0 && (
        <div className="fish-bag-modes" role="group" aria-label={mode === 'grind' ? '어분으로 만들 물고기 고르기' : mode === 'extract' ? '재료로 바꿀 물고기 고르기' : '버릴 물고기 고르기'}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(pickable)}>
            잠기지 않은 것 모두 선택
          </button>
          {picked.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked([])}>
              선택 해제
            </button>
          )}
        </div>
      )}
      {mode === 'grind' && pickable.length > 0 && (
        <div className="fish-bag-modes" role="group" aria-label="어분 개수로 고르기">
          <button type="button" className="btn btn-ghost btn-sm" aria-label="10마리 고르기" onClick={() => pickCheapest(10)}>
            10마리
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="100마리 고르기" onClick={() => pickCheapest(100)}>
            100마리
          </button>
          <input
            type="number"
            className="input"
            inputMode="numeric"
            min={1}
            max={pickable.length}
            step={1}
            placeholder={`1~${pickable.length}`}
            aria-label="어분으로 만들 마릿수"
            value={grindCount}
            onChange={(e) => setGrindCount(e.target.value)}
            style={{ width: '5.5em' }}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="입력한 수만큼 고르기"
            disabled={!(grindN >= 1)}
            onClick={() => pickCheapest(Math.min(grindN, pickable.length))}
          >
            고르기
          </button>
        </div>
      )}
      {mode === 'grind' && pickable.length > 0 && <p className="muted">개수로 고르면 판매가가 낮은 물고기부터 고릅니다</p>}
      {mode === 'discard' && pickedReady && (() => {
        const fs = picked.map((i) => view.bag[i])
        const sum = (at: DiscardAt) => fs.reduce((a, f) => a + discardFee(f, buffsOf(view), at), 0)
        const fee = sum(discardAt)
        const shiny = fs.filter((f) => f.shiny).length
        const what = fs.length === 1
          ? `${fishDisplayName(speciesName(fs[0].species), fs[0].shiny)} ${fs[0].sizeCm}cm`
          : `${fs.length}마리${shiny ? ` (색이 다른 물고기 ${shiny}마리 포함)` : ''}`
        const cheaper = discardAt === 'bag' ? ` · 쓰레기통에 버리면 ${gold(sum('trash'))}` : ''
        return (
          <div className="fish-discard-confirm">
            <span>{`${what} 버리기 · 환경부담금 ${gold(fee)}${cheaper}`}</span>
            <button type="button" className="btn btn-primary btn-sm" aria-label="버리기 확인" disabled={busy} onClick={() => { setPicked([]); onDiscard?.(picked, fee, discardAt) }}>
              버리기
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked([])}>
              취소
            </button>
          </div>
        )
      })()}
      {mode === 'grind' && pickedReady && (
        <div className="fish-discard-confirm">
          <span>{`${picked.length}마리 → 어분 ${picked.length}개`}</span>
          <button type="button" className="btn btn-primary btn-sm" aria-label="어분 만들기 확인" disabled={busy} onClick={() => { setPicked([]); onGrind?.(picked) }}>
            어분 만들기
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked([])}>
            취소
          </button>
        </div>
      )}
      {mode === 'extract' && pickedReady && (
        <div className="fish-discard-confirm">
          <span>{`${picked.length}마리를 재료로`}</span>
          <button type="button" className="btn btn-primary btn-sm" aria-label="재료 만들기 확인" disabled={busy} onClick={() => { setPicked([]); onExtract?.(picked) }}>
            재료 만들기
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked([])}>
            취소
          </button>
        </div>
      )}
      <ul className="fish-bag">
        {cells.map((f, i) =>
          f ? (
            <li key={i} className="fish-cell-slot">
              <button
                type="button"
                className={`fish-cell${f.locked ? ' fish-cell-locked' : ''}${isLegend(f.species) ? ' fish-cell-legend' : ''}${isMythic(f.species) ? ' fish-cell-mythic' : ''}`}
                title={f.shiny ? fishDisplayName(speciesName(f.species), true) : undefined}
                aria-pressed={mode === 'lock' ? !!f.locked : MULTI.includes(mode) ? picked.includes(i) : undefined}
                aria-label={`${isLegend(f.species) ? '전설 ' : isMythic(f.species) ? '신화 ' : ''}${fishDisplayName(speciesName(f.species), f.shiny)} ${f.sizeCm}cm ${f.origin === 'recatch' ? ' 재포획' : ''} ${mode === 'brag' ? '자랑하기' : mode === 'discard' ? '버리기' : mode === 'grind' ? '어분' : mode === 'extract' ? '재료 추출' : mode === 'donate' ? '기증' : f.locked ? '잠금 해제' : '잠금'}`}
                disabled={busy || (mode !== 'lock' && !knownSpecies(f.species)) || (MULTI.includes(mode) && !canPick(f)) || (mode === 'donate' && f.origin !== 'recatch')}
                onClick={() => {
                  if (mode === 'brag') onBrag?.(i)
                  else if (MULTI.includes(mode)) togglePick(i)
                  else if (mode === 'donate') onDonate?.(i)
                  else onLock(i, !f.locked)
                }}
              >
                {f.locked && <span className="fish-cell-lock" aria-hidden="true" />}
                {knownSpecies(f.species) && <FishIcon id={f.species} models={models} shiny={f.shiny} />}
                <span className="fish-cell-size">{f.shiny && <span className="fish-cell-shiny">다른 색</span>}{f.sizeCm}cm</span>
                <span className="fish-cell-price">{priceLabel(f, buffsOf(view))}</span>
              </button>
            </li>
          ) : (
            <li key={i} className="fish-cell fish-cell-empty" aria-hidden="true" />
          ),
        )}
      </ul>
    </>
  )
  if (trash) return <section className="fish-panel-body" aria-label="가방">{fishBody}</section>
  return (
    <section className="fish-panel-body" aria-label="가방">
      <div className="fish-dex-tabs" role="tablist" aria-label="가방 종류">
        {BAG_TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`fish-dex-tab${tab === id ? ' fish-dex-tab-on' : ''}`} onClick={() => setTab(id)}>
            {id === 'fish' ? `${label} ${view.bag.length}/${bagSize(view.bagTier)}` : label}
          </button>
        ))}
      </div>
      {tab === 'tools' && (
        <>
          {held && tiers && onPickTool && <ToolBar illustrated={models} held={held} tiers={tiers} locked={toolsLocked ?? false} onPick={onPickTool} />}
          {gearBody}
          {econ}
        </>
      )}
      {tab === 'fish' && fishBody}
      {tab === 'mats' && <BagMats mats={view.isle?.mats} meal={view.econ?.meal ?? 0} />}
      {tab === 'produce' && <BagProduce farm={view.farm} />}
      {tab === 'gems' && <BagGems gems={view.mine?.gems} />}
    </section>
  )
}

const BAG_TABS: readonly (readonly [BagTab, string])[] = [['fish', '물고기'], ['tools', '도구·장비'], ['mats', '재료'], ['produce', '농산물'], ['gems', '보석']]
const jwdText = (n: number) => `${n.toLocaleString('ko-KR')} JWD`

/** 재료 탭: 어분과 섬 재료 다섯 가지(0개도 보인다). 섬이 없으면 안내 */
function BagMats({ mats, meal }: { mats: Mats | undefined; meal: number }) {
  return (
    <>
      <ul className="fish-workbench-list" aria-label="재료">
        <li><ItemIcon id="meal" />{`어분 ${meal}`}</li>
        {mats && MAT_KEYS.map((k) => <li key={k}><ItemIcon id={`mat-${k}`} />{`${MAT_LABEL[k]} ${mats[k]}`}</li>)}
      </ul>
      {!mats && <p className="muted">내 섬을 고르면 섬 재료가 생깁니다</p>}
    </>
  )
}

/** 농산물 탭: 농장 창고 품목과 개당 판매가 */
function BagProduce({ farm }: { farm: FarmState | null | undefined }) {
  if (!farm) return <p className="muted">농장을 시작하면 생깁니다</p>
  const items = stockList(farm)
  return (
    <>
      {items.length === 0 ? <p className="muted">창고가 비었습니다</p> : (
        <ul className="fish-workbench-list" aria-label="농산물">
          {items.map(([id, n]) => <li key={id}><ItemIcon id={`farm-${id}`} />{`${itemLabel(id)} ${n}개 · 개당 ${jwdText(itemSale(id))}`}</li>)}
        </ul>
      )}
      <p className="fish-shop-note">마을회관 상점에서 팔 수 있습니다 (오늘 농장 이익 한도를 넘으면 씨앗값)</p>
    </>
  )
}

/** 보석 탭: 폐광 보석 개수와 개당 값 */
function BagGems({ gems }: { gems: MineState['gems'] | undefined }) {
  const rows = GEM_IDS.map((id) => ({ id, n: gems?.[id] ?? 0 })).filter((r) => r.n > 0)
  if (rows.length === 0) return <p className="muted">폐광에서 캐면 생깁니다</p>
  return (
    <ul className="fish-workbench-list" aria-label="보석">
      {rows.map((r) => <li key={r.id}><ItemIcon id={`gem-${r.id}`} />{`${GEMS[r.id].name} ${r.n}개 · 개당 ${jwdText(GEMS[r.id].price)}`}</li>)}
    </ul>
  )
}

type ShopProps = { view: View; busy: boolean; onSell(): void; onBuy(tier: number): void; onBuyBag(tier: number): void; onBuyShoes?(tier: number): void; onBuyTackle(id: TackleId): void; onSellGems?(items: Partial<Record<GemId, number>>, seen: number): void; farm?: FarmState | null; farmRate?: number; now?: () => number; onSellProduce?(items: Partial<Record<ItemId, number>>, seen: number): void }

export function ShopPanel({ view, busy, onSell, onBuy, onBuyBag, onBuyShoes, onBuyTackle, onSellGems, farm, farmRate, now, onSellProduce }: ShopProps) {
  // 잠긴 물고기는 팔리지 않는다 (서버 sell과 같은 규칙)
  const selling = view.bag.filter((f) => !f.locked)
  const shinySales = selling.filter((f) => f.shiny).length
  const lockedCount = view.bag.length - selling.length
  // 옛 서버 응답(sold 없음)·어제 기록은 0마리. 날짜는 브라우저 시계로 다시 본다
  const soldNow = soldToday(view.sold ?? { day: '', n: 0 }, Date.now())
  const bagValue = saleEstimate(selling, buffsOf(view), soldNow)
  const top = RODS[RODS.length - 1].tier
  const topBag = BAGS[BAGS.length - 1].tier
  // 옛 서버 응답(shoesTier 없음)은 기본 장화
  const shoesTier = view.shoesTier ?? 1
  const topShoes = SHOES[SHOES.length - 1].tier
  const slots = tackleSlots(view.rodTier)
  const ownedTackles = view.tackles ?? []
  const equippedTackles = view.equipped ?? []
  return (
    <section className="fish-panel-body" aria-label="상점">
      <div className="fish-shop-sell">
        <p className="muted">
          {`팔 물고기 ${selling.length}마리${lockedCount > 0 ? ` · 잠금 ${lockedCount}마리` : ''} · 예상 ${gold(bagValue)}`}
          {shinySales > 0 && <strong className="fish-shop-note">{` · 색이 다른 물고기 ${shinySales}마리 포함`}</strong>}
        </p>
        <p className="muted">{`오늘 판 물고기 ${soldNow.toLocaleString('ko-KR')}마리 · 지금 판매가 ${sellRatePct(soldNow + 1)}%`}</p>
        <button type="button" className="btn btn-primary" disabled={busy || selling.length === 0} onClick={onSell}>
          전부 팔기
        </button>
      </div>
      {/* 광산 보석(광산 설계 §6): 가진 보석이 있을 때만 */}
      {view.mine && onSellGems && <GemSellSection gems={view.mine.gems} busy={busy} onSell={onSellGems} />}
      {/* 농장 농산물: 창고에 팔 품목이 있을 때만 */}
      {farm && now && onSellProduce && <ProduceSell farm={farm} now={now} econRate={farmRate ?? econRate(0)} busy={busy} onSell={onSellProduce} />}
      <h3 className="fish-panel-sub">낚싯대</h3>
      {view.rodTier >= top && <p className="fish-shop-note">최고 단계입니다</p>}
      <ul className="fish-rods" aria-label="낚싯대 목록">
        {RODS.map((rod) => {
          const owned = rod.tier <= view.rodTier
          const next = rod.tier === view.rodTier + 1
          const short = view.gold < rod.price
          const unlocks = areasNeeding(rod.tier)
          return (
            <li key={rod.tier} className={`fish-rod${owned ? ' fish-rod-owned' : ''}`}>
              <ItemIcon id={`rod-${rod.tier}`} sprite={`rod-${rod.tier}`} />
              <div className="fish-rod-info">
                <strong>{rod.name}</strong>
                <span className="muted">{rod.price === 0 ? '기본' : gold(rod.price)}</span>
                {!owned && unlocks.length > 0 && <span className="muted">{unlocks.map((a) => `${a.name}(${UNLOCKS[a.id]?.name ?? '해금'})`).join('·') + '를 열 수 있습니다'}</span>}
                {rod.tier > PREMIUM_ROD && !owned && unlocks.length === 0 && <span className="muted">고급 장비 · 신화 말고는 없어도 모든 물고기를 낚습니다</span>}
                {owned && <span className="fish-rod-state">{rod.tier === view.rodTier ? '사용 중' : '보유'}</span>}
                {next && short && <span className="fish-shop-note">JWD가 부족합니다</span>}
                {!owned && !next && <span className="muted">이전 단계를 먼저 사야 합니다</span>}
              </div>
              {next && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy || short}
                  onClick={() => onBuy(rod.tier)}
                >
                  구매
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <h3 className="fish-panel-sub">가방</h3>
      {view.bagTier >= topBag && <p className="fish-shop-note">최고 단계입니다</p>}
      <ul className="fish-rods" aria-label="가방 목록">
        {BAGS.map((bag) => {
          const owned = bag.tier <= view.bagTier
          const next = bag.tier === view.bagTier + 1
          const short = view.gold < bag.price
          const name = `${bag.size}칸 가방`
          return (
            <li key={bag.tier} className={`fish-rod${owned ? ' fish-rod-owned' : ''}`}>
              <ItemIcon id={`bag-${bag.tier}`} />
              <div className="fish-rod-info">
                <strong>{name}</strong>
                <span className="muted">{bag.price === 0 ? '기본' : gold(bag.price)}</span>
                {owned && <span className="fish-rod-state">{bag.tier === view.bagTier ? '사용 중' : '보유'}</span>}
                {next && short && <span className="fish-shop-note">JWD가 부족합니다</span>}
                {!owned && !next && <span className="muted">이전 단계를 먼저 사야 합니다</span>}
              </div>
              {next && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label={`${name} 구매`}
                  disabled={busy || short}
                  onClick={() => onBuyBag(bag.tier)}
                >
                  구매
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <h3 className="fish-panel-sub">신발</h3>
      {shoesTier >= topShoes && <p className="fish-shop-note">신발은 최고 단계입니다</p>}
      <ul className="fish-rods" aria-label="신발 목록">
        {SHOES.map((sh) => {
          const owned = sh.tier <= shoesTier
          const next = sh.tier === shoesTier + 1
          const short = view.gold < sh.price
          return (
            <li key={sh.tier} className={`fish-rod${owned ? ' fish-rod-owned' : ''}`}>
              <ItemIcon id={`shoes-${sh.tier}`} />
              <div className="fish-rod-info">
                <strong>{sh.name}</strong>
                <span className="muted">{sh.price === 0 ? '기본' : gold(sh.price)}</span>
                <span className="muted">{`걷기 ×${sh.speed}`}</span>
                {owned && <span className="fish-rod-state">{sh.tier === shoesTier ? '사용 중' : '보유'}</span>}
                {next && short && <span className="fish-shop-note">JWD가 부족합니다</span>}
                {!owned && !next && <span className="muted">이전 단계를 먼저 사야 합니다</span>}
              </div>
              {next && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label={`${sh.name} 구매`}
                  disabled={busy || short}
                  onClick={() => onBuyShoes?.(sh.tier)}
                >
                  구매
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <h3 className="fish-panel-sub">찌</h3>
      {slots === 0 && <p className="fish-shop-note">사 둘 수 있고, 카본 낚싯대부터 낄 수 있습니다</p>}
      <ul className="fish-rods" aria-label="찌 목록">
        {TACKLES.map((t) => {
          const owned = ownedTackles.includes(t.id)
          const on = equippedTackles.includes(t.id)
          return (
            <li key={t.id} className={`fish-rod${owned ? ' fish-rod-owned' : ''}`}>
              <ItemIcon id={`tackle-${t.id}`} sprite={`tackle-${t.id}`} />
              <div className="fish-rod-info">
                <strong>{t.name}</strong>
                <span className="muted">{t.desc}</span>
                <span className="muted">{gold(t.price)}</span>
              </div>
              {owned ? (
                <span className="fish-rod-state">{on ? '장착 중' : '보유 중 · 가방에서 낄 수 있습니다'}</span>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label={`${t.name} 사기`}
                  disabled={busy || view.gold < t.price}
                  onClick={() => onBuyTackle(t.id)}
                >
                  사기
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <p className="muted">옷은 마을회관 9번 방 옷 가게에서 삽니다</p>
    </section>
  )
}

type UnlockProps = { view: View; area: AreaId; busy: boolean; onUnlock(): void }

/** 잠긴 문·선착장 앞에서 여는 해금 창: 무엇을 사는지, 가격, 보유 골드, 열기. 골드가 모자라면 열기를 끈다. */
export function UnlockPanel({ view, area, busy, onUnlock }: UnlockProps) {
  const unlock = UNLOCKS[area]
  if (!unlock) return null
  const areaName = AREAS.find((a) => a.id === area)?.name ?? area
  const short = view.gold < unlock.price
  // 낚싯대 요구(난파선 앞바다: 백골 이상). 서버도 unlockArea에서 need_rod로 막는다
  const rodShort = unlock.minRod !== undefined && view.rodTier < unlock.minRod
  return (
    <section className="fish-panel-body" aria-label="지역 열기">
      <div className="fish-rod">
        <div className="fish-rod-info">
          <strong>{unlock.name}</strong>
          <span className="muted">{areaName}에 갈 수 있습니다</span>
          <span className="fish-unlock-price">{gold(unlock.price)}</span>
          <span className="muted">보유 {gold(view.gold)}</span>
          {unlock.minRod !== undefined && (
            <span className={rodShort ? 'fish-shop-note' : 'muted'}>{`${rodAtLeast(unlock.minRod)}이 있어야 나갈 수 있습니다`}</span>
          )}
          {short && <span className="fish-shop-note">JWD가 모자랍니다</span>}
        </div>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy || short || rodShort} onClick={onUnlock}>
          열기
        </button>
      </div>
    </section>
  )
}

const areaName = (id: AreaId) => AREAS.find((a) => a.id === id)?.name ?? id
/** 옛 서버 응답(challenges 없음)은 빈 진행으로 읽는다 */
const progressOf = (view: View) => view.challenges ?? {}
/** 진행 표시: 깬 뒤에는 count를 넘지 않는다 */
const progressLabel = (view: View, id: string, count: number) => `${Math.min(progressOf(view)[id]?.progress ?? 0, count)}/${count}`

/** 도전과제 목록: 지역 순서, 진행도, 깬 과제는 순간이동기가 켜졌다고 알려 준다 */
export function ChallengePanel({ view }: { view: View }) {
  const progress = progressOf(view)
  const done = CHALLENGES.filter((c) => progress[c.id]?.done).length
  return (
    <section className="fish-panel-body" aria-label="지역 과제">
      <p className="muted">{`깬 과제 ${done}/${CHALLENGES.length}`}</p>
      <p className="muted">과제를 깨면 그 지역 순간이동기가 켜지고, 밸리 진행에 반영됩니다</p>
      <ul className="fish-rods" aria-label="도전과제 목록">
        {CHALLENGES.map((c) => {
          const finished = progress[c.id]?.done === true
          return (
            <li key={c.id} className={`fish-rod${finished ? ' fish-rod-owned' : ''}`}>
              <div className="fish-rod-info">
                <strong>{`${areaName(c.area)} · ${c.title}`}</strong>
                <span className="muted">{c.desc}</span>
                <span className="muted">밸리 진행에 반영됩니다</span>
                {finished
                  ? <span className="fish-rod-state">완료 · 순간이동기 켜짐</span>
                  : <span className="muted">{progressLabel(view, c.id, c.count)}</span>}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

type TeleportProps = { view: View; area: AreaId; busy: boolean; onTeleport(to: AreaId): void }

/**
 * 순간이동기 창. 꺼져 있으면 켜는 과제를, 켜져 있으면 켜진 다른 이동기와 요금(teleportFee, 서버와 같은 값)을 보여 준다.
 * 골드가 모자란 곳은 이동을 끈다.
 */
export function TeleportPanel({ view, area, busy, onTeleport }: TeleportProps) {
  const state = { areas: view.areas, challenges: progressOf(view) }
  const challenge = CHALLENGES.find((c) => c.area === area)
  if (!teleporterOpen(state, area)) {
    return (
      <section className="fish-panel-body" aria-label="순간이동기">
        <p className="fish-shop-note">아직 꺼져 있습니다</p>
        <p className="muted">도전과제를 깨면 켜집니다</p>
        {challenge && (
          <div className="fish-rod">
            <div className="fish-rod-info">
              <strong>{challenge.title}</strong>
              <span className="muted">{challenge.desc}</span>
              <span className="muted">{progressLabel(view, challenge.id, challenge.count)}</span>
            </div>
          </div>
        )}
      </section>
    )
  }
  const others = AREAS.filter((a) => a.id !== area && teleporterOpen(state, a.id))
  return (
    <section className="fish-panel-body" aria-label="순간이동기">
      <p className="muted">{`보유 ${gold(view.gold)}`}</p>
      {others.length === 0 ? (
        <p className="fish-shop-note">다른 지역의 순간이동기를 켜면 오갈 수 있습니다</p>
      ) : (
        <ul className="fish-rods" aria-label="갈 수 있는 순간이동기">
          {others.map((a) => {
            const fee = teleportFee(area, a.id)
            const short = view.gold < fee
            return (
              <li key={a.id} className="fish-rod">
                <div className="fish-rod-info">
                  <strong>{a.name}</strong>
                  <span className="fish-unlock-price">{gold(fee)}</span>
                  {short && <span className="fish-shop-note">JWD가 모자랍니다</span>}
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label={`${a.name} 이동`}
                  disabled={busy || short}
                  onClick={() => onTeleport(a.id)}
                >
                  이동
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** 낚시 자리 이름. 모르는 자리는 id 그대로 보인다. */
export { SPOT_NAMES }

export const LOW_TIDE_TEXT = LOW_TIDE_HOURS.map(([a, b]) => `${a}~${b}시`).join('·')
export const LOW_TIDE_FISHING = `썰물(${LOW_TIDE_TEXT})에만 낚시할 수 있습니다`

/** 도감에 보일 출현 조건: 자리(spots가 있는 어종) · 계절 · 시간 · 날씨 */
export function conditionLabel(s: Species): string {
  const parts: string[] = []
  if (s.spots) parts.push(s.spots.map((x) => SPOT_NAMES[x] ?? x).join(' · '))
  parts.push(s.seasons ? s.seasons.map((x) => SEASON_NAMES[x]).join(' · ') : '사계절')
  if (s.hours) parts.push(`${s.hours[0]}~${s.hours[1]}시`)
  if (s.weather) parts.push(WEATHER_COND_NAMES[s.weather])
  return parts.join(' · ')
}

/** currentArea: 처음 열 탭. 어종이 없는 지역이면 첫 탭으로 연다. */
const RARITY_RANK: Record<Species['rarity'], number> = { common: 0, uncommon: 1, rare: 2, legend: 3, mythic: 4 }
/** 도감 순서: 희귀도(흔함 → 신화), 같은 희귀도는 기본가 낮은 것부터, 같으면 데이터 순서 */
export function dexOrder(list: readonly Species[]): Species[] {
  return list.map((s, i) => ({ s, i })).sort((a, b) => RARITY_RANK[a.s.rarity] - RARITY_RANK[b.s.rarity] || a.s.basePrice - b.s.basePrice || a.i - b.i).map((x) => x.s)
}

export function DexPanel({ view, currentArea, models = false, now = Date.now() }: { view: View; now?: number; currentArea?: AreaId; models?: boolean }) {
  const [page, setPage] = useState<'all' | 'season' | 'shiny'>('all')
  const [colors, setColors] = useState<Record<string, boolean>>({})
  const [inspected, inspect] = useState<string | null>(null)
  const tabs = AREAS.filter((a) => areaHasSpecies(a.id))
  const [picked, setPicked] = useState<AreaId | undefined>(currentArea)
  const active = tabs.find((a) => a.id === picked) ?? tabs[0]
  const found = SPECIES.filter((s) => view.dex[s.id]).length
  const shinyFound = SPECIAL_IDS.filter((id) => view.dex[id]?.shinyCount).length
  const shinyPage = page === 'shiny'
  const seasonal = models && page === 'season'
  const inArea = (id: AreaId) => dexOrder(SPECIES.filter((s) => s.area === id))
  const list = shinyPage ? dexOrder(SPECIES.filter((s) => s.legend)) : inArea(active.id)
  return (
    <section className="fish-panel-body" aria-label="도감">
      <div className="fv-dex-switch" role="group" aria-label="도감 종류">
        <button type="button" className="btn btn-sm" aria-pressed={!seasonal && !shinyPage} onClick={() => setPage('all')}>전체 도감</button>
        {models && <button type="button" className="btn btn-sm" aria-pressed={seasonal} onClick={() => setPage('season')}>계절 도감</button>}
        <button type="button" className="btn btn-sm" aria-pressed={shinyPage} onClick={() => setPage('shiny')}>
          색이 다른 물고기 {shinyFound}/{SPECIAL_IDS.length}종
        </button>
      </div>
      {seasonal ? <SeasonTab models view={view} now={now} /> : <>
      {shinyPage ? <p className="muted">전설·신화를 낚으면 {SHINY_CHANCE * 100}% 확률로 색이 다른 물고기가 나와요. 연구 낚시도 확률은 같아요.</p> : <>
      <p className="muted">{found}/{SPECIES.length}종</p>
      <div className="fish-dex-tabs" role="tablist" aria-label="지역">
        {tabs.map((a) => {
          const list = inArea(a.id)
          const on = a.id === active.id
          return (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={`fish-dex-tab${on ? ' fish-dex-tab-on' : ''}`}
              onClick={() => { setPicked(a.id); inspect(null) }}
            >
              {a.name} {list.filter((s) => view.dex[s.id]).length}/{list.length}
            </button>
          )
        })}
      </div>
      </>}
      <ul className="fish-dex fish-dex-collection">
        {list.map((s) => {
          const entry = view.dex[s.id]
          const discovered = !!s.legend && !!entry?.shinyCount
          const shiny = discovered && (colors[s.id] ?? true)
          const name = fishDisplayName(s.name, shiny)
          const needs = s.rarity === 'mythic' ? s.legend?.needs ?? [] : []
          const line = buffLine(s)
          return (
            <li key={s.id} className={dexItemClass(s) + (models && entry && inspected === s.id ? ' fish-view-open' : '')}>
              <FishIcon id={s.id} models={models} shiny={shiny} silhouette={!entry} alt={entry ? name : '미발견 물고기'} />
              {entry ? (
                <>
                  <span className="fish-dex-info">
                    <strong>
                      {name}
                      <RarityBadge s={s} />
                    </strong>
                    <span className="muted">
                      {RARITY_NAMES[s.rarity]} · {entry.count}마리 · 최대 {entry.maxCm}cm
                    </span>
                    <span className="muted">{shinyPage && `${AREAS.find((a) => a.id === s.area)?.name} · `}{conditionLabel(s)}</span>
                    {s.legend && (discovered ? <>
                      <ShinyBadge count={entry.shinyCount} />
                      <FishColors name={s.name} shiny={shiny} onPick={(color) => setColors((old) => ({ ...old, [s.id]: color }))} />
                    </> : <span className="muted">{shinyPage ? '다른 색 미발견' : '다른 색 미발견 · 연구 낚시로 다시 도전'}</span>)}
                    {line && <span className="fish-dex-buff">{line}</span>}
                  </span>
                  {models && <button type="button" className="btn btn-sm btn-ghost" aria-label={name + ' 3D 보기'}
                    aria-expanded={inspected === s.id} onClick={() => inspect(inspected === s.id ? null : s.id)}>
                    {inspected === s.id ? '접기' : '3D'}
                  </button>}
                  {models && inspected === s.id && <FishViewer species={s} shiny={shiny} />}
                </>
              ) : s.rarity === 'mythic' ? (
                // 안 잡은 신화: 이름·조건·버프와 먼저 잡을 전설 이름은 숨기고 수만 보인다
                <span className="fish-dex-info">
                  <strong className="muted">???</strong>
                  <span className="muted">신화 · 미발견</span>
                  <span className="muted">{`먼저 잡을 전설 ${needs.filter((id) => (view.legends ?? []).includes(id)).length}/${needs.length}`}</span>
                </span>
              ) : s.legend ? (
                <span className="fish-dex-info">
                  <strong className="muted">???</strong>
                  <span className="muted">미발견</span>
                </span>
              ) : (
                <strong className="muted">???</strong>
              )}
            </li>
          )
        })}
      </ul>
      </>}
    </section>
  )
}
