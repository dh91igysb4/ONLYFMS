// 유빙 바다(신규 지역, 기능 플래그 REGION_FLAGS.floe) 어종 13종 그림. 기존 sprites.ts와 같은 규칙: 머리 왼쪽, '.' 투명, 캔버스 내부 색은 토큰 예외.
// 원본은 기획 문서(https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP)의 유빙 바다 물고기 시트(2026-12-19 사용자 확인 "고칠 거 없어"). 이제부터 이 파일을 직접 고친다.
// 시안과 다른 점: 대게는 홍게와 모양이 같아(물고기 그림은 모두 달라야 한다) 긴 다리 끝을 한 줄 더 늘였다.
import type { Sprite } from './sprites.ts'

// 청어
const FISH_HERRING: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#141e2a', B: '#2a5a8a', b: '#8ab0d0', w: '#f0f6fa', f: '#4a7aa0' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkk.....',
    '..kkBBBBBBBkk.k.',
    '.kBBBBBBBBBBBkfk',
    'kWebbbbbbbbbbffk',
    'kbbbbbbbbbbbbffk',
    'kwwwwwwwwwwwkkfk',
    '.kkwwwwwwwwwk.k.',
    '...kkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 임연수어
const FISH_ATKA_MACKEREL: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e1a12', B: '#9a8a40', b: '#c8b868', d: '#3a3418', w: '#f2ecd0', f: '#8a7a3a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkk.....',
    '..kkdBBdBBdkk.k.',
    '.kBBdBBdBBdBBkfk',
    'kWebdbbdbbdbbffk',
    'kbbbdbbdbbdbbffk',
    'kwwwwwwwwwwwkkfk',
    '.kkwwwwwwwwwk.k.',
    '...kkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 양미리
const FISH_SAND_LANCE: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a2026', B: '#6a8a9a', b: '#a8c0c8', w: '#f2f6f6', f: '#7a9aa8' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '..kkkkkkkkkkk...',
    '.kBBBBBBBBBBBkk.',
    'kWebbbbbbbbbbbfk',
    '.kwwwwwwwwwwkkfk',
    '..kkkkkkkkkk..k.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 도루묵
const FISH_SANDFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e1a14', B: '#8a7a5a', b: '#b8a888', d: '#5a4a34', w: '#f2ecdc', f: '#8a7a5a' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkBBBBBkk....',
    '..kBBBdBBdBBk.k.',
    '.kWebbbdbbdbbkfk',
    'kbbbbbbbbbbbbffk',
    'kbbbbbbbbbbbbffk',
    '.kwwwwwwwwwwkkfk',
    '..kkwwwwwwkk..k.',
    '....kkkkkk......',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 열빙어
const FISH_SMELT_ICE: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a2420', b: '#9ab8a8', g: '#5a8a70', w: '#f0f6f2', f: '#7a9a88' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkk..k...',
    '..kbbbbbbbkkfk..',
    '.kWebbbbbbbbffk.',
    'kggggggggggggk..',
    '.kwwwwwwwwkkffk.',
    '..kkkkkkkk..kfk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 대구
const FISH_PACIFIC_COD: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e1a14', B: '#7a6a4a', b: '#a8987a', d: '#5a4a30', w: '#ece4d4', f: '#7a6a4a', m: '#c8b890' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkBBBBBBkk...',
    '..kBBdBBdBBdBk..',
    '.kWebbdbbdbbdbk.',
    'kbbbbdbbdbbdbbbf',
    'kbbbbbbbbbbbbbff',
    'kwwwwwwwwwwwwkkf',
    'mkkwwwwwwwwwwk.k',
    '...kkkkkkkkkk...',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 명태
const FISH_POLLOCK: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a1e1a', B: '#5a6a5a', b: '#9aa898', d: '#4a5a4a', w: '#eef0ea', f: '#5a6a5a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkk.....',
    '..kkBBBBBBBkk.k.',
    '.kBBBBBBBBBBBkfk',
    'kWebbbbbbbbbbffk',
    'kddddddddddddffk',
    'kwwwwwwwwwwwkkfk',
    '.kkwwwwwwwwwk.k.',
    '...kkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 털게
const FISH_HORSEHAIR_CRAB: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a1a10', b: '#b06a3a', B: '#d89a6a', d: '#7a4a28' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '.kk.kWkkWk..kk..',
    'kbbkkekkekkkbbk.',
    'kbbkbBBBBBbkbbk.',
    '.kkbBdBdBdBbkk..',
    '.kbbdBdBdBdbbk..',
    'kbk.kbbbbbk.kbk.',
    'kk..kbk.kbk..kk.',
    '...kk.....kk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 홍게
const FISH_RED_SNOW_CRAB: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#101010', W: '#ffffff', k: '#2a0e0e', b: '#c8302a', B: '#ee6a50', d: '#901e1e', w: '#ffd0c0' },
  rows: [
    '................',
    '................',
    '................',
    '.....kWk.kWk....',
    '.....kek.kek....',
    '....kkbBBBBbk...',
    '.k.kbBwBBBwBbk.k',
    'kbkbBBBBBBBBBbkb',
    '.kbkbbBBBBBbbkbk',
    '..kbkkbbbbbkkbk.',
    '.kbk.kbk.kbk.kbk',
    'kbk.kbk...kbk.kb',
    'kk..kk.....kk.kk',
    '................',
    '................',
    '................',
  ],
}

// 킹크랩
const FISH_KING_CRAB: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a0a0a', b: '#b02a2a', B: '#e05040', d: '#7a1a1a', s: '#f0a080' },
  rows: [
    '................',
    '................',
    '................',
    '.k............k.',
    'kbk..kkkkkk..kbk',
    'kbsk.kWkkWk.ksbk',
    '.kbk.kekkek.kbk.',
    '..kbkbBsBsBkbk..',
    '...kbsBdBsdbk...',
    '..kbkbdBBdbkbk..',
    '.kbk.kbbbbk.kbk.',
    'kbk..kbkkbk..kbk',
    'kk...kk..kk...kk',
    '................',
    '................',
    '................',
  ],
}

// 대게
const FISH_SNOW_CRAB: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#101010', W: '#ffffff', k: '#2a1a10', b: '#c88a5a', B: '#e8b080', d: '#9a6a40', w: '#fff4e8' },
  rows: [
    '................',
    '................',
    '................',
    '.....kWk.kWk....',
    '.....kek.kek....',
    '....kkbBBBBbk...',
    '.k.kbBwBBBwBbk.k',
    'kbkbBBBBBBBBBbkb',
    '.kbkbbBBBBBbbkbk',
    '..kbkkbbbbbkkbk.',
    '.kbk.kbk.kbk.kbk',
    'kbk.kbk...kbk.kb',
    'kk..kbk.....kbk.',
    '....kk.......kk.',
    '................',
    '................',
  ],
}

// 은대구
const FISH_SABLEFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#141418', B: '#3a3a46', b: '#6a6a78', w: '#c8c8d4', f: '#3a3a46' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkBBBBBBkk...',
    '..kBBBBBBBBBBk..',
    '.kWebbbbbbbbbbk.',
    'kbbbbbbbbbbbbbbf',
    'kbbbbbbbbbbbbbff',
    'kwwwwwwwwwwwwkkf',
    '.kkwwwwwwwwwwk.k',
    '...kkkkkkkkkk...',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 빙해 대왕게
const FISH_GLACIER_KING: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#10203a', b: '#6aa0d8', B: '#b8dcf8', d: '#3a6aa8', s: '#ffffff', y: '#fff3a0' },
  rows: [
    '................',
    '................',
    '................',
    'y.k..........k.y',
    '.kbk.kkkkkk.kbk.',
    'kbsbkkWkkWkkbsbk',
    '.kbk.kekkek.kbk.',
    '..kbkbBsBsBkbk..',
    '...kbsBdBsdbk...',
    '..kbkbdBBdbkbk..',
    '.kbk.kbbbbk.kbk.',
    'kbk..kbkkbk..kbk',
    'kk...kk..kk...kk',
    '................',
    '................',
    '................',
  ],
}

/** 유빙 바다 어종 id(data.ts FLOE_SPECIES와 같은 순서) */
export const FLOE_FISH_IDS: readonly string[] = ['herring', 'atka-mackerel', 'sand-lance', 'sandfish', 'smelt-ice', 'pacific-cod', 'pollock', 'horsehair-crab', 'red-snow-crab', 'king-crab', 'snow-crab', 'sablefish', 'glacier-king']

/** SPRITES에 펼쳐 넣는 그림(키 fish-<id>) */
export const FLOE_FISH_ART: Record<string, Sprite> = {
  'fish-herring': FISH_HERRING,
  'fish-atka-mackerel': FISH_ATKA_MACKEREL,
  'fish-sand-lance': FISH_SAND_LANCE,
  'fish-sandfish': FISH_SANDFISH,
  'fish-smelt-ice': FISH_SMELT_ICE,
  'fish-pacific-cod': FISH_PACIFIC_COD,
  'fish-pollock': FISH_POLLOCK,
  'fish-horsehair-crab': FISH_HORSEHAIR_CRAB,
  'fish-red-snow-crab': FISH_RED_SNOW_CRAB,
  'fish-king-crab': FISH_KING_CRAB,
  'fish-snow-crab': FISH_SNOW_CRAB,
  'fish-sablefish': FISH_SABLEFISH,
  'fish-glacier-king': FISH_GLACIER_KING,
}
