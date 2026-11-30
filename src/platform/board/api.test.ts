import { beforeEach, expect, test, vi, type Mock } from 'vitest'

// 표 읽기(from → select → eq → order)와 Storage(from(bucket) → upload·remove·createSignedUrls)
const sb = vi.hoisted(() => ({
  imageRows: { data: [] as unknown, error: null as unknown },
  query: [] as unknown[][],
  bucket: [] as string[],
  upload: undefined as unknown as Mock,
  remove: undefined as unknown as Mock,
  sign: undefined as unknown as Mock,
}))
vi.mock('../../lib/supabase.ts', () => ({
  supabase: {
    from: (t: string) => {
      sb.query.push(['from', t])
      const q = {
        select: (c: string) => { sb.query.push(['select', c]); return q },
        eq: (k: string, v: string) => { sb.query.push(['eq', k, v]); return q },
        order: (k: string) => { sb.query.push(['order', k]); return Promise.resolve(sb.imageRows) },
      }
      return q
    },
    storage: {
      from: (b: string) => {
        sb.bucket.push(b)
        return { upload: sb.upload, remove: sb.remove, createSignedUrls: sb.sign }
      },
    },
  },
  supabaseUrl: 'http://x',
  supabaseKey: 'k',
}))
const rpcMock = vi.fn()
vi.mock('../../lib/api.ts', async (orig) => ({
  ...(await orig<typeof import('../../lib/api.ts')>()),
  rpc: (...a: unknown[]) => rpcMock(...a),
}))

import { ApiError, errorMessage } from '../../lib/api.ts'
import {
  boardErrorMessage, boardErrorOf, boardHasNew, createPost, deletePost, discardBoardPhotos, getPost, likePost, listPosts,
  markBoardSeen, pinPost, signedBoardPhotoUrls, updatePost, uploadBoardPhoto,
} from './api.ts'

beforeEach(() => {
  vi.clearAllMocks()
  sb.imageRows = { data: [], error: null }
  sb.query = []
  sb.bucket = []
  sb.upload = vi.fn().mockResolvedValue({ error: null })
  sb.remove = vi.fn().mockResolvedValue({ error: null })
  sb.sign = vi.fn()
})

const row = {
  id: 'p1', category: 'chat', title: '제목', handle: 'kane', created_at: '2026-11-30T00:00:00Z', edited_at: null,
  pinned: true, likes: 3, liked: false, mine: true,
}

test('listPosts는 기본값(전체·최신·0·30)으로 부르고 snake_case 행을 바꾼다', async () => {
  rpcMock.mockResolvedValue([row])
  const out = await listPosts()
  expect(rpcMock).toHaveBeenCalledWith('board_list', { p_category: null, p_sort: 'new', p_offset: 0, p_limit: 30 })
  expect(out).toEqual([{
    id: 'p1', category: 'chat', title: '제목', handle: 'kane', createdAt: '2026-11-30T00:00:00Z', editedAt: null,
    pinned: true, likes: 3, liked: false, mine: true,
  }])
})

test('listPosts는 말머리·정렬·쪽을 넘기고 null 응답은 빈 목록', async () => {
  rpcMock.mockResolvedValue(null)
  expect(await listPosts({ category: 'brag', sort: 'likes', offset: 30 })).toEqual([])
  expect(rpcMock).toHaveBeenCalledWith('board_list', { p_category: 'brag', p_sort: 'likes', p_offset: 30, p_limit: 30 })
})

test('getPost는 첫 행에 본문과 사진(표를 번호순으로 읽음)을 붙이고, 행이 없으면 not_found', async () => {
  rpcMock.mockResolvedValueOnce([{ ...row, body: '본문' }])
  sb.imageRows = { data: [{ num: 1, path: 'u/a.png' }, { num: 3, path: 'u/b.jpg' }], error: null }
  const p = await getPost('p1')
  expect(rpcMock).toHaveBeenCalledWith('board_get', { p_id: 'p1' })
  expect(sb.query).toEqual([
    ['from', 'board_post_images'], ['select', 'num, path'], ['eq', 'post_id', 'p1'], ['order', 'num'],
  ])
  expect(p.body).toBe('본문')
  expect(p.pinned).toBe(true)
  expect(p.images).toEqual([{ num: 1, path: 'u/a.png' }, { num: 3, path: 'u/b.jpg' }])
  rpcMock.mockResolvedValueOnce([])
  await expect(getPost('p2')).rejects.toMatchObject({ code: 'not_found' })
  rpcMock.mockResolvedValueOnce([{ ...row, body: '본문' }])
  sb.imageRows = { data: null, error: { message: 'x' } }
  await expect(getPost('p1')).rejects.toMatchObject({ code: 'network' })
})

test('쓰기 RPC 인자', async () => {
  rpcMock.mockResolvedValueOnce('new-id')
  expect(await createPost('question', '제목', '본문')).toBe('new-id')
  expect(rpcMock).toHaveBeenLastCalledWith('board_post', {
    p_category: 'question', p_title: '제목', p_body: '본문', p_images: [],
  })
  rpcMock.mockResolvedValueOnce('new-id')
  await createPost('info', '제목', '[[사진:2]]', [{ num: 2, path: 'u/a.png' }])
  expect(rpcMock).toHaveBeenLastCalledWith('board_post', {
    p_category: 'info', p_title: '제목', p_body: '[[사진:2]]', p_images: [{ n: 2, path: 'u/a.png' }],
  })
  rpcMock.mockResolvedValue(null)
  await updatePost('p1', 'info', 't', 'b', [])
  expect(rpcMock).toHaveBeenLastCalledWith('board_update', {
    p_id: 'p1', p_category: 'info', p_title: 't', p_body: 'b', p_images: [],
  })
  await deletePost('p1')
  expect(rpcMock).toHaveBeenLastCalledWith('board_delete', { p_id: 'p1' })
  expect(sb.remove).not.toHaveBeenCalled()
  await pinPost('p1', true)
  expect(rpcMock).toHaveBeenLastCalledWith('board_pin', { p_id: 'p1', p_on: true })
  rpcMock.mockResolvedValueOnce(4)
  expect(await likePost('p1', false)).toBe(4)
  expect(rpcMock).toHaveBeenLastCalledWith('board_like', { p_id: 'p1', p_on: false })
})

test('고치기·삭제가 돌려준 경로의 사진 파일을 지우고, 지우기 실패는 오류로 보이지 않는다', async () => {
  rpcMock.mockResolvedValueOnce(['u/a.png'])
  await updatePost('p1', 'info', 't', 'b', [{ num: 2, path: 'u/b.png' }])
  expect(sb.bucket).toEqual(['board'])
  expect(sb.remove).toHaveBeenCalledWith(['u/a.png'])
  rpcMock.mockResolvedValueOnce(['u/b.png', 'u/c.jpg'])
  sb.remove.mockResolvedValueOnce({ error: { message: 'denied' } })
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  await expect(deletePost('p1')).resolves.toBeUndefined()
  expect(sb.remove).toHaveBeenLastCalledWith(['u/b.png', 'u/c.jpg'])
  sb.remove.mockRejectedValueOnce(new Error('offline'))
  await expect(discardBoardPhotos(['u/d.png'])).resolves.toBeUndefined()
  expect(warn).toHaveBeenCalledTimes(2)
  warn.mockRestore()
})

test('uploadBoardPhoto는 내 폴더에 무작위 이름으로 올리고 형식에 맞는 contentType을 쓴다', async () => {
  const blob = { size: 10 } as Blob
  const path = await uploadBoardPhoto('me', { blob, ext: 'png' })
  expect(path).toMatch(/^me\/[0-9a-f-]{36}\.png$/)
  expect(sb.bucket).toEqual(['board'])
  expect(sb.upload).toHaveBeenCalledWith(path, blob, { contentType: 'image/png', upsert: false })
  const jpg = await uploadBoardPhoto('me', { blob, ext: 'jpg' })
  expect(jpg).toMatch(/\.jpg$/)
  expect(jpg).not.toBe(path.replace('.png', '.jpg'))
  expect(sb.upload).toHaveBeenLastCalledWith(jpg, blob, { contentType: 'image/jpeg', upsert: false })
  sb.upload.mockResolvedValueOnce({ error: { message: 'x' } })
  await expect(uploadBoardPhoto('me', { blob, ext: 'png' })).rejects.toMatchObject({ code: 'upload_failed' })
  sb.upload.mockRejectedValueOnce(new Error('offline'))
  await expect(uploadBoardPhoto('me', { blob, ext: 'png' })).rejects.toMatchObject({ code: 'upload_failed' })
  await expect(uploadBoardPhoto('me', { blob: { size: 2 * 1024 * 1024 + 1 } as Blob, ext: 'jpg' }))
    .rejects.toMatchObject({ code: 'image_too_large' })
})

test('signedBoardPhotoUrls는 한 번에 서명하고 실패한 경로는 null', async () => {
  expect(await signedBoardPhotoUrls([])).toEqual({})
  expect(sb.sign).not.toHaveBeenCalled()
  sb.sign.mockResolvedValueOnce({
    data: [
      { path: 'u/a.png', signedUrl: 'https://s/a', error: null },
      { path: 'u/b.png', signedUrl: null, error: 'Object not found' },
    ],
    error: null,
  })
  expect(await signedBoardPhotoUrls(['u/a.png', 'u/b.png'])).toEqual({ 'u/a.png': 'https://s/a', 'u/b.png': null })
  expect(sb.sign).toHaveBeenCalledWith(['u/a.png', 'u/b.png'], 10800)
  sb.sign.mockResolvedValueOnce({ data: null, error: { message: 'x' } })
  expect(await signedBoardPhotoUrls(['u/a.png'])).toEqual({ 'u/a.png': null })
  sb.sign.mockRejectedValueOnce(new Error('offline'))
  expect(await signedBoardPhotoUrls(['u/a.png'])).toEqual({ 'u/a.png': null })
})

test('markBoardSeen·boardHasNew', async () => {
  rpcMock.mockResolvedValueOnce('2026-11-30T00:00:00Z')
  expect(await markBoardSeen()).toBe('2026-11-30T00:00:00Z')
  expect(rpcMock).toHaveBeenLastCalledWith('board_seen')
  rpcMock.mockResolvedValueOnce(null)
  expect(await markBoardSeen()).toBeNull()
  rpcMock.mockResolvedValueOnce(true)
  expect(await boardHasNew()).toBe(true)
  expect(rpcMock).toHaveBeenLastCalledWith('board_has_new')
  rpcMock.mockResolvedValueOnce(null)
  expect(await boardHasNew()).toBe(false)
})

test('오류 문구: 게시판 코드는 게시판 문구, 나머지는 공통 문구', () => {
  expect(boardErrorMessage('too_many')).toBe('글은 하루 20개까지 올릴 수 있어요')
  expect(boardErrorMessage('invalid_title')).toBe('제목은 1~60자로 적어 주세요')
  expect(boardErrorMessage('invalid_body')).toBe('본문은 1~20,000자로 적어 주세요')
  expect(boardErrorMessage('not_author')).toBe('내가 쓴 글만 고치거나 지울 수 있어요')
  expect(boardErrorMessage('too_many_images')).toBe('사진은 글 하나에 50장까지예요')
  expect(boardErrorMessage('image_too_large')).toBe('사진이 너무 커요(한 장 2MB까지)')
  expect(boardErrorMessage('forbidden')).toBe(errorMessage('forbidden'))
  expect(boardErrorOf(new ApiError('not_found', 400))).toBe('없거나 지워진 글이에요')
  expect(boardErrorOf(new Error('boom'))).toBe(errorMessage('network'))
})
