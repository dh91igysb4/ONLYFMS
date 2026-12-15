import type { Manifest } from '../types.ts'

/** 학교 캠퍼스 3D(설계 docs/superpowers/specs/2026-12-14-campus-3d-design.md). 점수 없는 둘러보기라 골드도 없다. */
export const manifest: Manifest = {
  id: 'campus-3d',
  name: '학교 캠퍼스 3D',
  description: '학교 캠퍼스를 3D로 걷고 둘러본다',
  hidden: false,
  modes: { daily: false, contest: false, free: true },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [],
  fame: false,
  publicView: true,
}
