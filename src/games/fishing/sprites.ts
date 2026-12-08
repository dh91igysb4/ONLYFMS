// 낚시 픽셀 스프라이트. 전부 자체 디자인이며 글자 하나가 픽셀 하나다('.' = 투명).
// 캔버스 내부 색은 theme 토큰 규칙의 승인된 예외(설계 §5)라 여기서 직접 정한다.
// 물고기는 머리가 왼쪽, 16×16 칸 가운데. 캐릭터는 16×24, 아래·위·옆(오른쪽) 세 방향이고 왼쪽은 flipX로 그린다.
// 마을 타일은 16×16(나무 16×32). 땅 타일은 칸을 꽉 채우고, 돌·울타리·나무는 배경이 투명해 땅 위에 얹는다.
// 마을회관 외관·실내 배경은 생성 파일 hallArt.ts(scripts/build-hall-art.py)에서 온다.

import { FISH_ART } from './fishArt.ts'
import { HALL_EXTERIOR, HALL_GALLERY, HALL_INTERIOR } from './hallArt.ts'
import { FARM_ART } from './farmArt.ts'
import { LIGHTHOUSE_ART } from './lighthouseArt.ts'
import { TOOL_ICONS } from './toolArt.ts'

export type Sprite = { w: number; h: number; rows: string[]; palette: Record<string, string> }

function sprite(palette: Record<string, string>, rows: string[]): Sprite {
  return { w: rows[0].length, h: rows.length, rows, palette }
}

// ── 캐릭터: 청록 비니 + 산호색 방울, 겨자색 바람막이, 남색 바지, 갈색 장화 ──
const PLAYER: Record<string, string> = {
  k: '#2a2135', // 외곽선
  e: '#2a2135', // 눈
  h: '#2f6b7c', // 비니
  H: '#58a3b0', // 비니 골
  p: '#f27d5e', // 방울
  c: '#efe6cc', // 비니 단
  a: '#6b4430', // 머리카락
  A: '#4e2f20', // 뒷머리 그늘
  s: '#f7cda8', // 피부
  S: '#dda17c', // 피부 그늘
  o: '#f39a8a', // 볼
  m: '#9c4f42', // 입
  j: '#eaa53c', // 바람막이
  J: '#bf7a25', // 바람막이 그늘
  z: '#fbf1d6', // 지퍼
  l: '#424a72', // 바지
  L: '#30365a', // 바지 그늘
  b: '#8a5638', // 장화
  r: '#c08a4c', // 낚싯대
  R: '#5a3a22', // 손잡이
  g: '#c9d1d8', // 릴
}

const PLAYER_IDLE = sprite(PLAYER, [
  '.......kk.......',
  '......kppk......',
  '.....kkppkk...r.',
  '....khhhhhhk..r.',
  '...khHhHhHhhk.r.',
  '...khhhhhhhhk.r.',
  '...kcccccccck.r.',
  '...kassssssak.r.',
  '...kssessessk.r.',
  '...ksossssosk.r.',
  '...ksssmmsssk.r.',
  '....kSssssSk..r.',
  '...kjjjzzjjjk.r.',
  '..kjjjjzzjjjjkr.',
  '..kJjjjzzjjjJkr.',
  '..kJjjjzzjjjJksk',
  '..ksJjjzzjjjJkR.',
  '...kjjjzzjjjk.R.',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...klllkklllk...',
  '...kLllkkLllk...',
  '..kbbbbkkbbbbk..',
  '..kkkkk..kkkkk..',
])

const PLAYER_CAST = sprite(PLAYER, [
  '.....rkk........',
  '......rpk.......',
  '.....kkrpkk.....',
  '....khhhrhhk....',
  '...khHhHhrhhk...',
  '...khhhhhhrhk...',
  '...kcccccccrk...',
  '...kassssssaRkk.',
  '...kseesseeskssk',
  '...ksossssoskSsk',
  '...ksssmmssskJk.',
  '....kSssssSkJk..',
  '...kjjjzzjjJjk..',
  '..kjjjjzzjjjjk..',
  '..kJjjjzzjjjJk..',
  '..kJjjjzzjjjJk..',
  '..ksJjjzzjjjJk..',
  '...kjjjzzjjjk...',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...klllkklllk...',
  '...kLllkkLllk...',
  '..kbbbbkkbbbbk..',
  '..kkkkk..kkkkk..',
])

const PLAYER_REEL = sprite(PLAYER, [
  '.......kk.......',
  '......kppk......',
  '.....kkppkk.....',
  '....khhhhhhk....',
  '...khHhHhHhhk...',
  '...khhhhhhhhk...',
  '...kcccccccck...',
  '...kassssssak...',
  '...kssessessk...',
  '...ksossssosk...',
  '...ksssmmsssk...',
  '....kSssssSk....',
  '...kjjjzzjjjk...',
  '..kjjjjzzjjjjk..',
  '..kJjjjzzjjjJk..',
  '..kJJjkssskJJk..',
  '..kjjksgRskjjk..',
  '...kjjjkkrkjk...',
  '...kJJJJJJrJk...',
  '...klllllllrk...',
  '...klllkklllrk..',
  '...kLllkkLllkr..',
  '..kbbbbkkbbbbkr.',
  '..kkkkk..kkkkk.r',
])

// ── 4방향 걷기·낚시 자세 ──
// 아래: 기존 정지 그림에 다리 교대 + 방울 흔들림. 위: 뒷모습(뒷머리, 등판 후드), 낚싯대는 왼손 쪽.
// 옆(오른쪽을 봄): 낚싯대를 등 뒤로 비스듬히 멘다. 걷기 0은 보폭(몸 1px 아래, 팔 앞), 1은 뒷발을 드는 순간.
// 낚싯대 끝(스프라이트 안 좌표): cast-up [3, 0], reel-up [14, 0], cast-side [0, 0], reel-side [15, 16].
const PLAYER_WALK_DOWN_0 = sprite(PLAYER, [
  '......kk........',
  '.....kppk.......',
  '.....kppkkk...r.',
  '....khhhhhhk..r.',
  '...khHhHhHhhk.r.',
  '...khhhhhhhhk.r.',
  '...kcccccccck.r.',
  '...kassssssak.r.',
  '...kssessessk.r.',
  '...ksossssosk.r.',
  '...ksssmmsssk.r.',
  '....kSssssSk..r.',
  '...kjjjzzjjjk.r.',
  '..kjjjjzzjjjjkr.',
  '..kJjjjzzjjjJkr.',
  '..kJjjjzzjjjJksk',
  '..ksJjjzzjjjJkR.',
  '...kjjjzzjjjk.R.',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...klllkklllk...',
  '...kLllkkbbbbk..',
  '..kbbbbkkkkkk...',
  '..kkkkk.........',
])

const PLAYER_WALK_DOWN_1 = sprite(PLAYER, [
  '........kk......',
  '.......kppk.....',
  '.....kkkppk...r.',
  '....khhhhhhk..r.',
  '...khHhHhHhhk.r.',
  '...khhhhhhhhk.r.',
  '...kcccccccck.r.',
  '...kassssssak.r.',
  '...kssessessk.r.',
  '...ksossssosk.r.',
  '...ksssmmsssk.r.',
  '....kSssssSk..r.',
  '...kjjjzzjjjk.r.',
  '..kjjjjzzjjjjkr.',
  '..kJjjjzzjjjJkr.',
  '..kJjjjzzjjjJksk',
  '..ksJjjzzjjjJkR.',
  '...kjjjzzjjjk.R.',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...klllkklllk...',
  '..kbbbbkkLllk...',
  '...kkkkkkbbbbk..',
  '.........kkkkk..',
])

const PLAYER_IDLE_UP = sprite(PLAYER, [
  '.......kk.......',
  '......kppk......',
  '.r...kkppkk.....',
  '.r..khhhhhhk....',
  '.r.khhHhHhHhk...',
  '.r.khhhhhhhhk...',
  '.r.kcccccccck...',
  '.r.kaaaaaaaak...',
  '.r.kaaaaaaaak...',
  '.r.kAaaaaaaAk...',
  '.r.ksAaaaaAsk...',
  '.r..kSAAAASk....',
  '.r.kjJJJJJJjk...',
  '.rkjjJjjjjJjjk..',
  '.rkJjjJJJJjjJk..',
  'kskJjjjjjjjjJk..',
  '.RkJjjjjjjjJsk..',
  '.R.kjjjjjjjjk...',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...klllkklllk...',
  '...kLllkkLllk...',
  '..kbbbbkkbbbbk..',
  '..kkkkk..kkkkk..',
])

const PLAYER_WALK_UP_0 = sprite(PLAYER, [
  '........kk......',
  '.......kppk.....',
  '.r...kkkppk.....',
  '.r..khhhhhhk....',
  '.r.khhHhHhHhk...',
  '.r.khhhhhhhhk...',
  '.r.kcccccccck...',
  '.r.kaaaaaaaak...',
  '.r.kaaaaaaaak...',
  '.r.kAaaaaaaAk...',
  '.r.ksAaaaaAsk...',
  '.r..kSAAAASk....',
  '.r.kjJJJJJJjk...',
  '.rkjjJjjjjJjjk..',
  '.rkJjjJJJJjjJk..',
  'kskJjjjjjjjjJk..',
  '.RkJjjjjjjjJsk..',
  '.R.kjjjjjjjjk...',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...klllkklllk...',
  '...kLllkkbbbbk..',
  '..kbbbbkkkkkk...',
  '..kkkkk.........',
])

const PLAYER_WALK_UP_1 = sprite(PLAYER, [
  '......kk........',
  '.....kppk.......',
  '.r...kppkkk.....',
  '.r..khhhhhhk....',
  '.r.khhHhHhHhk...',
  '.r.khhhhhhhhk...',
  '.r.kcccccccck...',
  '.r.kaaaaaaaak...',
  '.r.kaaaaaaaak...',
  '.r.kAaaaaaaAk...',
  '.r.ksAaaaaAsk...',
  '.r..kSAAAASk....',
  '.r.kjJJJJJJjk...',
  '.rkjjJjjjjJjjk..',
  '.rkJjjJJJJjjJk..',
  'kskJjjjjjjjjJk..',
  '.RkJjjjjjjjJsk..',
  '.R.kjjjjjjjjk...',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...klllkklllk...',
  '..kbbbbkkLllk...',
  '...kkkkkkbbbbk..',
  '.........kkkkk..',
])

const PLAYER_IDLE_SIDE = sprite(PLAYER, [
  '.......kk.......',
  'r.....kppk......',
  '.r...kkppkk.....',
  '.r..khhhhhhk....',
  '.r.khhHhHhHhk...',
  '..rkhhhhhhhhk...',
  '..rkcccccccck...',
  '..rkaaaassssk...',
  '..rkaaSsssesk...',
  '..rkaaSssosssk..',
  '..rkaassssmsk...',
  '...rkaSsssSk....',
  '...rkjjjjjjk....',
  '...kjJjjJjjzk...',
  '...kjJjjJjjzk...',
  '...kjJjjJjjzk...',
  '...kjJjjJjjzk...',
  '...kjJssJjjzk...',
  '...RkJkkJJJk....',
  '...Rkllllllk....',
  '....kllllllk....',
  '....kLllllLk....',
  '....kbbbbbbbk...',
  '....kkkkkkkkk...',
])

const PLAYER_WALK_SIDE_0 = sprite(PLAYER, [
  '................',
  '.......kk.......',
  'r.....kppk......',
  '.r...kkppkk.....',
  '.r..khhhhhhk....',
  '.r.khhHhHhHhk...',
  '..rkhhhhhhhhk...',
  '..rkcccccccck...',
  '..rkaaaassssk...',
  '..rkaaSsssesk...',
  '..rkaaSssosssk..',
  '..rkaassssmsk...',
  '...rkaSsssSk....',
  '...rkjjjjjjk....',
  '...kjjjjjjjzk...',
  '...kjjjJjjjzk...',
  '...kjjjjJjjzk...',
  '...kjjjjjJszk...',
  '...RkJJJJJskk...',
  '...Rklllllllk...',
  '...klllkkkllk...',
  '..kLllk..kLllk..',
  '.kbbbbk..kbbbbk.',
  '.kkkkk...kkkkkk.',
])

const PLAYER_WALK_SIDE_1 = sprite(PLAYER, [
  '.......kk.......',
  'r.....kppk......',
  '.r...kkppkk.....',
  '.r..khhhhhhk....',
  '.r.khhHhHhHhk...',
  '..rkhhhhhhhhk...',
  '..rkcccccccck...',
  '..rkaaaassssk...',
  '..rkaaSsssesk...',
  '..rkaaSssosssk..',
  '..rkaassssmsk...',
  '...rkaSsssSk....',
  '...rkjjjjjjk....',
  '...kjjjjjjjzk...',
  '...kjJjjjjjzk...',
  '...kJjjjjjjzk...',
  '..ksJjjjjjjzk...',
  '...kkjjjjjjzk...',
  '....kJJJJJJk....',
  '...kkllllllk....',
  '..kbblllllk.....',
  '..kkbkLllLk.....',
  '....kkbbbbbk....',
  '.....kkkkkkk....',
])

const PLAYER_CAST_UP = sprite(PLAYER, [
  '...r............',
  '....r..kk.......',
  '.....rkppk......',
  '.....kkrpkk.....',
  '....khhhrhhk....',
  '...khhHhHrHhk...',
  '...khhhhhhrhk...',
  '...kcccccccRk...',
  '...kaaaaaaaRsk..',
  '...kaaaaaaaksk..',
  '...kAaaaaaaAkJk.',
  '...ksAaaaaAskJk.',
  '....kSAAAASkjJk.',
  '...kjJJJJJJjJk..',
  '..kjjJjjjjJjjk..',
  '..kJjjJJJJjjJk..',
  '..kJjjjjjjjjJk..',
  '..ksjjjjjjjJk...',
  '...kjjjjjjjjk...',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...kLllkkLllk...',
  '..kbbbbkkbbbbk..',
  '..kkkkk..kkkkk..',
])

const PLAYER_REEL_UP = sprite(PLAYER, [
  '.......kk.....r.',
  '......kppk...r..',
  '.....kkppkk.r...',
  '....khhhhhhkr...',
  '...khhHhHhHrk...',
  '...khhhhhhhrk...',
  '...kcccccccck...',
  '...kaaaaaaaak...',
  '...kaaaaaaaak...',
  '...kAaaaaaaAk...',
  '...ksAaaaaAsk...',
  '....kSAAAASk....',
  '...kjJJJJJJjk...',
  '..kjjJjjjjJjjk..',
  '..kJjjJJJJjjJkk.',
  '..kJjjjjjjjjkgsk',
  '..kJjjjjjjjjJkk.',
  '...kjjjjjjjjk...',
  '...kJJJJJJJJk...',
  '...kllllllllk...',
  '...klllkklllk...',
  '...kLllkkLllk...',
  '..kbbbbkkbbbbk..',
  '..kkkkk..kkkkk..',
])

const PLAYER_CAST_SIDE = sprite(PLAYER, [
  'r.....k.........',
  '.r...kpk........',
  '..r.kkppkkk.....',
  '...rkhhhhhhk....',
  '...rRhHhHhHhk...',
  '...kRsshhhhhk...',
  '...kssscccccck..',
  '...kJsaassssk...',
  '...kJkaSsesk....',
  '...kJkaSsosssk..',
  '...kjkassssmk...',
  '...kjkaSsssSk...',
  '...kjjkjjjjk....',
  '...kjjjjjjjzk...',
  '...kjjjjjjjzk...',
  '...kjjjjjjjzk...',
  '...kjjjjjjjzk...',
  '...kjjjjjjjzk...',
  '....kJJJJJJk....',
  '....kllllllk....',
  '...klllkklllk...',
  '...kLllk.kLllk..',
  '..kbbbbk.kbbbbk.',
  '..kkkkk..kkkkkk.',
])

const PLAYER_REEL_SIDE = sprite(PLAYER, [
  '.......kk.......',
  '......kppk......',
  '.....kkppkk.....',
  '....khhhhhhk....',
  '...khhHhHhHhk...',
  '...khhhhhhhhk...',
  '...kcccccccck...',
  '...kaaaassssk...',
  '...kaaSsssesk...',
  '...kaaSssosssk..',
  '...kaassssmsk...',
  '....kaSsssSk....',
  '....kjjjjjjk....',
  '...kjjjjjjjzk...',
  '...kjjJJJJkkk...',
  '...kjjjjksgsRrr.',
  '...kjjjjjkkkk..r',
  '...kjjjjjjjzk...',
  '....kJJJJJJk....',
  '....kllllllk....',
  '...klllkklllk...',
  '...kLllk.kLllk..',
  '..kbbbbk.kbbbbk.',
  '..kkkkk..kkkkkk.',
])

// ── 물: 2프레임, 가장자리끼리 이어진다 ──
const WATER: Record<string, string> = {
  a: '#2f7fb5', // 바탕
  d: '#2a72a5', // 깊은 결
  b: '#4c9dd1', // 물결 몸
  c: '#a6dcf2', // 물결 마루
}

const WATER_0 = sprite(WATER, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaadda',
  'aaacccaaaaaaaaaa',
  'aabaaabaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaddaaaaaaa',
  'aaaaaaaaaaaccaaa',
  'aaaaaaaaaabaabaa',
  'aaaaaaaaaaaaaaaa',
  'adaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaccaaaaaaaaa',
  'aaaabaabaaaaadaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])

const WATER_1 = sprite(WATER, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaada',
  'aaaaaaaaaaaaaaaa',
  'aaaacccaaaaaaaaa',
  'aaabaaabaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaddaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaacccaa',
  'aaaaaaaaaabaaaba',
  'aaaaaaaaaaaaaaaa',
  'aadaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaacaaaaaaaaa',
  'aaaaabaabaaaaaaa',
  'aaaaaaaaaaaaadaa',
])

// ── 부두: 가로 판자 두 장 + 장선 못, 둥근 기둥 ──
const WOOD: Record<string, string> = {
  n: '#3b2a22', // 틈·못
  U: '#e2b07a', // 판자 윗면 밝은 줄
  u: '#c8925a', // 판자
  g: '#a8723f', // 나뭇결
  G: '#86562f', // 판자 아래 그늘
  k: '#3b2a22',
  c: '#d8eef8', // 물거품
  w: '#2f7fb5', // 기둥 둘레 물
}

const PIER_PLANK = sprite(WOOD, [
  'UUUUUUUUUUUUUUUU',
  'unuuuuuuuuuuuunu',
  'uuuugggguuuuuuuu',
  'uuuuuuuuuuuggguu',
  'uuuuuuuuuuuuuuuu',
  'unuuuuggguuuuunu',
  'GGGGGGGGGGGGGGGG',
  'nnnnnnnnnnnnnnnn',
  'UUUUUUUUUUUUUUUU',
  'unuuuuuuuuuuuunu',
  'uuuuuuuuuggguuuu',
  'uugggguuuuuuuuuu',
  'uuuuuuuuuuuuuuuu',
  'unuuuuuuuuggguun',
  'GGGGGGGGGGGGGGGG',
  'nnnnnnnnnnnnnnnn',
])

const PIER_POST = sprite(WOOD, [
  '..kkkk..',
  '.kuuuuk.',
  'kuUUUUuk',
  'kuUggUuk',
  'kuUUUUuk',
  'kGuuuuGk',
  'kGGgGGGk',
  'kGgGGgGk',
  'kGGGgGGk',
  'kGGGGGGk',
  'ckkkkkkc',
  '.cccccc.',
])

// ── 찌·느낌표·물보라 ──
const BOBBER = sprite(
  { k: '#2a2135', y: '#ffe066', r: '#e8473c', R: '#ff7d6b', w: '#f7f3ea', W: '#cfc8bb' },
  [
    '...k...',
    '...y...',
    '..kkk..',
    '.kRrrk.',
    'kRrrrrk',
    'kwwwwwk',
    'kwwwwWk',
    '.kwwWk.',
    '..kkk..',
  ],
)

const BANG = sprite({ k: '#2a2135', y: '#ffd23f', Y: '#fff3b0' }, [
  '.kkk.',
  'kyYyk',
  'kyYyk',
  'kyyyk',
  'kyyyk',
  '.kyk.',
  '.kyk.',
  '..k..',
  '.kkk.',
  '.kyk.',
  '.kkk.',
])

const SPLASH = sprite({ w: '#ffffff', c: '#bfe6f7' }, [
  '.w.....w.',
  '..c.w.c..',
  'w..c.c..w',
  '.cc...cc.',
  'c.......c',
])

const SWEAT = sprite({ k: '#2a2135', b: '#8fd3ff', w: '#ffffff' }, ['.k.', 'kbk', 'kwb', '.k.'])

const SPARKLE = sprite({ y: '#fff3b0', w: '#ffffff' }, ['..y..', '..w..', 'ywwwy', '..w..', '..y..'])

// 물속을 지나가는 물고기 그림자(배경 장식)
const FISH_SHADOW = sprite({ s: '#276b9d' }, [
  '...ssss...',
  '.sssssss.s',
  'ssssssssss',
  '.sssssss.s',
  '...ssss...',
])

// 물 위로 솟은 바위(배경 장식)
const ROCK = sprite(
  { k: '#26303a', G: '#b3bfc6', g: '#8796a0', d: '#5d6b76', m: '#79a35e', c: '#e9f6fb', w: '#a6dcf2' },
  [
    '....kkkkk.....',
    '..kkGGGGgkk...',
    '.kGGGggGggdk..',
    'kGGgmggggddk..',
    'kgggmmggdddkk.',
    'kdggggddddddk.',
    '.kddddddddkk..',
    'ccckkkkkkkccc.',
    '.wcccw.cccw...',
  ],
)

// 바 트랙 위 물고기 아이콘: 초록 바 위에서도 보이게 밝은 몸 + 진한 외곽선
const TRACK_FISH = sprite({ k: '#2a2135', o: '#ff9f43', O: '#ffd08a', e: '#2a2135' }, [
  '..kkkk..k',
  '.kOOOOkkk',
  'kOeOoookk',
  'koooookok',
  '.kooookkk',
  '..kkkk..k',
])

// ── 물고기 12종 ──
const FISH_ANCHOVY = sprite(
  { k: '#1c2a3a', b: '#3f6e9c', t: '#8fb4d0', s: '#c9d6e0', w: '#f1f6f9', e: '#0d1620', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '.............k..',
    '...kkkkkkk..kbk.',
    '..kbbbbbbbkkbbk.',
    '.kWebbbbbbbbbbk.',
    'kstttttttttttk..',
    '.kwwwwwwwwkkbbk.',
    '..kkkkkkkk..kbk.',
    '.............k..',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_GOBY = sprite(
  { k: '#2e2418', b: '#a38a5e', d: '#5f4a2f', w: '#eadfc4', y: '#c9ad78', e: '#111111', W: '#ffffff', m: '#4a3a26', t: '#d8bf8a', T: '#9c8358' },
  [
    '................',
    '................',
    '................',
    '..kk.kk.........',
    '.kWekWek.kkk.k..',
    'kbbbbbbbkyyyktk.',
    'kbbbbdbbbbdbbttk',
    'kmbbdbbbbdbbbTtk',
    'kwwwbbdbbbdbbttk',
    '.kwwyywwwwbbktk.',
    '..kyyykkkkkk.k..',
    '...kkk..........',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_HORSE_MACKEREL = sprite(
  { k: '#1e2b2a', g: '#5f857c', G: '#86a89d', s: '#c9d5d2', y: '#d9c66b', d: '#3c524d', w: '#eef3f1', e: '#0b1110', W: '#ffffff', x: '#1a2422' },
  [
    '................',
    '................',
    '..............k.',
    '...kkkkkk....kgk',
    '..kggggggkkk.kgk',
    '.kggggggggggkggk',
    'kWeGGGGGGGGGggk.',
    'ksxdddddyyyydgk.',
    'kssssssssdddggk.',
    '.kwwwwwwwwwkkggk',
    '..kwwwwwwkk..kgk',
    '...kkkkkk....kgk',
    '..............k.',
    '................',
    '................',
    '................',
  ],
)

const FISH_MACKEREL = sprite(
  { k: '#14262a', g: '#2f8a86', G: '#56b3a8', x: '#122224', s: '#d3dde0', w: '#f4f7f8', e: '#0a0f10', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '..............k.',
    '....kkkkkk...kgk',
    '..kkgxgxgxkk.kgk',
    '.kgxggxggxgxkggk',
    'kWexgGxgGxgxggk.',
    'ksssssssssssgk..',
    '.kwwwwwwwwwwggk.',
    '..kkwwwwwwkkkggk',
    '....kkkkkk...kgk',
    '..............k.',
    '................',
    '................',
    '................',
  ],
)

const FISH_MULLET = sprite(
  { k: '#22272c', g: '#5e6b76', G: '#7f8d98', l: '#4b5660', s: '#b9c3ca', w: '#e6ebee', e: '#0b0d0f', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '.....k..k.......',
    '...kkgkkgkk...k.',
    '..kggggggggk.kgk',
    '.kgGGGGGGGGgkggk',
    'kWelllllllllGgk.',
    'kssssssssssssgk.',
    '.klllllllllllggk',
    '..kwwwwwwwwkkggk',
    '...kkkkkkkk..kgk',
    '..............k.',
    '................',
    '................',
    '................',
  ],
)

const FISH_ROCKFISH = sprite(
  { k: '#15161a', b: '#3d4048', B: '#5a5e68', d: '#26282e', s: '#8d919b', W: '#ffffff', E: '#111111', r: '#9a4b4b', m: '#1e1f24', t: '#5a5e68' },
  [
    '................',
    '................',
    '....k.k.k.k.....',
    '...kdkdkdkdk....',
    '..kdBdBdBdBdkk..',
    '.kbbbbbbbbbbktk.',
    'kbWEbbdbbBbbkttk',
    'kbEEbdbbbbdbbttk',
    'kmbbbbbbdbbbbttk',
    'kmrbbBbbbbdbbttk',
    'kbsssbbbbdbbkttk',
    '.kssssssbbbkktk.',
    '..ksssssskk..k..',
    '...kkkkkk.......',
    '................',
    '................',
  ],
)

const FISH_FLOUNDER = sprite(
  { k: '#2b2219', b: '#8c7150', B: '#a88b66', d: '#5b4630', f: '#c4a77c', W: '#ffffff', e: '#111111', t: '#7a6044' },
  [
    '................',
    '................',
    '....kkkkkkkk....',
    '..kkffffffffkk..',
    '.kffbbbbbbbbffk.',
    'kfbWebbdbbbBbfk.',
    'kfbbbbBbbbdbbftk',
    'kfWebbbbdbbBbftk',
    'kfbbdbbbbbbbdftk',
    'kfbBbbbdbbbbbftk',
    '.kfbbbdbbbBbfkk.',
    '..kffbbbbbbffk..',
    '...kkffffffkk...',
    '.....kkkkkk.....',
    '................',
    '................',
  ],
)

const FISH_SQUID = sprite(
  { k: '#3a1f2a', p: '#f1d9d6', P: '#f8eae7', r: '#d47a7a', R: '#b2555e', e: '#1a1a1a', w: '#ffffff' },
  [
    '.......kk.......',
    '.....kkppkk.....',
    '....kpPPPppk....',
    '...kppPrPpppk...',
    '..kkppPpprpkkk..',
    '..k.kpprpppk.k..',
    '.....kpppPpk....',
    '.....kprpppk....',
    '.....kppprpk....',
    '.....kweppewk...',
    '.....kpppppk....',
    '....krkrkrkrk...',
    '....kr.rkr.rk...',
    '...kr..rkr..rk..',
    '...kk.kr.rk.kk..',
    '......kk.kk.....',
  ],
)

const FISH_RED_SEABREAM = sprite(
  { k: '#3a1520', r: '#e2626b', R: '#f08e8f', d: '#b23d4c', b: '#5fc4e8', s: '#f6c1bd', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '......kkk.......',
    '....kkrrrkk...k.',
    '...krRRRRrrkkkrk',
    '..krRRbRRRRrrkrk',
    '.krRRRRRbRRRrrrk',
    'krWeRRRRRRbRrrk.',
    'krRRRbRRRRRRrrk.',
    '.krRRRRRbRRrrrrk',
    '..ksssssssssrkrk',
    '...ksssssssskkrk',
    '....kksssskk..k.',
    '......kkkk......',
    '................',
    '................',
  ],
)

const FISH_SEABASS = sprite(
  { k: '#1b2128', g: '#4f6170', G: '#76889a', d: '#1e252c', s: '#c8d1d8', w: '#eef2f5', e: '#0b0d10', W: '#ffffff', x: '#1e252c', m: '#2a3138', j: '#c8d1d8' },
  [
    '................',
    '................',
    '................',
    '....k.k.k.......',
    '...kdkdkdkkk..k.',
    '..kdddddkgggkkgk',
    '.kgggxggggxgkggk',
    'kWeGGGGxGGGGGgk.',
    'kmmsssssssssgk..',
    'kjwwwwwwwwwwggk.',
    '.kwwwwwwwwwkkggk',
    '..kkkkkkkkk..kgk',
    '..............k.',
    '................',
    '................',
    '................',
  ],
)

const FISH_YELLOWTAIL = sprite(
  { k: '#14202e', b: '#355c86', B: '#5583b0', y: '#f2cc3d', s: '#d4dde6', w: '#f4f7fa', e: '#0a0f15', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '..............k.',
    '....kkkkkk...kyk',
    '..kkbbbbbbkk.kyk',
    '.kbbBBBBBBbbkyyk',
    'kWeyyyyyyyyyyyk.',
    'ksssssssssssyk..',
    '.kwwwwwwwwwwyyk.',
    '..kkwwwwwwkkkyyk',
    '....kkkkkk...kyk',
    '..............k.',
    '................',
    '................',
    '................',
  ],
)

const FISH_GROUPER = sprite(
  { k: '#1d1414', b: '#6e4a3f', B: '#8d6455', d: '#45302a', f: '#a07a5a', w: '#e8d6c4', W: '#ffffff', E: '#111111', m: '#c58f7a' },
  [
    '................',
    '...k.k.k.k......',
    '..kdkdkdkdk.....',
    '.kdbdbdbdbdk.k..',
    '.kbbbbbbbbbbkfk.',
    'kbWEbddbbbddkffk',
    'kbEEbddbBbddbffk',
    'kmbbbddbbbddbffk',
    'kmmbBddbbbddbffk',
    'kmbbbddbBbddbffk',
    '.kwwbddbbbddkffk',
    '..kwwwwwwbbbkfk.',
    '...kkwwwwkkk.k..',
    '.....kkkk.......',
    '................',
    '................',
  ],
)

// ── 새 물고기 4종(밤·비 날씨에 나오는 것들) ──
const FISH_HAIRTAIL = sprite(
  { k: '#2b3a48', s: '#c9d8e2', S: '#eef4f8', t: '#8fa8ba', f: '#a9c0d0', e: '#0d1620', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '...fffffffffff..',
    '..kkkkkkkkkkkkk.',
    '.kSWeSssssssssk.',
    'kSSSSsssssssstkk',
    '.kttttttttttkk..',
    '..kkkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_CONGER = sprite(
  { k: '#2a1d14', b: '#7a5a3a', B: '#a07c54', d: '#4d3822', m: '#d9a98a', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.kkkk...........',
    'kBWebkkkkkkkk...',
    'kmbbbBBBBBBBbkk.',
    'kmmbbbbbbbbbbddk',
    '.kkbbddddddbbdk.',
    '...kkkkkkkkkkk..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_PUFFERFISH = sprite(
  { k: '#2a2a1c', b: '#d9a441', B: '#f0c869', d: '#8a6a2a', f: '#c4873a', w: '#f6efd0', m: '#e8907a', e: '#111111', W: '#ffffff' },
  [
    '................',
    '......k..k......',
    '.....kkkkkk.....',
    '...kkBBBBBBkk...',
    '..kBBBbbbdbbbk..',
    '.kBBbbbbbbbbbbk.',
    'kbbWebbbbdbbbkff',
    'kmbbbbbbbbbbbkff',
    '.kwwbbbbbddbbkf.',
    '.kwwwwwwwwwwwk..',
    '..kkwwwwwwwkk...',
    '....kkkkkkk.....',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_OCTOPUS = sprite(
  { k: '#3a1f2e', b: '#b8485a', B: '#d9697a', d: '#8a2f45', e: '#111111', W: '#ffffff' },
  [
    '................',
    '.....kkkkkk.....',
    '...kkBBBBBBkk...',
    '..kBBBbbbbbbbk..',
    '.kBBbbbbbbbbbbk.',
    '.kbbbbbbbdbbbbk.',
    '.kbWebbbbbbeWbk.',
    '.kbbbbbbbbbbbbk.',
    '..kbbbddbbddbk..',
    '.kbkbbkbbkbbkbk.',
    'kbk.kbk..kbk.kbk',
    'kk...k....k...kk',
    '................',
    '................',
    '................',
    '................',
  ],
)

// ── 강·숲 물고기 17종 ──
const FISH_PALE_CHUB = sprite(
  { k: '#1f2b3a', b: '#6f8fa8', s: '#b9ccd8', S: '#e6eef3', p: '#ee7f9a', f: '#e3a4b3', w: '#f3f6f8', e: '#0d1620', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '.............k..',
    '...kkkkkkk..kfk.',
    '..kbbbbbbbkkffk.',
    '.kWebbbbbbbbffk.',
    'kSsppppppppppk..',
    '.kwwwwwwwwkkffk.',
    '..kkkkkkkk..kfk.',
    '.............k..',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_DARK_CHUB = sprite(
  { k: '#262a1c', b: '#8a8a5a', d: '#23251a', s: '#c4c9ba', w: '#e6e8d6', f: '#c9b27a', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkkk..k..',
    '..kbbbdbbdbkkfk.',
    '.kWebbbdbbdbbffk',
    'kssbbbdbbdbbkfk.',
    '.kwwwwdwwdwwkfk.',
    '..kkkkkkkkkk.k..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_SKIN_CARP = sprite(
  { k: '#2a3038', g: '#8f9aa6', G: '#b8c2cc', d: '#5f6b78', w: '#dfe5ea', f: '#9aa6b3', m: '#d9a98a', e: '#0d1117', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkkkk..k.',
    '..kGGgggggggkkfk',
    '.kGWegggdgggdffk',
    'kGGGggggggggkkfk',
    'kmkwwwwwwwwwk.k.',
    '.kkkkkkkkkkk..k.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_AUCHA_PERCH = sprite(
  { k: '#2a1d14', b: '#7a5a3a', B: '#9c7a52', d: '#4d3822', w: '#f4ecd8', n: '#4a7fd0', f: '#9a7a52', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '....k.k.k.k.....',
    '...kdkdkdkdk..k.',
    '..kbbbBBbbbbkkfk',
    '.kbWebwbbwbbbffk',
    'kbbbnnbbbwbbbkfk',
    'kbbbnbwbbbwbbkfk',
    '.kwwwwwwwwwwk.k.',
    '..kkkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_SWEETFISH = sprite(
  { k: '#2b3a2a', b: '#7da06a', B: '#a8c48c', s: '#d6e3cc', y: '#f2c43a', Y: '#ffe27a', w: '#f4f6ec', e: '#0d160d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '..........yy....',
    '..kkkkkkkkkkk.k.',
    '.kbbbbbbbbbbkkyk',
    'kWebBBBbbbbbbkYk',
    'kssyysssssssykk.',
    '.kwwwwwwwwwwkyk.',
    '..kkkkkkkkkk..k.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_CATFISH = sprite(
  { k: '#1e1e22', b: '#5a5a62', B: '#7a7a84', d: '#3a3a42', w: '#c9c9c0', f: '#4a4a52', m: '#e0d6b0', e: '#e8e8e8', E: '#0a0a0a' },
  [
    '................',
    '................',
    '................',
    '.......kkkkk....',
    '..kkkkkkbbbbkk..',
    '.kbbbbbbbbbbbbkk',
    'mmkEebbbBBbbbbfk',
    'mkbbbbbbbbbbbbfk',
    'mmkbbbbbbbbbkkfk',
    'mkkwwwwwwwwwk.k.',
    '..kkkkkkkkkkk...',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_MANDARIN_FISH = sprite(
  { k: '#2a2010', b: '#c9a04a', B: '#e0bd6a', d: '#4a3418', w: '#efe0b0', f: '#b88a3a', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '....k.k.k.k.....',
    '...kfkfkfkfk..k.',
    '.kkbbbdbbdbbkkfk',
    'kBWebdbbdbbdbffk',
    'kBBbbbdbbdbbbkfk',
    'kkwwwbbbbbbbkkfk',
    '.kwwwwwwwwwkk.k.',
    '..kkkkkkkkk..k..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_EEL = sprite(
  { k: '#1a1d1c', b: '#4d5a52', B: '#6f7f74', w: '#d8d9b8', m: '#cfae8a', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '.kkkkkbbBBbkkkk.',
    'kWebbbbBbbbbbbbk',
    'kmwwwwkkkkkwwwbk',
    '.kkkkk.....kkkk.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_GOLDEN_MANDARIN = sprite(
  { k: '#3a2a08', b: '#ffc933', B: '#ffe27a', d: '#d9981a', w: '#fff3b0', f: '#ffb000', Y: '#fffbe0', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '..Y.............',
    '.YWY............',
    '..Y.k.k.k.k.....',
    '...kfkfkfkfk..k.',
    '.kkbbBdbbdbbkkfk',
    'kBWebdbbdbbdbffk',
    'kBBbbBdbbdbbbkfk',
    'kkwwwbbbbbBbkkfk',
    '.kwwwwwwwwwkk.k.',
    '..kkkkkkkkk..k..',
    '.............Y..',
    '............YWY.',
    '.............Y..',
    '................',
    '................',
  ],
)

const FISH_CRUCIAN = sprite(
  { k: '#2e2512', b: '#a88a4a', B: '#c4a862', d: '#6f5a2c', w: '#e0d3a0', f: '#8f7438', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '....kkkkkk......',
    '..kkbbBBbbkk.k..',
    '.kbbBBBBbbbbkkfk',
    'kWebbBBbdbbdbffk',
    'kbbbdbbbbdbbbffk',
    'kbbbbbdbbbbbkkfk',
    '.kwwwwwwwwwwk.k.',
    '..kkwwwwwwkk....',
    '....kkkkkk......',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_CARP = sprite(
  { k: '#3a2410', b: '#b8873a', B: '#d9a850', d: '#8a5a24', w: '#ecd8a8', f: '#c4622a', m: '#f0d070', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '....kkkkkkkk....',
    '..kkBBBBBBBBk.k.',
    '.kbbdbbdbbdbkkfk',
    'kWebbdbbdbbdbffk',
    'kbbdbbdbbdbbbffk',
    'mmkbbdbbdbbdbkfk',
    'm.kbdbbdbbdbbkkk',
    '..kkwwwwwwwwk.k.',
    '....kkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_BLUEGILL = sprite(
  { k: '#243020', b: '#6e8f5a', d: '#3f5a3a', y: '#e8a23c', n: '#1f2a6e', f: '#9aa060', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '....k.k.k.k.....',
    '...kfkfkfkfk....',
    '..kbbbbbbbbbk.k.',
    '.kbbdbbdbbdbkkfk',
    'kbWebbdbbdbbbffk',
    'kbbbbbdbbdbbbkfk',
    'kbbnnbbbbbbbbkfk',
    'kyynnbbbbbbbkkfk',
    '.kyyyyyyyybbk.k.',
    '..kkyyyyyykk....',
    '....kkkkkk......',
    '................',
    '................',
    '................',
  ],
)

const FISH_LOACH = sprite(
  { k: '#2e2214', b: '#8a6a40', d: '#4f3a20', w: '#d9c9a0', m: '#e0c690', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.kkkkkkkkkkkk...',
    'kWebbdbbdbbbbkk.',
    'kkbbbbbbbbbdbbkk',
    'mkwwwwwwwwwwwbbk',
    'm.kkkkkkkkkkkkk.',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_SNAKEHEAD = sprite(
  { k: '#1e2412', b: '#5f6b3a', B: '#7d8a4a', d: '#2c3318', w: '#c9c79a', f: '#4a5230', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '...fffffffffff..',
    '.kkkkkkkkkkkkkk.',
    'kBBbbddbbddbbbkf',
    'kWebbbddbbddbbkf',
    'kbbbbbbddbbddbkf',
    'kkwwbddbbddbbkkf',
    '.kkwwwwwwwwwwkk.',
    '..kkkkkkkkkkk...',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_STREAM_MINNOW = sprite(
  { k: '#2e2416', b: '#8a7050', d: '#4a3820', w: '#d9cba8', f: '#9a7e58', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkkk.k...',
    '..kbbdbbdbbkfk..',
    '.kWebbbdbbbbffk.',
    '.kbbbdbbbdbbkfk.',
    '..kwwwwwwwwkkk..',
    '...kkkkkkkk.....',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_LENOK = sprite(
  { k: '#2a2e22', b: '#8a9a78', B: '#aab896', r: '#d63a3a', R: '#ef6a5a', w: '#e8ecd8', f: '#c9604a', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '....kkkkkkkk..k.',
    '..kkbbbbrbbrkkfk',
    '.kbbbBBbbbbbbffk',
    'kbRWeRbbrbbrbffk',
    'kbbRRbbbbbbbbkfk',
    'kkwwbbrbbrbbkkfk',
    '.kwwwwwwwwwwk.k.',
    '..kkkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_CENTURY_SNAKEHEAD = sprite(
  { k: '#10140a', b: '#343c26', B: '#4a5532', d: '#1a1f10', w: '#8f9470', f: '#2a3020', g: '#6fae4a', S: '#c9c4a8', e: '#0d0d0d', W: '#d8d8c0' },
  [
    '................',
    '................',
    '...fffffffffff..',
    '..kkkkkkkkkkkk..',
    '.kBBbbddbbddbkkf',
    'kBWebbgddbbddgkf',
    'kbbbbbbddbSbddkf',
    'kbbSbbgbddbbbkff',
    'kkbbbddbSbddbkkf',
    '.kwwbbbbbSbbbkkf',
    '..kwwwwwwwwwkk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
    '................',
    '................',
  ],
)

// ── 산 호수 물고기 8종 ──
const FISH_RAINBOW_TROUT = sprite(
  { k: '#22301f', b: '#6f8a4a', B: '#8fa866', d: '#2a2c1c', p: '#e8708a', P: '#f5a3b4', w: '#eef0e0', f: '#7a8a52', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkkk....',
    '..kkbdbbbdbbkk.k',
    '.kbbbbBdbbbbdkkf',
    'kWebdbBBbbdbbbff',
    'kbPPpPPpPPpPPpkf',
    'kkwwwwdwwwwdwkkf',
    '.kkwwwwwwwwwkk.k',
    '...kkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_LARGEMOUTH_BASS = sprite(
  { k: '#1c2a16', b: '#5f8a3a', B: '#86b05a', d: '#2c4220', w: '#e4ecc8', m: '#c9d6a0', r: '#a8495a', f: '#6a8a42', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '.....k.k.k.k....',
    '...kkfkfkfkfk...',
    '..kBBBBBBBbbbk.k',
    '.kBWeBbbbbbbbkkf',
    'kkbbbbbbbbbbbbff',
    'rrkddddddddddbff',
    'kkmdbbdbbdbbbkkf',
    '.kwwwwwwwwwwkk.k',
    '..kkkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_SMELT = sprite(
  { k: '#6a8090', s: '#d8eaf2', S: '#f4fbff', l: '#9fc0d0', v: '#7fa0b4', f: '#c0d8e4', e: '#1a2a34', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkk..k..',
    '..kkSSSSSSskkfk.',
    '.kWesvvvvvvssfk.',
    '.kslllllllllkfk.',
    '..kkSSSSSSkkkfk.',
    '....kkkkkk...k..',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_MASU_SALMON = sprite(
  { k: '#262a20', b: '#8a9a7a', B: '#b0bc9e', n: '#4a4660', r: '#e05a4a', w: '#f0f2e6', f: '#8a9a7a', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkkkkk...',
    '..kBBBBrBBBBbk.k',
    '.kBnnbbnnbbnnkkf',
    'kWennbbnnbbnnbff',
    'kbbnnbrnnbbnnbff',
    'kkwwnwwwnwwwnkkf',
    '.kwwwwwwwwwwkk.k',
    '..kkkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_SKYGAZER = sprite(
  { k: '#26303a', s: '#b4c2cc', S: '#dce6ec', g: '#7e909e', w: '#f2f6f8', f: '#a0b0bc', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '.kk.............',
    'kSSk.kkkkkkkkk.k',
    'ksskkggggggggkkf',
    '.kssWeSSSSSSSkff',
    '.ksssssssssssskf',
    '..kwwwwwwwwwwkff',
    '...kkkkkkkkkk..k',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_ISRAELI_CARP = sprite(
  { k: '#2e2a20', b: '#8a8064', B: '#a89c7c', c: '#d8c58a', C: '#f0e2a8', w: '#e2dccb', m: '#d0a080', f: '#7a6e52', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '.....kkkkkkk....',
    '...kkcCkcCkckk..',
    '..kbbcckcckcbbk.',
    '.kbbbbbbbbbbbbkk',
    'kbWebbbbbbbbbbkf',
    'kbbbbbbcCbbbbbff',
    'mmkbbbbbccbbbbff',
    'm.kbbbbbbbbbbbkf',
    '..kwwwwwwwwwwwkk',
    '...kwwwwwwwwkk.k',
    '....kkkkkkkk....',
    '................',
    '................',
    '................',
  ],
)

const FISH_STURGEON = sprite(
  { k: '#1c2022', b: '#5a6468', P: '#ece6cc', w: '#c8ccc0', m: '#a89880', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '..............kk',
    '....kkkkkkkkkkbk',
    '...kPbbPbbPbbPbk',
    '.kkbbbbbbbbbbbk.',
    'kbbWebPbbPbbPbk.',
    '.kkwwwwwwwwwwbbk',
    '..mkkkkkkkkkkkbk',
    '..m...........kk',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_SILVER_KING_TROUT = sprite(
  { k: '#26324a', b: '#a8bcd4', B: '#d4e2f0', S: '#ffffff', p: '#f0c4d4', w: '#f6faff', f: '#8ea4c4', Y: '#fff6c4', e: '#0d0d0d', W: '#ffffff' },
  [
    '..Y.............',
    '.YSY............',
    '..Y..kkkkkk.....',
    '...kkBBSSBBkk...',
    '..kBBSBBBBBBbk..',
    '.kbbbbbbbbbbbkkk',
    'kWebbBbbbbBbbbff',
    'kbbppppppppppbff',
    'kbbbbbbbbbbbbbff',
    'kkwwwwwwwwwwwkff',
    '.kkwwwwwwwwwkk.k',
    '...kkkkkkkkk....',
    '..........Y.....',
    '.........YSY....',
    '..........Y.....',
    '................',
  ],
)

// ── 동굴 물고기 7종 ──
const FISH_BLIND_FISH = sprite(
  { k: '#5a3a44', p: '#f2c4cc', P: '#fbe2e6', r: '#e4a0ac', w: '#fff4f4', f: '#eab4be' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkkk.k..',
    '..kkPPPPPPppkfk.',
    '.kPPpppprpppffk.',
    'kPppprpppprpkfk.',
    '.kwwwwwwwwwkkfk.',
    '..kkkkkkkkk..k..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_CAVE_CRAYFISH = sprite(
  { k: '#2a1c18', r: '#a0584a', R: '#c47a62', g: '#6e6660', G: '#8e8680', d: '#5a3a30', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '.kkk............',
    'kRRrk...........',
    'kkkrrk..........',
    '..krrkkkkkkk..k.',
    '...kkWeGgkgkkkrk',
    '....krRggkgkgrrk',
    '...kkrrggkgkkkrk',
    'kkkrrk.kkkkk..k.',
    'kRRrk...........',
    '.kkk............',
    '................',
    '................',
    '................',
  ],
)

const FISH_CRYSTAL_FRY = sprite(
  { k: '#3a7a9a', c: '#a8e4f8', C: '#dcf6ff', l: '#ffffff', f: '#8cd4f0', e: '#16384a', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkCCCCCk.k...',
    '..kWecclcccffk..',
    '..kcclcccckfk...',
    '...kkCCCCk.kk...',
    '.....kkkkk......',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_EMBER_CARP = sprite(
  { k: '#3a160c', o: '#f08a2a', O: '#ffb050', d: '#c4561a', r: '#e83a20', y: '#ffd23f', w: '#ffe0a8', m: '#ffcf80', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '.....y..y.......',
    '....ryk.ryk.....',
    '...kkrkkrkkk.r..',
    '..kOOOOOOOOk.ry.',
    '.kooodoodoook.ry',
    'kWeoodoodoodkrry',
    'koooodoodoodorrk',
    'mmkoodoodoodkrry',
    'm.koooooooookkry',
    '..kwwwwrwwwk..r.',
    '...kkkkrkkk.....',
    '......ry........',
    '................',
    '................',
    '................',
  ],
)

const FISH_BAT_CATFISH = sprite(
  { k: '#1a1622', b: '#4e4660', B: '#6a6080', v: '#2e2840', V: '#7a6aa0', w: '#b8b0c4', m: '#d8cce0', e: '#ffe066', E: '#0a0a0a' },
  [
    '................',
    '................',
    '.....k...k......',
    '....kvk.kvk.....',
    '...kvVvkvVvk....',
    '..kvVvvvvvVvk...',
    '.kkbbbbbbbbbbk.k',
    'mkEebbbBBbbbbkkv',
    'mmkbbbbbbbbbbbvv',
    'mkkwwwwwwwwwwkkv',
    '..kvVvvvvvVvk..k',
    '...kvVvkvVvk....',
    '....kvk.kvk.....',
    '.....k...k......',
    '................',
    '................',
  ],
)

const FISH_LAVA_EEL = sprite(
  { k: '#140606', b: '#5a1a14', B: '#7a2a1e', g: '#ff7a1a', G: '#ffd040', m: '#c4502a', e: '#ffd040', E: '#140606' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.kkkk...........',
    'kbEebkkkkkkkkkk.',
    'kmbbbbGgbbbbGgbk',
    'kmmbbgGbbbbgGbbk',
    '.kkbbbbbbgGbbbbk',
    '...kkkkkkkkkkkk.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_FIRE_DRAGONFISH = sprite(
  { k: '#3a1a04', g: '#f0b020', G: '#ffe070', d: '#c47a10', r: '#e83a20', o: '#ff8a2a', h: '#fff4c0', w: '#fff0b0', e: '#e83a20', E: '#1a0a00' },
  [
    '................',
    '...kk...o..o....',
    '..khhk.oro.ro...',
    '...kkhkkrkkrk.o.',
    '..kGGGGGGGGGGkro',
    '.kGEegdggdggdkrr',
    'kGGggdggdgggdgro',
    'kwwkgdggdggdgkrr',
    '.khkggdggdggkoro',
    '..hkwwwwwwwwk.ro',
    '..h.kkkrkkkk..o.',
    '.h....ror.......',
    '.......r........',
    '................',
    '................',
    '................',
  ],
)

// ── 섬 물고기 8종 ──
const FISH_CLOWNFISH = sprite(
  { k: '#2a1408', o: '#ff7a1a', O: '#ffa04a', x: '#1a1008', w: '#ffffff', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkkkk...',
    '...kOxwxOOxwkk.k',
    '..kWxwxooxwxokkx',
    '.kOexwxooxwxooox',
    '.kooxwxooxwxooxx',
    '..kkxwxooxwxkkkx',
    '....kkkkkkkk...k',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_BUTTERFLYFISH = sprite(
  { k: '#2e2408', y: '#ffd23f', Y: '#ffe880', n: '#1a1408', w: '#fff6d0', f: '#f0b020', e: '#ffffff', W: '#ffffff' },
  [
    '................',
    '................',
    '.....kkkkkk.....',
    '....kynnYYYkk...',
    '...kyynnYYYYyk..',
    '..kyyynnyyyyyk.k',
    '..kyyneWyyyyykkf',
    'kkyyynnyyyyynfff',
    '..kyynnyyyyyykkf',
    '..kyynnyyyyyyk.k',
    '...kwnnwwwwwk...',
    '....knnwwwkk....',
    '.....kkkkkk.....',
    '................',
    '................',
    '................',
  ],
)

const FISH_BLUE_DAMSEL = sprite(
  { k: '#0e1630', n: '#2a3a7a', N: '#3a50a0', c: '#5ad0ff', y: '#ffd23f', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkNNNNNNkk...',
    '..kcccccccccck.k',
    '.kWeNNNNNNNNnkky',
    'kNNccccccccccyyy',
    'kNNNNNNNNNNNNyyy',
    '.kcccccccccccky.',
    '..kkNNNNNNNkk.yk',
    '....kkkkkkk...kk',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_LIONFISH = sprite(
  { k: '#2a0e0a', r: '#c83a2a', R: '#e86a4a', w: '#f6e8dc', s: '#d8b0a0', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '....s.s.s.s.....',
    '....s.s.s.s.s...',
    '...kskskskskk...',
    '..kRRwRRwRRwRk.k',
    '.kRWeRwRRwRRwkkr',
    'kRRRRRwRRwRRwrrw',
    'kkwwRRwRRwRRwkkr',
    '.kkkwwwwwwwwk..k',
    '...ksksksk......',
    '..sksksks.......',
    '.s.s.s.s........',
    's.s.s...........',
    '................',
    '................',
    '................',
  ],
)

const FISH_MORAY = sprite(
  { k: '#1a200e', b: '#7a8a2a', B: '#a0ae44', d: '#3a420e', r: '#a03a3a', t: '#ffffff', e: '#0d0d0d', W: '#f0f060' },
  [
    '................',
    '................',
    '................',
    '................',
    '.kkkk...........',
    'kbbWebkkkkkkkkk.',
    'ktttkbbdbbdbbdbk',
    '.rrrkbdbbdbbdbbk',
    'ktttkbbbdbbdbbbk',
    'kbbbbBBBBBBBBBk.',
    '.kkkkkkkkkkkkk..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_STINGRAY = sprite(
  { k: '#1e2228', b: '#7a7060', B: '#9a9080', d: '#5a5044', t: '#3a3630', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '.....kk.........',
    '....kBBk........',
    '...kBBBbk.......',
    '..kBWbbbbk......',
    '.kBbbbbdbbk.....',
    'kBbbbbbbdbbkkkkk',
    '.kBWbbbdbbk.....',
    '..kbbbbbbk......',
    '...kbbbdk.......',
    '....kbbk........',
    '.....kk.........',
    '................',
    '................',
    '................',
  ],
)

const FISH_MAHI = sprite(
  { k: '#14281e', g: '#3aa05a', G: '#60c070', b: '#2a8ac0', y: '#f2d040', Y: '#fff080', w: '#fff8c8', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    'kkkkkkkkkkkk..k.',
    'kbbbbbbbbbbbkkyk',
    'kGGGGGGgggggkyyk',
    'kWeGgggggggykyk.',
    'kgggggggyyyyyk..',
    'kgyyyyyyyyyyykyk',
    'kyywwwwwwyyykyyk',
    '.kkwwwwwwwkkk.yk',
    '...kkkkkkk....k.',
    '................',
    '................',
    '................',
    '................',
  ],
)

const FISH_RAINBOW_MARLIN = sprite(
  { k: '#0e1630', n: '#2a4aa0', N: '#3a6ad0', r: '#ff5a6a', o: '#ffa040', y: '#ffe050', g: '#60d070', c: '#5ad0ff', p: '#c070f0', w: '#e8f0ff', e: '#0d0d0d', W: '#ffffff' },
  [
    '................',
    '.....kkk........',
    '....kpcck.......',
    '....kcgyok......',
    '....kgyorrk...kk',
    '...kNNNNNNNk.knk',
    '..kNWeNNNNNNkknk',
    'nnnkrrrrrrrrrnk.',
    '..koooooyyyyyk..',
    '..kgggccccppnnk.',
    '...kwwwwwwwkknnk',
    '....kkkkkkk..knk',
    '..............kk',
    '................',
    '................',
    '................',
  ],
)

// ── 날씨 아이콘(8×8, HUD용) ──
const ICON_SUN = sprite({ y: '#ffd23f', Y: '#fff3b0', o: '#ff9f43' }, [
  '...oo...',
  '.o.yy.o.',
  '..yyyy..',
  'oyyYyyyo',
  'oyyyyyyo',
  '..yyyy..',
  '.o.yy.o.',
  '...oo...',
])

const ICON_RAIN = sprite({ g: '#8f9cab', G: '#dfe6ee', b: '#5aa9e6' }, [
  '..GGG...',
  '.GGGGGg.',
  'GGGGGGgg',
  'gggggggg',
  '........',
  '.b..b...',
  '..b..b..',
  '.b..b...',
])

const ICON_SNOW = sprite({ g: '#8f9cab', G: '#dfe6ee', W: '#ffffff' }, [
  '..GGG...',
  '.GGGGGg.',
  'GGGGGGgg',
  'gggggggg',
  '.W..W...',
  '..W..W..',
  '.W..W...',
  '..W..W..',
])

// ── HUD 시계 글자(4×6, 콜론 1×6): 캔버스 정수 좌표에 찍어 확대해도 또렷하다 ──
const DIGIT_INK = { w: '#f4f1ff' }
const DIGIT_ROWS: Record<string, string[]> = {
  '0': ['.ww.', 'w..w', 'w..w', 'w..w', 'w..w', '.ww.'],
  '1': ['.w..', 'ww..', '.w..', '.w..', '.w..', 'www.'],
  '2': ['.ww.', 'w..w', '...w', '..w.', '.w..', 'wwww'],
  '3': ['www.', '...w', '.ww.', '...w', '...w', 'www.'],
  '4': ['..w.', '.ww.', 'w.w.', 'wwww', '..w.', '..w.'],
  '5': ['wwww', 'w...', 'www.', '...w', '...w', 'www.'],
  '6': ['.ww.', 'w...', 'www.', 'w..w', 'w..w', '.ww.'],
  '7': ['wwww', '...w', '..w.', '..w.', '.w..', '.w..'],
  '8': ['.ww.', 'w..w', '.ww.', 'w..w', 'w..w', '.ww.'],
  '9': ['.ww.', 'w..w', 'w..w', '.www', '...w', '.ww.'],
}
const DIGITS: Record<string, Sprite> = Object.fromEntries(
  Object.entries(DIGIT_ROWS).map(([d, rows]) => [`digit-${d}`, sprite(DIGIT_INK, rows)]),
)
const DIGIT_COLON = sprite(DIGIT_INK, ['.', 'w', '.', '.', 'w', '.'])

// ── 계절 아이콘(7×7, HUD용): 봄 꽃, 여름 수박, 가을 단풍잎, 겨울 눈송이 ──
const SEASON_SPRING = sprite({ p: '#f59ab8', P: '#ffd3e2', y: '#ffd23f', o: '#f29b38' }, [
  '.pp.pp.',
  'pPPpPPp',
  'pPPyPPp',
  '.pyoyp.',
  'pPPyPPp',
  'pPPpPPp',
  '.pp.pp.',
])

const SEASON_SUMMER = sprite({ r: '#f0525a', R: '#ff8a8f', k: '#2a2135', g: '#3f9e4d', G: '#8fd36b' }, [
  '.......',
  'RRRRRRR',
  'rkrrrkr',
  'GrrkrrG',
  'gGrrrGg',
  '.ggGgg.',
  '..ggg..',
])

const SEASON_AUTUMN = sprite({ o: '#ef7d2d', O: '#c4501f', y: '#ffb547', b: '#7a4a2a' }, [
  '...o...',
  '.o.o.o.',
  '.oyOyo.',
  'ooyOyoo',
  '.ooOoo.',
  '...b...',
  '..b....',
])

const SEASON_WINTER = sprite({ w: '#cfeeff', W: '#ffffff' }, [
  '...w...',
  '.w.w.w.',
  '..wWw..',
  'wwWWWww',
  '..wWw..',
  '.w.w.w.',
  '...w...',
])

// ── 낚싯대 6종: 왼쪽 아래 손잡이 → 오른쪽 위 끝 ──
const ROD_1 = sprite({ k: '#2b2118', a: '#e2c27a', b: '#8f7438', h: '#7a5a3a', H: '#a07a4e', l: '#f4f4f4' }, [
  '..............k.',
  '.............kak',
  '............kak.',
  '...........kbk..',
  '..........kak...',
  '.........kak....',
  '........kbk.....',
  '.......kak......',
  '......kak.......',
  '.....kbk........',
  '....kak.........',
  '...kHhk.........',
  '..khHk..........',
  '.kHhk...........',
  'khHk............',
  'kkk.............',
])

const ROD_2 = sprite(
  { k: '#2b2118', a: '#f3ecc4', r: '#d0443a', c: '#c99a62', C: '#a87a48', g: '#b8c0c8', G: '#7d8791' },
  [
    '..............k.',
    '.............kak',
    '............kak.',
    '...........krk..',
    '..........kak...',
    '.........kak....',
    '........krk.....',
    '.......kak......',
    '......kak.......',
    '.....krk........',
    '..kkkak.........',
    '.kgGkkk.........',
    '.kGgkCk.........',
    '..kkCck.........',
    '.kcCk...........',
    'kkk.............',
  ],
)

const ROD_3 = sprite(
  { k: '#14161a', a: '#3a3f48', A: '#6b7888', b: '#3d8de0', h: '#22252b', g: '#9aa8b8', G: '#5e6c7c' },
  [
    '..............k.',
    '.............kAk',
    '............kak.',
    '...........kbk..',
    '..........kAk...',
    '.........kak....',
    '........kbk.....',
    '.......kAk......',
    '......kak.......',
    '.....kbk........',
    '..kkkAk.........',
    '.kgGkkk.........',
    '.kGgkhk.........',
    '..kkhhk.........',
    '.khhk...........',
    'kkk.............',
  ],
)

const ROD_4 = sprite(
  { k: '#1e0f10', a: '#8e1f2a', A: '#c8404a', y: '#f2c14e', Y: '#fff0b0', h: '#6a4426', H: '#8d5e36' },
  [
    '.............Y..',
    '............YkY.',
    '.............kAk',
    '............kak.',
    '...........kyk..',
    '..........kAk...',
    '.........kak....',
    '........kyk.....',
    '.......kAk......',
    '......kak.......',
    '..kkkkyk........',
    '.kyYkkk.........',
    '.kYykHk.........',
    '..kkhHk.........',
    '.kyhk...........',
    'kkk.............',
  ],
)

// 5단계 백골 낚싯대: 상아색 뼈 마디 대, 끝에 작은 해골 장식, 가죽 감은 손잡이
const ROD_5 = sprite(
  { k: '#2a2420', a: '#ece4cc', A: '#c9bd98', j: '#fffaf0', w: '#f4eedc', h: '#4a3a2e', H: '#6e5644' },
  [
    '..........kkkkk.',
    '.........kwwwwwk',
    '.........kwkwkwk',
    '.........kwwwwwk',
    '..........kwkwk.',
    '..........kak...',
    '.........kjk....',
    '........kak.....',
    '.......kAk......',
    '......kjk.......',
    '..kkkkak........',
    '.khHkkk.........',
    '.kHhkjk.........',
    '..kkhHk.........',
    '.khHk...........',
    'kkk.............',
  ],
)

// 6단계 용왕의 낚싯대: 비취색 대에 금 비늘 마디, 붉은 옻칠 손잡이, 끝에 진주
const ROD_6 = sprite(
  { k: '#0c1f18', a: '#1f8a6a', A: '#49c49a', y: '#e8c050', p: '#f4f0ff', P: '#b8b0d8', r: '#7a1e2a', R: '#b83a48' },
  [
    '.............pp.',
    '.............pP.',
    '............kAk.',
    '...........kyk..',
    '..........kak...',
    '.........kAk....',
    '........kyk.....',
    '.......kak......',
    '......kAk.......',
    '.....kyk........',
    '..kkkak.........',
    '.kyykkk.........',
    '.kRrkyk.........',
    '..krRk..........',
    '.kRrk...........',
    'kkk.............',
  ],
)

// ── 마을 땅 타일: 칸을 꽉 채우고 가장자리끼리 이어진다 ──
const GRASS: Record<string, string> = {
  g: '#78b85c', // 바탕
  d: '#5f9e4a', // 풀잎 그늘
  l: '#9ad172', // 풀잎 밝은 쪽
  y: '#b7dd84', // 마른 풀 점
}

const PATH: Record<string, string> = {
  p: '#d6b27a', // 흙
  d: '#bb955e', // 흙 그늘
  l: '#e7cb98', // 조약돌 윗면
  n: '#9e7b4d', // 조약돌 아래
}

const SAND: Record<string, string> = {
  s: '#f0dca8', // 모래
  d: '#dfc58b', // 젖은 알갱이
  l: '#fbefcc', // 반짝이는 알갱이
}

const FLOWER: Record<string, string> = {
  ...GRASS,
  w: '#fbf7ee', // 흰 꽃잎
  W: '#e4dccb', // 흰 꽃잎 그늘
  c: '#f4c542', // 꽃술
  p: '#f28fae', // 분홍 꽃잎
  P: '#d96a8e', // 분홍 꽃잎 그늘
  t: '#4e8a3e', // 줄기
}

// ── 마을 위에 얹는 타일: 배경 투명, 그림자는 반투명이라 풀·모래 어디에 얹어도 된다 ──
const GROUND_SHADOW = '#1f2a1c55'

const ROCK_TILE: Record<string, string> = {
  k: '#39424c', // 외곽선
  G: '#c8d1d6', // 윗면
  g: '#9eabb3', // 몸
  d: '#727f89', // 그늘
  m: '#7fae5e', // 이끼
  x: GROUND_SHADOW,
}

// 울타리: tile-fence는 가로로 이어지는 난간, tile-fence-v는 세로로 이어지는 난간(위·아래에 울타리가 있는 칸용)
const FENCE: Record<string, string> = {
  k: '#3b2a22', // 외곽선
  w: '#e9c58e', // 나무 밝은 면
  u: '#c8925a', // 나무
  U: '#a2703f', // 나무 그늘
  x: GROUND_SHADOW,
}

// 나무: 아래 16px가 자기 칸(밑동), 위 16px는 윗칸에 겹친다. 줄지어 서면 수관이 이어진다
const TREE: Record<string, string> = {
  k: '#1f3a2c', // 외곽선
  t: '#2f6b45', // 수관 그늘
  T: '#3f8a4f', // 수관
  L: '#5aa85a', // 수관 밝은 쪽
  h: '#8cc86c', // 수관 하이라이트
  b: '#7a4e30', // 줄기
  B: '#5a3822', // 줄기 그늘
  q: '#9a6a40', // 줄기 밝은 결
  x: GROUND_SHADOW,
}


const TILE_GRASS = sprite(GRASS, [
  'gggggggggggggggg',
  'gggggggggggggggg',
  'ggggdggggggggggg',
  'ggglddgggggggggg',
  'gggggggggggggggg',
  'ggggggggggglgggg',
  'gggggggggggdgdgg',
  'gggggggggggggggg',
  'gggggggggggggggg',
  'gggggdgggggggggg',
  'ggggldgdgggggggg',
  'gggggggggggggggg',
  'gggggggggggggdgg',
  'ggggggggggggldlg',
  'gggggggggggggggg',
  'gggggggggggggggg',
])

const TILE_GRASS_ALT = sprite(GRASS, [
  'gggggggggggggggg',
  'ggggggggggdggggg',
  'gggggggggldlgggg',
  'gggggggggggggggg',
  'ggdggggggggggggg',
  'gldlgggggggggggg',
  'gggggggggggggggg',
  'gggggggyggggggdg',
  'gggggggggggggldl',
  'gggggggggggggggg',
  'gggggggggggggggg',
  'gggggggggdgggggg',
  'ggggyggggldggggg',
  'gggggggggggggggg',
  'ggggggggggggyggg',
  'gggggggggggggggg',
])

const TILE_PATH = sprite(PATH, [
  'pppppppppppppppp',
  'pppppppppppplppp',
  'ppdppppppppppppp',
  'pppppppppppppppp',
  'pppppplppppppppp',
  'ppppplnppppppdpp',
  'pppppppppppppppp',
  'pdpppppppppppppp',
  'pppppppppplppppp',
  'pppppppppldnpppp',
  'pppppppppppppppp',
  'pppplppppppppppp',
  'pppppppppppppdpp',
  'ppdppppppppppppp',
  'pppppppplppppppp',
  'pppppppppppppppp',
])

const TILE_SAND = sprite(SAND, [
  'ssssssssssssssss',
  'ssssssssssdsssss',
  'sslsssssssssssss',
  'ssssssssssssssss',
  'sssssdssssssslss',
  'ssssssssssssssss',
  'ssssssssssssssss',
  'sdssssssslssssss',
  'sssssssssssssdss',
  'ssssssssssssssss',
  'sssslsssssssssss',
  'ssssssssssssssss',
  'ssssssssdsssssss',
  'sssssssssssssssl',
  'ssdsssssssssssss',
  'ssssssssssssssss',
])

const TILE_FLOWER = sprite(FLOWER, [
  'gggggggggggggggg',
  'gggggggggggggggg',
  'ggggwgggggggggdg',
  'gggwcwgggggggggg',
  'ggggWggggggggggg',
  'ggggtgggggpggggg',
  'ggggtggggpcpgggg',
  'gggggggggtPggggg',
  'gggggggggtgggggg',
  'gggdgggggggggggg',
  'gggggggggggggggg',
  'gggggggwggggggpg',
  'ggggggwcwggggpcp',
  'gggggggWgggggtPg',
  'ggggggdtgggggtgg',
  'gggggggggggggggg',
])

const TILE_ROCK = sprite(ROCK_TILE, [
  '................',
  '................',
  '................',
  '................',
  '.....kkkkk......',
  '...kkGGGggkk....',
  '..kGGGgGggggk...',
  '..kGGggggggdkk..',
  '.kGgmmgggggddk..',
  '.kgmmggggdddddk.',
  '.kggggggdddddkk.',
  '.kdgggdddddddk..',
  '..kdddddddddkkx.',
  '..xkkkkkkkkkxxx.',
  '...xxxxxxxxxxx..',
  '................',
])

const TILE_FENCE = sprite(FENCE, [
  '................',
  '................',
  '................',
  '......kkkk......',
  '.....kwwwuk.....',
  'kkkkkkwuuUkkkkkk',
  'wwwwwkwuuUkwwwww',
  'uuuuukwuuUkuuuuu',
  'UUUUUkwuuUkUUUUU',
  'kkkkkkwuuUkkkkkk',
  'wwwwwkwuuUkwwwww',
  'uuuuukwuuUkuuuuu',
  'UUUUUkuuuUkUUUUU',
  'kkkkkkUUUUkkkkkk',
  'xxxxxxkkkkxxxxxx',
  '................',
])

const TILE_FENCE_V = sprite(FENCE, [
  '......kwUkx.....',
  '......kwUkx.....',
  '......kwUkx.....',
  '.....kkkkkkx....',
  '.....kwwwukx....',
  '.....kwuuUkx....',
  '.....kwuuUkx....',
  '.....kwuuUkx....',
  '.....kwuuUkx....',
  '.....kwuuUkx....',
  '.....kwuuUkx....',
  '.....kuuuUkx....',
  '.....kUUUUkx....',
  '.....kkkkkkx....',
  '......kwUkxx....',
  '......kwUkx.....',
])

const TILE_TREE = sprite(TREE, [
  '......kkkk......',
  '...kkkLLLTkkk...',
  '..kTLLhhLTTTTk..',
  '.kTLhhLLTTTTttk.',
  '.kTLhLLTTTkTttk.',
  'kTLLLTTTTTTktttk',
  'kTTLTTTTLLLTtttk',
  'ktTTTTTLhhLTTttk',
  'kttTTkTTLLTTTttk',
  '.ktTTTTTTTTTTtk.',
  'kTkttTTTTTTTtktk',
  'kLLTkttTTTTttTTk',
  'kLhLTTtttttTLLtk',
  'ktLLTTTtttTTLhtk',
  'kttTTTTttTTTTLtk',
  'kttttTTTTTTTtttk',
  '.ktttttTTTtttttk',
  '..kktttttttttkk.',
  '....kktkktttk...',
  '......kbqBk.....',
  '......kbqBk.....',
  '......kbqBk.....',
  '......kbqBk.....',
  '.....kbbqBBk....',
  '....kbbkqkBBk...',
  '...xkkkxkxkkkx..',
  '...xxxxxxxxxxxx.',
  '................',
  '................',
  '................',
  '................',
  '................',
])


// ── 강·연못·웅덩이·폭포·다리·절벽(2단계 지역 타일). 16×16, 0/1 쌍은 물결이 다르다 ──
const RIVER: Record<string, string> = {
  a: '#4fa6d6', // 바탕: 바다보다 밝다
  d: '#3f95c8', // 깊은 결
  b: '#7cc4e6', // 흐름 줄무늬
  c: '#d4f0fa', // 줄무늬 끝 반짝임
}
const POND: Record<string, string> = {
  a: '#245f8c', // 바탕: 짙고 잔잔하다
  d: '#1f5480', // 깊은 결
  b: '#2f7099', // 잔물결
  c: '#6fb0cf', // 아주 작은 반짝임
}
const BASIN: Record<string, string> = {
  a: '#3a8fc4', // 바탕
  b: '#8fd0ea', // 작은 거품
  c: '#f2fbff', // 흰 거품
}
const FALLS: Record<string, string> = {
  a: '#5aa9d8', // 바탕
  d: '#3b8abf', // 그늘 줄
  b: '#7cc4e6', // 물줄기
  c: '#e4f6fc', // 흰 물보라 줄
}

const RIVER_0 = sprite(RIVER, [
  'aaaaaaaaaaaaaaaa',
  'aabbbbbaaaaaaaaa',
  'aaaabbbbcaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaabbbbaa',
  'adddaaaaaaabccba',
  'aaaaaaaaaaaaaaaa',
  'abbbbaaaaaaaaaaa',
  'aabccbaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaabbbbbbaa',
  'aaaaaaaaaaabccaa',
  'aaaddaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaabbbaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])

const RIVER_1 = sprite(RIVER, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaabbbbbaaaa',
  'aaaaaaaaabbbbcaa',
  'aaaaaaaaaaaaaaaa',
  'bbbaaaaaaaaaaaab',
  'bccbaadddaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaabbbbaaaaaa',
  'aaaaaaabccbaaaaa',
  'aaaaaaaaaaaaaaaa',
  'bbbaaaaaaaaaabbb',
  'bccaaaaaaaaaaaaa',
  'aaaaaaaaddaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaabbbaaa',
  'aaaaaaaaaaaaaaaa',
])

const POND_0 = sprite(POND, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaadd',
  'aaaacccaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'adaaaaaaaaaaaaaa',
  'aaaaaaaabbbaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aacccaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaddd',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])

const POND_1 = sprite(POND, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaddaaaaaaaaaa',
  'aaaaaaaaaacccaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaadaaaaaaaa',
  'baaaaaaaaaaaaabb',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaacccaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaadddaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])

const BASIN_0 = sprite(BASIN, [
  'aabcaaaabaaacbaa',
  'baaaacaaaaaaaaab',
  'aaacbaaaabcaaaaa',
  'caaaaaaabaaaacaa',
  'aabaaacaaaaaaaba',
  'aaaaabaaacbaaaaa',
  'bcaaaaaaaaaaabca',
  'aaaaacbaaabaaaaa',
  'aaabaaaaaaaaaaca',
  'caaaaaaacbaaabaa',
  'aaaaabaaaaaaaaaa',
  'abcaaaaaabaaacba',
  'aaaaaaacaaaaaaaa',
  'aacbaaaaaaaabaaa',
  'baaaaabaacaaaaca',
  'aaaacaaaaaaabaaa',
])

const BASIN_1 = sprite(BASIN, [
  'acabaaaaabaacaaa',
  'aaaaaaacaaaaaaab',
  'baaaabcaaaabaaac',
  'aabbaaaacaaaaaaa',
  'aaaaaacbaaaabcaa',
  'caacaaaaaaabaaaa',
  'abaaabaaacaaaaaa',
  'aaaaaaaabaaacbaa',
  'bcabcaaaaaaaaaaa',
  'aaaaaaaacbaaabaa',
  'acaaaabaaaaaaaaa',
  'baacaaaaaaacbaaa',
  'aaaaaaaabaaaaaaa',
  'cbaabcaaaaaabaaa',
  'aaaaaaaaaacaaaaa',
  'aaaaacbaaaaaaaab',
])

const FALLS_0 = sprite(FALLS, [
  'abbcaabccabbcaab',
  'abbcaabccabbcaab',
  'adbcaabcdabbcaab',
  'adbcaabccabbdaab',
  'abbcaadccabbcaab',
  'abbdaabccabbcaab',
  'abbcaabcdabbcaad',
  'abbcaabccabbcaab',
  'dbbcaabccadbcaab',
  'abbcaabccabbcaab',
  'abbcaabcdabbcaab',
  'abbcdabccabbcaab',
  'abbcaabccabbcaab',
  'abbcaabccdbbcaab',
  'abbcaabccabbcaab',
  'abbcaabccabbcaab',
])

const FALLS_1 = sprite(FALLS, [
  'abbcaabccdbbcaab',
  'abbcaabccabbcaab',
  'abbcaabccabbcaab',
  'abbcaabccabbcaab',
  'abbcaabccabbcaab',
  'adbcaabcdabbcaab',
  'adbcaabccabbdaab',
  'abbcaadccabbcaab',
  'abbdaabccabbcaab',
  'abbcaabcdabbcaad',
  'abbcaabccabbcaab',
  'dbbcaabccadbcaab',
  'abbcaabccabbcaab',
  'abbcaabcdabbcaab',
  'abbcdabccabbcaab',
  'abbcaabccabbcaab',
])

// 다리: 아래 강물 위에 얹는다. 가로 판자 줄, 양옆에 난간(바깥 한 칸은 투명해 물이 보인다)
const BRIDGE: Record<string, string> = {
  n: '#3b2a22', // 난간·틈
  U: '#e2b07a', // 판자 윗면 밝은 줄
  u: '#c8925a', // 판자
  g: '#a8723f', // 나뭇결
  G: '#86562f', // 판자 아래 그늘
}
const BRIDGE_PLANK = sprite(BRIDGE, [
  '.nUUUUUUUUUUUUn.',
  '.nuuuguuuuuguun.',
  '.nGGGGGGGGGGGGn.',
  '.nUUUUUUUUUUUUn.',
  '.nuguuuuuguuuun.',
  '.nGGGGGGGGGGGGn.',
  '.nUUUUUUUUUUUUn.',
  '.nuuuguuuuuguun.',
  '.nGGGGGGGGGGGGn.',
  '.nUUUUUUUUUUUUn.',
  '.nuguuuuguuuuun.',
  '.nGGGGGGGGGGGGn.',
  '.nUUUUUUUUUUUUn.',
  '.nuuuguuuuguuun.',
  '.nGGGGGGGGGGGGn.',
  '.nnnnnnnnnnnnnn.',
])

// 절벽: 바위 벽면. 가로 지층 띠와 갈라진 틈, 위쪽 모서리는 밝고 아래는 어둡다
const CLIFF: Record<string, string> = {
  k: '#3d3a44', // 틈
  h: '#b8b2ba', // 윗면 밝은 모서리
  r: '#8f8993', // 바위
  m: '#756f7b', // 바위 그늘
  d: '#5a5560', // 아래 어둠
}
const TILE_CLIFF = sprite(CLIFF, [
  'hhhhhhhhhhhhhhhh',
  'hrrrrrrrhrrrrrrh',
  'rrrmrrrrrrrrmrrr',
  'rrmmrrrkrrrrmmrr',
  'mmmmmrrkrrrmmmmm',
  'kkkkkkkkkkkkkkkk',
  'rrrrrrrrrrrrrrrr',
  'rmrrrrkrrrrrrrmr',
  'mmmrrrkrrrrmmmmm',
  'mmmmmmkmmmmmmmmm',
  'kkkkkkkkkkkkkkkk',
  'rrrrrrrrrrrrrrrr',
  'rrrmrrrrrrkrrrrr',
  'mrmmmrrrrrkrmmrm',
  'dmmmmmmmmmkmmmmd',
  'dddddddddddddddd',
])

// ── 3단계: 잠긴 문과 배 ──
// 무너진 다리(gate-broken-bridge): 물 위에 남은 말뚝, 꺾여 물에 잠긴 판자, 늘어진 밧줄. 배경이 투명해 물 위에 얹는다
const BROKEN_BRIDGE: Record<string, string> = {
  n: '#3b2a22', // 외곽선
  U: '#e2b07a', // 말뚝 머리·판자 밝은 면
  u: '#c8925a', // 나무
  g: '#a8723f', // 나뭇결
  G: '#86562f', // 그늘
  y: '#e6d3a0', // 밧줄
  Y: '#b59a62', // 밧줄 끝(젖은 부분)
  s: '#2f7fb5', // 말뚝 둘레 물그늘
  c: '#e4f6fc', // 물거품
}
const GATE_BROKEN_BRIDGE = sprite(BROKEN_BRIDGE, [
  '.nnnn...........',
  'nUUUUn..........',
  'nuggGn..........',
  'nugGGnnnnn......',
  'nugGGnUUUUnn....',
  'nugGGnuguuuunn..',
  'nugGGnGGGuuuuun.',
  'nugGGn.nnGGGgun.',
  'nugGGny..nnGGGns',
  'nugGGn.y...nnnsc',
  'snnnns.y......c.',
  'cssssc..y.......',
  '.cccc...y.......',
  '.........yY.....',
  '..........cc....',
  '................',
])

// 돌무더기(gate-rubble): 크고 작은 돌이 흙과 함께 쌓여 길을 막는다. 배경이 투명해 바닥 위에 얹는다
const RUBBLE: Record<string, string> = {
  k: '#39424c', // 외곽선
  h: '#dfe5e8', // 반짝이는 모서리
  G: '#c8d1d6', // 윗면
  g: '#9eabb3', // 몸
  d: '#727f89', // 그늘
  D: '#5a6570', // 깊은 그늘
  b: '#9a7a55', // 흙
  B: '#6f5639', // 흙 그늘
  x: GROUND_SHADOW,
}
const GATE_RUBBLE = sprite(RUBBLE, [
  '................',
  '.......kkkk.....',
  '......khGGgk....',
  '..kkk.kGggdk....',
  '.khGgkkgggdkkk..',
  '.kGggdkkddkhGgk.',
  '.kggddkhGkkGggdk',
  'kkkddkhGggkggddk',
  'khGkkGGgggdkddDk',
  'kGggkGggggddkkkk',
  'kggdkggggddDkhGk',
  'kgddkdgggdDDkgdk',
  'kbkkbkddDDDkbkkk',
  'kBbbbbkkkkkbbbBk',
  '.xkkkkkkkkkkkkx.',
  '..xxxxxxxxxxxx..',
])

// 나룻배(boat, 32×16): 뱃머리가 오른쪽, 가로대 두 개와 노 하나, 붉은 띠, 물에 비친 그늘
const BOAT_PALETTE: Record<string, string> = {
  k: '#3b2a22', // 외곽선
  U: '#e8b87f', // 뱃전 윗면
  u: '#c8925a', // 가로대
  g: '#9a6436', // 가로대 나뭇결(낚시 트랙 나무색과 다른 색)
  i: '#6e4526', // 배 안쪽
  I: '#57361c', // 배 바닥 그늘
  o: '#d8b070', // 노
  O: '#a07c40', // 노 날
  r: '#d9573f', // 붉은 띠
  R: '#a8402d', // 붉은 띠 그늘
  s: '#246593', // 물그늘
  c: '#d8eef8', // 물거품
}
const BOAT = sprite(BOAT_PALETTE, [
  '................................',
  '................................',
  '...kkkkkkkkkkkkkkkkkkkkkk.......',
  '..kUUUUUUUUUUUUUUUUUUUUUUkk.....',
  '.kUiiiiiiiiiiiiiiiiiiiiiiUUk....',
  '.kUiIIIuuuuIIIIIIIuuuuIIiiUUk...',
  'kUiiIIIugguIIIIIooooooooooOiUk..',
  'kUiiIoooooooooooOOOuuuuIIiiiUUk.',
  'kUiiIIIugguIIIIIIIugguIIiiiiiUUk',
  '.kUiIIIuuuuIIIIIIIuuuuIIiiiiUUk.',
  '.kUUiiiiiiiiiiiiiiiiiiiiiiiUUk..',
  '..krrrrrrrrrrrrrrrrrrrrrrrrrk...',
  '..kRRRRRRRRRRRRRRRRRRRRRRRRk....',
  '...kkkkkkkkkkkkkkkkkkkkkkkk.....',
  '..cssssssssssssssssssssssssc....',
  '....cc......cc.......cc.........',
])

// 순간이동기(teleporter, 32×48): 둥근 돌 받침 위에 선 흰·붉은 줄무늬 등대 신호기. 철제 등롱과 회랑, 붉은 지붕과 금빛 꼭지.
// 아래 32줄이 구조물 2×2 칸, 위 16줄은 한 칸 위로 솟는다. 꺼진 상태는 유리가 어둡고,
// 켜지면 teleporter-glow-0/1(32×16, 위 16줄에 겹침)이 등롱에 불을 밝히고 빛살이 번갈아 뻗는다.
// 내 섬 텐트(내 섬 설계 §5.2): 48×40, 건물 3×2칸 왼쪽 아래에 맞춰 그린다. 가운데 열린 문이 문 칸(D) 위에 온다
const TENT_PALETTE: Record<string, string> = {
  o: '#5a3a22', // 테두리
  c: '#d9b77a', // 햇빛 받는 천
  C: '#b8935a', // 그늘진 천
  d: '#a07b45', // 천 이음 줄
  s: '#7a5530', // 용마루 솔기
  f: '#6b4a2b', // 문 덮개 가장자리
  k: '#2a1d14', // 열린 문 안
  p: '#4a3020', // 기둥·말뚝
  r: '#d2483c', // 깃발
  g: '#00000033', // 땅 그림자
}
const TENT = sprite(TENT_PALETTE, [
  '.......................pprr.....................',
  '.......................pprr.....................',
  '.......................ppr......................',
  '.......................pp.......................',
  '.......................pp.......................',
  '......................oooo......................',
  '......................osso......................',
  '.....................ocssCo.....................',
  '....................oocssCoo....................',
  '....................occssCCo....................',
  '...................odddssdddo...................',
  '...................occcssCCCo...................',
  '..................occccssCCCCo..................',
  '.................occcccssCCCCCo.................',
  '.................occcccssCCCCCo.................',
  '................occccccssCCCCCCo................',
  '...............ooddddddssddddddoo...............',
  '...............occcccccssCCCCCCCo...............',
  '..............occccccccffCCCCCCCCo..............',
  '.............ooccccccccffCCCCCCCCoo.............',
  '.............occccccccfkkfCCCCCCCCo.............',
  '............occcccccccfkkfCCCCCCCCCo............',
  '............odddddddddfkkfdddddddddo............',
  '...........occcccccccfkkkkfCCCCCCCCCo...........',
  '..........occccccccccfkkkkfCCCCCCCCCCo..........',
  '..........occcccccccfkkkkkkfCCCCCCCCCo..........',
  '.........occccccccccfkkkkkkfCCCCCCCCCCo.........',
  '........ooccccccccccfkkkkkkfCCCCCCCCCCoo........',
  '........oddddddddddfkkkkkkkkfddddddddddo........',
  '.......occcccccccccfkkkkkkkkfCCCCCCCCCCCo.......',
  '......oocccccccccccfkkkkkkkkfCCCCCCCCCCCoo......',
  '......occcccccccccfkkkkkkkkkkfCCCCCCCCCCCo......',
  '.....occccccccccccfkkkkkkkkkkfCCCCCCCCCCCCo.....',
  '.....occcccccccccfkkkkkkkkkkkkfCCCCCCCCCCCo.....',
  '....oddddddddddddfkkkkkkkkkkkkfddddddddddddo....',
  '...occcccccccccccfkkkkkkkkkkkkfCCCCCCCCCCCCCo...',
  '...occccccccccccfkkkkkkkkkkkkkkfCCCCCCCCCCCCo...',
  '..occcccccccccccfkkkkkkkkkkkkkkfCCCCCCCCCCCCCo..',
  '.pggggggggggggggggggggggggggggggggggggggggggggp.',
  '.p............................................p.',
])

// 내 섬 B: 작업대(16×16, 풀밭 위)·철광 무늬(16×16, 바위 위에 겹침)
const WORKBENCH = sprite({ o: '#4a3020', t: '#b07a45', T: '#8b5a2b', s: '#9aa3ad', h: '#6b4a2b' }, [
  '................',
  '................',
  '................',
  '..oooooooooooo..',
  '.otttttttttttto.',
  '.otttsstttthhto.',
  '.otttsstttthhto.',
  '.oTTTTTTTTTTTTo.',
  '..oooooooooooo..',
  '...oTo....oTo...',
  '...oTo....oTo...',
  '...oTo....oTo...',
  '...oTo....oTo...',
  '...oTo....oTo...',
  '...ooo....ooo...',
  '................',
])

// 내 섬 C: 집 단계 외관(48칸 폭, 건물 3×2칸 왼쪽 아래에 맞춤)·가구(16×16)·집 안 바닥·벽(16×16)
const HUT = sprite({ w: '#c49a6c', r: '#8b5a2b', R: '#7a4d24', o: '#3b2a1e', d: '#6b4a2b', k: '#e8c55a', b: '#9fd3f0', g: '#00000033', c: '#7a5a48' }, [
  '...................oRrrrRrrro...................',
  '..................oRrrrRrrrRro..................',
  '.................oRrrrRrrrRrrro.................',
  '................oRrrrRrrrRrrrRro................',
  '...............oRrrrRrrrRrrrRrrro...............',
  '..............oRrrrRrrrRrrrRrrrRro..............',
  '.............oRrrrRrrrRrrrRrrrRrrro.............',
  '............oRrrrRrrrRrrrRrrrRrrrRro............',
  '...........oRrrrRrrrRrrrRrrrRrrrRrrro...........',
  '..........oRrrrRrrrRrrrRrrrRrrrRrrrRro..........',
  '.........oRrrrRrrrRrrrRrrrRrrrRrrrRrrro.........',
  '........oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro........',
  '.......oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro.......',
  '......oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro......',
  '.....oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro.....',
  '...orRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrro...',
  '.....owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.....',
  '.....owwwbbbbbbwwwwwwwwwwwwwwwwwbbbbbbwwwwo.....',
  '.....owwwbbbbbbwwwwwwwwwwwwwwwwwbbbbbbwwwwo.....',
  '.....owwwoooooowwwwwwwwwwwwwwwwwoooooowwwwo.....',
  '.....owwwbbbbbbwwwwwwwwwwwwwwwwwbbbbbbwwwwo.....',
  '.....owwwbbbbbbwwwwwwwwwwwwwwwwwbbbbbbwwwwo.....',
  '.....owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddkdwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....owwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwo.....',
  '.....oooooooooooooooooooooooooooooooooooooo.....',
  '.gggggggggggggggggggggggggggggggggggggggggggggg.',
])
const COTTAGE = sprite({ w: '#e8dcc0', r: '#b5483c', R: '#9c3d33', o: '#3b2a1e', d: '#6b4a2b', k: '#e8c55a', b: '#9fd3f0', g: '#00000033', c: '#7a5a48' }, [
  '...................oRrrrRrrro..........cc.......',
  '..................oRrrrRrrrRro.........cc.......',
  '.................oRrrrRrrrRrrro........cc.......',
  '................oRrrrRrrrRrrrRro.......cc.......',
  '...............oRrrrRrrrRrrrRrrro......cc.......',
  '..............oRrrrRrrrRrrrRrrrRro.....cc.......',
  '.............oRrrrRrrrRrrrRrrrRrrro....cc.......',
  '............oRrrrRrrrRrrrRrrrRrrrRro...cc.......',
  '...........oRrrrRrrrRrrrRrrrRrrrRrrro..cc.......',
  '..........oRrrrRrrrRrrrRrrrRrrrRrrrRro.cc.......',
  '.........oRrrrRrrrRrrrRrrrRrrrRrrrRrrro.........',
  '........oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro........',
  '.......oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro.......',
  '......oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro......',
  '.....oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro.....',
  '....oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro....',
  '...oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro...',
  '.orRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrro.',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo...',
  '...owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo...',
  '...owwwoooooowwwwwwwwwwwwwwwwwwwwwoooooowwwwo...',
  '...owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo...',
  '...owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo...',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddkdwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...owwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwo...',
  '...oooooooooooooooooooooooooooooooooooooooooo...',
  '.gggggggggggggggggggggggggggggggggggggggggggggg.',
])
const HOUSE = sprite({ w: '#f0e6d2', r: '#3f6e9c', R: '#355d85', o: '#3b2a1e', d: '#6b4a2b', k: '#e8c55a', b: '#9fd3f0', g: '#00000033', c: '#7a5a48' }, [
  '...................oRrrrRrrro............cc.....',
  '..................oRrrrRrrrRro...........cc.....',
  '.................oRrrrRrrrRrrro..........cc.....',
  '................oRrrrRrrrRrrrRro.........cc.....',
  '...............oRrrrRrrrRrrrRrrro........cc.....',
  '..............oRrrrRrrrRrrrRrrrRro.......cc.....',
  '.............oRrrrRrrrRrrrRrrrRrrro......cc.....',
  '............oRrrrRrrrRrrrRrrrRrrrRro.....cc.....',
  '...........oRrrrRrrrRrrrRrrrRrrrRrrro....cc.....',
  '..........oRrrrRrrrRrrrRrrrRrrrRrrrRro...cc.....',
  '.........oRrrrRrrrRrrrRrrrRrrrRrrrRrrro..cc.....',
  '........oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro........',
  '.......oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro.......',
  '......oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro......',
  '.....oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro.....',
  '....oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro....',
  '...oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro...',
  '..oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro..',
  '.oRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro.',
  'rRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRro',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwoooooowwwwwwwwwwwwwwwwwwwwwwwwwoooooowwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddkdwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.oooooooooooooooooooooooooooooooooooooooooooooo.',
  '.gggggggggggggggggggggggggggggggggggggggggggggg.',
])
const MANOR = sprite({ w: '#efe9df', r: '#4a4a5a', R: '#3c3c4a', o: '#3b2a1e', d: '#6b4a2b', k: '#e8c55a', b: '#9fd3f0', g: '#00000033', c: '#7a5a48' }, [
  '...................oRrrrRrrro............cc.....',
  '...................orrrRrrrRo............cc.....',
  '..................orrrRrrrRrro...........cc.....',
  '.................orrrRrrrRrrrRo..........cc.....',
  '................orrrRrrrRrrrRrro.........cc.....',
  '...............orrrRrrrRrrrRrrrRo........cc.....',
  '..............orrrRrrrRrrrRrrrRrro.......cc.....',
  '.............orrrRrrrRrrrRrrrRrrrRo......cc.....',
  '............orrrRrrrRrrrRrrrRrrrRrro.....cc.....',
  '...........orrrRrrrRrrrRrrrRrrrRrrrRo....cc.....',
  '..........orrrRrrrRrrrRrrrRrrrRrrrRrro...cc.....',
  '.........orrrRrrrRrrrRrrrRrrrRrrrRrrrRo..cc.....',
  '........orrrRrrrRrrrRrrrRrrrRrrrRrrrRrro........',
  '.......orrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRo.......',
  '......orrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrro......',
  '.....orrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRo.....',
  '....orrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrro....',
  '...orrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRo...',
  '..orrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrro..',
  '.orrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRo.',
  'orrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrro',
  'rrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrrRrrro',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwoooooowwwwwwwwwwwwwwwwwwwwwwwwwoooooowwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwbbbbbbwwwwwwwwwwwwwwwwwwwwwwwwwbbbbbbwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddkdwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwwwwwwwddddddddwwwwwwwwwwwwwwwwwwo.',
  '.oooooooooooooooooooooooooooooooooooooooooooooo.',
  '.gggggggggggggggggggggggggggggggggggggggggggggg.',
])

const FURN_BED = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '................',
  '................',
  '................',
  '.oooooooooooooo.',
  '.owllllllllllwo.',
  '.owllllllllllwo.',
  '.owllllllllllwo.',
  '.owrrrrrrrrrrwo.',
  '.owrrrrrrrrrrwo.',
  '.owrrrrrrrrrrwo.',
  '.owrrrrrrrrrrwo.',
  '.owrrrrrrrrrrwo.',
  '.owrrrrrrrrrrwo.',
  '.owrrrrrrrrrrwo.',
  '.oooooooooooooo.',
  '................',
])
const FURN_CHAIR = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '................',
  '................',
  '....oooooooo....',
  '....owwwwwwo....',
  '....owwwwwwo....',
  '....owwwwwwo....',
  '....owwwwwwo....',
  '....owwwwwwo....',
  '...oWWWWWWWWo...',
  '...oWWWWWWWWo...',
  '...oooooooooo...',
  '....o......o....',
  '....o......o....',
  '....o......o....',
  '....o......o....',
  '................',
])
const FURN_TABLE = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '................',
  '................',
  '................',
  '................',
  '................',
  '.oooooooooooooo.',
  '.owwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwo.',
  '.oooooooooooooo.',
  '..oo........oo..',
  '..oo........oo..',
  '..oo........oo..',
  '..oo........oo..',
  '..oo........oo..',
  '................',
])
const FURN_SHELF = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '..oooooooooooo..',
  '..oWrrbbyyggWo..',
  '..oWrrbbyyggWo..',
  '..oWrrbbyyggWo..',
  '..oooooooooooo..',
  '..oWbbrrbbbbWo..',
  '..oWbbrrbbbbWo..',
  '..oWbbrrbbbbWo..',
  '..oooooooooooo..',
  '..oWrrbbyyggWo..',
  '..oWrrbbyyggWo..',
  '..oWrrbbyyggWo..',
  '..oooooooooooo..',
  '..oWWWWWWWWWWo..',
  '..oWWWWWWWWWWo..',
  '..oooooooooooo..',
])
const FURN_PLANT = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '................',
  '................',
  '......gggg......',
  '......gggg......',
  '....gggggggg....',
  '....gggggggg....',
  '....gggggggg....',
  '....gggggggg....',
  '......gggg......',
  '....oooooooo....',
  '....orrrrrro....',
  '....orrrrrro....',
  '....orrrrrro....',
  '....orrrrrro....',
  '....oooooooo....',
  '................',
])
const FURN_LAMP = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '................',
  '....oooooooo....',
  '....oyyyyyyo....',
  '....oyyyyyyo....',
  '....oyyyyyyo....',
  '....oyyyyyyo....',
  '....oooooooo....',
  '.......mm.......',
  '.......mm.......',
  '.......mm.......',
  '.......mm.......',
  '.......mm.......',
  '.......mm.......',
  '....oooooooo....',
  '....oooooooo....',
  '................',
])
const FURN_STOVE = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '..........sss...',
  '..........sss...',
  '..........sss...',
  '..oooooooossso..',
  '..osssssssssso..',
  '..osssssssssso..',
  '..osssssssssso..',
  '..osssssssssso..',
  '..osskkkkkksso..',
  '..osskyyyyksso..',
  '..osskrrrrksso..',
  '..osskyyyyksso..',
  '..osskkkkkksso..',
  '..osssssssssso..',
  '..oooooooooooo..',
  '................',
])
const FURN_WARDROBE = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '..oooooooooooo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwyooywwwo..',
  '..owwwyooywwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..owwwwoowwwwo..',
  '..oooooooooooo..',
])
const FURN_CLOCK = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '....oooooooo....',
  '....oWWWWWWo....',
  '....ollllllo....',
  '....ollllllo....',
  '....ollklllo....',
  '....ollkkklo....',
  '....ollllllo....',
  '....ollllllo....',
  '....oWWWWWWo....',
  '....oWWyyWWo....',
  '....oWWyyWWo....',
  '....oWWyyWWo....',
  '....oWWyyWWo....',
  '....oWWyyWWo....',
  '....oWWWWWWo....',
  '....oooooooo....',
])
const FURN_CHEST = sprite({ o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', l: '#f2f2f2', r: '#c94a4a', m: '#9aa3ad', y: '#f2d35a', g: '#5aa04a', s: '#8a8a8a', b: '#3a4a6a', k: '#2a1d14' }, [
  '................',
  '................',
  '................',
  '................',
  '................',
  '.oooooooooooooo.',
  '.owwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwo.',
  '.ooooooyyoooooo.',
  '.owwwwwyywwwwwo.',
  '.owwwwwyywwwwwo.',
  '.owwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwo.',
  '.oooooooooooooo.',
  '................',
])
const HOME_FLOOR = sprite({ w: '#c9a06a', W: '#a8814f' }, [
  'wwwwwWwwwwwwwwww',
  'wwwwwWwwwwwwwwww',
  'wwwwwWwwwwwwwwww',
  'WWWWWWWWWWWWWWWW',
  'wwwwwwwwwwwWwwww',
  'wwwwwwwwwwwWwwww',
  'wwwwwwwwwwwWwwww',
  'WWWWWWWWWWWWWWWW',
  'wwwWwwwwwwwwwwww',
  'wwwWwwwwwwwwwwww',
  'wwwWwwwwwwwwwwww',
  'WWWWWWWWWWWWWWWW',
  'wwwwwwwwwWwwwwww',
  'wwwwwwwwwWwwwwww',
  'wwwwwwwwwWwwwwww',
  'WWWWWWWWWWWWWWWW',
])
const HOME_WALL = sprite({ p: '#e8d9b5', P: '#d9c79c', q: '#8b6b4a', o: '#5a4030' }, [
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'pppPpppppppPpppp',
  'oooooooooooooooo',
  'qqqqqqqqqqqqqqqq',
  'qqqqqqqqqqqqqqqq',
  'qqqqqqqqqqqqqqqq',
  'qqqqqqqqqqqqqqqq',
])


// 내 섬 D: 바깥 꾸미기(16×16, 풀밭 위)
const DECO_PAL: Record<string, string> = { o: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', m: '#9aa3ad', M: '#6e7680', y: '#f2d35a', r: '#d2483c', s: '#bdbdbd', S: '#8a8a8a', b: '#5ab0e0', B: '#3a8ac0', g: '#5aa04a', t: '#c96a3a', h: '#00000033' }
const DECO_FENCE = sprite(DECO_PAL, [
  '................',
  '................',
  '................',
  '..oo........oo..',
  '..ww........ww..',
  '..ww........ww..',
  'WWwwWWWWWWWWwwWW',
  'WWwwWWWWWWWWwwWW',
  '..ww........ww..',
  '..ww........ww..',
  '..ww........ww..',
  'WWwwWWWWWWWWwwWW',
  'WWwwWWWWWWWWwwWW',
  '..ww........ww..',
  '..ww........ww..',
  '..ww........ww..',
])
const DECO_BENCH = sprite(DECO_PAL, [
  '................',
  '................',
  '................',
  '................',
  '................',
  '.wwwwwwwwwwwwww.',
  '.wwwwwwwwwwwwww.',
  '.wwwwwwwwwwwwww.',
  '.oooooooooooooo.',
  '.WWWWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWW.',
  '.oooooooooooooo.',
  '..oo........oo..',
  '..oo........oo..',
  '..oo........oo..',
  '..oo........oo..',
])
const DECO_LAMP = sprite(DECO_PAL, [
  '.....MMMMMM.....',
  '.....MyyyyM.....',
  '.....MyyyyM.....',
  '.....MyyyyM.....',
  '.....MMMMMM.....',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.....oooooo.....',
])
const DECO_MAILBOX = sprite(DECO_PAL, [
  '................',
  '................',
  '...oooooooooo...',
  '...orrrrrrrryy..',
  '...orrrrrrrryy..',
  '...oooooooooyy..',
  '...orrrrrrrro...',
  '...orrrrrrrro...',
  '...oooooooooo...',
  '.......WW.......',
  '.......WW.......',
  '.......WW.......',
  '.......WW.......',
  '.......WW.......',
  '.......WW.......',
  '.......WW.......',
])
const DECO_POT = sprite(DECO_PAL, [
  '.....gggggg.....',
  '...gggggggggg...',
  '...gggggggggg...',
  '...gggyyggggg...',
  '...gggyyggggg...',
  '...gggggggggg...',
  '...gggggggggg...',
  '...gggggggggg...',
  '...gggggggggg...',
  '...otttttttto...',
  '...otttttttto...',
  '...otttttttto...',
  '...otttttttto...',
  '...otttttttto...',
  '...otttttttto...',
  '...oooooooooo...',
])
const DECO_FLAG = sprite(DECO_PAL, [
  '...o............',
  '...orrrrrrrrrr..',
  '...orrrrrrrrrr..',
  '...oyyyyyyyyyy..',
  '...orrrrrrrrrr..',
  '...orrrrrrrrrr..',
  '...orrrrrrrrrr..',
  '...o............',
  '...o............',
  '...o............',
  '...o............',
  '...o............',
  '...o............',
  '...o............',
  '...o............',
  '..ooo...........',
])
const DECO_STATUE = sprite(DECO_PAL, [
  '......ssss......',
  '.....ssssss.....',
  '.....ssssss.....',
  '.....ssosos.....',
  '.....ssssss.....',
  '.....ssssss.....',
  '.....SSSSSS.....',
  '.....ssssss.....',
  '.....ssssss.....',
  '.....ssssss.....',
  '.....ssssss.....',
  '....SSSSSSSS....',
  '....SSSSSSSS....',
  '....SSSSSSSS....',
  '....SSSSSSSS....',
  '....SSSSSSSS....',
])
const DECO_FOUNTAIN = sprite(DECO_PAL, [
  '.......bb.......',
  '....bbbbbbbb....',
  '....bbbbbbbb....',
  '....bbbbbbbb....',
  '......ssss......',
  '......ssss......',
  '......ssss......',
  '......ssss......',
  '......ssss......',
  'SSSSSSssssSSSSSS',
  'SbbbbbssssbbbbbS',
  'SbBBBBBBBBBBBBbS',
  'SbBBBBBBBBBBBBbS',
  'SbBBBBBBBBBBBBbS',
  'SbbbbbbbbbbbbbbS',
  'SSSSSSSSSSSSSSSS',
])

// 그루터기(숲 벌목, 2026-12-07): 오늘 벤 벌목 나무 자리. 나이테가 보이는 밑동과 뿌리, 다음 날 다시 자란다
const NODE_STUMP = sprite({ k: '#2a1a0e', b: '#7a5634', q: '#9c7148', B: '#5a3d24', r: '#e2c48e', R: '#c49a5e', g: '#4f8f34', x: '#00000033' }, [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '....kkkkkkkk....',
  '...krrRrrRrrk...',
  '...krRrrrrRrk...',
  '...kRrrRRrrRk...',
  '...kbrrrrrrBk...',
  '...kbqbbqbBBk...',
  '..kbbqbbqbBBBk..',
  '.kBbkqbbqbBkBBk.',
  '.kkg.kkkkkk.gkk.',
  '..xxxxxxxxxxxx..',
])
// 폐광 돌바위(밝은 채석 바위, 금·흰 석영)와 철광석 바위(짙은 바위에 주황 광석 덩어리)
const NODE_STONE = sprite({ k: '#3a3530', l: '#ebe4d4', m: '#cfc6b3', d: '#a2988a', c: '#7c7266', q: '#ffffff', Q: '#bfe9ff', x: '#00000033' }, [
  '................',
  '................',
  '................',
  '.....kkkkkk.....',
  '...kklllmcmkk...',
  '..kllllllcmmmk..',
  '.klQqlllllcmmmk.',
  '.klqlllllmcmmmk.',
  '.kmlllllmmmcddk.',
  '.kmmmcmmmmmdddk.',
  '.kmmmmcmmdddQqk.',
  '.kkmmmcdddddqkk.',
  '..kmmmdQqddddk..',
  '...kkddddddkk...',
  '.....kkkkkk.....',
  '.xxxxxxxxxxxxxx.',
])
const NODE_IRON = sprite({ k: '#1e1f28', l: '#8d91a3', m: '#636779', d: '#454858', o: '#d9782e', O: '#ffc27a', r: '#8e4318', x: '#00000033' }, [
  '................',
  '................',
  '................',
  '.....kkkkkk.....',
  '...kklllmmOkk...',
  '..klOolllmormk..',
  '.kllorllllmmmmk.',
  '.klllllllmmmmmk.',
  '.kmlllllmmmmddk.',
  '.kOommOoommOodk.',
  '.kormmoooddordk.',
  '.kkmmmoorddddkk.',
  '..kmmmdddddddk..',
  '...kkddddddkk...',
  '.....kkkkkk.....',
  '.xxxxxxxxxxxxxx.',
])

// ── 폐광(2026-12-07 폐광 개편): 흙바닥·버팀목 벽·녹슨 레일·쓰러진 광차·꺼진 등불·돌무더기 ──
// 바닥·벽은 동굴 그림과 같은 틀(칸을 꽉 채움)에 갈색이 도는 흙·바위 색. 장식은 투명 배경 덧그림
const MINE_FLOOR_C: Record<string, string> = {
  f: '#4d4037', // 다져진 흙
  d: '#3f342c', // 얼룩
  l: '#67584b', // 자갈 윗면
  k: '#2c241e', // 갈라진 금
  w: '#5a4634', // 나뭇조각
}
const MINE_FLOOR = sprite(MINE_FLOOR_C, [
  'ffffffffffffffff',
  'fffffflfffffffff',
  'ffdffffffffffdff',
  'fffffffffffkffff',
  'ffffffffffkdffff',
  'ffffdfffffffffff',
  'fffffffffffffflf',
  'fflfffffffffffff',
  'ffffffffffffffdf',
  'ffffffffddffffff',
  'fffffffffffffkff',
  'ffdffffffffffdff',
  'fffffflfffffffff',
  'ffffffffffffffff',
  'fffffffffffffffd',
  'ffffffffffffffff',
])
const MINE_FLOOR_ALT = sprite(MINE_FLOOR_C, [
  'ffffffffffffffff',
  'ffffffffffffdfff',
  'fffwwwffffffffff',
  'fffffwwfffflffff',
  'ffffffffffffffff',
  'ffdffffffffffkff',
  'fffffffffffffkdf',
  'fffffffkkfffffff',
  'ffffffkdffffflff',
  'ffflffffffffffff',
  'ffffffffffffdfff',
  'ffffffffffffffff',
  'ffffdffffwwwffff',
  'ffffffffffffwfff',
  'fflfffffffffffff',
  'ffffffffffffffff',
])
const MINE_WALL = sprite({
  k: '#1c1612', // 틈
  h: '#7b6b5d', // 윗면
  r: '#5d4f44', // 바위
  m: '#473b32', // 그늘
  d: '#332a22', // 아래 어둠
}, [
  'hhhhhrrkhhhhhhrk',
  'rrrrrrmkrrrrrrmk',
  'rrrrrmmkrrrrrmmk',
  'mmrrmmmkmrrrmmmk',
  'dmmmmmdkmmmmmmdk',
  'kkkkkkkkkkkkkkkk',
  'hhhkhhhhhhhhkhhh',
  'rrrkrrrrrrrmkrrr',
  'rrmkrrrrrrmmkrrr',
  'mmmkmmrrrmmmkmmr',
  'ddmkmmmmmmmdkmmm',
  'kkkkkkkkkkkkkkkk',
  'hhhhhhkhhhhhhhkh',
  'rrrrrmkrrrrrrmkr',
  'mmrmmmkmmrrmmmkm',
  'kkkkkkkkkkkkkkkk',
])
// 벽 앞면 버팀목 틀: 기둥 둘과 가로보, 못 자국. 벽 위에 덧그린다
const MINE_BEAM = sprite({ k: '#24170e', l: '#b07f4c', m: '#8c6239', d: '#5e3f22', n: '#8a8f99' }, [
  'kkkkkkkkkkkkkkkk',
  'kllllllllllllllk',
  'kmmmnmmmmmmnmmmk',
  'kddddddddddddddk',
  'klmkkkkkkkkkklmk',
  'klmk........klmk',
  'klmk........klmk',
  'knmk........knmk',
  'klmk........klmk',
  'kldk........kldk',
  'klmk........klmk',
  'klmk........klmk',
  'kldk........kldk',
  'klmk........klmk',
  'kldk........kldk',
  'kddk........kddk',
])
// 녹슨 레일: 침목 넷 위에 레일 두 줄(바닥 덧그림). 끊긴 것은 한쪽 레일이 휘고 침목이 빠졌다
const RAIL_C = { t: '#5b4330', T: '#3e2d20', r: '#8a6f60', R: '#a5532e', s: '#c9b8a8' }
const MINE_RAIL = sprite(RAIL_C, [
  '................',
  '................',
  '................',
  '.tt..tt..tt..tt.',
  'ssssssssssssssss',
  'rRrrrrRrrrrrRrrr',
  '.tt..tt..tt..tt.',
  '.tt..tt..tt..tt.',
  '.tt..tt..tt..tt.',
  'ssssssssssssssss',
  'rrrRrrrrrRrrrrrR',
  '.TT..TT..TT..TT.',
  '................',
  '................',
  '................',
  '................',
])
const MINE_RAIL_BROKEN = sprite(RAIL_C, [
  '................',
  '................',
  '.............s..',
  '.tt..tt......rs.',
  'sssssssss...rR..',
  'rRrrrrRr........',
  '.tt..tt.........',
  '.tt..tt.....tt..',
  '.tt..tt.....tt..',
  'ssssssssssssssss',
  'rrrRrrrrrRrrrrrR',
  '.TT..TT.....TT..',
  '................',
  '................',
  '................',
  '................',
])
// 흩어진 돌무더기(바닥 덧그림)
const MINE_RUBBLE = sprite({ k: '#2a231d', l: '#9a8a7a', m: '#77685b', d: '#54483e' }, [
  '................',
  '................',
  '................',
  '................',
  '..........kk....',
  '.........klmk...',
  '.........kmdk...',
  '..kk......kk....',
  '.klmk...........',
  '.kmmdk.....kkk..',
  '..kdk.....klmmk.',
  '...k......kmddk.',
  '...........kkk..',
  '.....kk.........',
  '....kmdk........',
  '.....kk.........',
])
// 쓰러진 광차(바닥 칸 바로 위 벽 칸에 덧그린다: 벽 아래 움푹한 곳에 처박힌 모습)
const MINE_CART = sprite({ k: '#1a1410', i: '#6e737d', I: '#9aa0aa', R: '#9a4a24', o: '#c4652e', w: '#3a3a40', W: '#5a5a62', x: '#00000044' }, [
  '................',
  '................',
  '................',
  '................',
  '..kkkkkkkkkkk...',
  '..kIIiiiiIIIkk..',
  '..kiRRiiiRiiiik.',
  '..kiiioRiiiiRik.',
  '..kiRiiiiiioiik.',
  '...kiiiRiiiiiik.',
  '...kkkkkkkkkkkk.',
  '...kWwk....kWwk.',
  '...kwWk....kwWk.',
  '....kk......kk..',
  '..xxxxxxxxxxxx..',
  '................',
])
// 꺼진 등불: 벽에 박힌 못에 걸린 깨진 등(벽 앞면 덧그림)
const MINE_LANTERN = sprite({ k: '#1a1410', i: '#6e737d', I: '#9aa0aa', g: '#4a5a50', G: '#6f8576', R: '#8e4318' }, [
  '................',
  '................',
  '.......kk.......',
  '......kIIk......',
  '.......kk.......',
  '......kiik......',
  '.....kiIIik.....',
  '.....kGgGgk.....',
  '.....kgGkGk.....',
  '.....kGgggk.....',
  '.....kRiiRk.....',
  '......kkkk......',
  '................',
  '................',
  '................',
  '................',
])

// ── 광산: 수정·금광석·보석 바위, 사다리·엘리베이터, 갱도 입구(무너짐·열림) ──
const NODE_CRYSTAL = sprite({ k: '#1e1f28', m: '#636779', d: '#454858', l: '#8d91a3', c: '#6fd9ec', C: '#e2fcff', v: '#9a78e0', V: '#d3c2ff', x: '#00000033' }, [
  '................',
  '.......k........',
  '......kCk...k...',
  '..k...kcCk.kVk..',
  '.kCk..kccCkkvVk.',
  '.kcck.kcvckkvvk.',
  '.kcvkkkvvckkvvk.',
  '.kvvkllkvvkllkk.',
  'kllkkllllkkllllk',
  'kllmmmmmmmmmmmdk',
  'kmmmddmmmmmddddk',
  '.kmmmddmmmdddddk',
  '..kkmdddddddddk.',
  '....kkkkkkkkkk..',
  '.xxxxxxxxxxxxxx.',
  '................',
])
const NODE_GOLD = sprite({ k: '#1e1f28', l: '#9a9ca8', m: '#6e7080', d: '#4a4c5a', y: '#f5c92b', Y: '#fff1a0', o: '#b8860b', x: '#00000033' }, [
  '................',
  '................',
  '................',
  '.....kkkkkk.....',
  '...kkllYllmkk...',
  '..kllllyylmmmk..',
  '.kllyYlllmmoymk.',
  '.klllyllmmmmmmk.',
  '.kmlllllmyYmddk.',
  '.kmmymmmmmyoddk.',
  '.kmyYmmmddmmdYk.',
  '.kkmommmdddddyk.',
  '..kmmmdYydddddk.',
  '...kkddodddkk...',
  '.....kkkkkk.....',
  '.xxxxxxxxxxxxxx.',
])
const NODE_GEM = sprite({ k: '#1e1f28', l: '#8d91a3', m: '#636779', d: '#454858', r: '#ff4d6d', b: '#46a7ff', g: '#5be39a', w: '#ffffff', x: '#00000033' }, [
  '................',
  '................',
  '................',
  '.....kkkkkk.....',
  '...kkllllmmkk...',
  '..klwrlllmmbwk..',
  '.kllrrlllmmbbmk.',
  '.klllllllmmmmmk.',
  '.kmlllllmmmmddk.',
  '.kmmwgmmmmmddbk.',
  '.kmmggmmmdwddbk.',
  '.kkmmmmddrrdddk.',
  '..kmmmdddrwddk..',
  '...kkddddddkk...',
  '.....kkkkkk.....',
  '.xxxxxxxxxxxxxx.',
])
// 단단한 바위: 짙은 청회색 바위에 쇠빛 줄무늬(돌바위보다 어둡다)
const NODE_HARD = sprite({ k: '#1c1b24', l: '#8a8fa3', m: '#5f6479', d: '#3f4357', c: '#2c2f40', s: '#b9bfd3', x: '#00000033' }, [
  '................',
  '................',
  '.....kkkkkk.....',
  '...kkllsmmckk...',
  '..klllsllmmcmk..',
  '.kllsllllmmmcmk.',
  '.klllllmmmmcmmk.',
  '.kmllmmmmcmmddk.',
  '.kmmmmcmmmmddck.',
  '.kmmmmmmcdddddk.',
  '.kkmmcmdddddddk.',
  '..kmmmdddcdddk..',
  '..kkdddddddddk..',
  '...kkddddddkk...',
  '.....kkkkkk.....',
  '.xxxxxxxxxxxxxx.',
])
// 잡초: 바닥에 난 풀 덤불(곡괭이 없이 쳐 낸다)
const NODE_WEED = sprite({ k: '#1d3a1c', g: '#4c9a3a', G: '#7ccf55', d: '#2f6b2a', y: '#d9e36a', x: '#00000033' }, [
  '................',
  '................',
  '................',
  '......G.........',
  '..G...Gg...G....',
  '..gG..gG..Gg....',
  '..gG.GgG..gG.G..',
  '...gGgdgGGgdgg..',
  '..GgdgdgdgdgdG..',
  '..gdgddgdgdgdg..',
  '...gddkdgddkdg..',
  '...kdddkdddkdk..',
  '....kkdkkdkkk...',
  '.....kkkkkkk....',
  '.xxxxxxxxxxxxxx.',
  '................',
])
// 금: 물체 위에 덧그리는 갈라진 틈(남은 내구도가 최대보다 작을 때)
const NODE_CRACK = sprite({ k: '#1a1612', h: '#f5efe0aa' }, [
  '................',
  '................',
  '................',
  '......k.........',
  '......kh........',
  '.......k.k......',
  '.......kkk......',
  '......kk.k......',
  '.....kk..kk.....',
  '....kh....k.....',
  '....k...kkk.....',
  '........k.......',
  '................',
  '................',
  '................',
  '................',
])
// 구멍: 바닥에 뚫린 어두운 구멍(떨어지면 아래층)
const MINE_HOLE = sprite({ k: '#08060c', K: '#1b1722', M: '#4a4c5a', m: '#6e7080', s: '#9a9ca8', r: '#2b2733' }, [
  '................',
  '................',
  '....mmmmmmmm....',
  '..mmsmMMMMmsmm..',
  '.msmMKKKKKKMmsm.',
  '.mMKKkkkkkkKKMm.',
  '.mMKkkkkkkkkKMm.',
  '.MKkkkkkkkkkkKM.',
  '.MKkkkkkkkkkkKM.',
  '.mMKkkkkkkkkKMm.',
  '.mMKKkkkkkkKKMm.',
  '.msmMKKrrKKMmsm.',
  '..mmsmMMMMmsmm..',
  '....mmmmmmmm....',
  '................',
  '................',
])
// 폭탄: 둥근 검은 폭탄과 불붙은 심지
const BOMB = sprite({ k: '#0f0e14', b: '#2c2d3a', B: '#4a4d60', w: '#8a8fa3', f: '#ff9a2e', F: '#ffe27a', r: '#d94a2b', n: '#a58a5a', x: '#00000033' }, [
  '................',
  '..........F.....',
  '.........fFf....',
  '..........f.....',
  '.........nn.....',
  '.....kkkknkk....',
  '....kbbbbbbbk...',
  '...kbBBbbbbbbk..',
  '...kBwwbbbbbbk..',
  '...kBwbbbbbbbk..',
  '...kbbbbbbbbbk..',
  '...kbbbbbbbbrk..',
  '....kbbbbbbbk...',
  '.....kkkkkkk....',
  '.xxxxxxxxxxxxxx.',
  '................',
])
/** 폭발 연출: 5×5칸(80px) 정사각 그림, 가운데가 터진 칸. 3프레임(불씨 → 큰 불꽃 → 연기). 반지름은 폭탄 범위 2칸 */
function blastFrame(frame: 0 | 1 | 2): Sprite {
  const N = 80
  const c = (N - 1) / 2
  const rows: string[] = []
  for (let y = 0; y < N; y++) {
    let row = ''
    for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - c, y - c)
      const a = Math.atan2(y - c, x - c)
      const jag = 1 + 0.12 * Math.sin(a * 7 + frame * 1.7)
      let ch = '.'
      if (frame === 0) ch = d < 9 * jag ? 'F' : d < 16 * jag ? 'f' : d < 22 * jag ? 'r' : '.'
      else if (frame === 1) ch = d < 14 * jag ? 'F' : d < 26 * jag ? 'f' : d < 34 * jag ? 'r' : d < 38 * jag ? 'k' : '.'
      else {
        const ring = d > 22 * jag && d < 38 * jag
        ch = ring && (x * 3 + y * 5) % 4 !== 0 ? 's' : d < 22 * jag && (x + y * 3) % 5 === 0 ? 'g' : '.'
      }
      row += ch
    }
    rows.push(row)
  }
  return sprite({ F: '#fff3a8', f: '#ffa532', r: '#e0501f', k: '#4a2a1a99', s: '#8a8a94aa', g: '#c8c8d0aa' }, rows)
}
const MINE_PAL: Record<string, string> = { k: '#14121a', K: '#2b2733', w: '#b07a45', W: '#8b5a2b', o: '#3b2a1e', m: '#6e7080', M: '#4a4c5a', s: '#9a9ca8', i: '#a7b0b8', I: '#6b7480', y: '#f2d35a', r: '#6b4a2b', q: '#6fd9ec' }
/** 아래로 내려가는 사다리: 바위 테두리 구멍 안으로 사다리가 내려간다 */
const MINE_LADDER_DOWN = sprite(MINE_PAL, [
  'MMMMMMMMMMMMMMMM',
  'MsmmmmmmmmmmmmsM',
  'MmkkkkkkkkkkkkmM',
  'MmkkWkkkkkkWkkmM',
  'MmkkWwwwwwwWkkmM',
  'MmkkWkkkkkkWkkmM',
  'MmkkWwwwwwwWkkmM',
  'MmkkWkkkkkkWkkmM',
  'MmkkWwwwwwwWkkmM',
  'MmkkWkkkkkkWkkmM',
  'MmkkWwwwwwwWkkmM',
  'MmkkWkkkkkkWkkmM',
  'MmkkkkkkkkkkkkmM',
  'MsmkkkkkkkkkkmsM',
  'MMMMMMMMMMMMMMMM',
  'MMMMMMMMMMMMMMMM',
])
/** 위로 올라가는 사다리: 벽에 기대 세운 나무 사다리 */
const MINE_LADDER_UP = sprite(MINE_PAL, [
  'MMMMMMMMMMMMMMMM',
  'MMMMMoWwMMWwoMMM',
  'MMMMMoWwwwWwoMMM',
  'MMMMMoWwMMWwoMMM',
  'MMMMMoWwwwWwoMMM',
  'MMMMMoWwMMWwoMMM',
  'MMMMMoWwwwWwoMMM',
  'MMMMMoWwMMWwoMMM',
  'MMMMMoWwwwWwoMMM',
  'MMMMMoWwMMWwoMMM',
  'MMMMMoWwwwWwoMMM',
  'MMMMMoWwMMWwoMMM',
  'MMMMMoWwwwWwoMMM',
  'MMMMMoWwMMWwoMMM',
  'MMMMMoWwwwWwoMMM',
  'MMMMMoWwMMWwoMMM',
])
/** 엘리베이터: 쇠창살 우리와 나무 바닥 */
const MINE_LIFT = sprite(MINE_PAL, [
  'MMMMMMMMMMMMMMMM',
  'MiiiiiiiiiiiiiiM',
  'MIiMMMMMMMMMMiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiKiKiKiKiKiiIM',
  'MIiMMMMMMMMMMiIM',
  'MwwwwwwwwwwwwwwM',
  'MWWWWWWWWWWWWWWM',
  'MMMMMMMMMMMMMMMM',
])
/** 동굴 입구 2×2칸(32×32): 무너진 모습 */
const MINE_DOOR_BROKEN = sprite(MINE_PAL, [
  'MMKMmMMMMMMMMMmMmMMMMmMMmMMMMMMM',
  'MMKmMMMMMMMMMMKMmMMMMMMKMMmMMMMM',
  'mMMMMMMKMKMMMMMmMMKMMMMMMMmmmMMM',
  'MMMoWWWWWWWWWWMMMMWWWWWWWWWWoMMK',
  'MMMowwwwwwwwwwMMMMwwwwwwwwwwoMMM',
  'MMMoWWWWWWWWWWkMMkWWWWWWWWWWoMMM',
  'mMMoWWWWWWWWWWMMMMWWWWWWWWWWoMKM',
  'MmMoWwWWMMMMMMMMMMMMMMMMWwWWoMMM',
  'MmMoWwWWmKsMMmmMmmMKMKMmWwWWoMMM',
  'MMMoWwWWMMKMMmMMsmMKMMMMWwWWoMMK',
  'MmMoWwWWsWKMMmmmMKMsKssMWwWWoMMM',
  'mMMoWwWWMwWMMMMmMMMMMmMMWwWWoKKM',
  'mMMoWwWWmmwWmMKmmMMmMmMsWwWWoMMM',
  'MMKoWwWWMMKwWmMmmKMmmrsMWwWWoMMM',
  'MMMoWwWWMsKKwWMMMKKMrWMKWwWWoKMM',
  'MMMoWwWWKmKMmwWmMKMrWMmmWwWWomMM',
  'MMKoWwWWMMmKMswWsMrWMmMMWwWWoMMM',
  'MKMoWwWWsmMmmKMwWrWKMmsMWwWWomMm',
  'MMMoWwWWMKmmKmMMrWMMMsmmWwWWoMMK',
  'MmMoWwWWMmsKKKMrWwWMKMMmWwWWoMMM',
  'MmMoWwWWMMMKmsrWMmwWMMMMWwWWoMMM',
  'MMmoWwWWMMmMmrWKKMMwWMKMWwWWoMMM',
  'KMMoWwWWsmKMrWMMMmMMwWmKWwWWoMMM',
  'MMKoWwWWKKMrWmmmMMmKswWMWwWWoMMM',
  'MMMoWwWWMsrWmMMsmmsMMswMWwWWoMmM',
  'MMMoWwWWKsWMKMKmKMmKKMMsWwWWoMMM',
  'mMMoWwmWMmmKmMMmMMmMmmmmmwWWoMMM',
  'MmMoWwsWmsmmsmmsmmsMmsMmswWWoMMm',
  'mMMoWwmmsmmsmmsmmsmmsmmsmmWWoKMM',
  'MMMoWwmsmmsmmsmmsmmsmmsmmsWWoMMM',
  'MMmoWwsmmsmmsmmsmmsmmsmmsmWWommM',
  'KKKoWwWWMMMMMMMMMMMMMMMMWwWWoKKK',
])
/** 동굴 입구: 보수한 갱도(나무 틀 안 어두운 입구) */
const MINE_DOOR_OPEN = sprite(MINE_PAL, [
  'MKMmMMmMmMmmMMKMMMMMMmMMKmMMMMMM',
  'MmmMMMMMMMMMMMMMMMMmMMKMmMMMMMMM',
  'MMMMMMmMMMMMMMmMKmmMKMMMmMMMMMMM',
  'MMMoWWWWWWWWWWWWWWWWWWWWWWWWomMK',
  'MmmowwwwwwwwwwwwwwwwwwwwwwwwomMM',
  'MMMoWWWWWWWWWWWWWWWWWWWWWWWWoMMM',
  'MMMoWWWWWWWWWWWWWWWWWWWWWWWWoMMM',
  'MMKoWwWWkkkkkkkyykkkkkkkWwWWomMM',
  'mMKoWwWWyKKKKKKKKKKKKKKyWwWWoMMM',
  'MMMoWwWWyKKKKKKKKKKKKKKyWwWWoMMm',
  'MMmoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'mMmoWwWWkKKkkkkkkkkkkKKkWwWWoMMm',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWoKMM',
  'mMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MmMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MmMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'KMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MKMoWwWWkKKkkkkkkkkkkKKkWwWWoMMm',
  'mMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'mmMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMm',
  'mmMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMK',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWomKM',
  'MMMoWwWWkKKkkkkkkkkkkKKkWwWWoMKM',
  'MMmoWwWWkKKkkkkkkkkkkKKkWwWWoMMM',
  'mMMoWwWWkKKkkkkkkkkkkKKkWwWWoMMm',
  'KKKoWwWWkWKkWkkWkkWkkWKkWwWWoKKK',
])
const DECO_MEMORIAL_LAMP = sprite({ ...DECO_PAL, q: '#f2a93b', C: '#fff1b8', v: '#d7503a' }, [
  '................',
  '.......vv.......',
  '......vvvv......',
  '.....MqCCqM.....',
  '....MqCCCCqM....',
  '....MqCCCCqM....',
  '....MqCCCCqM....',
  '.....MqCCqM.....',
  '......vvvv......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.....oooooo.....',
])
const DECO_CRYSTAL_LAMP = sprite({ ...DECO_PAL, q: '#6fd9ec', C: '#e2fcff', v: '#9a78e0' }, [
  '................',
  '......MMMM......',
  '.....MqCCqM.....',
  '....MqCCCCqM....',
  '....MqCqqCqM....',
  '....MqCCCCqM....',
  '.....MqCCqM.....',
  '......MMMM......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.......MM.......',
  '.....oooooo.....',
])

const TELEPORTER_PALETTE: Record<string, string> = {
  k: '#2a2135', // 외곽선
  x: '#1f2a1c55', // 바닥 그림자
  s: '#a7b0b8', // 받침 돌 윗면
  S: '#78828c', // 받침 돌 옆면·이음매
  h: '#d3d9de', // 받침 밝은 테
  w: '#f4f0e4', // 탑 흰 칠
  W: '#cbc3b0', // 흰 칠 그늘
  v: '#ffffff', // 흰 칠 밝은 줄
  r: '#d6453a', // 붉은 띠
  R: '#a1322b', // 붉은 띠 그늘
  d: '#7a4a2a', // 문
  D: '#553220', // 문 그늘
  y: '#ffd23f', // 금빛 꼭지·문고리
  i: '#3c4352', // 철제 등롱틀·난간
  I: '#646d80', // 회랑 윗면
  g: '#35505f', // 꺼진 유리
  G: '#6f8ea0', // 유리 반사
  c: '#c4473c', // 붉은 지붕
  C: '#8e2f29', // 지붕 그늘
  e: '#ee8a7d', // 지붕 하이라이트
}
const TELEPORTER = sprite(TELEPORTER_PALETTE, [
  '..............kyyk..............',
  '.............kcccCk.............',
  '..........kcecccccCCCk..........',
  '...........kGgiGgiggk...........',
  '...........kGgiGgiggk...........',
  '...........kggiggiggk...........',
  '........iiikggiggiggkiii........',
  '........i..kggiggiggk..i........',
  '........i..kggiggiggk..i........',
  '.......kIIIIIIIIIIIIIIIIk.......',
  '.......kiiiiiiiiiiiiiiiik.......',
  '.......kkkkkwvwwwwWWkkkkk.......',
  '...........kwvwwwwWWk...........',
  '...........kwvwwwwWWk...........',
  '...........krrrrrrRRk...........',
  '...........krrrrrrRRk...........',
  '...........krrrrrrRRk...........',
  '...........krrrrrrrRRk..........',
  '..........kwvwwwwwwWWk..........',
  '..........kwvwwwwwwWWk..........',
  '..........kwvwwGiwwWWk..........',
  '..........kwvwwiiwwWWk..........',
  '..........kwvwwwwwwWWk..........',
  '..........kwvwwwwwwWWk..........',
  '..........kwvwwwwwwWWk..........',
  '..........krrrrrrrrRRk..........',
  '..........krrrrrrrrRRk..........',
  '..........krrrrrrrrRRk..........',
  '..........krrrrrrrrRRk..........',
  '..........kwvwwwwwwWWk..........',
  '..........kwvwwwwwwWWk..........',
  '........kkwvwwwkkwwWWkkk........',
  '.....kkkhkwvwwkDDkwwWWkhkkk.....',
  '...kkhssskwvwkdddDkwWWkssshkk...',
  '..khssssskwvwkdddDkwWWkssssshk..',
  '..kssSssskwvwkddyDkwWWksssSssk..',
  '.khsssSsskwvwkdddDkwWWkssSssshk.',
  '..ksssssskwvwkdddDkwWWkssssssk..',
  '..ksSsssskwvwkdddDkwWWkssssSsk..',
  '.kSssssssSSSSSSSSSSSSSSssssssSk.',
  '..kSSssssssssssssssssssssssSSk..',
  '..kSSSSkssssSssssssSsssskSSSSk..',
  '...kkSSSSSSSSSSSSSSSSSSSSSSkk...',
  '..xxxkkkSSSkSSSSkSSSkSSSkkkxxx..',
  '.xxxxxxxkkkkkkkkkkkkkkkkxxxxxxx.',
  '..xxxxxxxxxxxxxxxxxxxxxxxxxxxx..',
  '....xxxxxxxxxxxxxxxxxxxxxxxx....',
  '.........xxxxxxxxxxxxxx.........',
])
const TELEPORTER_GLOW: Record<string, string> = {
  y: '#ffe27a', // 불빛
  Y: '#fff3b0', // 밝은 불빛
  W: '#ffffff', // 불빛 심지
  a: '#fff3b0cc', // 가까운 빛살
  b: '#ffe27a77', // 먼 빛살
}
const TELEPORTER_GLOW_0 = sprite(TELEPORTER_GLOW, [
  '................................',
  '................................',
  '................................',
  '............yy.yy.yy............',
  '............Yy.YY.yY............',
  '..bbbbbaaaa.Yy.WW.yY.aaaabbbb...',
  '...bbbbaaaa.Yy.WW.yY.aaaabbbbb..',
  '............Yy.YY.yY............',
  '............yy.yy.yy............',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
])
const TELEPORTER_GLOW_1 = sprite(TELEPORTER_GLOW, [
  '................................',
  '.......a.......WW.......a.......',
  '........a..............a........',
  '.........a..yy.yy.yy..a.........',
  '............Yy.YY.yY............',
  '.....b......Yy.WW.yY......b.....',
  '....b.......Yy.WW.yY.......b....',
  '......b.....Yy.YY.yY.....b......',
  '............yy.yy.yy............',
  '................................',
  '................................',
  '................................',
  '.........a............a.........',
  '................................',
  '................................',
  '................................',
])

// ── 3단계 지역 타일: 산 호수·동굴·섬 ──
// 물 다섯 종은 2프레임, 칸을 꽉 채우고 가장자리끼리 이어진다
const LAKE: Record<string, string> = {
  a: '#1f6f78', // 바탕: 차갑고 짙은 청록
  d: '#185c66', // 깊은 결
  b: '#3a8f96', // 잔잔한 물결
  c: '#a6dede', // 차가운 반짝임
}
// 동굴 웅덩이: 검푸른 물에 천장에서 떨어진 물방울 고리
const CAVE_POOL: Record<string, string> = {
  a: '#14243a', // 바탕
  d: '#0d1829', // 깊은 결
  b: '#2a4a70', // 물방울 고리
  c: '#6f9cc8', // 물방울
}
// 수정 웅덩이: 물속에서 솟은 보랏빛 수정과 그 둘레의 빛
const CRYSTAL: Record<string, string> = {
  a: '#2e4f96', // 바탕
  d: '#243f7c', // 깊은 결
  b: '#5f9fe0', // 수정 둘레 빛
  c: '#a8f0ff', // 수정 밝은 모서리
  m: '#c09cff', // 수정
  M: '#7c55d6', // 수정 그늘
  w: '#ffffff', // 반짝임
}
// 용암: 붉게 일렁이는 바탕 위로 식은 껍질이 떠다니고 뜨거운 줄기가 비친다
const LAVA: Record<string, string> = {
  a: '#c8371f', // 바탕
  d: '#7e1d14', // 식은 껍질
  b: '#f27a2c', // 뜨거운 줄기
  c: '#ffd25a', // 가장 뜨거운 곳
  w: '#fff3b8', // 터지는 거품
}
// 석호: 얕고 밝은 옥빛, 바닥에 일렁이는 빛 그물
const LAGOON: Record<string, string> = {
  a: '#3cc4b4', // 바탕
  b: '#86e6d8', // 빛 그물
  c: '#e6fffa', // 반짝임
  s: '#5fd3b0', // 비치는 모래 바닥
}

const LAKE_0 = sprite(LAKE, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaabbbbaaaaaaaaa',
  'aaaaaaaaaaaddaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaacaaaaaa',
  'addaaaabbbbaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaabbbba',
  'aaaaaaaaaaaaacaa',
  'aaaddaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaabbbaaaaaaaa',
  'aaaaaaaaaaaaadda',
  'aaaaaaaaaaaaaaaa',
])

const LAKE_1 = sprite(LAKE, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaabbbbaaaaaaa',
  'aaaaaaaaaaaaddaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaddaaaaabbbbaaa',
  'aaaaaaaaaaacaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaabbb',
  'baaaaaaaaaaaaaaa',
  'aaaaddaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaacaaabbbaaaaaa',
  'aaaaaaaaaaaaddda',
  'aaaaaaaaaaaaaaaa',
])

const CAVE_POOL_0 = sprite(CAVE_POOL, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaddaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaabaaaa',
  'aaaaaaaaaabcbaaa',
  'aaaaaaaaaaabaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaabbbaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaddaa',
  'adaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])

const CAVE_POOL_1 = sprite(CAVE_POOL, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaddaaaaaaaaaaa',
  'aaaaaaaaaabbbaaa',
  'aaaaaaaaabaaabaa',
  'aaaaaaaaabaaabaa',
  'aaaaaaaaabaaabaa',
  'aaaaaaaaaabbbaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaabbbaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaadda',
  'aadaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])

const CRYSTAL_0 = sprite(CRYSTAL, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaadaaa',
  'aaaawaaaaaaaaaaa',
  'aaaacaaaaaaaaaaa',
  'aaacmcaaaaaaaaaa',
  'aaacmMaaaaaaabaa',
  'aabcmMMbaaaaaaaa',
  'aaabbbbaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaacaaaa',
  'adaaaaaaaacmcaaa',
  'aaaaaaaaabcmMbaa',
  'aaaaaaaaaabbbaaa',
  'aaaabaaaaaaaaaaa',
  'aaaaaaaaaaaaadaa',
  'aaaaaaaaaaaaaaaa',
])

const CRYSTAL_1 = sprite(CRYSTAL, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaacaaaaaaaadaa',
  'aaacmcaaaaaaaaaa',
  'aaacmMaaaaaaaaaa',
  'abbcmMMbbaaaaaaa',
  'aaabbbbaaaaaaaba',
  'aaaaaaaaaaawaaaa',
  'aaaaaaaaaaacaaaa',
  'aaaaaaaaaacmcaaa',
  'adaaaaaabbcmMbba',
  'aaaaaaaaaabbbaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaabaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])

const LAVA_0 = sprite(LAVA, [
  'aaaaaaaaaaaaaaaa',
  'aaddddaaaaaabbaa',
  'adddddaaaabbcbaa',
  'aaddaaaaaaabbaaa',
  'aaaaaabbaaaaaaaa',
  'aaaaabccbaaaddda',
  'aaaaaabbaaadddda',
  'abbaaaaaaaaaddaa',
  'bccbaaaaaaaaaaaa',
  'abbaaaddaaaaaaaa',
  'aaaaadddddaaabaa',
  'aaaaaaddddaabwba',
  'aaaaaaaaaaaaabaa',
  'aabbbaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaddaaa',
])

const LAVA_1 = sprite(LAVA, [
  'aaaaaaaaaaaaaaaa',
  'aaaddddaaaaaaaaa',
  'aadddddaaaaabbaa',
  'aaaddaaaaaabccba',
  'aaaaaaaaaaaabbaa',
  'aaaaaabbaaaaddda',
  'aaaaabccbaadddda',
  'aaaaaabbaaaaddaa',
  'abbaaaaaaaaaaaaa',
  'bccbaaddaaaaaaaa',
  'abbaadddddaaaaaa',
  'aaaaaaddddaaaaaa',
  'aaaaaaaaaaaaawaa',
  'aaabbbaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaddaa',
])

const LAGOON_0 = sprite(LAGOON, [
  'aaaaabaaaaaaabaa',
  'aaaabaaaaaaaabaa',
  'bbbbaaaaaaaabaab',
  'aaaaabaaaabbaaaa',
  'aaaaaabbbbaaaaaa',
  'aaaaaaaabaaaaaaa',
  'aasaaaaabaaaaaaa',
  'aaaaaaaaabbbaaaa',
  'baaaaaabaaaabbbb',
  'abbbbbbaaaaaaaaa',
  'aaaaaaabaaaaacaa',
  'aaaaaaaabaaaaaaa',
  'aacaaaabaaaasaaa',
  'aaaaaabaaaaaaaaa',
  'aaaaaabaaaaaaaba',
  'aaaaabaaaaaaabaa',
])

const LAGOON_1 = sprite(LAGOON, [
  'aaaaaabaaaaaaaba',
  'aaaaaabaaaaaaaba',
  'aaaaabaaaaaaaaba',
  'bbbbbaaaacaaabaa',
  'aaaaaabaaaabbaaa',
  'aaaaaaabbbbaaaaa',
  'aaaaaaaaabaaaaaa',
  'aaasaaaaabaaaaaa',
  'aaaaaaaaaabbbaaa',
  'bbaaaaaabaaaabbb',
  'aabbbbbbaaaaaaaa',
  'aaaaaaaabaaaaaaa',
  'aaaaaaaaabaaaaaa',
  'aaaacaaabaaaasaa',
  'aaaaaaabaaaaaaaa',
  'aaaaaaabaaaaaaab',
])

// 동굴 바닥: 어두운 돌바닥, 갈라진 금과 자갈. 칸을 꽉 채운다
const CAVE_FLOOR: Record<string, string> = {
  f: '#4a4553', // 바닥
  d: '#3c3845', // 얼룩
  l: '#625c6e', // 자갈 윗면
  k: '#2c2933', // 갈라진 금
}
const TILE_CAVE_FLOOR = sprite(CAVE_FLOOR, [
  'ffffffffffffffff',
  'fffffflfffffffff',
  'ffdffffffffkffff',
  'fffffffffffkffff',
  'ffffffffffkdffff',
  'ffffkkkfffkfffff',
  'fffkdfffffffffff',
  'fflkffffffffflff',
  'ffkfffffffffffdf',
  'ffffffffddffffff',
  'fffffffffffffkkf',
  'ffdfffffffffkdff',
  'fffffflffffkffff',
  'fffffffffffkffff',
  'fffffffffffffffd',
  'ffffffffffffffff',
])

// 동굴 벽: 어긋나게 쌓인 큰 바윗덩이, 윗면은 밝고 아래는 어둡다
const CAVE_WALL: Record<string, string> = {
  k: '#1e1b24', // 틈
  h: '#7a7288', // 윗면
  r: '#5a5366', // 바위
  m: '#463f52', // 그늘
  d: '#332e3d', // 아래 어둠
}
const TILE_CAVE_WALL = sprite(CAVE_WALL, [
  'hhhhhrrkhhhhhhrk',
  'rrrrrrmkrrrrrrmk',
  'rrrrrmmkrrrrrmmk',
  'mmrrmmmkmrrrmmmk',
  'dmmmmmdkmmmmmmdk',
  'kkkkkkkkkkkkkkkk',
  'hhhkhhhhhhhhkhhh',
  'rrrkrrrrrrrmkrrr',
  'rrmkrrrrrrmmkrrr',
  'mmmkmmrrrmmmkmmr',
  'ddmkmmmmmmmdkmmm',
  'kkkkkkkkkkkkkkkk',
  'hhhhhhkhhhhhhhkh',
  'rrrrrmkrrrrrrmkr',
  'mmrmmmkmmrrmmmkm',
  'kkkkkkkkkkkkkkkk',
])

// 동굴 입구: 절벽(tile-cliff와 같은 바위색)에 뚫린 아치형 어둠, 아래는 동굴 바닥
const CAVE_MOUTH: Record<string, string> = {
  k: '#3d3a44', // 틈·아치 테두리
  h: '#b8b2ba', // 윗면 밝은 모서리
  r: '#8f8993', // 바위
  m: '#756f7b', // 바위 그늘
  d: '#5a5560', // 아래 어둠
  O: '#2a2433', // 입구 안 희미한 벽
  o: '#141119', // 깊은 어둠
  f: '#4a4553', // 동굴 바닥
}
const TILE_CAVE_MOUTH = sprite(CAVE_MOUTH, [
  'hhhhhhhhhhhhhhhh',
  'hrrrrkkkkkkrrrrh',
  'rrrkkOOOOOOkkrrr',
  'rrkOOooooooOOkrr',
  'rmkOooooooooOkmr',
  'mmkOooooooooOkmm',
  'mkOooooooooooOkm',
  'mkOooooooooooOkm',
  'rkOooooooooooOkr',
  'rkOooooooooooOkr',
  'mkOooooooooooOkm',
  'mkOooooooooooOkm',
  'dkOOooooooooOOkd',
  'dkfOOooooooOOfkd',
  'dkffffOOOOffffkd',
  'dkffffffffffffkd',
])

// 선착장 판자: 부두보다 붉고 어두운 가로 판자 네 장(폭이 조금씩 다름), 양옆 어두운 테두리. 물이 비치지 않는다
const DOCK: Record<string, string> = {
  n: '#3b2a22', // 틈·테두리
  U: '#d9a271', // 판자 윗면 밝은 줄
  u: '#b97d4c', // 판자
  g: '#9a6238', // 나뭇결
  G: '#7c4b2b', // 판자 아래 그늘
}
const DOCK_PLANK = sprite(DOCK, [
  'nUUUUUUUUUUUUUUn',
  'nuuuuuuuuuuuuuun',
  'nGGGGGGGGGGGGGGn',
  'nnnnnnnnnnnnnnnn',
  'nUUUUUUUUUUUUUUn',
  'nuuuggguuuuuuuun',
  'nGGGGGGGGGGGGGGn',
  'nnnnnnnnnnnnnnnn',
  'nUUUUUUUUUUUUUUn',
  'nuuuuuuuuuuuuuun',
  'nnnnnnnnnnnnnnnn',
  'nUUUUUUUUUUUUUUn',
  'nuuuuuuuuuuuuuun',
  'nuuuuuuuuuuuuuun',
  'nGGGGGGGGGGGGGGn',
  'nnnnnnnnnnnnnnnn',
])

// 야자수: 나무처럼 아래 16px가 자기 칸(줄기 밑동), 위 16px는 윗칸에 겹친다. 늘어진 잎 여섯 갈래와 열매
const PALM: Record<string, string> = {
  k: '#1d3b2a', // 외곽선
  L: '#3fa65f', // 잎
  l: '#82d47c', // 잎 밝은 쪽
  D: '#2a7a49', // 잎 그늘
  c: '#6b4a2a', // 열매
  C: '#9a6c3c', // 열매 밝은 쪽
  t: '#b08850', // 줄기
  h: '#d2ad74', // 줄기 밝은 쪽
  T: '#86603a', // 줄기 마디
  x: GROUND_SHADOW,
}
const TILE_PALM = sprite(PALM, [
  '................',
  '..kkk......kkk..',
  '.kLlLk....kLlLk.',
  'kLlLLLkkkkLLLlLk',
  'kLLDDLLlLLLDDLLk',
  'kLDkkDLLlLDkkDLk',
  'kDk.kLDLLDLk.kDk',
  'kk.kLLDcCDLLk.kk',
  '..kLLDkcCckDLLk.',
  '.kLDDk.cckckDDLk',
  '.kDk..kthTk.kkDk',
  '.kk...kthTk...k.',
  '......kthTk.....',
  '.......kthTk....',
  '.......kTthk....',
  '.......kthTk....',
  '.......kthTk....',
  '......kthTk.....',
  '......kTthk.....',
  '......kthTk.....',
  '......kthTk.....',
  '......kTthk.....',
  '......kthTk.....',
  '......kTthk.....',
  '.....kthhTTk....',
  '....xkkkkkkkx...',
  '....xxxxxxxxxx..',
  '................',
  '................',
  '................',
  '................',
  '................',
])

// ── 찌 5종(상점·가방 아이콘, 16×16): 코르크 / 함정 / 가시 바늘 / 회전 / 호기심 ──
const TACKLE_CORK = sprite(
  { k: '#2b2118', R: '#e0483c', r: '#a82e2a', w: '#ff9a8a', C: '#c8935a', c: '#e6b87c', d: '#8f6238' },
  [
    '.......kk.......',
    '.......kk.......',
    '......kRRk......',
    '.....kRwRRk.....',
    '.....kRRRRk.....',
    '.....krRRrk.....',
    '....kkkkkkkk....',
    '...kcCCCCCCdk...',
    '..kcccCCCCCCdk..',
    '..kcCCCCCCdCdk..',
    '..kCCCCdCCCCdk..',
    '..kCCdCCCCCddk..',
    '...kCCCCCCdddk..',
    '....kddddddk....',
    '.....kkkkkk.....',
    '.......kk.......',
  ],
)

const TACKLE_TRAP = sprite(
  { k: '#2b2118', t: '#d8b878', T: '#a07a4a', n: '#5a4630', b: '#7a5a3a', B: '#523a24' },
  [
    '................',
    '....kkkkkkkk....',
    '...kbtttttTBk...',
    '..kbbbbbbbbBBk..',
    '..kkkkkkkkkkkk..',
    '..ktnttnttnttk..',
    '..kTtnttnttntk..',
    '..kttntttnttnk..',
    '..kntnnnnnntnk..',
    '..kTnttnttnttk..',
    '...kttntnttntk..',
    '...kTtnnnnnTTk..',
    '....kttntnttk...',
    '....kTTnTnTTk...',
    '.....kkkkkkk....',
    '................',
  ],
)

const TACKLE_BARBED = sprite(
  { k: '#1d2026', g: '#c4ccd6', G: '#7d8895', w: '#f4f8fc', r: '#d0443a' },
  [
    '......kkkk......',
    '.....kgwwGk.....',
    '.....kg..Gk.....',
    '.....kGkkGk.....',
    '......kgGk......',
    '.....kkgGk......',
    '....kwkgGk......',
    '.....kkgGkk.....',
    '......kgGkwk....',
    '......kgGkk.....',
    '......kgGk......',
    '.k....kgGk......',
    'kwk...kgGk......',
    'kgGk.kgGk.......',
    '.kgGGGgk........',
    '..kkkkk.........',
  ],
)

const TACKLE_SPINNER = sprite(
  { k: '#1d2026', s: '#dfe6ee', S: '#8e9db0', w: '#ffffff', y: '#f2c94c', Y: '#b88a1c', g: '#7d8895' },
  [
    '...kkk..........',
    '..k...k.........',
    '...kkk..........',
    '...kgk..kkkk....',
    '...kgggkswwsk...',
    '...kgk.kswSSk...',
    '...kyk.kssSSk...',
    '...kYk.kssSSk...',
    '...kgk.kssSSk...',
    '...kgggkssSSk...',
    '...kgk..kSSk....',
    '...kgk..kkkk....',
    '...kgk..........',
    '...kkk..........',
    '..k...k.........',
    '...kkk..........',
  ],
)

const TACKLE_CURIOUS = sprite(
  { k: '#2a1a40', P: '#8a4fd0', p: '#5e2f9e', l: '#b98cf0', w: '#f1e6ff', q: '#fff4a8', c: '#d8b878', C: '#8f7438' },
  [
    '.......kk.......',
    '......kCCk......',
    '.....kkccCkk....',
    '....kPPPPPPpk...',
    '...kPPlqqqPPpk..',
    '..kPllqPPqPPpk..',
    '..kPlPPPPqPPpk..',
    '..kPlPPPqPPPpk..',
    '..kPPPPqqPPPpk..',
    '..kPPPPqPPPppk..',
    '..kPPPPPPPPppk..',
    '..kPPPPqPPPppk..',
    '...kPPPPPPppk...',
    '....kppppppk....',
    '.....kkkkkk.....',
    '................',
  ],
)

// ── 큰 지도 표시(9×9): 축소 그림 위에서 눈에 띄게 어두운 외곽선 1px. 전부 자체 디자인 ──
const MAP_INK = '#2a2135'
// 현재 위치: 위에서 본 비니(청록)와 산호색 방울, 흰 테두리
const MAP_YOU = sprite({ k: MAP_INK, w: '#fbf7ee', h: '#2f6b7c', p: '#f27d5e', P: '#ffb199' }, [
  '..kkkkk..',
  '.kwwwwwk.',
  'kwwhhhwwk',
  'kwhhphhwk',
  'kwhpPphwk',
  'kwhhphhwk',
  'kwwhhhwwk',
  '.kwwwwwk.',
  '..kkkkk..',
])
// 낚시 자리: 빨강·흰 찌
const MAP_SPOT = sprite({ k: MAP_INK, r: '#e2483b', R: '#ff9a8a', w: '#fbf7ee', s: '#c9d1d8' }, [
  '...kkk...',
  '..krrrk..',
  '.krrRrrk.',
  '.krrrrrk.',
  '.kkkkkkk.',
  '.kwwwwsk.',
  '.kwwwwsk.',
  '..kwwsk..',
  '...kkk...',
])
// 출구: 화살 모양 나무 표지판
const MAP_EXIT = sprite({ k: MAP_INK, u: '#e9c58e', U: '#a2703f', b: '#7a4e30' }, [
  '.kkkkkk..',
  'kuuuuuuk.',
  'kuUUUUuuk',
  'kuuuuuuk.',
  '.kkkkkk..',
  '...kbk...',
  '...kbk...',
  '...kbk...',
  '..kkkkk..',
])
// 잠긴 문: 금빛 자물쇠
const MAP_GATE = sprite({ k: MAP_INK, y: '#f4c542', Y: '#c8962a', s: '#c9d1d8' }, [
  '...kkk...',
  '..ksssk..',
  '.ks...sk.',
  'kkkkkkkkk',
  'kyyyyyyyk',
  'kyyykyyyk',
  'kyyykyyyk',
  'kYYYYYYYk',
  'kkkkkkkkk',
])
// 선착장: 흰 돛 단 작은 배
const MAP_DOCK = sprite({ k: MAP_INK, w: '#fbf7ee', W: '#d9dfe6', b: '#b97d4c', B: '#7c4b2b' }, [
  '....k....',
  '...kwk...',
  '..kwwWk..',
  '.kwwwwWk.',
  '....k....',
  'kkkkkkkkk',
  'kbbbbbbbk',
  '.kBBBBBk.',
  '..kkkkk..',
])
// 상점: 붉은 지붕 집
const MAP_SHOP = sprite({ k: MAP_INK, r: '#d9654b', R: '#ef8f6c', w: '#e9f2f5', d: '#6b4430' }, [
  '....k....',
  '...kRk...',
  '..kRrrk..',
  '.kRrrrrk.',
  'kkkkkkkkk',
  '.kwwwwwk.',
  '.kwwdwwk.',
  '.kwwdwwk.',
  '.kkkkkkk.',
])
// 순간이동기: 흰·붉은 줄무늬 등대 신호기(게임 속 구조물을 줄인 모양), 금빛 등롱
const MAP_TELEPORTER = sprite({ k: MAP_INK, y: '#ffd23f', r: '#d9483b', w: '#fbf7ee', g: '#9eabb3' }, [
  '...kyk...',
  '..krrrk..',
  '..kyyyk..',
  '..kkkkk..',
  '..kwwwk..',
  '..krrrk..',
  '..kwwwk..',
  '.kgggggk.',
  '.kkkkkkk.',
])

// ── 낚시 5부 M1: 갯벌 진흙(썰물 땅 / 밀물 얕은 흙탕물 두 장), 얼음판, 얼음 구멍(두 장) ──
const MUD: Record<string, string> = {
  a: '#8a7356', // 진흙
  b: '#76603f', // 젖은 결
  c: '#a38c6a', // 마른 결
  w: '#6f8f96', // 물웅덩이
  W: '#a9c8cb', // 웅덩이 빛
  h: '#4a3a29', // 게 구멍
}
const MUD_WET: Record<string, string> = {
  a: '#5f8a86', // 얕은 흙탕물
  d: '#557c78', // 깊은 결
  b: '#79a39c', // 물결 몸
  c: '#c2dcd2', // 물결 마루
  m: '#7d6d55', // 비치는 진흙
}
const ICE: Record<string, string> = {
  a: '#dcecf4', // 얼음
  b: '#c4dcea', // 그늘
  w: '#ffffff', // 빛
  l: '#9fc3d6', // 금
}
const HOLE: Record<string, string> = {
  ...ICE,
  k: '#7fa6bd', // 구멍 테
  d: '#1f4a66', // 깊은 물
  D: '#2f6488', // 물
  c: '#8fc8e4', // 물결 빛
}
const TILE_MUD = sprite(MUD, [
  'aaaaaaaabaaaaaaa',
  'aacaaaaaaaaaaaba',
  'aaaaabbaaaaaaaaa',
  'aaaaaaaaaaahaaaa',
  'abaaaaaaaaaaaaaa',
  'aaaawwwaaaaaacaa',
  'aaawWwwwaaaaaaaa',
  'aaaawwwaaabbaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaacaaaaaaaa',
  'aahaaaaaaaaaaaaa',
  'aaaaaaaaaawwwaaa',
  'abbaaaaaawWwwaaa',
  'aaaaacaaaawwaaaa',
  'aaaaaaaaaaaaaaba',
  'aaaaaaabaaaaaaaa',
])
const MUD_WET_0 = sprite(MUD_WET, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaadda',
  'aaacccaaaaaaaaaa',
  'aabaaabaaaamaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aamaaaaddaaaaaaa',
  'aaaaaaaaaaaccaaa',
  'aaaaaaaaaabaabaa',
  'aaaaaaaaaaaaaaaa',
  'adaaaaaaaaaaaama',
  'aaaaaaaaaaaaaaaa',
  'aaaaaccaaaaaaaaa',
  'aaaabaabaaaaadaa',
  'aaaaaaaaamaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
const MUD_WET_1 = sprite(MUD_WET, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaada',
  'aaaaaaaaaaaaaaaa',
  'aaaacccaaaamaaaa',
  'aaabaaabaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aamaaaaaddaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaacccaa',
  'aaaaaaaaaabaaaba',
  'aaaaaaaaaaaaaama',
  'aadaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaacaaaaaaaaa',
  'aaaaabaabmaaaaaa',
  'aaaaaaaaaaaaadaa',
])
const TILE_ICE = sprite(ICE, [
  'aaaaaaaaaaaaaaab',
  'awwaaaaaaaaaaaab',
  'awaaaaaalaaaaaaa',
  'aaaaaaaallaaaaaa',
  'aaaaaaaaalaaaaaa',
  'aaaaaaaaaallaaaa',
  'aaabaaaaaaalaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaawwa',
  'aalaaaaaaaaaawaa',
  'aaallaaaaabaaaaa',
  'aaaaalaaaaaaaaaa',
  'aaaaaalaaaaaaaaa',
  'aaaaaaaaaaaaabaa',
  'abaaaaaaaaaaaaaa',
  'bbaaaaaaaaaaaaab',
])
const HOLE_0 = sprite(HOLE, [
  'aaaaaaaaaaaaaaab',
  'awwaaaaaaaaaaaab',
  'aaaaakkkkkkaaaaa',
  'aaaakddddddkaaaa',
  'aaakdDDDDDDdkaaa',
  'aakdDDcDDDDDdkaa',
  'aakdDDDDDDDDdkaa',
  'aakdDDDDDDcDdkaa',
  'aakdDDDDDDDDdkaa',
  'aakdDcDDDDDDdkaa',
  'aakdDDDDDDDDdkaa',
  'aaakdDDDDDDdkaaa',
  'aaaakddddddkaaaa',
  'aaaaakkkkkkaaaba',
  'abaaaaaaaaaaaaaa',
  'bbaaaaaaaaaaaaab',
])
const HOLE_1 = sprite(HOLE, [
  'aaaaaaaaaaaaaaab',
  'awwaaaaaaaaaaaab',
  'aaaaakkkkkkaaaaa',
  'aaaakddddddkaaaa',
  'aaakdDDDDDDdkaaa',
  'aakdDDDDDcDDdkaa',
  'aakdDcDDDDDDdkaa',
  'aakdDDDDDDDDdkaa',
  'aakdDDDDcDDDdkaa',
  'aakdDDDDDDDDdkaa',
  'aakdDDDcDDDDdkaa',
  'aaakdDDDDDDdkaaa',
  'aaaakddddddkaaaa',
  'aaaaakkkkkkaaaba',
  'abaaaaaaaaaaaaaa',
  'bbaaaaaaaaaaaaab',
])

// ── 낚시 5부 M1: 얼음 구멍 뚫는 금(세 단계, 투명 바탕), HUD 물때 아이콘(썰물·밀물 7×7) ──
const DRILL: Record<string, string> = { l: '#6f97ae', w: '#ffffff', k: '#7fa6bd', d: '#24506c' }
const DRILL_0 = sprite(DRILL, [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '.......l........',
  '......lll.......',
  '.......ll.......',
  '........l.......',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
])
const DRILL_1 = sprite(DRILL, [
  '................',
  '................',
  '........l.......',
  '....l...l.......',
  '.....l..l....w..',
  '......l.l..ll...',
  '.......lll.l....',
  '...llllllll.....',
  '......llll......',
  '.....l.l.lll....',
  '..w.l..l...l....',
  '...l...l....l...',
  '.......l........',
  '................',
  '................',
  '................',
])
const DRILL_2 = sprite(DRILL, [
  '................',
  '..w.....l.....w.',
  '........l.......',
  '...l....l...l...',
  '....l...l..l....',
  '.....lkkkkl.....',
  '.....kdddddk....',
  '..llkdddddddkll.',
  '....kddddddk....',
  '.....kdddddk.l..',
  '....l.kkkkk...l.',
  '...l....l.....w.',
  '..l.....l.......',
  '.w......l.......',
  '................',
  '................',
])
const TIDE_ICON: Record<string, string> = { w: '#ffffff', b: '#4c9dd1', B: '#a6dcf2', m: '#8a7356' }
const ICON_TIDE_LOW = sprite(TIDE_ICON, [
  '...w...',
  '...w...',
  '.w.w.w.',
  '..www..',
  '...w...',
  'bBbbBbb',
  'mmmmmmm',
])
const ICON_TIDE_HIGH = sprite(TIDE_ICON, [
  '...w...',
  '..www..',
  '.w.w.w.',
  '...w...',
  'bBbbBbb',
  'bbbbbbb',
  'bbbbbbb',
])

// ── 낚시 5부 M1: 신화의 힘(버프) 그림 9×9 — 비늘 방패, 숨결 소용돌이, 불꽃 이는 여의주 — 와 신화 표시(별 문장) ──
const BUFF_IMUGI_SCALE = sprite({ k: '#1d3b36', g: '#3f9e86', G: '#8fe0c4', w: '#e8fff6' }, [
  '...kkk...',
  '..kgGgk..',
  '.kgGwGgk.',
  'kgGgkgGgk',
  'kGgkgkgGk',
  'kgkgGgkgk',
  '.kgGwGgk.',
  '..kgGgk..',
  '...kkk...',
])
const BUFF_DRAGON_BREATH = sprite({ k: '#2a3b5c', b: '#7cc4ff', B: '#cfeeff', w: '#ffffff' }, [
  '..kkk....',
  '.kBBBk...',
  'kBwwwBk..',
  'kwBBBwBk.',
  'kwBkBwbBk',
  '.kwwBwbbk',
  '..kBwbbk.',
  '...kbbk..',
  '....kk...',
])
const BUFF_DRAGON_PEARL = sprite({ k: '#5a3a10', y: '#ffd23f', Y: '#fff3b0', w: '#ffffff', o: '#ff9f43', r: '#e2483b' }, [
  '...r.r...',
  '..rorr...',
  '...kkk...',
  '..kyYYk..',
  '.kyYwYyk.',
  '.kyyYyyk.',
  '.kyyyyyk.',
  '..kyyyk..',
  '...kkk...',
])
const MYTHIC_BADGE = sprite({ k: '#2a2135', y: '#ffc94a', Y: '#fff1a8', w: '#ffffff' }, [
  '....k....',
  '...kyk...',
  'kkkyYykkk',
  'kyyYwYyyk',
  '.kyYYYyk.',
  '.kyykyyk.',
  'kyyk.kyyk',
  'kyk...kyk',
  'kk.....kk',
])

// ── 낚시 5부 M2: 갯벌 물고기 9종·늪지 물고기 10종(전설 둘, 신화 이무기) ──
// 짱뚱어: 툭 튀어나온 두 눈, 푸른 점 박힌 갈색 몸, 가슴지느러미로 선다
const FISH_MUDSKIPPER = sprite(
  { k: '#2a2016', b: '#8a7350', B: '#a88f68', d: '#5e4c32', s: '#5ab0d8', e: '#111111', W: '#ffffff', f: '#c9a774', w: '#d8c8a2' },
  [
    '................',
    '..kk.kk.........',
    '.kWekWek........',
    '.kbkkbbkkkk.kk..',
    'kbbbbbsbbbbkffk.',
    'kbsbbbbbsbbbbffk',
    'kbbbdbsbbbdbbbfk',
    '.kwwwbbbbdbbbbk.',
    '..kwkkwwwwkkkk..',
    '..kfk.kffk......',
    '...k...kk.......',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 낙지: 가늘고 긴 다리, 붉은 갈색 머리
const FISH_SMALL_OCTOPUS = sprite(
  { k: '#3a1410', r: '#c45a44', R: '#e08a6e', d: '#8e3a2a', e: '#111111', W: '#ffffff', s: '#f0c0a8' },
  [
    '................',
    '.........kkkk...',
    '........kRRrrk..',
    '.......kRrrrrrk.',
    '.......krRrrdrk.',
    '.......kWerrrdk.',
    '........krrrdk..',
    '...kkkkkkrrrkk..',
    '..krrrrsrrsrrrk.',
    '.krdkkrrkrrkkrrk',
    'krdk.krk.krk.krk',
    'kdk.krk...krk.kk',
    '.k..kk.....kk...',
    '................',
    '................',
    '................',
  ],
)

// 풀망둑: 길쭉한 연갈색 몸에 짙은 얼룩, 큰 입
const FISH_GRASS_GOBY = sprite(
  { k: '#2a2418', b: '#b0a070', d: '#6e6040', w: '#e8e0c0', e: '#111111', W: '#ffffff', t: '#cdbd8e', T: '#9c8a5e', m: '#4a3e28' },
  [
    '................',
    '................',
    '................',
    '................',
    '....kkk.kkk..kk.',
    '...ktttktttkkttk',
    '..kkkkkkkkkkttTk',
    '.WebbbbbbddktTtk',
    'mbbbbddbbbbbtttk',
    '.kwwwwwwdwbktTtk',
    '..kkkkkkkkk.ktTk',
    '.............kk.',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 꽃게: 푸른 집게와 넓적한 등딱지, 뾰족한 양 끝
const FISH_BLUE_CRAB = sprite(
  { k: '#1a2238', b: '#4a6ab0', B: '#7a9ad8', d: '#2e4680', o: '#d88a50', w: '#e8eef8', e: '#111111' },
  [
    '................',
    '................',
    '.kk..........kk.',
    'kBBk........kBBk',
    'kbkBk..ee..kBkbk',
    '.kbbk.kkkk.kbbk.',
    '..kbkkBBBBkkbk..',
    'kkkbBBbbbbBBbkkk',
    'kbbbbbbddbbbbbbk',
    '.kkbbdbbbbdbbkk.',
    '...kwwwwwwwwk...',
    '..kokkkkkkkkok..',
    '.kok.kok.kok.kok',
    '.kk..kk..kk...kk',
    '................',
    '................',
  ],
)

// 개불: 통통한 분홍 소시지 모양, 주름
const FISH_SPOON_WORM = sprite(
  { k: '#4a1a24', p: '#e88a9a', P: '#f8b8c4', d: '#c0607a', w: '#ffe0e8' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkkkkk...',
    '..kPPwPPPwPPPk..',
    '.kppppppppppppk.',
    'kpdpppdpppdpppdk',
    'kppppppppppppppk',
    '.kdppdpppdpppdk.',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 웅어: 칼처럼 가늘고 은빛, 꼬리로 갈수록 좁아진다
const FISH_GRENADIER_ANCHOVY = sprite(
  { k: '#262c34', s: '#c8d4dc', S: '#eef4f8', b: '#7a8aa0', e: '#111111', W: '#ffffff', y: '#e0c860' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.kkkkkkkk.......',
    'kWebbbbbbkkkkk..',
    'kyssSSSSsssssbkk',
    '.kssssssssssssbk',
    '..kkkkkkkkkksskk',
    '............kk..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 참게: 털 난 집게(벙어리장갑), 진한 녹갈색 등딱지
const FISH_MITTEN_CRAB = sprite(
  { k: '#1e1a10', g: '#5e6a36', G: '#7e8a4e', d: '#3e4622', h: '#b8a070', e: '#111111' },
  [
    '................',
    '................',
    '................',
    '.kkk........kkk.',
    'khhhk......khhhk',
    'khhgk.e..e.kghhk',
    '.kgk.kkkkkk.kgk.',
    '..kgkGGGGGGkgk..',
    '...kgggddgggk...',
    '..kggdggggdggk..',
    '.kgk.kggggk.kgk.',
    'kgk.kgk..kgk.kgk',
    'kk..kk....kk..kk',
    '................',
    '................',
    '................',
  ],
)

// 황복: 노란 배와 검은 등 무늬의 통통한 복어
const FISH_RIVER_PUFFER = sprite(
  { k: '#1e1a10', b: '#4a4a3a', B: '#6a6a50', y: '#f0c838', Y: '#f8e070', w: '#f8f4e0', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '....kkkkkkk.....',
    '...kbBbbBbbk..k.',
    '..kbbbbbbbbbk.kk',
    '.kWebbBbbbBbbkyk',
    '.kbbbbbbbbbbbbyk',
    'kyyYYyyyyyyyyykk',
    '.kyyyyyyyyyyykyk',
    '..kwwwwwwwwwk.kk',
    '...kkkkkkkkk....',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 왕민어(전설): 금빛 비늘의 큰 민어, 붉은 지느러미와 빛 점
const FISH_KING_CROAKER = sprite(
  { k: '#3a2408', g: '#d8a848', G: '#f8d878', d: '#a87828', r: '#c84a30', w: '#fff4d0', e: '#111111', W: '#ffffff', y: '#fff8a0' },
  [
    '..y.............',
    '.....kkkrrk..y..',
    '...kkGGGGGrrk...',
    '..kGGgggdgggkk..',
    '.kWegggdgggdggkr',
    'kggggdgggdgggggr',
    'kgggdgggdgggdgrr',
    'kwwggggdgggggkrr',
    '.kwwwwwwwwwwgkkr',
    '..kkrrkkkrrkkk..',
    '...krk...krk....',
    '....k.....k...y.',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 납자루: 납작한 마름모 몸, 무지갯빛 옆줄
const FISH_BITTERLING = sprite(
  { k: '#262030', b: '#9aa0c0', B: '#c8cce0', p: '#d86aa0', v: '#6a5ab0', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '.....kkkk.......',
    '...kkBBBBkk.....',
    '..kWeBBbbbbk.kk.',
    '.kbbbbbbbbbbkbbk',
    'kbvvvvvvvvvvvbk.',
    '.kpppbbbbbbbbbbk',
    '..kkbbbbbbbbkkbk',
    '....kkkkkkkk..k.',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 동사리: 짙은 얼룩무늬, 넓적한 머리
const FISH_DARK_SLEEPER = sprite(
  { k: '#14120c', b: '#5e5238', B: '#7d7052', d: '#2e2818', w: '#b6a684', F: '#8c7c58', f: '#5e5238', e: '#e0d070', W: '#111111' },
  [
    '................',
    '................',
    '................',
    '....kkk..kk...k.',
    '...kBBBkkBBk.kFk',
    '..kkBBBBBBBBkFfk',
    '.kWebbbbbddkFfFk',
    'kbbbbddbbbbbFFFk',
    'kbbbdbbbddbdFfFk',
    '.kwwwwwwbbbkFFFk',
    '..kwwwwbkkk.kFfk',
    '...kkkkk.....kFk',
    '..............k.',
    '................',
    '................',
    '................',
  ],
)

// 버들붕어: 붉고 푸른 띠, 길게 늘어진 지느러미
const FISH_PARADISE_FISH = sprite(
  { k: '#201418', r: '#d04a3a', b: '#3a7ac0', B: '#6aa0e0', o: '#f08a50', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '....kooobbbkk...',
    '...kWerbrbrbbk.k',
    '..krrrbrbrbrbbkk',
    '..kbrbrbrbrbrbbk',
    '...kkrbrbrbrbkbk',
    '....kooookkkkkk.',
    '.....kook.......',
    '......kk........',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 황소개구리: 쪼그려 앉은 초록 개구리, 큰 고막
const FISH_BULLFROG = sprite(
  { k: '#16200c', g: '#5a8a30', G: '#80b050', d: '#3a6020', y: '#e8e0a0', e: '#e8c030', E: '#111111', t: '#8a6a30' },
  [
    '................',
    '................',
    '..kkk....kkk....',
    '.keEek..keEek...',
    '.kGGGkkkkGGGk...',
    'kGGGGGGGGGGGGk..',
    'kgtggdgggdgggk..',
    'kyyyggggggggggk.',
    '.kyyygdgggdgggk.',
    '..kkygggggggggk.',
    '.kggkkyyyyyykggk',
    'kgkkgk.kkkk.kgkk',
    'kk..kk......kk..',
    '................',
    '................',
    '................',
  ],
)

// 동자개: 노란 바탕에 갈색 얼룩, 수염 네 가닥
const FISH_BULLHEAD = sprite(
  { k: '#2a1e08', y: '#d8a838', Y: '#c48e2c', b: '#7a5a20', w: '#f0e0b0', e: '#111111', W: '#ffffff', m: '#4a3a18' },
  [
    '................',
    '................',
    '......k.........',
    '.....kYk......kk',
    '....kYYYk....kYY',
    '....kkkkkkk.kYYY',
    'mmkWeyyybyykkYYk',
    'mkyyyyybbyybyYk.',
    '.myyyybyyybyyYk.',
    'm.kwwwwwwwyykYYk',
    '.m.kwwwwwkkkkYYY',
    'm...kkkkk....kYY',
    '..............kk',
    '................',
    '................',
    '................',
  ],
)

// 드렁허리: 지느러미 없는 누런 뱀 같은 몸, 짙은 점
const FISH_SWAMP_EEL = sprite(
  { k: '#241a08', y: '#b08a3a', Y: '#d0aa5a', d: '#6a4e1a', e: '#111111', W: '#f0e090' },
  [
    '................',
    '................',
    '................',
    '................',
    '..........kkkk..',
    '.kkkk....kyyyyk.',
    'kWeyYk..kyydyyk.',
    'kyyyyYkkyyk.kyyk',
    '.kyydyyyydk..kyk',
    '..kkyyydyk...kyk',
    '....kkkkk...kyk.',
    '...........kyk..',
    '............k...',
    '................',
    '................',
    '................',
  ],
)

// 자라: 납작하고 말랑한 등딱지, 뾰족한 코
const FISH_SOFTSHELL_TURTLE = sprite(
  { k: '#1a2010', g: '#6a7a4a', G: '#8a9a68', d: '#4a5630', s: '#c0b890', e: '#111111' },
  [
    '................',
    '................',
    '................',
    '................',
    '.....kkkkkkk....',
    '...kkGGGGGGGkk..',
    'kk.kGGgggggGGk..',
    'skkggdgggdgggk.k',
    'kekggggdggggdgkk',
    '.kkgggdgggdggk..',
    '..kkggggggggkk..',
    '..ksk.kkkkk.ksk.',
    '..kk........kk..',
    '................',
    '................',
    '................',
  ],
)

// 칠성장어: 옆에 일곱 아가미 구멍, 둥근 빨판 입
const FISH_LAMPREY = sprite(
  { k: '#1a1a22', b: '#6a6a82', w: '#c0c0d0', d: '#2a2a3a', o: '#d07a70', O: '#7a3a34', e: '#e0e080', r: '#8a8aa6' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '..kkkkkk........',
    'okbebbbbkk......',
    'oObbdbdbdbkk....',
    'obwwwdbdbdbbrk..',
    '.kkkkkkkbbdwbrk.',
    '........kkkbbbbk',
    '...........kkkk.',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 천년 자라(전설): 이끼 낀 오래된 등딱지, 금빛 무늬와 빛 점
const FISH_THOUSAND_TURTLE = sprite(
  { k: '#1a1408', g: '#5a6a3a', m: '#7a9a4a', y: '#d8b040', Y: '#f8e080', s: '#c8b880', e: '#111111', w: '#fffbd0' },
  [
    '.w..........w...',
    '.....kkkkkkk....',
    '...kkmYmmYmmkk..',
    '..kmyggmmggymmk.',
    'kkkgggyyyyygggk.',
    'skkmgyggmggygmkk',
    'kekgygmggmgygggk',
    '.kkmgyyyyyyygmk.',
    '..kkmmgggggmmkk.',
    '..ksk.kkkkk.ksk.',
    '..kk..........kk',
    '.....w..........',
    '................',
    '................',
    '................',
    '................',
  ],
)

// 이무기(신화): 물빛 비늘이 번들거리는 뱀 모양 용, 작은 뿔 둘, 지느러미 장식·빛 점(여의주 없음)
const FISH_IMUGI = sprite(
  { k: '#0c1a1e', b: '#2a6a74', B: '#4aa0a8', h: '#a8f0e8', d: '#16444c', f: '#7ad0c0', y: '#e8d870', e: '#f8e060', E: '#0c0c0c', w: '#ffffff' },
  [
    '.y..........w...',
    '..kk.kk....y....',
    '..kykyk..kkkk...',
    '.kkBBBkk.kffk...',
    'kBeEBBBbkkbhbk..',
    'kBBBBbbhbbbdbk.y',
    '.kkkbbdbhbdbbbk.',
    '..kfk.kbbhbkbbk.',
    '..kk...kkbbkbbk.',
    '...w....kbhbbk..',
    '...kkk.kbbbbk...',
    '..kfhfkkbdbk.w..',
    '..kffbbhbkk.....',
    '...kkkkkk.......',
    '....y...........',
    '................',
  ],
)

// ── 낚시 5부 M3: 산정 호수·난파선 물고기 ──
// 곤들매기: 짙은 올리브 등에 연분홍 점, 주황 배, 흰 테 두른 지느러미
const FISH_CHAR = sprite(
  { k: '#1e2418', g: '#55663a', G: '#7a8a50', p: '#f0b8b0', o: '#e8783a', O: '#f4a060', w: '#f4f0e0', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkk.....',
    '..kkgGgggpgkk..k',
    '.kWeggpggggggkkk',
    'kggggggpgggpgGgk',
    'kgOOOooooooogkgk',
    '.kwOOOOOooookk.k',
    '..kkwkkkkkwkk...',
    '....k.....k.....',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 금강모치: 작은 몸에 금빛 옆줄 두 줄, 투명한 지느러미
const FISH_GOLD_MINNOW = sprite(
  { k: '#2a2010', b: '#8a7a50', y: '#f0c040', Y: '#ffe890', w: '#f0ead0', e: '#111111', W: '#ffffff', f: '#d8c890' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkbbbbbkk..k.',
    '..kWebbbbbbbkkfk',
    '..kyyyyyyyyyykfk',
    '..kYYYYYYYYYkkfk',
    '...kwwwwwwwk..k.',
    '....kkkfkkk.....',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 온천붕어: 높은 등의 붉은 구릿빛 붕어, 비늘 결
const FISH_SPRING_CRUCIAN = sprite(
  { k: '#2a1408', r: '#b8603a', R: '#d8844a', d: '#8a4022', y: '#f0c080', e: '#111111', W: '#ffffff', f: '#c87048' },
  [
    '................',
    '................',
    '................',
    '.....kkkkk......',
    '...kkfffffkk....',
    '..kRRRRRRRRRk..k',
    '.kRWeRrRrRrRrkkk',
    'kRRRrRrRrRrRrkfk',
    'krrrRrRrRrRrrkfk',
    'kryyyyyyyyyrrkfk',
    '.kdyyyyyyyydkkfk',
    '..kkdddddddk..k.',
    '....kfk.kfk.....',
    '.....k...k......',
    '................',
    '................',
  ],
)
// 모캐: 길쭉한 몸에 얼룩무늬, 턱수염 하나, 꼬리까지 이어진 긴 지느러미
const FISH_BURBOT = sprite(
  { k: '#1a160e', b: '#7a6a40', B: '#9a8a5a', d: '#4a3e24', w: '#d8cca0', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '......kkkkkkkkk.',
    '..kkkkBdBBdBBdBk',
    '.kWebbdbbbdbbbdk',
    'kbbbbbbdbbbdbbbk',
    'kbbwwwwwwbbbdbbk',
    '.kwwwwwwwwwwwbk.',
    '.k.kkkkkkkkkkk..',
    '.k..............',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 눈송어: 은백색 몸에 푸른 회색 점, 눈처럼 흰 배
const FISH_SNOW_TROUT = sprite(
  { k: '#1e2a36', s: '#c8d8e4', S: '#e8f0f6', b: '#6a8aa4', w: '#ffffff', e: '#111111', p: '#d8a8c0' },
  [
    '................',
    '................',
    '................',
    '................',
    '...kkkkkkkk.....',
    '..kbbbbbbbbkk..k',
    '.kwebsbbsbbbbkkk',
    'kSSSSsSSsSSsSSbk',
    'kSppppppppppSkbk',
    'kwwwwwwwwwwwwk.k',
    '.kkkwkkkkkwkk...',
    '....k.....k.....',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 온천 열대어: 작은 몸에 푸른 형광 띠, 붉은 꼬리
const FISH_SPRING_TETRA = sprite(
  { k: '#14182a', c: '#40e0f0', C: '#a0f8ff', r: '#e83a4a', s: '#c8c0d0', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....kkkk.......',
    '...kksssskk..k..',
    '..kWecccccckkrk.',
    '..kCCCCCCCCrrrk.',
    '...krrrrsskkrk..',
    '.....kkkk....k..',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 자치: 크고 긴 몸, 검은 점, 붉게 물든 꼬리와 뒷지느러미
const FISH_TAIMEN = sprite(
  { k: '#1e1612', b: '#7a6a5a', B: '#9a8a76', d: '#3a2e24', r: '#c8483a', R: '#e8704a', w: '#e8dcc8', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkkk....',
    '..kkBdBBdBBdkk.k',
    '.kWebbbdbbdbbbkR',
    'kbbdbbbbbdbbbrkR',
    'kbbbbdbbbbbrrrRk',
    'kwwwwwwwwwrrRkRk',
    '.kkkkkkkkkkkk.kR',
    '.........rk...kk',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 설백 자치(전설): 눈처럼 흰 큰 몸, 얼음빛 지느러미, 반짝이는 빛 점
const FISH_SNOWWHITE_TAIMEN = sprite(
  { k: '#2a3a4a', w: '#ffffff', W: '#e8f2f8', s: '#c0d8e8', i: '#7ac8f0', I: '#bfe8ff', e: '#1a1a2a', y: '#fff3a0' },
  [
    '..y.........y...',
    '................',
    '....kkkkkkkk.i..',
    '..kkWWsWWsWkkiI.',
    '.kwewWWWsWWWWkIi',
    'kWWWsWWWWsWWWiki',
    'kWWWWWsWWWWiiiIk',
    'kwwwwwwwwwiiIkIk',
    '.kkkkkkkkkkkk.ki',
    '....kik..kik...k',
    '...y............',
    '.............y..',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 천지 백룡(신화): 흰 비늘의 용 모양 물고기, 푸른 갈기, 작은 뿔, 빛 점
const FISH_WHITE_DRAGON = sprite(
  { k: '#1a2a40', w: '#ffffff', W: '#e0ecf6', s: '#b8cce0', m: '#3a8ae0', M: '#8ac8ff', h: '#f0d890', e: '#e83a5a', y: '#fff6b0' },
  [
    '.y.....y......y.',
    '..kh.kh.........',
    '..khkhk.kmMm....',
    '.kWWWWkkmMmMk...',
    'kWeWWWWWkMmMk...',
    'kWWWWWsWWWWkMk..',
    '.kkWWWWsWWsWWk.y',
    'kmk.kkWWWsWWWWk.',
    'kMk...kkWWsWsWk.',
    '.k.y....kWWWWk..',
    '......kkWsWWk.kk',
    '....kWWWWWkk.kMk',
    '...kMWsWkk..kMmk',
    '...kMmkk....kMk.',
    '....kk...y...k..',
    '................',
  ],
)
// 가다랑어: 어뢰 모양, 짙은 남색 등, 은빛 배에 검은 줄
const FISH_SKIPJACK = sprite(
  { k: '#0e1622', n: '#1e3a6a', N: '#2e5a9a', s: '#c8d4e0', d: '#3a4658', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkk......',
    '..kknnnnnnkk...k',
    '.kWennNNNnnnkkkk',
    'knnnnnnnnnnnnnk.',
    'ksdsdsdsdsdsdk..',
    '.ksssssssssskkkk',
    '..kkkkkkkkkk...k',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 잿방어: 회청색 몸에 노란 옆줄, 눈을 지나는 짙은 띠
const FISH_AMBERJACK = sprite(
  { k: '#141c22', g: '#6a7a8a', G: '#8a9aaa', d: '#3a4450', y: '#f0c840', w: '#e4e8ec', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '....kkkkkkkk....',
    '..kkGGGGGGGGkk.k',
    '.kWedgggggggggkk',
    'kgdggggggggggkyk',
    'kyyyyyyyyyyyyyk.',
    'kwwwwwwwwwwwwkyk',
    '.kkkkkkkkkkkk..k',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 볼락: 검은 몸, 큰 눈, 가시 돋은 등지느러미
const FISH_BLACK_ROCKFISH = sprite(
  { k: '#0e0e10', b: '#2e2e36', B: '#4a4a56', g: '#6a6a7a', y: '#e8c040', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '....k.k.k.k.....',
    '...kgkgkgkgk....',
    '..kkBBBBBBBBkk..',
    '.kWWbbbbbbbbbbk.',
    'kbWybbBbbBbbbbkk',
    'kbbbbbbbbbbbbkbk',
    'kbgbgbgbgbgbbkbk',
    '.kbbbbbbbbbbkkbk',
    '..kkkbkkkbkk..k.',
    '....kk...kk.....',
    '................',
    '................',
    '................',
  ],
)
// 개복치: 꼬리 없이 둥글넓적한 몸, 위아래로 긴 지느러미
const FISH_SUNFISH = sprite(
  { k: '#1a222a', s: '#a8b8c4', S: '#c8d4dc', d: '#7a8a96', w: '#e8eef2', e: '#111111', W: '#ffffff' },
  [
    '........kk......',
    '.......kdk......',
    '......kddk......',
    '...kkkkkkkk.....',
    '..kSSSSSSSdk....',
    '.kSWeSSSSSSdkk..',
    'kSSSSSSSSSSSdkk.',
    'kSSSsSSSSSSSdsdk',
    'kSSSSSSsSSSSdkk.',
    '.kwwwwwwwwwwdk..',
    '..kwwwwwwwwdk...',
    '...kkkkkkkkk....',
    '......kddk......',
    '.......kdk......',
    '........kk......',
    '................',
  ],
)
// 날치: 푸른 등, 날개처럼 넓게 펼친 가슴지느러미
const FISH_FLYINGFISH = sprite(
  { k: '#141a2e', b: '#2a5aa8', B: '#4a8ad8', s: '#d8e4f0', f: '#a8d0f0', F: '#e0f0ff', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '.....kkk........',
    '....kfFfk.......',
    '...kfFFfFk......',
    '...kfFfFfFk.....',
    '..kkkkkkkkkk...k',
    '.kWebbBBbbbbkkkk',
    'kbbbbbbbbbbbbkk.',
    'kssssssssssskkkk',
    '.kkkkkkkkkkk...k',
    '...kfFfFfk......',
    '....kffk........',
    '.....kk.........',
    '................',
    '................',
  ],
)
// 아귀: 넓적한 머리에 큰 입과 이빨, 머리 위 초롱 미끼
const FISH_ANGLERFISH = sprite(
  { k: '#140e0a', b: '#5a4632', B: '#7a6448', d: '#3a2c1e', t: '#f0ead8', y: '#ffe060', Y: '#fff8c0', e: '#111111', W: '#ffffff' },
  [
    '................',
    '.yY.............',
    '.Yyk............',
    '...k............',
    '....kkkkkkkk....',
    '..kkBBBBdBBBkk..',
    '.kBWeBBBBdBBBBk.',
    'kttttbbbbbbbbbkk',
    'kdtdtdbbbbdbbkbk',
    'kttttbbbbbbbbkdk',
    '.kbbbbbbdbbbkkbk',
    '..kkkbbbbbbkk.k.',
    '....kkkkkkk.....',
    '................',
    '................',
    '................',
  ],
)
// 참다랑어: 크고 두툼한 몸, 검푸른 등, 은빛 배, 노란 토막지느러미
const FISH_BLUEFIN = sprite(
  { k: '#0a1220', n: '#14305a', N: '#22487a', s: '#c4d0dc', S: '#e4eaf0', y: '#f0d040', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '.....kkkk.......',
    '...kknnnnkkkk...',
    '..kNNNNNNNNNNkk.',
    '.kWeNnnnnnnnnnkk',
    'knnnnnnnnnnnnykn',
    'ksssssssssssykkn',
    'kSSSSSSSSSSsykkn',
    '.kSSSSSSSSskk..k',
    '..kkkkkkkkk.....',
    '.......kk.......',
    '................',
    '................',
    '................',
  ],
)
// 대왕오징어: 붉은 몸통과 지느러미, 다리 밑동의 큰 눈, 왼쪽으로 늘어진 긴 다리
const FISH_GIANT_SQUID = sprite(
  { k: '#2a0a0e', r: '#c83a3a', R: '#e86a5a', d: '#8a2228', w: '#f8d0c0', e: '#111111', W: '#ffffff' },
  [
    '................',
    '................',
    '................',
    '................',
    '...........kkk..',
    '.k.....kkkkRRRk.',
    'kdkkkkkrrrrrrRRk',
    '.kddrWerrrrrrrRk',
    'kddrrrrrrrrrrRRk',
    '.kkddddrrrrrrdkk',
    'kddkkkkkkkkkkk..',
    '.k..............',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 산갈치(전설): 은빛 띠처럼 긴 몸, 붉은 볏과 등지느러미, 빛 점
const FISH_OARFISH = sprite(
  { k: '#1a1e2a', s: '#c8d4e4', S: '#eef4fa', b: '#8aa0b8', r: '#e83a4a', R: '#ff8a7a', e: '#111111', W: '#ffffff', y: '#fff3a0' },
  [
    '.y..........y...',
    '.Rr.............',
    '.krRrRrRrRrRrRr.',
    '.kkkkkkkkkkkkkkk',
    'kWeSSsSSsSSsSSSk',
    'ksssssssssssssbk',
    '.kbbbbbbbbbbbkkk',
    '..kkkkkkkkkkkrRk',
    '.............krk',
    '..y...........k.',
    '..........y.....',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
)
// 용왕(신화): 붉은 수염과 금빛 뿔이 달린 큰 물고기 모양의 용, 빛 점
const FISH_DRAGON_KING = sprite(
  { k: '#2a0e0a', r: '#c8302a', R: '#e8604a', g: '#e8b830', G: '#fff090', b: '#2a5aa8', B: '#4a8ad8', s: '#f8e0c0', e: '#111111', W: '#ffffff', y: '#fffbe0' },
  [
    '.y..kg.kg.....y.',
    '...kGgkGgk......',
    '....kgkgk.kkkk..',
    '...kkkkkkkkBBk..',
    '..kRRRRRRRRRRkk.',
    '.kRWeRrRrRrRrRkk',
    'kRRRRrRrRrRrRrBk',
    'krrrsrsrsrsrrkBk',
    'kssssssssssssbBk',
    'kgkrsssssssskkBk',
    'krkkrrkkkkkkk.kk',
    'krk.kgk..kgk....',
    '.kr..k....k.....',
    '..k...........y.',
    '....y...........',
    '................',
  ],
)

// ── 낚시 5부 M2: 갯벌·늪지 타일 ──
const CREEK: Record<string, string> = { a: '#5e8e8c', d: '#4c7978', b: '#86b2ab', c: '#d2e8e1' } // 갯골: 흙빛이 도는 청록 물길
const MARSH: Record<string, string> = { a: '#65805a', d: '#596f4e', b: '#78935f', c: '#93aa78' } // 늪: 개구리밥이 뜬 탁한 초록(안개가 덮여도 읽히게 채도를 낮췄다)
const BOG: Record<string, string> = { a: '#2f2b22', d: '#24211a', b: '#4b4534', c: '#787152' } // 수렁: 검은 진흙물과 거품
const CREEK_0 = sprite(CREEK, [
  'aaaaaaaaaaaaaaaa',
  'aaabbbaaaaaaaaaa',
  'aaaaabbbcaaaaaaa',
  'aaaaaaaaaaaaaddd',
  'aaaaaaaaaaaaaaaa',
  'addaaaaaaabbbaaa',
  'aaaaaaaaaaaabbca',
  'aaaaaaaaaaaaaaaa',
  'aaaaabbbaaaaaaaa',
  'aaaaaaabbcaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaddaaa',
  'abbaaaaaaaaaaaaa',
  'aaabbcaaaaaaaaaa',
  'aaaaaaaaaaaaabba',
  'aaaaaaaaaaaaaaaa',
])
const CREEK_1 = sprite(CREEK, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaabbbaaaaaaa',
  'aaaaaaaabbbcaaaa',
  'dddaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaddaaaaaaabbb',
  'bcaaaaaaaaaaaaab',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaabbbaaaaa',
  'aaaaaaaaaabbcaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaadd',
  'aaaabbaaaaaaaaaa',
  'aaaaaabbcaaaaaaa',
  'bbaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
const MARSH_0 = sprite(MARSH, [
  'aaaaaaaaaaaaaaaa',
  'aaccaaaaaaaaaaaa',
  'acbbcaaaaaaadaaa',
  'aacbaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaadaaaabbaa',
  'aaaaaaaaaaabccba',
  'aaaaaaaaaaaabbaa',
  'adaaaaaaaaaaaaaa',
  'aaaaabbaaaaaaaaa',
  'aaaabcbaaaadaaaa',
  'aaaaabaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaddaaaca',
  'aabaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
const MARSH_1 = sprite(MARSH, [
  'aaaaaaaaaaaaaaaa',
  'aaccaaaaaaaaaaaa',
  'acbbcaaaaaaaaaaa',
  'aacbaaaaaaaaadaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaabbaa',
  'aaaadaaaaaabccba',
  'aaaaaaaaaaaabbaa',
  'aaaaaaaaaaaaaaaa',
  'aadaabbaaaaaaaaa',
  'aaaabcbaaaaaaaaa',
  'aaaaabaaaaaaadaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaca',
  'aabaaaddaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
const BOG_0 = sprite(BOG, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaadddaaaaaaaaaa',
  'aaaaaaaaaaaabaaa',
  'aaaaaaaaaaabcbaa',
  'aaaaaaaaaaaabaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaadddaaaaaaa',
  'abbaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaddd',
  'aaaaaaaaaaaaaaaa',
  'aaaacaaaaaaaaaaa',
  'aaaaaaaaaabbbaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
const BOG_1 = sprite(BOG, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaadddaaaaaaaa',
  'aaaaaaaaaaabcbaa',
  'aaaaaaaaaabaaaba',
  'aaaaaaaaaaabcbaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaadddaaaaa',
  'aaabbaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'dddaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaacaaaaaaabbba',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
// 나무 데크(boardwalk-plank): 가로로 이어지는 데크. 비바람에 바랜 넓은 판자 두 줄, 판자 끝 이음매가 엇갈리고 양옆에 테두리
const BOARDWALK_PLANK = sprite({ k: '#3b2f26', U: '#b4a07a', u: '#94805c', g: '#83704f', n: '#6a573e' }, [
  'kkkkkkkkkkkkkkkk',
  'UUUUUUUUUUUnUUUU',
  'uuuuuuuuuuunuuuu',
  'uuuuuuuuuuunuuuu',
  'uuuuguuuuuunuuuu',
  'uuuuuuuuuuunuuuu',
  'uuuuuuuguuunuuuu',
  'uuuuuuuuuuunuuuu',
  'nnnnnnnnnnnnnnnn',
  'UUUUnUUUUUUUUUUU',
  'uuuunuuuuuuuuuuu',
  'uuuunuuuuuuuuuuu',
  'uguunuuuguuuuuug',
  'uuuunuuuguuuuuuu',
  'uuuunuuuuuuuuuuu',
  'kkkkkkkkkkkkkkkk',
])
// 세로 데크(boardwalk-plank-v): 위아래로 이어지는 데크. 판자가 길이 방향(세로)으로 놓여 사다리처럼 보이지 않는다
const BOARDWALK_PLANK_V = sprite({ k: '#3b2f26', U: '#b4a07a', u: '#94805c', g: '#83704f', n: '#6a573e' }, [
  'kUuuuuuunUuuuuuk',
  'kUuuuuuunUuuguuk',
  'kUuuuuuunUuuuuuk',
  'kUuuuuuunUuuuuuk',
  'kUuuguuunnnnnnnk',
  'kUuuuuuunUuuuuuk',
  'kUuuuuuunUuuuuuk',
  'kUuuuugunUuuuuuk',
  'kUuuuuuunUuugguk',
  'kUuuuuuunUuuuuuk',
  'kUuuuuuunUuuuuuk',
  'knnnnnnnnUuuuuuk',
  'kUuuuuuunUuuuuuk',
  'kUuuuuuunUuuuuuk',
  'kUuuuuuunUuuuuuk',
  'kUuuuuuunUuuguuk',
])
// 연잎이 뜬 늪(marsh-lily, 두 장): 늪 칸 몇 곳에만 섞어 단조롭지 않게. 분홍 꽃 한 송이
const MARSH_LILY: Record<string, string> = { ...MARSH, p: '#e892b0', P: '#fbe0ea' }
const MARSH_LILY_0 = sprite(MARSH_LILY, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaabbbbaaaaaaaa',
  'aaabbbbbbaaaadaa',
  'aabbbbpbbbaaaaaa',
  'aabbbpPpbbaaaaaa',
  'aabbbbpbbbaaaaaa',
  'aaabbbbbcaaaaaaa',
  'aaaabbbbaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaabbaaaa',
  'adaaaaaaabccbaaa',
  'aaaaaaaaaabbaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaddaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
const MARSH_LILY_1 = sprite(MARSH_LILY, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaadaa',
  'aaaabbbbaaaaaaaa',
  'aaabbbbbbaaaaaaa',
  'aabbbbpbbbaaaaaa',
  'aabbbpPpbbaaaaaa',
  'aabbbbpbbbaaaaaa',
  'aaabbbbbcaaaaaaa',
  'aaaabbbbaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaabbaaaa',
  'aaaaaaaaabccbaaa',
  'aaaaaaaaaabbaada',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaddaaaaaaaaaaaa',
])
// 갈대(tile-reed, 16×32): 부들 이삭이 솟은 갈대 덤불. 아래 16px가 자기 칸
const TILE_REED = sprite({ k: '#2c3a1e', h: '#7a4a2a', H: '#5a3420', s: '#8fa452', S: '#66803a', l: '#b9c873', x: GROUND_SHADOW }, [
  '................',
  '................',
  '....k......k....',
  '...khk....khk...',
  '...khk....khk...',
  '...kHk..k.kHk...',
  '...kHk.khk.kHk..',
  '...khk.khk.ks...',
  '....s..kHk..s.l.',
  '..l.s..khk..s.l.',
  '..l.s...s..sl...',
  '...ls...s..s....',
  '.k..s..ls.Ss..l.',
  '.lk.s..s..s..l..',
  '..l.Sl.s..s..l..',
  '..l.s.ls..S.l...',
  '...lS.s...s.l...',
  '..l.s.S.l.S.l...',
  '..l.S.s.l.s.l..l',
  '.l..s.s.l.Ssl.l.',
  '.l.lS.Sl..s.ll..',
  '.l.l.sSl.lS.l...',
  '..ll.sS.l.s.l...',
  '..lsSsS.lsSl....',
  '..xsSsSSssSxx...',
  '.xxxxxxxxxxxx...',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
])
// 고사목(tile-deadtree, 16×32): 잎 없는 회색 나무, 가지에 늘어진 이끼 가닥
const TILE_DEADTREE = sprite({ k: '#2a2622', b: '#6e6152', B: '#4e4439', q: '#908371', m: '#6f8a4a', M: '#a3b46e', x: GROUND_SHADOW }, [
  '................',
  '..k.......k.....',
  '.kbk.....kbk..k.',
  '.MkbkM..kbk..kbk',
  '.M.kbk.kbkM.kbk.',
  '.M..kbkbqkMkbk..',
  '.k...kbqbkkbk.M.',
  'kbk..Mkbqbbk..M.',
  'Mkbkk.kbqbkM..M.',
  'M.kbbkkbqBkM....',
  'M..kkbbqBk.M....',
  '.....kbqBk......',
  '.....kbqBk......',
  '.....kbqBk......',
  '.....kmqBk......',
  '.....kbqBk......',
  '.....kbqBk......',
  '.....kbmBk......',
  '.....kbqBk......',
  '....kbbqBBk.....',
  '....kbbqBBk.....',
  '...kbbkqkBBk....',
  '..kbkkkqkkBBk...',
  '..kk..kkk..kk...',
  '..xxxxxxxxxxx...',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
])
// 떠밀려 온 통나무 더미(gate-driftwood): 햇볕에 바랜 통나무 셋이 길을 막는다
const GATE_DRIFTWOOD = sprite({ k: '#3b2e24', w: '#dccdae', u: '#b8a27e', U: '#8e7a58', r: '#6e5a40', x: GROUND_SHADOW }, [
  '................',
  '...kkkkkkkk.....',
  '..kwwwwwwwwkk...',
  '..kuuuuuuuukrk..',
  '..kUUuUUUUUkrrk.',
  '.kkkkkkkkkkkkkk.',
  'kwwwwwwwwwwkk...',
  'kuuuuUuuuuukrk..',
  'kUUUUUUUUUUkwrk.',
  'kkkkkkkkkkkkkkkk',
  '..kwwwwwwwwwwwkk',
  '.kkuuuuuuUuuukrk',
  '.kUUUUUUUUUUUkrk',
  '..kkkkkkkkkkkkk.',
  '..xxxxxxxxxxxxx.',
  '................',
])
// 엉킨 덩굴(gate-vines): 가시 돋은 덩굴이 얽혀 길을 막는다
const GATE_VINES = sprite({ k: '#1e3320', v: '#3f6b2e', V: '#2c4f22', l: '#6fa84a', L: '#9bd06a', p: '#8a5a3a', x: GROUND_SHADOW }, [
  '..k...kk...k....',
  '.kvk.kvVk.kvk...',
  '.kVvkvlLvkvVk.k.',
  '..kVvVllvVvk.kvk',
  '.klLvkVvkvVkkvVk',
  'kvllVk.kVvlLkVk.',
  'kVvvkp.kvVllVvk.',
  '.kVVvvkvVvvkvVk.',
  '..kkVvVvlLVvvk..',
  '.kvVvkVllLvkVvk.',
  'kvlLVkvVvvVkvlLk',
  'kVllvVvkkVvVvllk',
  '.kVvvVk.pkVvVvk.',
  '..kVvk..kVvvVk..',
  '.xxkkxxxxkkkkxx.',
  '..xxxxxxxxxxxx..',
])

// ── 낚시 5부 M3: 산정 호수·난파선 타일 ──
const HOTSPRING: Record<string, string> = { a: '#7cc8c0', d: '#68b4ac', b: '#a2dcd4', c: '#d2eeea' } // 온천: 뿌연 옥빛 물과 김
const DEEP: Record<string, string> = { a: '#173f6b', d: '#10304f', b: '#245584', c: '#3f73a6' } // 심해: 검푸른 먼 바다
const HOTSPRING_0 = sprite(HOTSPRING, [
  'aaaaaaaaaaaaaaaa',
  'aaaacaaaaaaaaaaa',
  'aaaccaaaaaaabbaa',
  'aaaacaaaaaabddba',
  'aaaaccaaaaaabbaa',
  'aaaaacaaaaaaaaaa',
  'adaaaaaaaaaaaaaa',
  'aaaaaaaaaaacaaaa',
  'aaaabbaaaaccaaaa',
  'aaabddbaaaacaaaa',
  'aaaabbaaaaaccaaa',
  'aaaaaaaaaaaacaaa',
  'aaaaaaadaaaaaaaa',
  'acaaaaaaaaaaaada',
  'accaaaaabbaaaaaa',
  'aacaaaaaaaaaaaaa',
])
const HOTSPRING_1 = sprite(HOTSPRING, [
  'aaaaaaaaaaaaaaaa',
  'aaaaacaaaaaaaaaa',
  'aaaaccaaaaaaaaaa',
  'aaaacaaaaaaabbaa',
  'aaaccaaaaaabddba',
  'aaaacaaaaaaabbaa',
  'aaaaaaaaaaaaaaaa',
  'adaaaaaaaaaacaaa',
  'aaaaaaaaaaaccaaa',
  'aaaabbaaaaacaaaa',
  'aaabddbaaaccaaaa',
  'aaaabbaaaaacaaaa',
  'aaaaaaaaaaaaaaaa',
  'aacaaaadaaaaaada',
  'aaccaaaaaaabbaaa',
  'aaacaaaaaaaaaaaa',
])
const DEEP_0 = sprite(DEEP, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaadddaaa',
  'aabbbaaaaaaaaaaa',
  'aaaaabbaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'ddaaaaaaaaaaabba',
  'aaaaaaaaaaabbcba',
  'aaaaaaaaaaaaaaaa',
  'aaaaaadddaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaabbbaaaaaaaaa',
  'aaabbcbbaaaaaddd',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'abbaaaaaaddaaaaa',
  'aaaaaaaaaaaaaaaa',
])
const DEEP_1 = sprite(DEEP, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaddda',
  'aaaabbbaaaaaaaaa',
  'aaaaaaabbaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'adaaaaaaaaaaabba',
  'aaaaaaaaaaabbcba',
  'aaaaaaaadddaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaabbbaaaaaaa',
  'dddaabbcbbaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaabbaaaaaaddaa',
  'aaaaaaaaaaaaaaaa',
])
// 눈(tile-snow): 하얀 눈밭에 옅은 그늘 결과 반짝이는 점
const TILE_SNOW = sprite({ a: '#f4f8fb', b: '#dfe9f0', c: '#c7d7e3', w: '#ffffff' }, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaawaaa',
  'aabbbaaaaaaaaaaa',
  'aaaaabbaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaabbbaaaa',
  'awaaaaaaaaaacaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaacaaaaaaaaaaa',
  'aaaaaaaaaaaaabba',
  'aaaaaaaawaaaaaaa',
  'abbaaaaaaaaaaaaa',
  'aaabbaaaaaabbaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
// 눈더미 결(tile-snow-drift): 바람에 쌓인 눈 둔덕 두 개와 그늘(눈밭에 칸마다 고정으로 섞는다)
const TILE_SNOW_DRIFT = sprite({ a: '#f4f8fb', b: '#d3e0ea', c: '#b2c6d6', w: '#ffffff' }, [
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaawwwwaaaaaaaaa',
  'aawwwwwwwaaaaaaa',
  'awwwwwwwwwbaaaaa',
  'abbbbbbbbbbcaaaa',
  'aacccccccccaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaawwwwaaa',
  'aaaaaaawwwwwwwwa',
  'aaaaaawwwwwwwwba',
  'aaaaaabbbbbbbbca',
  'aaaaaaaccccccaaa',
  'aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaa',
])
// 눈 소나무(tile-snowpine, 16×32): 짙은 초록 층층 가지마다 눈이 얹힌 침엽수
const TILE_SNOWPINE = sprite({ k: '#1c2e28', g: '#2f5a48', G: '#3f7560', w: '#ffffff', W: '#d6e4ee', t: '#6a4a30', T: '#4a321e', x: GROUND_SHADOW }, [
  '................',
  '.......k........',
  '......kwk.......',
  '......kWk.......',
  '.....kwwWk......',
  '.....kgGgk......',
  '....kwwgWWk.....',
  '....kgGggGk.....',
  '...kgwwgGWWk....',
  '...kggGgggGk....',
  '..kwwgggGgWWk...',
  '..kgGggGgggGk...',
  '..kkgwwgGWWkk...',
  '...kgggGgggk....',
  '..kwwggGggWWk...',
  '.kgGgggggGggGk..',
  '.kwwgGggggGwwk..',
  'kgggGgggGgggGgk.',
  'kwwggGgggGgwwwk.',
  'kgGgggGgggGgggk.',
  '.kkkkkkttkkkkk..',
  '.......tT.......',
  '.......tT.......',
  '......xtTx......',
  '....xxxxxxxx....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
])
// 돛대(tile-mast, 16×32): 꼭대기가 부러져 갈라진 굵은 나무 돛대, 비스듬히 매달린 부러진 활대와 늘어진 밧줄
const TILE_MAST = sprite({ k: '#2a1c12', m: '#9a7048', M: '#6a482a', y: '#b89060', Y: '#7a5838', r: '#c8a870', x: '#1a120a66' }, [
  '................',
  '......k..k......',
  '.....kmk.kk.....',
  '.....kmMkMk.....',
  '.....kmMMMk.....',
  '.....kmMMk......',
  '.....kmMMk......',
  '....kkmMMkr.....',
  '...kykmMMk.r....',
  '..kyYkmMMk..r...',
  '..kyYkmMMk...r..',
  '...kykmMMk...r..',
  '...kykmMMk..r...',
  '....kymMMk.r....',
  '....kkmMMkr.....',
  '.....kmMMk......',
  '.....kmMMk......',
  '.....kmMMk......',
  '.....kmMMk......',
  '....kkmMMkk.....',
  '...kmmmMMMMk....',
  '...kkkkkkkkk....',
  '...xxxxxxxxx....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
])
// 갑판 판자(deck-plank): 뱃머리에서 선미로 길게 깔린 낡은 세로 판자, 못 자국
const DECK_PLANK = sprite({ a: '#9c7a52', b: '#87663f', c: '#b08c60', n: '#5e4430', p: '#3e2c1e' }, [
  'acaanaaabnacaabn',
  'acaanaaabnacaabn',
  'apaanaaabnapaabn',
  'aaabnaaabnaaaabn',
  'aaabnacabnaaaabn',
  'aaabnacabnaaacbn',
  'nnnnnacabnaaacbn',
  'aacbnaaabnaaaabn',
  'aacbnapabnaaaabn',
  'aaabnaaabnnnnnnn',
  'aaabnaaabnacaabn',
  'apabnaaabnacaabn',
  'aaabnnnnnnaaaabn',
  'acabnacaanapaabn',
  'acabnacaanaaaabn',
  'aaabnaaaanaaaabn',
])
// 선체(tile-hull): 물에 젖은 검은 뱃전 들보, 가운데 바랜 난간과 따개비
const TILE_HULL = sprite({ a: '#5a3e2a', b: '#4a3220', d: '#3a2818', r: '#8a6a48', R: '#a8865c', w: '#d8d0b8', g: '#56703e' }, [
  'dbaarRRRRRRraabd',
  'dbaarRRRRRRraabd',
  'dbaarRRRRrRraabd',
  'dbaarrrrrrrraabd',
  'dbaaaaaaaaaawabd',
  'dbaaaaaaaaaaaabd',
  'dbgaaaaaaaaaaabd',
  'dbaarrrrrrrraabd',
  'dbaarRRRRRRraabd',
  'dbaarRrRRRRraabd',
  'dbaarRRRRRRraabd',
  'dbaarrrrrrrraabd',
  'dbaawaaaaaaaaabd',
  'dbaaaaaaaaaaagbd',
  'dbaaaaaaaaaaaabd',
  'dbaarrrrrrrraabd',
])
// 선체 옆판(tile-hull-v): 위아래로 길게 이어지는 젖은 검은 판자(칸 위·아래 이음매 없음), 따개비와 물이끼 몇 점
const TILE_HULL_V = sprite({ a: '#5a3e2a', b: '#4a3220', d: '#3a2818', r: '#8a6a48', R: '#a8865c', w: '#d8d0b8', g: '#56703e' }, [
  'dbaarRRRRRRraabd',
  'dbaarRRRRRRraabd',
  'dbaarRRRRrRraabd',
  'dbaarRRRRRRraabd',
  'dbwarRRRRRRraabd',
  'dbaarRRrRRRraabd',
  'dbaarRRRRRRraabd',
  'dbaarRRRRRRraabd',
  'dbaarRRRRRRraagd',
  'dbaarRrRRRRraabd',
  'dbaarRRRRRRraabd',
  'dbgarRRRRRRraabd',
  'dbaarRRRRRRrawbd',
  'dbaarRRRRrRraabd',
  'dbaarRRRRRRraabd',
  'dbaarRRRRRRraabd',
])
// 눈 덮인 바위(tile-rock-snow): 이끼 대신 눈 모자를 쓴 바위(눈밭용)
const TILE_ROCK_SNOW = sprite({ ...ROCK_TILE, w: '#ffffff', W: '#dfe9f0' }, [
  '................',
  '................',
  '................',
  '................',
  '.....kkkkk......',
  '...kkwwwwWkk....',
  '..kwwwwwwwWWk...',
  '..kWwwwwWWgdkk..',
  '.kGWWgWWgggddk..',
  '.kgGggggggdddk..',
  '.kggggggdddddkk.',
  '.kdgggdddddddk..',
  '..kdddddddddkkx.',
  '..xkkkkkkkkkxxx.',
  '...xxxxxxxxxxx..',
  '................',
])
// 눈더미(gate-snowdrift): 길을 덮은 높은 눈더미와 고드름
const GATE_SNOWDRIFT = sprite({ k: '#5a7488', w: '#ffffff', a: '#eef4f8', b: '#d0dee8', c: '#a8bccc', i: '#bfe4f4', x: '#3a506466' }, [
  '................',
  '.....kkkk.......',
  '....kwwaak......',
  '...kwwaaabkkk...',
  '..kwaaaaabbaak..',
  '..kwaaaabbbaabk.',
  '.kwwaaaabbaaabk.',
  '.kwaaaaaaaaabbck',
  'kwwaaabaaaaabbck',
  'kwaaabbbaaaaabck',
  'kwaaaabbbaaabbck',
  'kwaaaaaaaaabbcck',
  'kbaaaaaabbbbccck',
  '.kbbbbbbbbbbcck.',
  '.xkkkkkkkkkkkkx.',
  '..xxxxxxxxxxxx..',
])

export const SPRITES: Record<string, Sprite> = {
  'hotspring-0': HOTSPRING_0,
  'hotspring-1': HOTSPRING_1,
  'deep-0': DEEP_0,
  'deep-1': DEEP_1,
  'tile-snow': TILE_SNOW,
  'tile-snow-drift': TILE_SNOW_DRIFT,
  'tile-snowpine': TILE_SNOWPINE,
  'tile-mast': TILE_MAST,
  'deck-plank': DECK_PLANK,
  'tile-hull': TILE_HULL,
  'tile-hull-v': TILE_HULL_V,
  'tile-rock-snow': TILE_ROCK_SNOW,
  'gate-snowdrift': GATE_SNOWDRIFT,
  'creek-0': CREEK_0,
  'creek-1': CREEK_1,
  'marsh-0': MARSH_0,
  'marsh-1': MARSH_1,
  'bog-0': BOG_0,
  'bog-1': BOG_1,
  'boardwalk-plank': BOARDWALK_PLANK,
  'boardwalk-plank-v': BOARDWALK_PLANK_V,
  'marsh-lily-0': MARSH_LILY_0,
  'marsh-lily-1': MARSH_LILY_1,
  'tile-reed': TILE_REED,
  'tile-deadtree': TILE_DEADTREE,
  'gate-driftwood': GATE_DRIFTWOOD,
  'gate-vines': GATE_VINES,
  'buff-imugi-scale': BUFF_IMUGI_SCALE,
  'buff-dragon-breath': BUFF_DRAGON_BREATH,
  'buff-dragon-pearl': BUFF_DRAGON_PEARL,
  'mythic-badge': MYTHIC_BADGE,
  'drill-0': DRILL_0,
  'drill-1': DRILL_1,
  'drill-2': DRILL_2,
  'icon-tide-low': ICON_TIDE_LOW,
  'icon-tide-high': ICON_TIDE_HIGH,
  'tile-mud': TILE_MUD,
  'tile-mud-wet-0': MUD_WET_0,
  'tile-mud-wet-1': MUD_WET_1,
  'tile-ice': TILE_ICE,
  'tile-hole-0': HOLE_0,
  'tile-hole-1': HOLE_1,
  'player-idle': PLAYER_IDLE,
  'player-cast': PLAYER_CAST,
  'player-reel': PLAYER_REEL,
  'player-idle-down': PLAYER_IDLE,
  'player-walk-down-0': PLAYER_WALK_DOWN_0,
  'player-walk-down-1': PLAYER_WALK_DOWN_1,
  'player-idle-up': PLAYER_IDLE_UP,
  'player-walk-up-0': PLAYER_WALK_UP_0,
  'player-walk-up-1': PLAYER_WALK_UP_1,
  'player-idle-side': PLAYER_IDLE_SIDE,
  'player-walk-side-0': PLAYER_WALK_SIDE_0,
  'player-walk-side-1': PLAYER_WALK_SIDE_1,
  'player-cast-up': PLAYER_CAST_UP,
  'player-reel-up': PLAYER_REEL_UP,
  'player-cast-side': PLAYER_CAST_SIDE,
  'player-reel-side': PLAYER_REEL_SIDE,
  'water-0': WATER_0,
  'water-1': WATER_1,
  'pier-plank': PIER_PLANK,
  'pier-post': PIER_POST,
  'river-0': RIVER_0,
  'river-1': RIVER_1,
  'pond-0': POND_0,
  'pond-1': POND_1,
  'basin-0': BASIN_0,
  'basin-1': BASIN_1,
  'falls-0': FALLS_0,
  'falls-1': FALLS_1,
  'bridge-plank': BRIDGE_PLANK,
  'tile-cliff': TILE_CLIFF,
  'lake-0': LAKE_0,
  'lake-1': LAKE_1,
  'cave-pool-0': CAVE_POOL_0,
  'cave-pool-1': CAVE_POOL_1,
  'crystal-0': CRYSTAL_0,
  'crystal-1': CRYSTAL_1,
  'lava-0': LAVA_0,
  'lava-1': LAVA_1,
  'lagoon-0': LAGOON_0,
  'lagoon-1': LAGOON_1,
  'tile-cave-floor': TILE_CAVE_FLOOR,
  'tile-cave-wall': TILE_CAVE_WALL,
  'tile-cave-mouth': TILE_CAVE_MOUTH,
  'dock-plank': DOCK_PLANK,
  'tile-palm': TILE_PALM,
  'gate-broken-bridge': GATE_BROKEN_BRIDGE,
  'gate-rubble': GATE_RUBBLE,
  boat: BOAT,
  teleporter: TELEPORTER,
  'teleporter-glow-0': TELEPORTER_GLOW_0,
  'teleporter-glow-1': TELEPORTER_GLOW_1,
  bobber: BOBBER,
  bang: BANG,
  splash: SPLASH,
  sweat: SWEAT,
  sparkle: SPARKLE,
  'track-fish': TRACK_FISH,
  'fish-shadow': FISH_SHADOW,
  rock: ROCK,
  'fish-anchovy': FISH_ANCHOVY,
  'fish-goby': FISH_GOBY,
  'fish-horse-mackerel': FISH_HORSE_MACKEREL,
  'fish-mackerel': FISH_MACKEREL,
  'fish-mullet': FISH_MULLET,
  'fish-rockfish': FISH_ROCKFISH,
  'fish-flounder': FISH_FLOUNDER,
  'fish-squid': FISH_SQUID,
  'fish-red-seabream': FISH_RED_SEABREAM,
  'fish-seabass': FISH_SEABASS,
  'fish-yellowtail': FISH_YELLOWTAIL,
  'fish-grouper': FISH_GROUPER,
  'fish-hairtail': FISH_HAIRTAIL,
  'fish-conger': FISH_CONGER,
  'fish-pufferfish': FISH_PUFFERFISH,
  'fish-octopus': FISH_OCTOPUS,
  'fish-pale-chub': FISH_PALE_CHUB,
  'fish-dark-chub': FISH_DARK_CHUB,
  'fish-skin-carp': FISH_SKIN_CARP,
  'fish-aucha-perch': FISH_AUCHA_PERCH,
  'fish-sweetfish': FISH_SWEETFISH,
  'fish-catfish': FISH_CATFISH,
  'fish-mandarin-fish': FISH_MANDARIN_FISH,
  'fish-eel': FISH_EEL,
  'fish-golden-mandarin': FISH_GOLDEN_MANDARIN,
  'fish-crucian': FISH_CRUCIAN,
  'fish-carp': FISH_CARP,
  'fish-bluegill': FISH_BLUEGILL,
  'fish-loach': FISH_LOACH,
  'fish-snakehead': FISH_SNAKEHEAD,
  'fish-stream-minnow': FISH_STREAM_MINNOW,
  'fish-lenok': FISH_LENOK,
  'fish-century-snakehead': FISH_CENTURY_SNAKEHEAD,
  'fish-rainbow-trout': FISH_RAINBOW_TROUT,
  'fish-largemouth-bass': FISH_LARGEMOUTH_BASS,
  'fish-smelt': FISH_SMELT,
  'fish-masu-salmon': FISH_MASU_SALMON,
  'fish-skygazer': FISH_SKYGAZER,
  'fish-israeli-carp': FISH_ISRAELI_CARP,
  'fish-sturgeon': FISH_STURGEON,
  'fish-silver-king-trout': FISH_SILVER_KING_TROUT,
  'fish-blind-fish': FISH_BLIND_FISH,
  'fish-cave-crayfish': FISH_CAVE_CRAYFISH,
  'fish-crystal-fry': FISH_CRYSTAL_FRY,
  'fish-ember-carp': FISH_EMBER_CARP,
  'fish-bat-catfish': FISH_BAT_CATFISH,
  'fish-lava-eel': FISH_LAVA_EEL,
  'fish-fire-dragonfish': FISH_FIRE_DRAGONFISH,
  'fish-clownfish': FISH_CLOWNFISH,
  'fish-butterflyfish': FISH_BUTTERFLYFISH,
  'fish-blue-damsel': FISH_BLUE_DAMSEL,
  'fish-lionfish': FISH_LIONFISH,
  'fish-moray': FISH_MORAY,
  'fish-stingray': FISH_STINGRAY,
  'fish-mahi': FISH_MAHI,
  'fish-rainbow-marlin': FISH_RAINBOW_MARLIN,
  'fish-mudskipper': FISH_MUDSKIPPER,
  'fish-small-octopus': FISH_SMALL_OCTOPUS,
  'fish-grass-goby': FISH_GRASS_GOBY,
  'fish-blue-crab': FISH_BLUE_CRAB,
  'fish-spoon-worm': FISH_SPOON_WORM,
  'fish-grenadier-anchovy': FISH_GRENADIER_ANCHOVY,
  'fish-mitten-crab': FISH_MITTEN_CRAB,
  'fish-river-puffer': FISH_RIVER_PUFFER,
  'fish-king-croaker': FISH_KING_CROAKER,
  'fish-bitterling': FISH_BITTERLING,
  'fish-dark-sleeper': FISH_DARK_SLEEPER,
  'fish-paradise-fish': FISH_PARADISE_FISH,
  'fish-bullfrog': FISH_BULLFROG,
  'fish-bullhead': FISH_BULLHEAD,
  'fish-swamp-eel': FISH_SWAMP_EEL,
  'fish-softshell-turtle': FISH_SOFTSHELL_TURTLE,
  'fish-lamprey': FISH_LAMPREY,
  'fish-thousand-turtle': FISH_THOUSAND_TURTLE,
  'fish-imugi': FISH_IMUGI,
  'fish-char': FISH_CHAR,
  'fish-gold-minnow': FISH_GOLD_MINNOW,
  'fish-spring-crucian': FISH_SPRING_CRUCIAN,
  'fish-burbot': FISH_BURBOT,
  'fish-snow-trout': FISH_SNOW_TROUT,
  'fish-spring-tetra': FISH_SPRING_TETRA,
  'fish-taimen': FISH_TAIMEN,
  'fish-snowwhite-taimen': FISH_SNOWWHITE_TAIMEN,
  'fish-white-dragon': FISH_WHITE_DRAGON,
  'fish-skipjack': FISH_SKIPJACK,
  'fish-amberjack': FISH_AMBERJACK,
  'fish-black-rockfish': FISH_BLACK_ROCKFISH,
  'fish-sunfish': FISH_SUNFISH,
  'fish-flyingfish': FISH_FLYINGFISH,
  'fish-anglerfish': FISH_ANGLERFISH,
  'fish-bluefin': FISH_BLUEFIN,
  'fish-giant-squid': FISH_GIANT_SQUID,
  'fish-oarfish': FISH_OARFISH,
  'fish-dragon-king': FISH_DRAGON_KING,
  'icon-sun': ICON_SUN,
  'icon-rain': ICON_RAIN,
  'icon-snow': ICON_SNOW,
  ...DIGITS,
  'digit-colon': DIGIT_COLON,
  'season-spring': SEASON_SPRING,
  'season-summer': SEASON_SUMMER,
  'season-autumn': SEASON_AUTUMN,
  'season-winter': SEASON_WINTER,
  'rod-1': ROD_1,
  'rod-2': ROD_2,
  'rod-3': ROD_3,
  'rod-4': ROD_4,
  'rod-5': ROD_5,
  'rod-6': ROD_6,
  'tackle-cork': TACKLE_CORK,
  'tackle-trap': TACKLE_TRAP,
  'tackle-barbed': TACKLE_BARBED,
  'tackle-spinner': TACKLE_SPINNER,
  'tackle-curious': TACKLE_CURIOUS,
  'tile-grass': TILE_GRASS,
  'tile-grass-alt': TILE_GRASS_ALT,
  'tile-path': TILE_PATH,
  'tile-sand': TILE_SAND,
  'tile-flower': TILE_FLOWER,
  'tile-rock': TILE_ROCK,
  'tile-fence': TILE_FENCE,
  'tile-fence-v': TILE_FENCE_V,
  'tile-tree': TILE_TREE,
  'hall-exterior': HALL_EXTERIOR,
  tent: TENT,
  workbench: WORKBENCH,
  hut: HUT,
  cottage: COTTAGE,
  house: HOUSE,
  manor: MANOR,
  'furn-bed': FURN_BED,
  'furn-chair': FURN_CHAIR,
  'furn-table': FURN_TABLE,
  'furn-shelf': FURN_SHELF,
  'furn-plant': FURN_PLANT,
  'furn-lamp': FURN_LAMP,
  'furn-stove': FURN_STOVE,
  'furn-wardrobe': FURN_WARDROBE,
  'furn-clock': FURN_CLOCK,
  'furn-chest': FURN_CHEST,
  'home-floor': HOME_FLOOR,
  'home-wall': HOME_WALL,
  'deco-fence': DECO_FENCE,
  'deco-bench': DECO_BENCH,
  'deco-lamp': DECO_LAMP,
  'deco-crystalLamp': DECO_CRYSTAL_LAMP,
  'deco-memorialLamp': DECO_MEMORIAL_LAMP,
  'deco-mailbox': DECO_MAILBOX,
  'deco-pot': DECO_POT,
  'deco-flag': DECO_FLAG,
  'deco-statue': DECO_STATUE,
  'deco-fountain': DECO_FOUNTAIN,
  'node-stump': NODE_STUMP,
  'node-stone': NODE_STONE,
  'node-iron': NODE_IRON,
  'node-crystal': NODE_CRYSTAL,
  'node-gold': NODE_GOLD,
  'node-gem': NODE_GEM,
  'node-hard': NODE_HARD,
  'node-weed': NODE_WEED,
  'node-crack': NODE_CRACK,
  'mine-hole': MINE_HOLE,
  bomb: BOMB,
  'bomb-blast-0': blastFrame(0),
  'bomb-blast-1': blastFrame(1),
  'bomb-blast-2': blastFrame(2),
  'mine-floor': MINE_FLOOR,
  'mine-floor-alt': MINE_FLOOR_ALT,
  'mine-wall': MINE_WALL,
  'mine-beam': MINE_BEAM,
  'mine-rail': MINE_RAIL,
  'mine-rail-broken': MINE_RAIL_BROKEN,
  'mine-rubble': MINE_RUBBLE,
  'mine-cart': MINE_CART,
  'mine-lantern': MINE_LANTERN,
  'mine-ladder-down': MINE_LADDER_DOWN,
  'mine-ladder-up': MINE_LADDER_UP,
  'mine-lift': MINE_LIFT,
  'mine-door-broken': MINE_DOOR_BROKEN,
  'mine-door-open': MINE_DOOR_OPEN,
  'hall-interior': HALL_INTERIOR,
  'hall-gallery': HALL_GALLERY,
  'map-you': MAP_YOU,
  'map-spot': MAP_SPOT,
  'map-exit': MAP_EXIT,
  'map-gate': MAP_GATE,
  'map-dock': MAP_DOCK,
  'map-shop': MAP_SHOP,
  'map-teleporter': MAP_TELEPORTER,
  // 어종 확장(2026-11-25) 75종
  ...FISH_ART,
  // 내 농장: 흙·작물 8종×4단계·표지판·창고(farmArt.ts)
  ...FARM_ART,
  // 마을 금고: 등대 0~5단계·동상 받침대(lighthouseArt.ts)
  ...LIGHTHOUSE_ART,
  ...TOOL_ICONS,
}

/** 안 잡은 물고기 실루엣 색(모양만). 중간 밝기라 모든 팔레트의 어두운·밝은 패널에서 대비 3:1 이상(sprites.test) */
export const SILHOUETTE = '#767e90'

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  scale: number,
  opts?: { silhouette?: boolean; flipX?: boolean },
): void {
  const sp = SPRITES[name]
  if (!sp) throw new Error(`unknown sprite: ${name}`)
  drawSpriteData(ctx, sp, x, y, scale, opts)
}

/** 이름 대신 Sprite 자체를 그린다(옷 입힌 캐릭터처럼 SPRITES에 없는 합성 그림) */
export function drawSpriteData(
  ctx: CanvasRenderingContext2D,
  sp: Sprite,
  x: number,
  y: number,
  scale: number,
  opts?: { silhouette?: boolean; flipX?: boolean },
): void {
  const silhouette = opts?.silhouette === true
  const flipX = opts?.flipX === true
  // 같은 색이 가로로 이어지면 한 번에 칠한다. flipX면 같은 상자 안에서 좌우를 뒤집는다
  for (let row = 0; row < sp.h; row++) {
    const line = sp.rows[row]
    let col = 0
    while (col < sp.w) {
      const ch = line[col]
      if (ch === '.') {
        col++
        continue
      }
      const color = silhouette ? SILHOUETTE : sp.palette[ch]
      let end = col + 1
      while (end < sp.w && line[end] !== '.' && (silhouette || line[end] === ch)) end++
      const left = flipX ? sp.w - end : col
      ctx.fillStyle = color
      ctx.fillRect(x + left * scale, y + row * scale, (end - col) * scale, scale)
      col = end
    }
  }
}

const dataUrlCache = new Map<string, string>()

/** 메뉴(DOM)용 PNG 주소. 브라우저 전용, (이름, 배율, 실루엣)마다 한 번만 만든다. */
export function spriteDataUrl(name: string, scale: number, opts?: { silhouette?: boolean }): string {
  const silhouette = opts?.silhouette === true
  const key = `${name}|${scale}|${silhouette ? 1 : 0}`
  const hit = dataUrlCache.get(key)
  if (hit !== undefined) return hit
  const sp = SPRITES[name]
  if (!sp) throw new Error(`unknown sprite: ${name}`)
  const canvas = document.createElement('canvas')
  canvas.width = sp.w * scale
  canvas.height = sp.h * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')
  drawSprite(ctx, name, 0, 0, scale, { silhouette })
  const url = canvas.toDataURL('image/png')
  dataUrlCache.set(key, url)
  return url
}
