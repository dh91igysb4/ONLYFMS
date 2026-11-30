import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'http://x', supabaseKey: 'k' }))
const rpcMock = vi.fn()
vi.mock('../../lib/api.ts', async (orig) => ({
  ...(await orig<typeof import('../../lib/api.ts')>()),
  rpc: (...a: unknown[]) => rpcMock(...a),
}))

import { ApiError, errorMessage } from '../../lib/api.ts'
import {
  boardErrorMessage, boardErrorOf, boardHasNew, createPost, deletePost, getPost, likePost, listPosts, markBoardSeen,
  pinPost, updatePost,
} from './api.ts'

beforeEach(() => { vi.clearAllMocks() })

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

test('getPost는 첫 행에 본문을 붙이고, 행이 없으면 not_found', async () => {
  rpcMock.mockResolvedValueOnce([{ ...row, body: '본문' }])
  const p = await getPost('p1')
  expect(rpcMock).toHaveBeenCalledWith('board_get', { p_id: 'p1' })
  expect(p.body).toBe('본문')
  expect(p.pinned).toBe(true)
  rpcMock.mockResolvedValueOnce([])
  await expect(getPost('p2')).rejects.toMatchObject({ code: 'not_found' })
})

test('쓰기 RPC 인자', async () => {
  rpcMock.mockResolvedValueOnce('new-id')
  expect(await createPost('question', '제목', '본문')).toBe('new-id')
  expect(rpcMock).toHaveBeenLastCalledWith('board_post', { p_category: 'question', p_title: '제목', p_body: '본문' })
  rpcMock.mockResolvedValue(null)
  await updatePost('p1', 'info', 't', 'b')
  expect(rpcMock).toHaveBeenLastCalledWith('board_update', { p_id: 'p1', p_category: 'info', p_title: 't', p_body: 'b' })
  await deletePost('p1')
  expect(rpcMock).toHaveBeenLastCalledWith('board_delete', { p_id: 'p1' })
  await pinPost('p1', true)
  expect(rpcMock).toHaveBeenLastCalledWith('board_pin', { p_id: 'p1', p_on: true })
  rpcMock.mockResolvedValueOnce(4)
  expect(await likePost('p1', false)).toBe(4)
  expect(rpcMock).toHaveBeenLastCalledWith('board_like', { p_id: 'p1', p_on: false })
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
  expect(boardErrorMessage('forbidden')).toBe(errorMessage('forbidden'))
  expect(boardErrorOf(new ApiError('not_found', 400))).toBe('없거나 지워진 글이에요')
  expect(boardErrorOf(new Error('boom'))).toBe(errorMessage('network'))
})
