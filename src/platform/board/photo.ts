import { ApiError } from '../../lib/api.ts'
import { fitSize } from '../chat/image.ts'

/**
 * 게시판 사진 준비(설계 2026-11-30 board §3.1). 올리기 전에 브라우저에서 줄인다.
 * - 작은 PNG(긴 쪽 1600px 이하·2MB 이하)는 그대로 올린다. 게임 픽셀 그림을 JPEG로 바꾸면 테두리가 뭉개진다.
 * - 큰 PNG는 긴 쪽 1600px로 줄여 PNG로, 그래도 2MB를 넘으면 JPEG로.
 * - 그 밖(JPEG·WebP·GIF·HEIC 등 브라우저가 읽는 것)은 EXIF 방향대로 다시 그려 JPEG로(메타데이터 제거).
 */

export const PHOTO_SIDE_MAX = 1600
/** Storage 버킷 board의 file_size_limit과 같다 */
export const PHOTO_BYTES_MAX = 2 * 1024 * 1024

export type PreparedPhoto = { blob: Blob; ext: 'jpg' | 'png' }

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function prepareBoardPhoto(file: File): Promise<PreparedPhoto> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new ApiError('image_unsupported', 0)
  }
  try {
    const png = file.type === 'image/png'
    if (png && Math.max(bmp.width, bmp.height) <= PHOTO_SIDE_MAX && file.size <= PHOTO_BYTES_MAX) {
      return { blob: file, ext: 'png' }
    }
    const { w, h } = fitSize(bmp.width, bmp.height, PHOTO_SIDE_MAX)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ApiError('image_unsupported', 0)
    if (png) {
      ctx.drawImage(bmp, 0, 0, w, h)
      const out = await toBlob(canvas, 'image/png')
      if (out && out.size <= PHOTO_BYTES_MAX) return { blob: out, ext: 'png' }
      ctx.clearRect(0, 0, w, h)
    }
    // JPEG에는 투명이 없어 그냥 그리면 투명한 곳이 검게 된다
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0, w, h)
    for (const q of [0.85, 0.7]) {
      const out = await toBlob(canvas, 'image/jpeg', q)
      if (!out) throw new ApiError('image_unsupported', 0)
      if (out.size <= PHOTO_BYTES_MAX) return { blob: out, ext: 'jpg' }
    }
    throw new ApiError('image_too_large', 0)
  } finally {
    bmp.close?.()
  }
}

/** 작은 PNG(픽셀 그림)를 화면에서 몇 배로 키울지. 긴 쪽 64px 이하만 128px 안팎까지 정수배(최대 8배) */
export function pixelScale(path: string, width: number, height: number): number {
  const long = Math.max(width, height)
  if (!path.endsWith('.png') || long <= 0 || long > 64) return 1
  return Math.min(8, Math.floor(128 / long))
}
