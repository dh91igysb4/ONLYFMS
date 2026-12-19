import type { Outfit } from '../src/games/fishing/wardrobe.ts'
export function requestPortrait(
  look: { outfit: Outfit; faceCode?: string },
  head: boolean,
  show: (image: HTMLCanvasElement) => void,
): () => void
