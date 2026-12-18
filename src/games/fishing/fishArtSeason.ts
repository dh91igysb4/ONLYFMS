// 제철 개편(2026-12-19, logic v53) 늘 나오는 희귀 6종 그림. 기존 sprites.ts와 같은 규칙: 머리 왼쪽, '.' 투명, 캔버스 내부 색은 토큰 예외.
// 원본은 기획 문서(https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP)의 물고기 시트(2026-12-19 사용자 확인). 이제부터 이 파일을 직접 고친다.
import type { Sprite } from './sprites.ts'

// 디스커스
const FISH_DISCUS: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a1410', b: '#c8582e', B: '#e88a4a', l: '#4ab0d8', w: '#f4d0b0', f: '#a03a20' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkBBBBBkk....',
    '..kBBBBBBBBBk...',
    '.kBBblbblbbBBk.k',
    'kWebblbblbblbkfk',
    'kbbbblbblbblbffk',
    'kbbbblbblbblbkfk',
    '.kwwwwwwwwwwk.k.',
    '..kwwwwwwwwk....',
    '...kkkkkkkk.....',
    '................',
    '................',
    '................',
  ],
}

// 은연어
const FISH_COHO: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e2430', B: '#5a7a9a', b: '#a8b8c8', r: '#d06070', d: '#2a3a50', w: '#eef2f6', f: '#6a7a8a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkk.....',
    '..kkBBdBBdBkk.k.',
    '.kBBBBBdBBBdBkfk',
    'kWebbbbbbbbbbffk',
    'krrrrrrrrrrrrffk',
    'kwwwwwwwwwwwkkfk',
    '.kkwwwwwwwwwk.k.',
    '...kkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 보우핀
const FISH_BOWFIN: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a1e14', t: '#4a5a2a', b: '#6a7a40', d: '#1a1e14', w: '#c8c8a0', f: '#4a5a2a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....kkkkkkkkkk.',
    '...kktttttttttkk',
    '.kkbbbbbbbbbbbbk',
    'kWebbbdbbbbbbbbk',
    'kwwwwwwwwwwwdbbk',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 민어
const FISH_CROAKER: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a2a26', B: '#7a7a70', b: '#a8a89a', d: '#8a8a7c', w: '#eae8de', f: '#6a6a60' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkBBBBBBkk...',
    '..kBBBBBBBBBBk..',
    '.kWebdbbdbbdbbk.',
    'kbbbbbdbbdbbdbbf',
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

// 돛새치
const FISH_SAILFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#101a2a', s: '#3a5ab0', b: '#3a6a9a', w: '#dfe8f0', r: '#22324a', f: '#2a4a7a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    'k.kkkkkkk.......',
    'ksssssssskk.....',
    '.kssssssssskk.k.',
    'kkWebbbbbbbbbkfk',
    'rrkbbbbbbbbbbffk',
    '..kwwwwwwwwkkkfk',
    '...kkkkkkkk...k.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 줄가자미
const FISH_STRIPED_FLOUNDER: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a1a16', b: '#9a6a4a', d: '#5a3a2a', s: '#c89a6a', f: '#7a5a3a' },
  rows: [
    '................',
    '................',
    '................',
    '...kkkkkkkkk....',
    '..kfffffffffkk..',
    '.kbbsbbdbbsbbbk.',
    'kWebdbbdbbdbbbkk',
    'keWbdbbdbbdbbbkf',
    'kbbbdbbdbbdbbbff',
    '.kbsbbdbbbbsbbkf',
    '..kfffffffffkk..',
    '...kkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

/** 제철 개편 희귀 id(data.ts SPECIES 맨 뒤 6종과 같은 순서) */
export const SEASON_FISH_IDS: readonly string[] = ['discus', 'coho', 'bowfin', 'croaker', 'sailfish', 'striped-flounder']

/** SPRITES에 펼쳐 넣는 그림(키 fish-<id>) */
export const SEASON_FISH_ART: Record<string, Sprite> = {
  'fish-discus': FISH_DISCUS,
  'fish-coho': FISH_COHO,
  'fish-bowfin': FISH_BOWFIN,
  'fish-croaker': FISH_CROAKER,
  'fish-sailfish': FISH_SAILFISH,
  'fish-striped-flounder': FISH_STRIPED_FLOUNDER,
}
