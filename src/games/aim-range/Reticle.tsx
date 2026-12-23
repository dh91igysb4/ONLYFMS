import { reticleArt, type Reticle as Look } from './reticle.ts'

/** 조준선 그림. screenH는 화면 세로의 실제 픽셀 수, dpr은 화면 배율. 부모 가운데에 놓인다 */
export function Reticle({ s, screenH, dpr }: { s: Look; screenH: number; dpr: number }) {
  const a = reticleArt(s, screenH)
  const size = (a.half * 2) / dpr
  const line = { fill: s.xOutColor, fillOpacity: s.xOutOp / 100, fillRule: 'evenodd' as const }
  return (
    <svg
      className="ar-reticle" aria-hidden="true" width={size} height={size} viewBox={`${-a.half} ${-a.half} ${a.half * 2} ${a.half * 2}`}
      style={{ margin: `${-size / 2}px 0 0 ${-size / 2}px` }}
    >
      <g transform={s.xRot ? `rotate(${s.xRot})` : undefined}>
        <path d={a.lines} fill={s.color} fillOpacity={s.xOp / 100} fillRule="evenodd" />
        <path d={a.linesOutline} {...line} />
      </g>
      <path d={a.dot} fill={s.color} fillOpacity={s.xDotOp / 100} fillRule="evenodd" />
      <path d={a.dotOutline} {...line} />
    </svg>
  )
}
