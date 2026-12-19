// 도구 칸(밸리 개편 설계 §4.1): 낚싯대·도끼·곡괭이·삽 네 칸. 그림·이름·단계·단축키 숫자를 보이고, 누르면 그 도구를 든다.
// 섬 도구(도끼·곡괭이·삽)는 내 섬을 고른 뒤 생긴다(단계 null = 잠긴 칸).
import { ItemIcon } from './ItemIcon.tsx'
import { TOOLS, type HeldTool } from './tools.ts'

export type ToolTiers = { rod: string; rodTier?: number; axe: number | null; pick: number | null; shovel: number | null }

const LOCKED_HINT = '내 섬을 고르면 생깁니다'
/** 칸 그림 배율(16px 그림 → 24px 안팎) */
const ICON_SCALE = 2
/** 낚싯대 칸은 기존 낚싯대 그림, 섬 도구는 세운 도구 그림(toolArt.ts TOOL_ICONS) */
const iconOf = (t: HeldTool): string => (t === 'rod' ? 'rod-1' : `tool-${t}`)

export function ToolBar({ held, tiers, locked, onPick, illustrated }: { illustrated?: boolean; held: HeldTool; tiers: ToolTiers; locked: boolean; onPick(t: HeldTool): void }) {
  return (
    <div className="fish-tools" role="group" aria-label="도구">
      {TOOLS.map((t) => {
        const tier = tiers[t.id]
        const off = tier === null
        const tierText = t.id === 'rod' ? tiers.rod : `${tier}단계`
        const label = off ? `${t.name} — ${LOCKED_HINT}` : `${t.name} ${tierText}`
        const on = held === t.id
        return (
          <button
            key={t.id}
            type="button"
            className={`fish-tool${on ? ' on' : ''}${off ? ' off' : ''}`}
            aria-pressed={on}
            aria-label={label}
            aria-disabled={off || locked}
            title={off ? LOCKED_HINT : `${label} (단축키 ${t.key})`}
            aria-keyshortcuts={t.key}
            onClick={() => {
              if (!off && !locked) onPick(t.id)
            }}
          >
            <span className="fish-tool-key" aria-hidden="true">{t.key}</span>
            <ItemIcon models={illustrated} className="fish-tool-icon" id={t.id === 'rod' ? `rod-${tiers.rodTier ?? 1}` : `tool-${t.id}`} sprite={iconOf(t.id)} scale={ICON_SCALE} />
            {typeof tier === 'number' && <span className="fish-tool-lv" aria-hidden="true">{tier}</span>}
            <span className="fish-tool-text" aria-hidden="true">
              <span className="fish-tool-name">{t.name}</span>
              <span className="fish-tool-tier">{off ? '잠김' : tierText}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
