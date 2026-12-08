export const PALETTE_IDS = ['classic', 'navy', 'claret', 'stadium', 'graphite', 'indigo', 'slate', 'mono', 'sand', 'ice', 'fm23', 'fm24', 'fm27'] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];

/** FM 스킨(설계 2026-11-29-fm-skins). 다크 전용 팔레트이고, 색 말고도 머리글·판·표 모양이 바뀐다
 *  (appearance.ts가 `<html data-skin>`을 붙이고 theme.css `:root[data-skin=…]`가 그린다). */
export const SKIN_IDS = ['fm23', 'fm24', 'fm27'] as const satisfies readonly PaletteId[];
export type SkinId = (typeof SKIN_IDS)[number];

/** 저장값이 없거나 모르는 값일 때 쓰는 팔레트(설계 2026-12-08-fm24-default). DB `profiles.palette` 기본값·theme.css `:root`와 같다 */
export const DEFAULT_PALETTE: PaletteId = 'fm24';

export const APPEARANCES = ['dark', 'light', 'system'] as const;
export type Appearance = (typeof APPEARANCES)[number];
export type Mode = 'dark' | 'light';

export type TokenName =
  | 'bg' | 'panel' | 'card' | 'ink' | 'muted' | 'lime' | 'onAccent'
  | 'accentStrong' | 'warnText' | 'winText' | 'loseText' | 'hit' | 'near' | 'miss'
  | 'liveBg' | 'onLive' | 'line' | 'edge' | 'accentEdge' | 'shirtHit' | 'shirtMiss'
  | CardTokenName;
export type Tokens = Record<TokenName, string>;

// 흰 카드(`--card`, 모든 팔레트에서 흰색) 위 글자·구분선·고른 줄·강조 테두리. 다크에서도 카드는 흰색이라
// 같은 팔레트 라이트 값을 그대로 쓴다(직접 적지 않고 cardTokens가 만든다).
type CardTokenName = 'cardInk' | 'cardMuted' | 'cardLine' | 'cardHover' | 'cardAccent';
type BaseTokens = Omit<Tokens, CardTokenName>;

type CardTokens = Record<CardTokenName, string>;

function cardTokens(light: BaseTokens): CardTokens {
  return { cardInk: light.ink, cardMuted: light.muted, cardLine: light.line, cardHover: light.bg, cardAccent: light.accentStrong };
}

// 일반 팔레트는 다크·라이트 두 벌, 스킨은 다크 한 벌과 흰 카드 값(라이트가 없어 cardTokens로 못 만든다)
type PaletteDef = { name: string; dark: BaseTokens } & ({ light: BaseTokens } | { light: null; card: CardTokens });

export const CSS_VAR: Record<TokenName, string> = {
  bg: '--bg',
  panel: '--panel',
  card: '--card',
  ink: '--ink',
  muted: '--muted',
  lime: '--lime',
  onAccent: '--on-accent',
  accentStrong: '--accent-strong',
  warnText: '--warn-text',
  winText: '--win-text',
  loseText: '--lose-text',
  hit: '--hit',
  near: '--near',
  miss: '--miss',
  liveBg: '--live-bg',
  onLive: '--on-live',
  line: '--line',
  edge: '--edge',
  accentEdge: '--accent-edge',
  shirtHit: '--shirt-hit',
  shirtMiss: '--shirt-miss',
  cardInk: '--card-ink',
  cardMuted: '--card-muted',
  cardLine: '--card-line',
  cardHover: '--card-hover',
  cardAccent: '--card-accent',
};

// 값은 WCAG 대비를 계산해 검증했다 (palettes.test.ts). 바꾸면 테스트가 막는다.
const BASE: Record<PaletteId, PaletteDef> = {
  classic: {
    name: '기본 보라',
    dark: { bg: '#1c1030', panel: '#2d2140', card: '#ffffff', ink: '#ffffff', muted: '#a79cb8', lime: '#c9f25c', onAccent: '#1c1030', accentStrong: '#c9f25c', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#2d2140', edge: '#2d2140', accentEdge: '#c9f25c', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#f4f1fa', panel: '#ffffff', card: '#ffffff', ink: '#1c1030', muted: '#5b4a78', lime: '#c9f25c', onAccent: '#1c1030', accentStrong: '#4d6b00', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c6c0d0', edge: '#c6c0d0', accentEdge: '#4d6b00', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  navy: {
    name: '미드나잇 네이비',
    dark: { bg: '#0f1b2d', panel: '#1a2a42', card: '#ffffff', ink: '#ffffff', muted: '#9fb0c8', lime: '#7cc4ff', onAccent: '#0f1b2d', accentStrong: '#7cc4ff', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#1a2a42', edge: '#1a2a42', accentEdge: '#7cc4ff', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#f1f4f9', panel: '#ffffff', card: '#ffffff', ink: '#0f1b2d', muted: '#4a5a75', lime: '#1a5fb4', onAccent: '#ffffff', accentStrong: '#1a5fb4', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c0c5cf', edge: '#c0c5cf', accentEdge: '#1a5fb4', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  claret: {
    name: '클라렛',
    dark: { bg: '#2a0f1c', panel: '#3d1a2b', card: '#ffffff', ink: '#ffffff', muted: '#c9a9b8', lime: '#95bfe5', onAccent: '#2a0f1c', accentStrong: '#95bfe5', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#3d1a2b', edge: '#3d1a2b', accentEdge: '#95bfe5', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#f8f1f4', panel: '#ffffff', card: '#ffffff', ink: '#2a0f1c', muted: '#6b4a5a', lime: '#7a1e45', onAccent: '#ffffff', accentStrong: '#7a1e45', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#cbc0c5', edge: '#cbc0c5', accentEdge: '#7a1e45', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  stadium: {
    name: '스타디움',
    dark: { bg: '#10182a', panel: '#1b2540', card: '#ffffff', ink: '#ffffff', muted: '#a3afc6', lime: '#8fb0ff', onAccent: '#10182a', accentStrong: '#8fb0ff', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#1b2540', edge: '#1b2540', accentEdge: '#8fb0ff', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#eef1f5', panel: '#ffffff', card: '#ffffff', ink: '#10182a', muted: '#4a5670', lime: '#1f4fd1', onAccent: '#ffffff', accentStrong: '#1f4fd1', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c0c4cd', edge: '#c0c4cd', accentEdge: '#1f4fd1', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  graphite: {
    name: '그래파이트',
    dark: { bg: '#16161b', panel: '#23232b', card: '#ffffff', ink: '#ffffff', muted: '#a6a6b8', lime: '#a99bff', onAccent: '#16161b', accentStrong: '#a99bff', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#23232b', edge: '#23232b', accentEdge: '#a99bff', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#f2f2f5', panel: '#ffffff', card: '#ffffff', ink: '#16161b', muted: '#55556a', lime: '#5b47d6', onAccent: '#ffffff', accentStrong: '#5b47d6', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c4c4cb', edge: '#c4c4cb', accentEdge: '#5b47d6', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  indigo: {
    name: '인디고',
    dark: { bg: '#16123a', panel: '#241f52', card: '#ffffff', ink: '#ffffff', muted: '#b3addb', lime: '#ff9ccf', onAccent: '#16123a', accentStrong: '#ff9ccf', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#241f52', edge: '#241f52', accentEdge: '#ff9ccf', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#f3f2fb', panel: '#ffffff', card: '#ffffff', ink: '#16123a', muted: '#575273', lime: '#b0306f', onAccent: '#ffffff', accentStrong: '#b0306f', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c4c2ce', edge: '#c4c2ce', accentEdge: '#b0306f', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  slate: {
    name: '슬레이트',
    dark: { bg: '#131a23', panel: '#1f2a37', card: '#ffffff', ink: '#ffffff', muted: '#a3b2c4', lime: '#5fe0e6', onAccent: '#131a23', accentStrong: '#5fe0e6', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#1f2a37', edge: '#1f2a37', accentEdge: '#5fe0e6', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#eef2f6', panel: '#ffffff', card: '#ffffff', ink: '#131a23', muted: '#4a5868', lime: '#0b6f7a', onAccent: '#ffffff', accentStrong: '#0b6f7a', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c0c5ca', edge: '#c0c5ca', accentEdge: '#0b6f7a', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  mono: {
    name: '모노크롬',
    dark: { bg: '#121417', panel: '#1e2125', card: '#ffffff', ink: '#ffffff', muted: '#a9afb8', lime: '#ffffff', onAccent: '#121417', accentStrong: '#ffffff', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#1e2125', edge: '#1e2125', accentEdge: '#ffffff', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#f4f5f7', panel: '#ffffff', card: '#ffffff', ink: '#121417', muted: '#555b64', lime: '#121417', onAccent: '#ffffff', accentStrong: '#121417', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c4c6c9', edge: '#c4c6c9', accentEdge: '#121417', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  sand: {
    name: '샌드',
    dark: { bg: '#221e18', panel: '#302a22', card: '#ffffff', ink: '#ffffff', muted: '#c2b8a6', lime: '#a9bdf0', onAccent: '#221e18', accentStrong: '#a9bdf0', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#302a22', edge: '#302a22', accentEdge: '#a9bdf0', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#f5f1ea', panel: '#ffffff', card: '#ffffff', ink: '#1d2433', muted: '#575e6e', lime: '#24408e', onAccent: '#ffffff', accentStrong: '#24408e', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c4c7cc', edge: '#c4c7cc', accentEdge: '#24408e', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  ice: {
    name: '아이스',
    dark: { bg: '#1a1733', panel: '#26224a', card: '#ffffff', ink: '#ffffff', muted: '#b1abd6', lime: '#b3a3ff', onAccent: '#1a1733', accentStrong: '#b3a3ff', warnText: '#e9a43c', winText: '#5cc169', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#26224a', edge: '#26224a', accentEdge: '#b3a3ff', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: { bg: '#f3f2fb', panel: '#ffffff', card: '#ffffff', ink: '#1a1733', muted: '#575273', lime: '#5b3fd6', onAccent: '#ffffff', accentStrong: '#5b3fd6', warnText: '#9a5800', winText: '#2b7d39', loseText: '#c4271c', hit: '#2f8a3e', near: '#b06a00', miss: '#5d6878', liveBg: '#237a33', onLive: '#ffffff', line: '#c4c2ce', edge: '#c4c2ce', accentEdge: '#5b3fd6', shirtHit: '#86d494', shirtMiss: '#a7b2c3' },
  },
  // FM 스킨: 공식 스크린샷 픽셀 표본에서 골랐다(설계 §2·§4). 결과 타일·라이브 배지·셔츠는 다른 다크와 같다
  fm23: {
    name: 'FM23',
    dark: { bg: '#1c1c2c', panel: '#242434', card: '#ffffff', ink: '#ffffff', muted: '#a9aec6', lime: '#007880', onAccent: '#ffffff', accentStrong: '#00e0f0', warnText: '#f0b030', winText: '#33dd77', loseText: '#ff6b7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#242434', edge: '#242434', accentEdge: '#007880', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: null,
    card: { cardInk: '#1c1c2c', cardMuted: '#4f5470', cardLine: '#c4c6d4', cardHover: '#f1f2f7', cardAccent: '#00707a' },
  },
  fm24: {
    name: 'FM24',
    dark: { bg: '#1e1e20', panel: '#2c2c30', card: '#ffffff', ink: '#ffffff', muted: '#adadb8', lime: '#7050d8', onAccent: '#ffffff', accentStrong: '#f0a020', warnText: '#ff8a65', winText: '#62cc6f', loseText: '#ff8f7a', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#2c2c30', edge: '#2c2c30', accentEdge: '#7050d8', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: null,
    card: { cardInk: '#1e1e20', cardMuted: '#55555f', cardLine: '#c6c6cc', cardHover: '#f3f3f5', cardAccent: '#5b3fc4' },
  },
  fm27: {
    name: 'FM27',
    dark: { bg: '#08080c', panel: '#141824', card: '#ffffff', ink: '#ffffff', muted: '#9ea6ba', lime: '#dc0062', onAccent: '#ffffff', accentStrong: '#f080f0', warnText: '#ffb020', winText: '#3ee07f', loseText: '#ff6e55', hit: '#5cc169', near: '#e9a43c', miss: '#97a3b8', liveBg: '#5cc169', onLive: '#1c1030', line: '#141824', edge: '#141824', accentEdge: '#dc0062', shirtHit: '#3f9a4c', shirtMiss: '#6b7689' },
    light: null,
    card: { cardInk: '#0c0e16', cardMuted: '#4f566a', cardLine: '#c3c7d2', cardHover: '#f2f3f7', cardAccent: '#c00052' },
  },
};

export const PALETTES = Object.fromEntries(
  PALETTE_IDS.map((id) => {
    const def = BASE[id];
    if (def.light === null) {
      // 다크 전용: 라이트를 물어도 다크를 준다
      const dark = { ...def.dark, ...def.card };
      return [id, { name: def.name, dark, light: dark }];
    }
    const card = cardTokens(def.light);
    return [id, { name: def.name, dark: { ...def.dark, ...card }, light: { ...def.light, ...card } }];
  }),
) as Record<PaletteId, { name: string; dark: Tokens; light: Tokens }>;

export function isPaletteId(x: unknown): x is PaletteId {
  return typeof x === 'string' && (PALETTE_IDS as readonly string[]).includes(x);
}

export function isSkinId(x: unknown): x is SkinId {
  return typeof x === 'string' && (SKIN_IDS as readonly string[]).includes(x);
}

export function isAppearance(x: unknown): x is Appearance {
  return typeof x === 'string' && (APPEARANCES as readonly string[]).includes(x);
}

export function resolveTokens(id: string, mode: Mode): Tokens {
  return PALETTES[isPaletteId(id) ? id : DEFAULT_PALETTE][mode];
}
