export function follow(current:number, goal:number, dt:number): number
export function orbitRig(): {
  readonly yaw: number
  readonly firstPerson: boolean
  readonly heading: number
  setFirstPerson(value:boolean): void
  arrive(angle:number): void
  pitch(base:number): number
  toggleTop(): void
  reset(params?:URLSearchParams, eye?:boolean): void
  save(params:URLSearchParams): void
  mouse(dx:number, dy:number, sensitivity?:number): void
  drag(dx:number, dy:number, width:number, height:number, base:number): void
  turn(step:number, reduced:boolean): void
  advance(dt:number): boolean
}
