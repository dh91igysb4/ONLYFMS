export function mouseLook(canvas: HTMLCanvasElement, callbacks: {
  move(dx: number, dy: number): void
  button?(pressed: boolean): void
  change(locked: boolean, failed: boolean): void
}): { request(): void; release(): void; dispose(): void }
