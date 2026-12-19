import type { ChopDraw } from '../src/games/fishing/chopArt.ts'
import type { Outfit } from '../src/games/fishing/wardrobe.ts'
export type ChopLook = { outfit?: Outfit; faceCode?: string | null }
export type ChopStage = {
  draw(frame: Omit<ChopDraw, 'hero' | 'pose'> & ChopLook & { since: number }): void
  dispose(): void
}
export function createChopStage(canvas: HTMLCanvasElement): ChopStage
