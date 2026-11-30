import { ApiError, errorMessage, rpc } from '../../lib/api.ts'
import type { BoardCategory } from './categories.ts'

/** 게시판 데이터 계층(설계 2026-11-30 board §3). 읽기·쓰기 모두 RPC */

export type BoardSort = 'new' | 'likes'

export type BoardListItem = {
  id: string
  category: string
  title: string
  handle: string | null
  createdAt: string
  editedAt: string | null
  pinned: boolean
  likes: number
  liked: boolean
  mine: boolean
}

export type BoardPost = BoardListItem & { body: string }

type ListRow = {
  id: string
  category: string
  title: string
  handle: string | null
  created_at: string
  edited_at: string | null
  pinned: boolean
  likes: number
  liked: boolean
  mine: boolean
}

type PostRow = ListRow & { body: string }

/** 한 번에 읽는 글 수 */
export const BOARD_PAGE = 30
export const TITLE_MAX = 60
export const BODY_MAX = 20000

const toItem = (r: ListRow): BoardListItem => ({
  id: r.id,
  category: r.category,
  title: r.title,
  handle: r.handle,
  createdAt: r.created_at,
  editedAt: r.edited_at,
  pinned: r.pinned,
  likes: r.likes,
  liked: r.liked,
  mine: r.mine,
})

export async function listPosts(
  { category = null, sort = 'new', offset = 0, limit = BOARD_PAGE }:
  { category?: BoardCategory | null; sort?: BoardSort; offset?: number; limit?: number } = {},
): Promise<BoardListItem[]> {
  const rows = await rpc<ListRow[] | null>('board_list', {
    p_category: category, p_sort: sort, p_offset: offset, p_limit: limit,
  })
  return (rows ?? []).map(toItem)
}

export async function getPost(id: string): Promise<BoardPost> {
  const rows = await rpc<PostRow[] | null>('board_get', { p_id: id })
  const r = rows?.[0]
  if (!r) throw new ApiError('not_found', 404)
  return { ...toItem(r), body: r.body }
}

export async function createPost(category: BoardCategory, title: string, body: string): Promise<string> {
  return rpc<string>('board_post', { p_category: category, p_title: title, p_body: body })
}

export async function updatePost(id: string, category: BoardCategory, title: string, body: string): Promise<void> {
  await rpc<null>('board_update', { p_id: id, p_category: category, p_title: title, p_body: body })
}

export async function deletePost(id: string): Promise<void> {
  await rpc<null>('board_delete', { p_id: id })
}

/** 새 추천 수 */
export async function likePost(id: string, on: boolean): Promise<number> {
  return rpc<number>('board_like', { p_id: id, p_on: on })
}

export async function pinPost(id: string, on: boolean): Promise<void> {
  await rpc<null>('board_pin', { p_id: id, p_on: on })
}

/** 목록을 봤다고 적는다. 지난번에 본 시각(처음이면 null)을 돌려준다 */
export async function markBoardSeen(): Promise<string | null> {
  return (await rpc<string | null>('board_seen')) ?? null
}

/** 마지막으로 목록을 본 뒤 남이 쓴 글이 있는지 */
export async function boardHasNew(): Promise<boolean> {
  return (await rpc<boolean | null>('board_has_new')) === true
}

const BOARD_MESSAGES: Record<string, string> = {
  invalid_category: '말머리를 골라 주세요',
  invalid_title: `제목은 1~${TITLE_MAX}자로 적어 주세요`,
  invalid_body: `본문은 1~${BODY_MAX.toLocaleString('ko-KR')}자로 적어 주세요`,
  too_many: '글은 하루 20개까지 올릴 수 있어요',
  not_found: '없거나 지워진 글이에요',
  not_author: '내가 쓴 글만 고치거나 지울 수 있어요',
}

export function boardErrorMessage(code: string): string {
  return BOARD_MESSAGES[code] ?? errorMessage(code)
}

/** 화면 오류 문구: ApiError면 그 코드, 아니면 연결 오류 */
export const boardErrorOf = (e: unknown) => boardErrorMessage(e instanceof ApiError ? e.code : 'network')
