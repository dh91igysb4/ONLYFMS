/**
 * 팀 고르기 국기(직접 그린 단순화 SVG, 30×20). 국기 색은 CLAUDE.md 색 예외(Two player football 국기).
 * 화면 전용이고 판정과 무관하다.
 */
import type { ReactElement } from 'react'

const W = 30
const H = 20

const hBands = (cs: string[], weights?: number[]) => {
  const ws = weights ?? cs.map(() => 1)
  const sum = ws.reduce((a, b) => a + b, 0)
  let y = 0
  return cs.map((c, i) => {
    const h = (H * ws[i]) / sum
    const r = <rect key={i} x={0} y={y} width={W} height={h} fill={c} />
    y += h
    return r
  })
}

const vBands = (cs: string[]) =>
  cs.map((c, i) => <rect key={i} x={(W / cs.length) * i} y={0} width={W / cs.length} height={H} fill={c} />)

/** 태극기 괘(가운데 원을 향해 짧은 막대 3줄, broken은 가운데가 끊긴 줄) */
function trigram(cx: number, cy: number, angle: number, broken: boolean[], key: string) {
  const bars = broken.map((b, i) => {
    const y = -2 + i * 1.6
    return b ? (
      <g key={i}>
        <rect x={-2.4} y={y} width={2} height={1} />
        <rect x={0.4} y={y} width={2} height={1} />
      </g>
    ) : (
      <rect key={i} x={-2.4} y={y} width={4.8} height={1} />
    )
  })
  return (
    <g key={key} transform={`translate(${cx} ${cy}) rotate(${angle})`} fill="#000">
      {bars}
    </g>
  )
}

const FLAGS: Record<string, () => ReactElement[] | ReactElement> = {
  bra: () => [
    <rect key="g" width={W} height={H} fill="#009C3B" />,
    <polygon key="y" points="15,2.2 27.4,10 15,17.8 2.6,10" fill="#FFDF00" />,
    <circle key="b" cx={15} cy={10} r={4.6} fill="#002776" />,
    <path key="w" d="M10.6 9.2 Q15 7.6 19.5 10.6" stroke="#fff" strokeWidth={0.9} fill="none" />,
  ],
  arg: () => [
    ...hBands(['#74ACDF', '#FFFFFF', '#74ACDF']),
    <circle key="s" cx={15} cy={10} r={2.3} fill="#F6B40E" stroke="#85340A" strokeWidth={0.3} />,
  ],
  fra: () => vBands(['#0055A4', '#FFFFFF', '#EF4135']),
  ger: () => hBands(['#000000', '#DD0000', '#FFCE00']),
  esp: () => hBands(['#AA151B', '#F1BF00', '#AA151B'], [1, 2, 1]),
  eng: () => [
    <rect key="w" width={W} height={H} fill="#FFFFFF" />,
    <rect key="h" x={0} y={8} width={W} height={4} fill="#CE1124" />,
    <rect key="v" x={13} y={0} width={4} height={H} fill="#CE1124" />,
  ],
  por: () => [
    <rect key="g" width={12} height={H} fill="#046A38" />,
    <rect key="r" x={12} width={18} height={H} fill="#DA291C" />,
    <circle key="a" cx={12} cy={10} r={4} fill="none" stroke="#FFE900" strokeWidth={1.1} />,
    <path key="s" d="M10 7.6 h4 v3.4 q0 2 -2 2.4 q-2 -0.4 -2 -2.4 z" fill="#fff" stroke="#DA291C" strokeWidth={0.6} />,
  ],
  ita: () => vBands(['#009246', '#FFFFFF', '#CE2B37']),
  ned: () => hBands(['#AE1C28', '#FFFFFF', '#21468B']),
  bel: () => vBands(['#000000', '#FDDA24', '#EF3340']),
  kor: () => [
    <rect key="w" width={W} height={H} fill="#FFFFFF" />,
    <g key="t" transform="rotate(33.7 15 10)">
      <circle cx={15} cy={10} r={5} fill="#0047A0" />
      <path d="M10 10 A5 5 0 0 1 20 10 A2.5 2.5 0 0 1 15 10 A2.5 2.5 0 0 0 10 10 Z" fill="#CD2E3A" />
    </g>,
    trigram(6.4, 4.6, -56.3, [false, false, false], 'k1'),
    trigram(23.6, 15.4, -56.3, [true, true, true], 'k2'),
    trigram(23.6, 4.6, 56.3, [true, false, true], 'k3'),
    trigram(6.4, 15.4, 56.3, [false, true, false], 'k4'),
  ],
  jpn: () => [
    <rect key="w" width={W} height={H} fill="#FFFFFF" />,
    <circle key="r" cx={15} cy={10} r={6} fill="#BC002D" />,
  ],
  cro: () => {
    const cells: ReactElement[] = []
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        cells.push(
          <rect key={`${r}-${c}`} x={12 + c * 1.5} y={6 + r * 1.5} width={1.5} height={1.5}
            fill={(r + c) % 2 === 0 ? '#FF0000' : '#FFFFFF'} />,
        )
    return [
      ...hBands(['#FF0000', '#FFFFFF', '#171796']),
      <path key="sh" d="M11.6 5.6 h6.8 v6.6 q0 2.8 -3.4 3.8 q-3.4 -1 -3.4 -3.8 z" fill="#FFFFFF" stroke="#171796" strokeWidth={0.4} />,
      ...cells,
      <path key="tip" d="M12 12 h6 q-0.2 2.4 -3 3.4 q-2.8 -1 -3 -3.4 z" fill="#FF0000" />,
    ]
  },
}

export const hasFlag = (id: string) => id in FLAGS

export function Flag({ id, className }: { id: string; className?: string }) {
  const draw = FLAGS[id]
  if (!draw) return null
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" data-flag={id}>
      {draw()}
      <rect width={W} height={H} fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth={0.6} />
    </svg>
  )
}
