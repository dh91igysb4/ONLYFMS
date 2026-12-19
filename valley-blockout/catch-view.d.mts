export function mountCatchView(canvas: HTMLCanvasElement, id: string): {
  select(value: string): void
  inspect(clay: boolean, magnify: boolean): void
  pause(value: boolean): void
  dispose(): void
}
