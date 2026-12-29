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
    bg: '#37235e',
    fog: [36, 430],
    hemi: { sky: '#b9a8ff', ground: '#473f72', intensity: 1.65 },
    sun: { color: '#d8d2ff', intensity: 1.1, dir: [-0.4, 1, 0.3] },
    road: '#2b2d3a',
    lane: '#d9d9e6',
    edge: '#22e4ff',
    stars: true,
    lamps: { every: 36, color: '#ffd9a0' },
    floor: { color: '#0a0718', drop: 40 },
    block: { color: '#141228', bands: ['#ff2bd6', '#22e4ff', '#ffd23f', '#8a5cff', '#2bff9a'], bandsGlow: true },
  },
  'neon-street': {
    sky: ['#04030c', '#1c0c34'],
    bg: '#222c58',
    fog: [32, 330],
    hemi: { sky: '#a89bff', ground: '#45376d', intensity: 1.6 },
    sun: { color: '#c9c2ff', intensity: 0.8, dir: [0.3, 1, -0.2] },
    road: '#23242e',
    lane: '#e8e8f0',
    edge: '#65eaff',
    stars: true,
    lamps: { every: 28, color: '#ffcf8a' },
    floor: { color: '#17161f', drop: 0.15 },
    block: { color: '#1a1830', bands: ['#fd579d', '#46c8ff', '#af81ff', '#ffe0a5'], bandsGlow: true },
  },
  coast: {
    sky: ['#2b3f8f', '#ff9a5c'],
    bg: '#edab94',
    fog: [120, 900],
    hemi: { sky: '#ffd6cc', ground: '#9579a7', intensity: 1.74 },
    sun: { color: '#ffab66', intensity: 2.85, dir: [0.8, 0.29, -0.3] },
    road: '#494656',
    lane: '#f4f1e6',
    edge: '#f4f1e6',
    stars: false,
    lamps: { every: 48, color: '#fff1c9' },
    floor: { color: '#1f5f8b', drop: 6 },
    block: { color: '#6b5a4a', bands: ['#8a7a66'], bandsGlow: false },
  },
  canyon: {
    sky: ['#3f86d6', '#f5d7a6'],
    bg: '#edbb93',
    fog: [62, 665],
    hemi: { sky: '#c8e2ff', ground: '#b87a5e', intensity: 1.74 },
    sun: { color: '#ffdbaf', intensity: 2.65, dir: [-0.77, 0.86, 0.48] },
    road: '#675755',
    lane: '#f6e7c9',
    edge: '#f6e7c9',
    stars: false,
    lamps: null,
    floor: { color: '#d8a36a', drop: 0.15 },
    block: { color: '#b86b3a', bands: ['#9c5530', '#d08b55', '#c47a45'], bandsGlow: false },
  },
  alpine: {
    sky: ['#76acdc', '#ffe4ce'],
    bg: '#c0c7d6',
    fog: [24, 470],
    hemi: { sky: '#e3ebff', ground: '#b3bad5', intensity: 1.65 },
    sun: { color: '#ffdfba', intensity: 2.55, dir: [0.48, 0.38, 0.84] },
    road: '#e1e8f4',
    lane: '#f2e9a0',
    edge: '#f4f4f4',
    stars: false,
    lamps: null,
    floor: { color: '#e4ecfc', drop: 0.15 },
    block: { color: '#7a7f86', bands: ['#686d74'], bandsGlow: false },
  },
  plain: {
    sky: ['#6f9fd6', '#dfe8ef'],
    bg: '#ccdee5',
    fog: [400, 1600],
    hemi: { sky: '#cce2ff', ground: '#91a3aa', intensity: 1.58 },
    sun: { color: '#ffe7ca', intensity: 2.4, dir: [0.92, 0.62, 0.27] },
    road: '#76777a',
    lane: '#7d828b',
    edge: '#e8e8e8',
    stars: false,
    lamps: null,
    floor: { color: '#899455', drop: 0.15 },
    block: { color: '#7a7f86', bands: ['#686d74'], bandsGlow: false },
  },
}
