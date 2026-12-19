import type { Outfit } from '../src/games/fishing/wardrobe.ts'
export type Look = { outfit: Outfit; faceCode?: string; angle: number; close: boolean; rod: boolean }
export function fittingView(canvas: HTMLCanvasElement): { draw(look: Look): void; dispose(): void }
