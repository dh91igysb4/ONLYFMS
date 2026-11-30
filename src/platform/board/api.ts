import { ApiError, errorMessage, rpc } from '../../lib/api.ts'
import { supabase } from '../../lib/supabase.ts'
import type { BoardCategory } from './categories.ts'
import { PHOTO_BYTES_MAX, type PreparedPhoto } from './photo.ts'

/**
 * 게시판 데이터 계층(설계 2026-11-30 board §3). 글은 읽기·쓰기 모두 RPC.
 * 사진(§3.1)은 비공개 Storage 버킷 board에 먼저 올리고 글을 저장할 때 경로를 함께 보낸다.
 * 글과 사진의 연결(board_post_images)은 표를 RLS로 읽고, 파일은 서명 주소로만 연다.
 */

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

/** 글에 이어진 사진. num은 본문 줄 `[[사진:num]]`의 번호(글 안에서 바뀌지 않는다) */
export type BoardImage = { num: number; path: string }

export type BoardPost = BoardListItem & { body: string; images: BoardImage[] }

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
/** 글 하나의 사진 수 상한(DB _board_images와 같다) */
export const BOARD_PHOTO_MAX = 50
const PHOTO_BUCKET = 'board'
/** 서명 주소 유효 시간(초). 긴 공략 글을 천천히 읽어도 아래 사진이 열리게 */
const PHOTO_URL_SECONDS = 3 * 3600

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

/** 글에 이어진 사진(번호순). 표 board_post_images를 RLS로 읽는다 */
async function listImages(postId: string): Promise<BoardImage[]> {
  let res: { data: { num: number; path: string }[] | null; error: unknown }
  try {
    res = await supabase.from('board_post_images').select('num, path').eq('post_id', postId).order('num')
  } catch {
    throw new ApiError('network', 0)
  }
  if (res.error) throw new ApiError('network', 0)
  return (res.data ?? []).map((r) => ({ num: r.num, path: r.path }))
}

export async function getPost(id: string): Promise<BoardPost> {
  const [rows, images] = await Promise.all([rpc<PostRow[] | null>('board_get', { p_id: id }), listImages(id)])
  const r = rows?.[0]
  if (!r) throw new ApiError('not_found', 404)
  return { ...toItem(r), body: r.body, images }
}

const imagesArg = (images: BoardImage[]) => images.map((i) => ({ n: i.num, path: i.path }))

export async function createPost(
  category: BoardCategory, title: string, body: string, images: BoardImage[] = [],
): Promise<string> {
  return rpc<string>('board_post', { p_category: category, p_title: title, p_body: body, p_images: imagesArg(images) })
}

/** images는 고친 뒤의 사진 전부. 글에서 뺀 사진 파일은 저장 뒤에 지운다 */
export async function updatePost(
  id: string, category: BoardCategory, title: string, body: string, images: BoardImage[],
): Promise<void> {
  const removed = await rpc<string[] | null>('board_update', {
    p_id: id, p_category: category, p_title: title, p_body: body, p_images: imagesArg(images),
  })
  await discardBoardPhotos(removed ?? [])
}

export async function deletePost(id: string): Promise<void> {
  const removed = await rpc<string[] | null>('board_delete', { p_id: id })
  await discardBoardPhotos(removed ?? [])
}

function storageError(): ApiError {
  return new ApiError('upload_failed', 0)
}

/** 내 폴더에 올리고 경로를 돌려준다(<내 id>/<uuid>.png|jpg) */
export async function uploadBoardPhoto(userId: string, photo: PreparedPhoto): Promise<string> {
  if (photo.blob.size > PHOTO_BYTES_MAX) throw new ApiError('image_too_large', 0)
  const path = `${userId}/${crypto.randomUUID()}.${photo.ext}`
  const contentType = photo.ext === 'png' ? 'image/png' : 'image/jpeg'
  let error: unknown
  try {
    ;({ error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, photo.blob, { contentType, upsert: false }))
  } catch {
    throw storageError()
  }
  if (error) throw storageError()
  return path
}

/**
 * 사진 파일을 지운다. 글은 이미 저장(또는 삭제)됐으니 실패해도 오류로 보이지 않는다.
 * 남은 파일은 어느 글에도 이어지지 않아 올린 사람·관리자 말고는 못 본다.
 */
export async function discardBoardPhotos(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  try {
    const { error } = await supabase.storage.from(PHOTO_BUCKET).remove(paths)
    if (error) console.warn('board: 사진 파일을 지우지 못했어요', paths, error)
  } catch (e) {
    console.warn('board: 사진 파일을 지우지 못했어요', paths, e)
  }
}

/** 경로 → 서명 주소. 실패한 경로는 null */
export async function signedBoardPhotoUrls(paths: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {}
  for (const p of paths) out[p] = null
  if (paths.length === 0) return out
  let res: { data: { path: string | null; signedUrl: string | null; error: string | null }[] | null; error: unknown }
  try {
    res = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, PHOTO_URL_SECONDS)
  } catch {
    return out
  }
  if (res.error || !res.data) return out
  for (const d of res.data) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl
  return out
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
  too_many_images: `사진은 글 하나에 ${BOARD_PHOTO_MAX}장까지예요`,
  invalid_images: '사진 정보가 맞지 않아요. 사진을 빼고 다시 넣어 주세요',
  image_unsupported: '지원하지 않는 사진 형식이에요',
  image_too_large: `사진이 너무 커요(한 장 ${PHOTO_BYTES_MAX / 1024 / 1024}MB까지)`,
  upload_failed: '사진을 올리지 못했어요. 다시 시도해 주세요',
}

export function boardErrorMessage(code: string): string {
  return BOARD_MESSAGES[code] ?? errorMessage(code)
}

/** 화면 오류 문구: ApiError면 그 코드, 아니면 연결 오류 */
export const boardErrorOf = (e: unknown) => boardErrorMessage(e instanceof ApiError ? e.code : 'network')
