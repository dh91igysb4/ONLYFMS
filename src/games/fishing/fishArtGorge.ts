// 안개 계곡(신규 지역, 기능 플래그 REGION_FLAGS.gorge) 어종 13종 그림. 기존 sprites.ts와 같은 규칙: 머리 왼쪽, '.' 투명, 캔버스 내부 색은 토큰 예외.
// 원본은 기획 문서(https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP)의 안개 계곡 물고기 시트(2026-12-19 사용자 확인 "고칠 거 없어"). 이제부터 이 파일을 직접 고친다.
// 시안과 다른 점: 묵납자루는 납자루와, 돌고기는 연준모치와 모양이 같아(물고기 그림은 모두 달라야 한다, sprites.test) 지느러미 테·몸 윤곽을 조금 바꿨다.
import type { Sprite } from './sprites.ts'

// 연준모치
const FISH_LAKE_MINNOW: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e2a22', b: '#8aa090', d: '#3a4a3a', w: '#eef0e8', f: '#7a8a7a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkk..k...',
    '..kbbbbbbbkkfk..',
    '.kWebbbbbbbbffk.',
    'kddddddddddddk..',
    '.kwwwwwwwwkkffk.',
    '..kkkkkkkk..kfk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 새미
const FISH_LADISLAVIA: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#222018', b: '#b0a080', d: '#5a4a30', w: '#f0e8d0', f: '#8a7a5a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkk..k...',
    '..kbbbbbbbkkfk..',
    '.kWebbbbbbbbffk.',
    'kbbbdbdbdbdbbk..',
    '.kwwwwwwwwkkffk.',
    '..kkkkkkkk..kfk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 돌고기
const FISH_PUNGTUNGIA: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e1a14', b: '#a08a60', d: '#2a2218', w: '#ece0c0', f: '#806a40' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '..kkkkkkkk..k...',
    '..kbbbbbbbkkfk..',
    '.kWebbbbbbbbffk.',
    'kddddddddddddk..',
    '.kwwwwwwwwkkffk.',
    '..kkkkkkkkk.kfk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 감돌고기
const FISH_BLACK_PUNGTUNGIA: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#141210', b: '#c0a878', d: '#1e1a14', w: '#f2e8d0', f: '#2a2218' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkk..k...',
    '..kbdbbdbbkkfk..',
    '.kWedbbdbbdbffk.',
    'kddddddddddddk..',
    '.kwwwwwwwwkkffk.',
    '..kkkkkkkk..kfk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 자가사리
const FISH_LIOBAGRUS: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#2a1a0e', B: '#b07a3a', b: '#c88a48', w: '#ecd0a0', m: '#e8c070', f: '#8a5a24' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '.......k........',
    '.....kkfkkk.....',
    '..kkkBBBBBBkk.k.',
    'mkWebbbbbbbbbkfk',
    'mmkbbbbbbbbbbffk',
    'm.kwwwwwwbbbbkfk',
    '..kkkkkkkkkkk.k.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 꾸구리
const FISH_KKUGURI: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e1e16', B: '#8a8a6a', b: '#aaa888', d: '#4a4a36', w: '#e0dcc0', f: '#7a7a5a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '...k.k.k.k......',
    '..kfkfkfkfk.....',
    '.kkBBBBBBBBk.k..',
    'kWebbdbbbdbbkfk.',
    'kbbbdbbbdbbdbffk',
    'kwwwwwwwwwwkkkfk',
    '.kkkkkkkkkkk..k.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 묵납자루
const FISH_DARK_BITTERLING: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a1420', B: '#6a5a80', b: '#4a3a60', v: '#2a1a3a', p: '#e0703a', w: '#d0c8e0' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '.....kkkk.......',
    '...kkpBBpkk.....',
    '..kWeBBbbbbk.kk.',
    '.kbbbbbbbbbbkbbk',
    'kbvvvvvvvvvvvbk.',
    '.kpppbbbbbbbbbbk',
    '..kkbbbbbbbbkkbk',
    '....kpkkpkkp..k.',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 돌상어
const FISH_ROCK_GUDGEON: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e1a14', B: '#9a8a6a', b: '#b8a888', d: '#5a4a34', w: '#ece0c8', f: '#7a6a4a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '...k.k.k.k......',
    '..kfkfkfkfk.....',
    '.kkBBBBBBBBk.k..',
    'kWebdbbdbbdbkfk.',
    'kbbbdbbdbbdbbffk',
    'kwwwwwwwwwwkkkfk',
    '.kkkkkkkkkkk..k.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 꺽저기
const FISH_KAWAMEBARI: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e2014', B: '#6a6a3a', b: '#8a8a52', d: '#4a4a2a', w: '#e0dcb8', f: '#6a6a3a' },
  rows: [
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkBBBBBkk....',
    '..kBBBBBBBBBk.k.',
    '.kWebdbbdbbdbkfk',
    'kbbbbdbbdbbdbffk',
    'kbbbbdbbdbbdbffk',
    '.kwwwwwwwwwwkkfk',
    '..kkwwwwwwkk..k.',
    '....kkkkkk......',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 어름치
const FISH_EOREUMCHI: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1e2420', B: '#7a8a80', b: '#a8b4a8', d: '#2a3430', w: '#eef0ea', f: '#6a7a70' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkk.....',
    '..kkBBBBBBBkk.k.',
    '.kBBBdBBdBBdBkfk',
    'kWebbbdbbdbbdffk',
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

// 무태장어
const FISH_MOTTLED_EEL: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a1810', B: '#8a7a3a', b: '#a8984a', d: '#3a3418', w: '#e0d8a8', m: '#cfae8a' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '.kkkkkBdBBBkkkk.',
    'kWebdbbbbdbbbdbk',
    'kwwwwwkkkkkwwwbk',
    '.kkkkk.....kkkk.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 세줄종개
const FISH_STRIPED_LOACH: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#201a10', b: '#d0b880', d: '#5a4420', w: '#f4ecd0', f: '#9a8050' },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkk..k...',
    '..kbbdbbdbkkfk..',
    '.kWebdbbdbbdffk.',
    'kddddddddddddk..',
    '.kwwwwwwwwkkffk.',
    '..kkkkkkkk..kfk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
}

// 달빛 어름치
const FISH_MOON_EOREUMCHI: Sprite = {
  w: 16,
  h: 16,
  palette: { e: '#0d0d0d', W: '#ffffff', k: '#1a2030', B: '#a8c0e0', b: '#dfe8f8', d: '#5a70a0', w: '#ffffff', f: '#8aa0c8', y: '#fff3a0' },
  rows: [
    '................',
    '................',
    '................',
    '..y...........y.',
    '....kkkkkkk.....',
    '..kkBBBBBBBkk.k.',
    '.kBBBdBBdBBdBkfk',
    'kWebbbdbbdbbdffk',
    'kbbbbbbbbbbbbffk',
    'kwwwwwwwwwwwkkfk',
    '.kkwwwwwwwwwk.k.',
    '...kkkkkkkkk....',
    '....y.......y...',
    '................',
    '................',
    '................',
  ],
}

/** 안개 계곡 어종 id(data.ts GORGE_SPECIES와 같은 순서) */
export const GORGE_FISH_IDS: readonly string[] = ['lake-minnow', 'ladislavia', 'pungtungia', 'black-pungtungia', 'liobagrus', 'kkuguri', 'dark-bitterling', 'rock-gudgeon', 'kawamebari', 'eoreumchi', 'mottled-eel', 'striped-loach', 'moon-eoreumchi']

/** SPRITES에 펼쳐 넣는 그림(키 fish-<id>) */
export const GORGE_FISH_ART: Record<string, Sprite> = {
  'fish-lake-minnow': FISH_LAKE_MINNOW,
  'fish-ladislavia': FISH_LADISLAVIA,
  'fish-pungtungia': FISH_PUNGTUNGIA,
  'fish-black-pungtungia': FISH_BLACK_PUNGTUNGIA,
  'fish-liobagrus': FISH_LIOBAGRUS,
  'fish-kkuguri': FISH_KKUGURI,
  'fish-dark-bitterling': FISH_DARK_BITTERLING,
  'fish-rock-gudgeon': FISH_ROCK_GUDGEON,
  'fish-kawamebari': FISH_KAWAMEBARI,
  'fish-eoreumchi': FISH_EOREUMCHI,
  'fish-mottled-eel': FISH_MOTTLED_EEL,
  'fish-striped-loach': FISH_STRIPED_LOACH,
  'fish-moon-eoreumchi': FISH_MOON_EOREUMCHI,
}
