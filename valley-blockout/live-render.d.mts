import type { GraphicsQuality } from '../src/games/fishing/graphics.ts'
import type { SceneProjection, SceneSize, WorldScene } from '../src/games/fishing/scene.ts'
import type { AreaId, IsleLayoutId } from '../src/games/fishing/data.ts'
import type { TilePos } from '../src/games/fishing/isle.ts'
import type { DecoPlaced } from '../src/games/fishing/deco.ts'

export type IsleShot = {
  layout: IsleLayoutId
  map: WorldScene['map']
  cleared: number
  deco: readonly DecoPlaced[]
  facilities: WorldScene['facilities']
  cells: readonly TilePos[]
  top: boolean
  zoom: boolean
}

export type LiveFrame = WorldScene & { layout?: IsleLayoutId; floor: number; phaseMs?: number; reeling?: boolean; landing?: WorldScene['bobber'] }
export type LiveRenderer = {
  setGraphicsQuality(quality: GraphicsQuality): void
  previewIsle(options: IsleShot): HTMLCanvasElement
  render(frame: LiveFrame, size: SceneSize, view?: { first?: boolean; pitch?: number; region?: (id: AreaId) => Partial<WorldScene> }): SceneProjection
  drop(): void
  dispose(): void
}
export function createLiveRenderer(canvas: HTMLCanvasElement, quality?: GraphicsQuality): LiveRenderer
