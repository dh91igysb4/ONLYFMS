// 등대 갯바위(신규 지역, 기능 플래그 REGION_FLAGS.cape) 어종 14종 그림. 기존 sprites.ts와 같은 규칙: 머리 왼쪽, '.' 투명, 캔버스 내부 색은 토큰 예외.
// 원본은 기획 문서(https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP)의 등대 갯바위 물고기 시트(2026-12-19 사용자 확인 "고칠 거 없어"). 이제부터 이 파일을 직접 고친다.
import type { Sprite } from './sprites.ts'

// 쥐치
const FISH_FILEFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e1e1a', B: '#6a6a5a', b: '#a0a088', d: '#5a5a48', w: '#e8e6d8', f: '#7a7a6a' },
  rows: [
    '................',
    '................',
    '................',
    '....k...........',
    '...kBk.kkkkk....',
    '..kBBkkbbbbbkk..',
    '.kWebbbbdbbbbk.k',
    'kbbbbdbbbbdbbkfk',
    'kbbbbbbdbbbbbffk',
    '.kwwwwwwwwwwk.fk',
    '..kkwwwwwwkk..k.',
    '....kkkkkk......',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 망상어
const FISH_SURFPERCH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a1e26', B: '#4a5a7a', b: '#7a8aa8', d: '#c0a060', w: '#e8ecf2', f: '#5a6a8a' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkBBBBBkk....',
    '..kBBBBBBBBBk.k.',
    '.kWebbbbbbbbbkfk',
    'kddddddddddddffk',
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

// 용치놀래기
const FISH_WRASSE: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a1410', g: '#3a8a6a', r: '#e0804a', b: '#3a6ac0', w: '#f8e8d8', f: '#e0804a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkk..k...',
    '..kgggggggkkfk..',
    '.kWerrrrrrrrffk.',
    'kbbbbbbbbbbbbk..',
    '.kwwwwwwwwkkffk.',
    '..kkkkkkkk..kfk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 독가시치
const FISH_RABBITFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e1a14', B: '#6a5a3a', b: '#9a8a62', d: '#d8c8a0', w: '#ece4d0', f: '#6a5a3a' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkBBBBBkk....',
    '..kBBBBBBBBBk.k.',
    '.kWebdbbdbbdbkfk',
    'kbbbdbbdbbdbbffk',
    'kbbbbbdbbdbbbffk',
    '.kwwwwwwwwwwkkfk',
    '..kkwwwwwwkk..k.',
    '....kkkkkk......',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 자리돔
const FISH_DAMSELFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#141820', B: '#3a4a6a', b: '#5a6a8a', w: '#a8b8d0', f: '#3a4a6a' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkBBBBBkk....',
    '..kBBBBBBBBBk.k.',
    '.kWebbbbbbbbbkfk',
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

// 벵에돔
const FISH_OPALEYE: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#10141a', B: '#2a3440', b: '#3e4a5a', d: '#1a2028', w: '#6a7a8a', f: '#2a3440' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkBBBBBkk....',
    '..kBBBBBBBBBk.k.',
    '.kWebbbbbbbdbkfk',
    'kbbbbbbbbbbdbffk',
    'kbbbbbbbbbbdbffk',
    '.kwwwwwwwwwwkkfk',
    '..kkwwwwwwkk..k.',
    '....kkkkkk......',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 무늬오징어
const FISH_BIGFIN_SQUID: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a2430', p: '#d8d0e0', P: '#f0ecf4', r: '#a080c0', R: '#7050a0', w: '#ffffff' },
  rows: [
    '................',
    '.......kk.......',
    '.....kkppkk.....',
    '...kkpPrPppkk...',
    '..kppPrpprpppk..',
    '..kprppPpprppk..',
    '...kpprpppppk...',
    '.....kpprpk.....',
    '.....kweppewk...',
    '.....kpppppk....',
    '....krkrkrkrk...',
    '....kr.rkr.rk...',
    '...kr..rkr..rk..',
    '...kk.kr.rk.kk..',
    '......kk.kk.....',
    '................',
  ],
}

// 갑오징어
const FISH_CUTTLEFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a1e14', b: '#a07a50', B: '#c89a68', z: '#5a3a22', f: '#d8b888', w: '#ffffff', r: '#c89a68' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkkkk....',
    '...kkfffffffkk..',
    '..kfbbzbbzbbbfk.',
    '.kfbzbbzbbzbbfk.',
    'kkWebbbzbbzbbbfk',
    'rkeBbbzbbzbbbfk.',
    'rrkkfbbbbbbbfk..',
    'r..kkfffffffkk..',
    '.....kkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 쏠종개
const FISH_EEL_CATFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#141414', B: '#2a2a2a', b: '#3e3e3e', y: '#e8d040', w: '#c8c8c8', m: '#e8d8a0', f: '#2a2a2a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '.......k........',
    '.....kkfkkk.....',
    '..kkkBBBBBBkk.k.',
    'mkWebbbbbbbbbkfk',
    'mmkyyyyyyyyyyffk',
    'm.kwwwwwwbbbbkfk',
    '..kkkkkkkkkkk.k.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 객주리
const FISH_SCRIBBLED_FILEFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a1e22', B: '#5a6a5a', b: '#a8aa88', c: '#3a8ac0', w: '#e4e4d4', f: '#6a7a6a' },
  rows: [
    '................',
    '................',
    '................',
    '....k...........',
    '...kBk.kkkkkk...',
    '..kBBkkbbbbbbkk.',
    '.kWebbbbbbbbbbbk',
    'kbbbcbbcbbcbbbkf',
    'kbcbbcbbcbbcbbff',
    '.kwwwwwwwwwwwkkf',
    '..kkwwwwwwwwk..k',
    '....kkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 혹돔
const FISH_BULGYHEAD: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a1014', h: '#c05060', b: '#d87070', B: '#e89a90', w: '#f8e0d8', f: '#b04a50' },
  rows: [
    '................',
    '................',
    '................',
    '..kkkk..........',
    '.khhhhk.........',
    'khhhhhhkkkk.....',
    'khhBBBbbbbbkk...',
    'kWebbbbbbbbbbkk.',
    'kbbbbbbbbbbbbbkf',
    'kbbbbbbbbbbbbbff',
    '.kwwwwwwwwwwbkff',
    '..kwwwwwwwwkk.kf',
    '...kkkkkkkk....k',
    '................',
    '................',
    '................',
  ],
}

// 부시리
const FISH_KINGFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#14202e', B: '#3a6a90', b: '#6a9ac0', y: '#f2cc3d', w: '#f4f7fa', f: '#f2cc3d' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkk.....',
    '..kkBBBBBBBkk.k.',
    '.kBBBBBBBBBBBkfk',
    'kWebbbbbbbbbbffk',
    'kyyyyyyyyyyyyffk',
    'kwwwwwwwwwwwkkfk',
    '.kkwwwwwwwwwk.k.',
    '...kkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 능성어
const FISH_SEVENBAND: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a1410', B: '#6a5a4a', b: '#9a8a72', d: '#4a3a2a', w: '#e0d4c0', f: '#6a5a4a' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkBdBdBdkk...',
    '..kBdBdBdBdBdk..',
    '.kWedbdbdbdbdbk.',
    'kbbbdbdbdbdbdbbf',
    'kbbbdbdbdbdbdbff',
    'kwwwwwwwwwwwwkkf',
    '.kkwwwwwwwwwwk.k',
    '...kkkkkkkkkk...',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 폭풍왕 부시리
const FISH_STORM_KINGFISH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#101828', B: '#2a3a70', b: '#4a6ab0', y: '#fff070', l: '#b0d0ff', w: '#e0e8ff', f: '#fff070' },
  rows: [
    '................',
    '................',
    '................',
    '.y......l.......',
    '....kkkkkkk.....',
    '..kkBBBBBBBkk.k.',
    '.kBBBBBBBBBBBkfk',
    'kWebbbbbbbbbbffk',
    'kyyyyyyyyyyyyffk',
    'kwwwwwwwwwwwkkfk',
    '.kkwwwwwwwwwk.k.',
    '...kkkkkkkkk....',
    '......l.....y...',
    '................',
    '................',
    '................',
  ],
}

/** 등대 갯바위 어종 id(data.ts CAPE_SPECIES와 같은 순서) */
export const CAPE_FISH_IDS: readonly string[] = ['filefish', 'surfperch', 'wrasse', 'rabbitfish', 'damselfish', 'opaleye', 'bigfin-squid', 'cuttlefish', 'eel-catfish', 'scribbled-filefish', 'bulgyhead', 'kingfish', 'sevenband', 'storm-kingfish']

/** SPRITES에 펼쳐 넣는 그림(키 fish-<id>) */
export const CAPE_FISH_ART: Record<string, Sprite> = {
  'fish-filefish': FISH_FILEFISH,
  'fish-surfperch': FISH_SURFPERCH,
  'fish-wrasse': FISH_WRASSE,
  'fish-rabbitfish': FISH_RABBITFISH,
  'fish-damselfish': FISH_DAMSELFISH,
  'fish-opaleye': FISH_OPALEYE,
  'fish-bigfin-squid': FISH_BIGFIN_SQUID,
  'fish-cuttlefish': FISH_CUTTLEFISH,
  'fish-eel-catfish': FISH_EEL_CATFISH,
  'fish-scribbled-filefish': FISH_SCRIBBLED_FILEFISH,
  'fish-bulgyhead': FISH_BULGYHEAD,
  'fish-kingfish': FISH_KINGFISH,
  'fish-sevenband': FISH_SEVENBAND,
  'fish-storm-kingfish': FISH_STORM_KINGFISH,
}
