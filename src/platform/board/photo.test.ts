import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from '../../lib/api.ts'
import { PHOTO_BYTES_MAX, pixelScale, prepareBoardPhoto } from './photo.ts'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

/** canvas를 흉내 낸다. sizes[type]이 그 형식으로 만든 Blob 크기(배열이면 차례로) */
function stubCanvas(sizes: Record<string, number | number[]>) {
  const calls: string[] = []
  const ctx = {
    fillStyle: '' as string,
    fillRect: vi.fn((..._a: number[]) => { calls.push(`fillRect:${ctx.fillStyle}`) }),
    clearRect: vi.fn((..._a: number[]) => { calls.push('clearRect') }),
    drawImage: vi.fn((..._a: unknown[]) => { calls.push('drawImage') }),
  }
  const left: Record<string, number[]> = {}
  for (const [k, v] of Object.entries(sizes)) left[k] = Array.isArray(v) ? [...v] : [v]
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    if (tag !== 'canvas') throw new Error('unexpected ' + tag)
    return {
      width: 0, height: 0,
      getContext: () => ctx,
      toBlob: (cb: (b: Blob | null) => void, type: string, q?: number) => {
        calls.push(`toBlob:${type}${q ? `:${q}` : ''}`)
        const size = left[type].length > 1 ? left[type].shift()! : left[type][0]
        cb({ size, type } as Blob)
      },
    }
  }) as unknown as typeof document.createElement)
  return { ctx, calls }
}

const bitmap = (width: number, height: number) => {
  const bmp = { width, height, close: vi.fn() }
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bmp))
  return bmp
}

const file = (type: string, size = 10) => {
  const f = new File(['x'], type === 'image/png' ? 'a.png' : 'a.jpg', { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

test('디코딩 실패는 image_unsupported', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('bad')))
  await expect(prepareBoardPhoto(file('image/heic'))).rejects.toMatchObject({ code: 'image_unsupported' })
})

test('작은 PNG(픽셀 그림)는 다시 그리지 않고 그대로 올린다', async () => {
  const bmp = bitmap(32, 32)
  const create = vi.spyOn(document, 'createElement')
  const f = file('image/png', 900)
  const out = await prepareBoardPhoto(f)
  expect(out).toEqual({ blob: f, ext: 'png' })
  expect(create).not.toHaveBeenCalled()
  expect(bmp.close).toHaveBeenCalled()
})

test('큰 PNG는 1600px로 줄여 PNG로', async () => {
  bitmap(3200, 1600)
  const { ctx, calls } = stubCanvas({ 'image/png': 1_500_000 })
  const out = await prepareBoardPhoto(file('image/png', 5_000_000))
  expect(out.ext).toBe('png')
  expect(out.blob.size).toBe(1_500_000)
  expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 800)
  expect(calls).toEqual(['drawImage', 'toBlob:image/png'])
})

test('줄여도 2MB가 넘는 PNG는 흰 바탕 JPEG로', async () => {
  bitmap(1000, 1000)
  const { calls } = stubCanvas({ 'image/png': PHOTO_BYTES_MAX + 1, 'image/jpeg': 400_000 })
  const out = await prepareBoardPhoto(file('image/png', PHOTO_BYTES_MAX + 1))
  expect(out.ext).toBe('jpg')
  expect(calls).toEqual(['drawImage', 'toBlob:image/png', 'clearRect', 'fillRect:#fff', 'drawImage', 'toBlob:image/jpeg:0.85'])
})

test('사진은 EXIF 방향대로 줄여 JPEG로, 크면 품질을 낮추고 그래도 크면 image_too_large', async () => {
  bitmap(4000, 3000)
  const cib = globalThis.createImageBitmap as unknown as ReturnType<typeof vi.fn>
  const { ctx } = stubCanvas({ 'image/jpeg': [PHOTO_BYTES_MAX + 1, 1_000_000] })
  const out = await prepareBoardPhoto(file('image/jpeg', 6_000_000))
  expect(out.ext).toBe('jpg')
  expect(out.blob.size).toBe(1_000_000)
  expect(cib.mock.calls[0][1]).toEqual({ imageOrientation: 'from-image' })
  expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 1200)

  vi.restoreAllMocks()
  bitmap(4000, 3000)
  stubCanvas({ 'image/jpeg': PHOTO_BYTES_MAX + 1 })
  const e = await prepareBoardPhoto(file('image/jpeg')).catch((x) => x)
  expect(e).toBeInstanceOf(ApiError)
  expect(e.code).toBe('image_too_large')
})

test('pixelScale: 64px 이하 PNG만 정수배로 키운다', () => {
  expect(pixelScale('u/a.png', 16, 16)).toBe(8)
  expect(pixelScale('u/a.png', 32, 24)).toBe(4)
  expect(pixelScale('u/a.png', 48, 10)).toBe(2)
  expect(pixelScale('u/a.png', 64, 64)).toBe(2)
  expect(pixelScale('u/a.png', 65, 65)).toBe(1)
  expect(pixelScale('u/a.jpg', 16, 16)).toBe(1)
  expect(pixelScale('u/a.png', 0, 0)).toBe(1)
})
