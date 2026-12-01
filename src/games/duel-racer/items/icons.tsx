// 아이템 칸 아이콘(2026-12-01): 글자 대신 그림. 직접 그린 단순 도형이고, 색은 theme 토큰만 쓴다.
import type { ReactNode } from 'react'
import { ITEM_NAMES, type ItemId } from './constants.ts'

const C = {
  ink: 'var(--ink)',
  muted: 'var(--muted)',
  lime: 'var(--lime)',
  blue: 'var(--accent-strong)',
  red: 'var(--lose-text)',
  warn: 'var(--warn-text)',
  panel: 'var(--panel)',
}

function Banana({ dx = 0, dy = 0, s = 1 }: { dx?: number; dy?: number; s?: number }) {
  return (
    <g transform={`translate(${dx} ${dy}) scale(${s})`}>
      <path d="M7 8c1 9 7 15 17 15-2 2-6 3-10 2C8 23 5 16 7 8z" fill={C.warn} stroke={C.ink} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M6 6l2 3" stroke={C.ink} strokeWidth="2" strokeLinecap="round" />
    </g>
  )
}

function Bolt({ fill, dy = 0 }: { fill: string; dy?: number }) {
  return <path transform={`translate(0 ${dy})`} d="M18 4l-9 14h6l-2 10 10-15h-6z" fill={fill} stroke={C.ink} strokeWidth="1.2" strokeLinejoin="round" />
}

function Potion({ fill, dx = 0, dy = 0, s = 1 }: { fill: string; dx?: number; dy?: number; s?: number }) {
  return (
    <g transform={`translate(${dx} ${dy}) scale(${s})`}>
      <path d="M13 4h6v5l5 8a6 6 0 0 1-5 9h-6a6 6 0 0 1-5-9l5-8z" fill={fill} stroke={C.ink} strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="12" y="2.5" width="8" height="3" rx="1" fill={C.muted} />
    </g>
  )
}

const DRAW: Record<ItemId, ReactNode> = {
  gear: (
    <g>
      <circle cx="16" cy="16" r="9" fill={C.muted} stroke={C.ink} strokeWidth="1.2" />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x="14" y="3" width="4" height="6" rx="1" fill={C.muted} stroke={C.ink} strokeWidth="1" transform={`rotate(${i * 45} 16 16)`} />
      ))}
      <circle cx="16" cy="16" r="3.5" fill={C.panel} stroke={C.ink} strokeWidth="1.2" />
    </g>
  ),
  banana: <Banana />,
  banana3: <g><Banana dx={2} dy={-1} s={0.6} /><Banana dx={13} dy={-1} s={0.6} /><Banana dx={7.5} dy={11} s={0.6} /></g>,
  bomb: (
    <g>
      <circle cx="15" cy="18" r="9" fill={C.ink} />
      <path d="M20 10q3-5 7-4" stroke={C.muted} strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="27" cy="6" r="2.5" fill={C.warn} />
      <circle cx="12" cy="15" r="2" fill={C.panel} opacity="0.6" />
    </g>
  ),
  blue: <Potion fill={C.blue} />,
  blue3: <g><Potion fill={C.blue} dx={-3.5} dy={6} s={0.6} /><Potion fill={C.blue} dx={6.5} dy={6} s={0.6} /><Potion fill={C.blue} dx={16.5} dy={6} s={0.6} /></g>,
  yellow: <Potion fill={C.warn} />,
  ice: (
    <g>
      <path d="M3 12h15l2 2h4v4h-4l-2 2H9l-2 7H3l2-8H3z" fill={C.blue} stroke={C.ink} strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="9" y="14" width="6" height="2" rx="1" fill={C.panel} />
      <g stroke={C.blue} strokeWidth="1.6" strokeLinecap="round">
        <path d="M28 10v12 M23 13l10 6 M23 19l10-6" />
      </g>
    </g>
  ),
  bow: (
    <g>
      <path d="M8 5q12 11 0 22" stroke={C.warn} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M8 5v22" stroke={C.ink} strokeWidth="1" />
      <path d="M6 16h20" stroke={C.ink} strokeWidth="2" />
      <path d="M27 16l-5-3v6z" fill={C.red} />
    </g>
  ),
  orb: (
    <g>
      <circle cx="16" cy="16" r="10" fill={C.blue} opacity="0.35" />
      <circle cx="16" cy="16" r="6" fill={C.blue} stroke={C.ink} strokeWidth="1.2" />
      <Bolt fill={C.warn} />
    </g>
  ),
  rocket: (
    <g transform="rotate(45 16 16)">
      <path d="M16 3c4 4 5 9 5 15h-10c0-6 1-11 5-15z" fill={C.red} stroke={C.ink} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M11 15l-4 6h4z M21 15l4 6h-4z" fill={C.muted} stroke={C.ink} strokeWidth="1" />
      <path d="M13 18l3 9 3-9z" fill={C.warn} />
      <circle cx="16" cy="10" r="2" fill={C.panel} />
    </g>
  ),
  shield: <path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z" fill={C.blue} stroke={C.ink} strokeWidth="1.4" strokeLinejoin="round" />,
  cat: (
    <g>
      <path d="M6 10l3-7 5 6h4l5-6 3 7v9a10 9 0 0 1-20 0z" fill={C.warn} stroke={C.ink} strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="9" y="14" width="5" height="3" rx="1" fill={C.blue} />
      <rect x="18" y="14" width="5" height="3" rx="1" fill={C.blue} />
      <path d="M14 21h4" stroke={C.ink} strokeWidth="1.5" strokeLinecap="round" />
    </g>
  ),
  gull: (
    <g>
      <path d="M3 18q6-8 13-2 7-6 13 2-6-3-13 3-7-6-13-3z" fill={C.panel} stroke={C.ink} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M16 16l2 3" stroke={C.warn} strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  drone: (
    <g>
      <rect x="11" y="13" width="10" height="6" rx="2" fill={C.muted} stroke={C.ink} strokeWidth="1.2" />
      <path d="M11 16H5 M21 16h6" stroke={C.ink} strokeWidth="1.5" />
      <ellipse cx="5" cy="12" rx="4" ry="1.2" fill={C.ink} />
      <ellipse cx="27" cy="12" rx="4" ry="1.2" fill={C.ink} />
      <circle cx="16" cy="22" r="1.5" fill={C.red} />
    </g>
  ),
  remote: (
    <g>
      <rect x="10" y="5" width="12" height="23" rx="3" fill={C.muted} stroke={C.ink} strokeWidth="1.2" />
      <circle cx="16" cy="11" r="2.5" fill={C.red} />
      <path d="M13 18h6 M13 22h6" stroke={C.ink} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M22 4q4 2 4 6 M24 2q5 3 5 8" stroke={C.blue} strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </g>
  ),
}

export function ItemIcon({ item, size = 36 }: { item: ItemId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={ITEM_NAMES[item]} className="dr-item-icon">
      {DRAW[item]}
    </svg>
  )
}
