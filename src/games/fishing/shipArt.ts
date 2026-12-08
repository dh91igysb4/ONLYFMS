// 난파선 그림(wreck 맵, 2026-12-08 그래픽 점검). 순수 모듈, 화면 전용(걷기·낚시 자리와 무관).
// 갑판: 뱃머리에서 선미로 길게 깔린 폭 4px 판자 네 줄, 이음매는 칸마다 다른 줄에서 끊긴다(두 장).
// 선체 앞면(hull-face): 갑판·뱃전 바로 아래 물 칸 위쪽에 덧그리는 젖은 뱃전 판자와 물에 잠기는 선, 거품.
// 뱃전 옆 물결(hull-wash-l/r): 뱃전 옆 물 칸 가장자리의 그늘과 거품. 갑판 위 난간(deck-rail): 위가 물인 갑판 칸.

type Sprite = { w: number; h: number; rows: string[]; palette: Record<string, string> }

const DECK_PAL = { a: '#8c6c48', b: '#7c5e3c', c: '#977650', h: '#a3825a', p: '#3a2a1c', n: '#4e3826', w: '#6e5234' }

/** 판자 네 줄(x 0~3, 4~7, 8~11, 12~15)의 맨 오른쪽 열은 틈. joins: 판자마다 이음매 줄(없으면 -1) */
function deck(tones: readonly string[], joins: readonly number[], knots: readonly (readonly [number, number])[]): Sprite {
  const rows: string[] = []
  for (let y = 0; y < 16; y++) {
    let row = ''
    for (let x = 0; x < 16; x++) {
      const plank = x >> 2
      const col = x & 3
      const t = tones[plank]
      let c = t
      if (col === 3) c = 'p'
      else if (col === 0) c = 'h'
      else if (col === 2 && (y + plank * 5) % 7 === 0) c = 'w' // 나뭇결
      const j = joins[plank]
      if (j >= 0 && y === j) c = col === 3 ? 'p' : 'n'
      if (j >= 0 && y === (j + 1) % 16 && col === 1) c = 'p' // 못
      row += c
    }
    rows.push(row)
  }
  for (const [x, y] of knots) rows[y] = rows[y].slice(0, x) + 'w' + rows[y].slice(x + 1)
  return { w: 16, h: 16, rows, palette: DECK_PAL }
}

const HULL_PAL = { k: '#24180f', d: '#3a2818', b: '#4a3220', a: '#5a3e2a', r: '#6e5034', g: '#56703e', x: '#1a2a3a99', f: '#e8f4f8', F: '#bfe0ec' }

/** 뱃전 앞면: 판자 세 줄(위 빛·아래 그늘) → 물이끼 띠 → 물에 잠기는 짙은 선 → 거품 점선. 아래는 투명(물 그대로) */
const HULL_FACE: Sprite = {
  w: 16,
  h: 16,
  palette: HULL_PAL,
  rows: [
    'kkkkkkkkkkkkkkkk',
    'rrrrrrrrrrrrrrrr',
    'aaaaaaaaaaaaaaaa',
    'bbbbbbbbbbbbbbbb',
    'rrrrrrrrrrrrrrrr',
    'aaaaaadaaaaaaaaa',
    'bbbbbbbbbbbbdbbb',
    'abaagaaabaaagaab',
    'ggbggbgggbggbggg',
    'dddddddddddddddd',
    'xxxxxxxxxxxxxxxx',
    'fF.ffF..fFf.Ff.f',
    '.f...F.f....f...',
    '................',
    '................',
    '................',
  ],
}

/** 뱃전 옆 물: 뱃전 쪽 1px 그늘, 거품 점 */
const WASH_L: Sprite = {
  w: 16,
  h: 16,
  palette: HULL_PAL,
  rows: Array.from({ length: 16 }, (_, y) => (y % 3 === 0 ? 'xf' : y % 3 === 1 ? 'xF' : 'x.') + '.'.repeat(14)),
}
const flip = (s: Sprite): Sprite => ({ ...s, rows: s.rows.map((r) => [...r].reverse().join('')) })

/** 위가 물인 갑판 칸: 칸 위쪽에 뱃전 난간(윗면 빛·앞면 그늘) */
const DECK_RAIL: Sprite = {
  w: 16,
  h: 16,
  palette: { k: '#24180f', R: '#b8966a', r: '#8a6a48', a: '#5a3e2a', s: '#00000033' },
  rows: [
    'kkkkkkkkkkkkkkkk',
    'RRRRRRRRRRRRRRRR',
    'rrrrrrrrrrrrrrrr',
    'aaaaaaaaaaaaaaaa',
    'kkkkkkkkkkkkkkkk',
    'ssssssssssssssss',
    ...Array.from({ length: 10 }, () => '................'),
  ],
}

export const SHIP_ART: Readonly<Record<string, Sprite>> = {
  'deck-plank': deck(['a', 'b', 'c', 'a'], [11, 4, 14, 7], [[5, 9], [13, 2]]),
  'deck-plank-b': deck(['b', 'a', 'a', 'c'], [2, 13, 6, -1], [[1, 12], [9, 5]]),
  'hull-face': HULL_FACE,
  'hull-wash-l': WASH_L,
  'hull-wash-r': flip(WASH_L),
  'deck-rail': DECK_RAIL,
}
