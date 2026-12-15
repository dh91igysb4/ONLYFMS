// 공개 보기 방명록(마이그레이션 public_visits): 들어올 때 이름을 남기고, 관리자만 목록을 본다.
import { rpc } from '../../lib/api.ts'

export const VISIT_NAME_MAX = 20
const KEY = 'onlyfms.visit-name.v1'

export type VisitRow = { game_id: string; name: string; created_at: string }

export function logVisit(game: string, name: string): Promise<void> {
  return rpc<void>('log_public_visit', { p_game: game, p_name: name.trim() })
}

export function adminVisits(limit = 200): Promise<VisitRow[]> {
  return rpc<VisitRow[]>('admin_public_visits', { p_limit: limit }).then((r) => r ?? [])
}

/** 이 기기에서 지난번에 적은 이름(입력칸을 미리 채운다. 들어올 때마다 다시 남긴다) */
export function savedName(): string {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(KEY, name.trim())
  } catch {
    /* 저장 못 해도 들어가는 데는 문제없다 */
  }
}
