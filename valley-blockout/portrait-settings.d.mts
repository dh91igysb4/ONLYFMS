export type FaceId = 'B' | 'C' | 'D' | 'E' | 'F'
export type Face = Record<'body' | 'shape' | 'hair' | 'eyes' | 'brows' | 'nose' | 'mouth' | 'skin', FaceId>
  & Record<'hairColor' | 'irisColor' | 'eyeSize' | 'eyeGap' | 'eyeY' | 'eyeTilt' | 'browY' | 'browTilt' | 'noseSize' | 'noseY' | 'mouthSize' | 'mouthY' | 'smile', number>
  & Record<'beard' | 'glasses' | 'freckles', boolean>
export function preset(id?: FaceId): Face
export function encodeFace(face: Face): string
export function decodeFace(code?: string): Face | null
export function randomFace(face: Face): Face
export const irisPalette: readonly number[]
