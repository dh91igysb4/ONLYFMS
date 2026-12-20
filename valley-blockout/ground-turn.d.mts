export const TURN_STEP: number
export function groundTurn(id: string): ((x: number, z: number, v: { x: number; y: number }) => { x: number; y: number }) | null
export function groundShape(id: string): { point(x: number, z: number): [number, number]; inverse(x: number, z: number): [number, number] } | null
