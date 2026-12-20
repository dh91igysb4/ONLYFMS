export function mountCatchView(canvas: HTMLCanvasElement, id: string, shiny?: boolean): {
  select(value: string, shiny?: boolean): void
  inspect(clay: boolean, magnify: boolean): void
  pause(value: boolean): void
  dispose(): void
}
