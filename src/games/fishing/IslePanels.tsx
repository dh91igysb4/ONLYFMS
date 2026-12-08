// 내 섬 창(내 섬 설계 docs/superpowers/specs/2026-11-25-my-island-design.md §5.3).
// 배 창: 마을 선착장에서 섬(낚시 섬)·내 섬·친구 섬 중 고른다. 섬 고르기 창: 처음 내 섬에 갈 때 모양을 하나 고른다.
// 작업대 창(B단계): 도구 올리기·다음 구역 개간. 섬 그림 캔버스 내부 색은 낚시 캔버스 예외.
import { HOUSE_NAMES } from './valley.ts'
import { useEffect, useRef, useState } from 'react'
import type { WorldPlayer } from '../../lib/api.ts'
import { ISLE_LAYOUTS, type IsleLayoutId } from './data.ts'
import { HOUSE_MOVE_COST, isleMap } from './isle.ts'
import { HOUSE_MAX, ISLE_ZONES, TOOL_IDS, TOOL_MAX, TOOL_MAX_NO_MINE, clearCost, houseCost, houseNeedsCleared, toolCost, zoneNeeds, MAT_KEYS, MAT_LABEL, hasMats, type Cost, type Mats, type ToolId } from './isleEcon.ts'
import { BOMB_CAP, BOMB_COST } from './mine/data.ts'
import { mineOn } from './research.ts'
import { FURNITURE, type FurnId } from './home.ts'
import { DECOS, type DecoId } from './deco.ts'
import { LAMP_NEED } from './patron.ts'
import type { IsleState } from './logic.ts'
import type { TileKind } from './map.ts'

type BoatProps = {
  busy: boolean
  /** 친구 섬 목록(누르기 전·불러오는 중이면 null) */
  friends: readonly WorldPlayer[] | null
  /** 창 안 안내(구경 실패 등) */
  note: string | null
  onIsland: () => void
  onMine: () => void
  onFriends: () => void
  onFriend: (p: WorldPlayer) => void
}

export function BoatPanel({ busy, friends, note, onIsland, onMine, onFriends, onFriend }: BoatProps) {
  return (
    <section className="fish-panel-body fish-boat" aria-label="배">
      <div className="fish-boat-dests">
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onIsland}>섬</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onMine}>내 섬</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onFriends}>친구 섬</button>
      </div>
      {friends && friends.length === 0 && <p className="muted">아직 섬이 있는 친구가 없습니다</p>}
      {friends && friends.length > 0 && (
        <ul className="fish-boat-friends">
          {friends.map((p) => (
            <li key={p.id}>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onFriend(p)}>{`${p.handle}의 섬`}</button>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="fish-shop-note" role="status">{note}</p>}
    </section>
  )
}

/** 섬 모양 그림의 칸 색(캔버스 내부) */
const ISLE_COLORS: Readonly<Record<string, string>> = {
  '~': '#3a7bd5', '.': '#e8d49a', ',': '#6fbf4a', '=': '#c9a36a', f: '#6fbf4a', T: '#2f7a32', o: '#8a8a8a', K: '#8b5a2b', B: '#b8935a', D: '#b8935a',
}

function IsleThumb({ layout }: { layout: IsleLayoutId }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const map = isleMap(layout)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx || typeof ctx.fillRect !== 'function') return
    map.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        ctx.fillStyle = ISLE_COLORS[row[x]] ?? '#3a7bd5'
        ctx.fillRect(x * 2, y * 2, 2, 2)
      }
    })
  }, [map])
  return <canvas ref={ref} className="fish-isle-thumb" width={map.w * 2} height={map.h * 2} aria-hidden="true" />
}

export function IsleChoosePanel({ busy, onChoose }: { busy: boolean; onChoose: (layout: IsleLayoutId) => void }) {
  return (
    <section className="fish-panel-body fish-isle-choose" aria-label="섬 고르기">
      <p className="muted">고르면 바꿀 수 없습니다</p>
      <div className="fish-isle-options">
        {ISLE_LAYOUTS.map((l) => (
          <button key={l.id} type="button" className="btn btn-ghost fish-isle-option" disabled={busy} onClick={() => onChoose(l.id)}>
            <IsleThumb layout={l.id} />
            <span>{l.name}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

const TOOL_NAMES: Readonly<Record<ToolId, string>> = { axe: '도끼', pick: '곡괭이', shovel: '삽' }
// 수정·금광석은 광산이 열렸거나 이미 가졌을 때만 보인다
const matLine = (m: Mats) => MAT_KEYS.filter((k) => k === 'wood' || k === 'stone' || k === 'iron' || mineOn() || m[k] > 0).map((k) => `${MAT_LABEL[k]} ${m[k]}`).join(' · ')
const costLine = (c: Cost) => {
  const parts = MAT_KEYS.filter((k) => (c[k] ?? 0) > 0).map((k) => `${MAT_LABEL[k]} ${c[k]}`)
  if (c.gold) parts.push(`${c.gold.toLocaleString('ko-KR')} JWD`)
  return parts.join(' · ')
}
const enough = (have: Mats, gold: number, c: Cost) => hasMats(have, c) && gold >= c.gold

type WorkbenchProps = {
  isle: IsleState
  gold: number
  busy: boolean
  onCraft: (tool: ToolId, tier: number, price: number) => void
  onClear: (zone: number, price: number) => void
  onBuild: (level: number, price: number) => void
  onMake: (id: FurnId, price: number) => void
  onMakeDeco: (id: DecoId, price: number) => void
  /** 마을 금고 직접 기부 누계(기념 등불 문턱). 모르면 undefined: 버튼을 막지 않고 서버가 판단한다 */
  donated?: number
  /** 가진 폭탄 수. 광산을 보수했을 때만 넘긴다(없으면 폭탄 줄을 그리지 않는다) */
  bombs?: number
  /** 폭탄 n개 만들기 */
  onBomb?: (n: number) => void
}
const LAMP_NOTE = `마을 금고에 직접 ${LAMP_NEED.toLocaleString('ko-KR')} JWD 이상 기부하면 만들 수 있습니다`
type BenchTab = 'tools' | 'clear' | 'house' | 'furn' | 'deco'
const BENCH_TABS: readonly [BenchTab, string][] = [['tools', '도구'], ['clear', '개간'], ['house', '집'], ['furn', '가구'], ['deco', '꾸미기']]

/** 작업대(내 섬 B 설계 §5.5): 도구 올리기·다음 구역 개간. 가진 재료를 맨 위에 */
export function WorkbenchPanel({ isle, gold, busy, onCraft, onClear, onBuild, onMake, onMakeDeco, donated, bombs, onBomb }: WorkbenchProps) {
  const [tab, setTab] = useState<BenchTab>('tools')
  const next = isle.cleared + 1
  return (
    <section className="fish-panel-body fish-workbench" aria-label="작업대">
      <p className="muted">{matLine(isle.mats)}</p>
      <div className="fish-dex-tabs" role="tablist" aria-label="작업대">
        {BENCH_TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`fish-dex-tab${tab === id ? ' fish-dex-tab-on' : ''}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'tools' && (
        <ul className="fish-workbench-list">
          {TOOL_IDS.map((t) => {
            const tier = isle.tools[t]
            const cost = tier < (mineOn() ? TOOL_MAX : TOOL_MAX_NO_MINE) ? toolCost(tier + 1) : null
            return (
              <li key={t} className="fish-rod">
                <div className="fish-rod-info">
                  <strong>{`${TOOL_NAMES[t]} ${tier}단계`}</strong>
                  {cost ? <span className="muted">{`${tier + 1}단계: ${costLine(cost)}`}</span> : <span className="muted">최고 단계</span>}
                </div>
                {cost && (
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy || !enough(isle.mats, gold, cost)} onClick={() => onCraft(t, tier + 1, cost.gold)}>올리기</button>
                )}
              </li>
            )
          })}
          {bombs !== undefined && (
            <li className="fish-rod" aria-label="폭탄">
              <div className="fish-rod-info">
                <strong>{`폭탄 · 가진 것 ${bombs}/${BOMB_CAP}`}</strong>
                <span className="muted">{`돌 ${BOMB_COST.stone} · 철 ${BOMB_COST.iron}`}</span>
              </div>
              {[1, 5].map((n) => (
                <button key={n} type="button" className="btn btn-primary btn-sm" disabled={busy || !onBomb || bombs + n > BOMB_CAP || isle.mats.stone < BOMB_COST.stone * n || isle.mats.iron < BOMB_COST.iron * n} onClick={() => onBomb?.(n)}>{`${n}개 만들기`}</button>
              ))}
            </li>
          )}
        </ul>
      )}
      {tab === 'clear' && (next > ISLE_ZONES ? (
        <p className="muted">섬을 모두 개간했습니다</p>
      ) : (() => {
        const cost = clearCost(next)
        const need = zoneNeeds(next)
        const short = TOOL_IDS.filter((t) => isle.tools[t] < need[t])
        return (
          <div className="fish-rod">
            <div className="fish-rod-info">
              <strong>{`구역 ${next}/${ISLE_ZONES}`}</strong>
              <span className="muted">{costLine(cost)}</span>
              {short.length > 0 && <span className="fish-shop-note">{`${short.map((t) => `${TOOL_NAMES[t]} ${need[t]}단계`).join(' · ')}가 있어야 합니다`}</span>}
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || short.length > 0 || !enough(isle.mats, gold, cost)} onClick={() => onClear(next, cost.gold)}>개간하기</button>
          </div>
        )
      })())}
      {tab === 'house' && (isle.house >= HOUSE_MAX ? (
        <p className="muted">{`${HOUSE_NAMES[isle.house]} — 최고 단계입니다`}</p>
      ) : (() => {
        const n = isle.house + 1
        const cost = houseCost(n)
        const needClear = houseNeedsCleared(n)
        const short = isle.cleared < needClear
        return (
          <div className="fish-rod">
            <div className="fish-rod-info">
              <strong>{`${HOUSE_NAMES[isle.house]} → ${HOUSE_NAMES[n]}`}</strong>
              <span className="muted">{costLine(cost)}</span>
              {short && <span className="fish-shop-note">{`개간 ${needClear}구역이 있어야 합니다`}</span>}
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || short || !enough(isle.mats, gold, cost)} onClick={() => onBuild(n, cost.gold)}>짓기</button>
          </div>
        )
      })())}
      {tab === 'furn' && (
        <ul className="fish-workbench-list">
          {FURNITURE.map((f) => (
            <li key={f.id} className="fish-rod">
              <div className="fish-rod-info">
                <strong>{`${f.name} · 가진 것 ${isle.furniture[f.id] ?? 0}`}</strong>
                <span className="muted">{costLine(f.cost)}</span>
              </div>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || !enough(isle.mats, gold, f.cost)} onClick={() => onMake(f.id, f.cost.gold)}>만들기</button>
            </li>
          ))}
        </ul>
      )}
      {tab === 'deco' && (
        <ul className="fish-workbench-list">
          {DECOS.map((d) => {
            const lamp = d.id === 'memorialLamp'
            const locked = lamp && donated !== undefined && donated < LAMP_NEED
            return (
              <li key={d.id} className="fish-rod">
                <div className="fish-rod-info">
                  <strong>{`${d.name} · 가진 것 ${isle.decoBox?.[d.id] ?? 0}`}</strong>
                  <span className="muted">{costLine(d.cost)}</span>
                  {lamp && <span className={locked ? 'fish-shop-note' : 'muted'}>{LAMP_NOTE}</span>}
                </div>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy || locked || !enough(isle.mats, gold, d.cost)} onClick={() => onMakeDeco(d.id, d.cost.gold)}>만들기</button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** 섬 꾸미기 놓기 창: 보관함의 꾸미기를 골라 앞 칸에 놓는다 */
type MoveProps = { house: boolean; bench: boolean; gold: number; onMove: (what: 'house' | 'bench') => void }
export function DecoPanel({ box, busy, allowed = () => true, hint = null, onPick, move }: { box: Partial<Record<DecoId, number>>; busy: boolean; allowed?: (id: DecoId) => boolean; hint?: string | null; onPick: (id: DecoId) => void; move?: MoveProps }) {
  const have = DECOS.filter((d) => (box[d.id] ?? 0) > 0)
  // 집 옮기기는 값이 있어 한 번 더 눌러야 옮긴다
  const [sure, setSure] = useState(false)
  return (
    <section className="fish-panel-body fish-furn" aria-label="꾸미기 놓기">
      {have.length === 0 ? (
        <p className="muted">보관함이 비었습니다. 작업대에서 꾸미기를 만들어 주세요</p>
      ) : (
        <div className="fish-furn-list">
          {have.map((d) => (
            <button key={d.id} type="button" className="btn btn-ghost btn-sm" disabled={busy || !allowed(d.id)} onClick={() => onPick(d.id)}>{`${d.name} ${box[d.id]}개`}</button>
          ))}
        </div>
      )}
      {hint && have.length > 0 && <p className="fish-shop-note">{hint}</p>}
      {move && (
        <>
          <p className="muted">앞 칸이 집 문 자리(집은 그 위로 5×3칸)나 작업대 자리가 됩니다. 빈 땅이어야 합니다</p>
          <div className="fish-furn-list">
            <button type="button" className={`btn btn-sm ${sure ? 'btn-primary' : 'btn-ghost'}`} disabled={busy || !move.house || move.gold < HOUSE_MOVE_COST} onClick={() => (sure ? move.onMove('house') : setSure(true))}>
              {sure ? `한 번 더 누르면 옮깁니다 (${HOUSE_MOVE_COST.toLocaleString('ko-KR')} JWD)` : `집을 여기로 옮기기 (${HOUSE_MOVE_COST.toLocaleString('ko-KR')} JWD)`}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !move.bench} onClick={() => move.onMove('bench')}>작업대를 여기로 옮기기</button>
          </div>
          {move.house && move.gold < HOUSE_MOVE_COST && <p className="fish-shop-note">JWD가 부족합니다</p>}
        </>
      )}
    </section>
  )
}

/** 보관함 창 안내: 앞 칸이 이미 길(풀·꽃)인데 흙길(잔디밭·꽃밭)을 가졌으면 왜 못 고르는지 알린다. 해당 없으면 null */
export function sameGroundHint(box: Partial<Record<DecoId, number>>, ground: TileKind | null): string | null {
  if (ground === 'path' && (box.path ?? 0) > 0) return '이미 길인 칸이라 흙길은 놓을 수 없습니다'
  if (ground === 'grass' && (box.lawn ?? 0) > 0) return '이미 풀밭인 칸이라 잔디밭은 놓을 수 없습니다'
  if (ground === 'flower' && (box.flowers ?? 0) > 0) return '이미 꽃밭인 칸이라 꽃밭은 놓을 수 없습니다'
  return null
}

/** 집 안 가구 놓기 창: 보관함의 가구를 골라 앞 칸에 놓는다(그 자리에 못 놓는 가구는 꺼진다: 침대·탁자는 두 칸이 비어야 한다) */
export function FurnPanel({ furniture, busy, allowed = () => true, onPick }: { furniture: Partial<Record<FurnId, number>>; busy: boolean; allowed?: (id: FurnId) => boolean; onPick: (id: FurnId) => void }) {
  const have = FURNITURE.filter((f) => (furniture[f.id] ?? 0) > 0)
  return (
    <section className="fish-panel-body fish-furn" aria-label="가구 놓기">
      {have.length === 0 ? (
        <p className="muted">보관함이 비었습니다. 섬 작업대에서 가구를 만들어 주세요</p>
      ) : (
        <div className="fish-furn-list">
          {have.map((f) => (
            <button key={f.id} type="button" className="btn btn-ghost btn-sm" disabled={busy || !allowed(f.id)} onClick={() => onPick(f.id)}>{`${f.name} ${furniture[f.id]}개`}</button>
          ))}
        </div>
      )}
    </section>
  )
}
