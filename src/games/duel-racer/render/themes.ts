// 맵마다 그림 분위기(색·안개·빛). 3D 장면 안에서만 쓰는 색이다(CLAUDE.md 예외: 레이싱 3D 장면 내부 색).
import type { CourseTheme } from '../course/types.ts'

export type Theme = {
  /** 하늘 위·지평선 색(그라데이션), 장면 배경 */
  sky: [top: string, horizon: string]
  bg: string
  /** 안개 시작·끝(m) */
  fog: [number, number]
  hemi: { sky: string; ground: string; intensity: number }
  sun: { color: string; intensity: number; dir: [number, number, number] }
  road: string
  lane: string
  /** 도로 가장자리 실선 */
  edge: string
  /** 낮은 벽(가드레일) 색과 스스로 빛나는지 */
  wall: { color: string; glow: boolean }
  /** 별을 뿌릴지(밤) */
  stars: boolean
  /** 가로등 */
  lamps: { every: number; color: string } | null
  /** 땅(바다·모래·아스팔트) 색과 높이(코스 가장 낮은 점 기준, m) */
  floor: { color: string; drop: number }
  /** 도로 옆 건물·바위 색과 띠(창문·지층) 색들 */
  block: { color: string; bands: string[]; bandsGlow: boolean }
}

export const THEMES: Record<CourseTheme, Theme> = {
  'neon-sky': {
    sky: ['#05020f', '#2a0f4a'],
    bg: '#07041a',
    fog: [80, 650],
    hemi: { sky: '#b9a8ff', ground: '#120a2a', intensity: 1.1 },
    sun: { color: '#d8d2ff', intensity: 1.1, dir: [-0.4, 1, 0.3] },
    road: '#2b2d3a',
    lane: '#d9d9e6',
    edge: '#22e4ff',
    wall: { color: '#ffd23f', glow: true },
    stars: true,
    lamps: { every: 36, color: '#ffd9a0' },
    floor: { color: '#0a0718', drop: 40 },
    block: { color: '#141228', bands: ['#ff2bd6', '#22e4ff', '#ffd23f', '#8a5cff', '#2bff9a'], bandsGlow: true },
  },
  'neon-street': {
    sky: ['#04030c', '#1c0c34'],
    bg: '#06041a',
    fog: [60, 420],
    hemi: { sky: '#a89bff', ground: '#16102c', intensity: 1.0 },
    sun: { color: '#c9c2ff', intensity: 0.8, dir: [0.3, 1, -0.2] },
    road: '#23242e',
    lane: '#e8e8f0',
    edge: '#f7f7ff',
    wall: { color: '#ffd23f', glow: true },
    stars: true,
    lamps: { every: 28, color: '#ffcf8a' },
    floor: { color: '#17161f', drop: 0.15 },
    block: { color: '#1a1830', bands: ['#ff2bd6', '#22e4ff', '#ffd23f', '#ff6a3d', '#2bff9a'], bandsGlow: true },
  },
  coast: {
    sky: ['#2b3f8f', '#ff9a5c'],
    bg: '#f2a26b',
    fog: [120, 900],
    hemi: { sky: '#ffd0a8', ground: '#2a3550', intensity: 1.15 },
    sun: { color: '#ffb070', intensity: 1.4, dir: [0.8, 0.45, -0.3] },
    road: '#3a3a40',
    lane: '#f4f1e6',
    edge: '#f4f1e6',
    wall: { color: '#c9ced8', glow: false },
    stars: false,
    lamps: { every: 48, color: '#fff1c9' },
    floor: { color: '#1f5f8b', drop: 6 },
    block: { color: '#6b5a4a', bands: ['#8a7a66'], bandsGlow: false },
  },
  canyon: {
    sky: ['#3f86d6', '#f5d7a6'],
    bg: '#f0d3a3',
    fog: [150, 1000],
    hemi: { sky: '#fff1d6', ground: '#8a5a33', intensity: 1.2 },
    sun: { color: '#fff3dd', intensity: 1.6, dir: [-0.5, 1, 0.4] },
    road: '#5a4a3c',
    lane: '#f6e7c9',
    edge: '#f6e7c9',
    wall: { color: '#a0683d', glow: false },
    stars: false,
    lamps: null,
    floor: { color: '#d8a36a', drop: 0.15 },
    block: { color: '#b86b3a', bands: ['#9c5530', '#d08b55', '#c47a45'], bandsGlow: false },
  },
  alpine: {
    sky: ['#4f8fd8', '#cfe3f2'],
    bg: '#cfe1ee',
    fog: [110, 700],
    hemi: { sky: '#e8f4ff', ground: '#3d5a2e', intensity: 1.15 },
    sun: { color: '#fff6e6', intensity: 1.5, dir: [0.6, 1, 0.5] },
    road: '#3b3d42',
    lane: '#f2e9a0',
    edge: '#f4f4f4',
    wall: { color: '#c7ccd4', glow: false },
    stars: false,
    lamps: null,
    floor: { color: '#4f7a3a', drop: 0.15 },
    block: { color: '#7a7f86', bands: ['#686d74'], bandsGlow: false },
  },
  plain: {
    sky: ['#6f9fd6', '#dfe8ef'],
    bg: '#dde6ee',
    fog: [400, 1600],
    hemi: { sky: '#f2f6ff', ground: '#5d6470', intensity: 1.2 },
    sun: { color: '#ffffff', intensity: 1.3, dir: [0.4, 1, 0.3] },
    road: '#5c6068',
    lane: '#7d828b',
    edge: '#e8e8e8',
    wall: { color: '#c7ccd4', glow: false },
    stars: false,
    lamps: null,
    floor: { color: '#4b5058', drop: 0.15 },
    block: { color: '#7a7f86', bands: ['#686d74'], bandsGlow: false },
  },
}
