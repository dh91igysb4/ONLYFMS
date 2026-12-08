// 멀티 방 데이터 계층 (멀티 설계 §2.2·§2.3): 방 화면 상태, "바뀜" 신호(multi:<방 id>) 구독, 5초 폴링, 행동.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, multi, multiErrorMessage, type MultiRoomView } from '../../lib/api.ts'
import { supabase } from '../../lib/supabase.ts'
import { now, syncFromView } from '../../lib/serverTime.ts'

export const POLL_MS = 5000
/** 결과 보고 재시도 첫 간격과 최대 간격(ms) */
const REPORT_RETRY_MS = 2000
const REPORT_RETRY_MAX_MS = 10_000

export type MultiRoom = {
  view: MultiRoomView | null
  error: string | null
  /** 처음 불러오기에서 방을 볼 수 없다고 확정됨 */
  fatal: string | null
  busy: boolean
  join(): void
  ready(value: boolean): void
  /** 고르기 단계에서 값(레이싱은 차)을 고른다 */
  pick(value: string): void
  start(): void
  settings(options: Record<string, string>, stake: number): void
  leave(): Promise<boolean>
  report(roundId: string, payload: unknown): void
}

export function useMultiRoom(roomId: string): MultiRoom {
  const [view, setView] = useState<MultiRoomView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fatal, setFatal] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const viewRef = useRef<MultiRoomView | null>(null)
  const alive = useRef(true)
  const inflight = useRef(false)
  const rerun = useRef(false)

  const apply = useCallback((v: MultiRoomView) => {
    if (!alive.current || v.room.id !== roomId) return
    syncFromView(v.server_now)
    viewRef.current = v
    setView(v)
  }, [roomId])

  const refreshRef = useRef<() => Promise<void>>(async () => {})
  const refresh = useCallback(async () => {
    if (inflight.current) { rerun.current = true; return }
    inflight.current = true
    try {
      apply(await multi({ action: 'view', room_id: roomId }))
      setFatal(null)
    } catch (e) {
      if (alive.current && e instanceof ApiError && e.status === 404 && !viewRef.current) setFatal(multiErrorMessage(e.code))
    } finally {
      inflight.current = false
      if (rerun.current && alive.current) { rerun.current = false; void refreshRef.current() }
    }
  }, [apply, roomId])
  refreshRef.current = refresh

  useEffect(() => {
    alive.current = true
    void refresh()
    const timer = setInterval(() => { void refresh() }, POLL_MS)
    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      channel = supabase
        .channel(`multi:${roomId}`)
        .on('broadcast', { event: 'update' }, () => { void refresh() })
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('multi: realtime', status)
        })
    } catch (e) {
      console.warn('multi: realtime subscribe failed', e)
    }
    return () => {
      alive.current = false
      clearInterval(timer)
      if (channel) { try { void supabase.removeChannel(channel) } catch { /* ignore */ } }
    }
  }, [roomId, refresh])

  const send = useCallback(async (body: Record<string, unknown>) => {
    setBusy(true)
    setError(null)
    try {
      apply(await multi({ ...body, room_id: roomId }))
      return true
    } catch (e) {
      if (e instanceof ApiError) {
        const who = e.code === 'not_enough_gold' ? (e.body as { short?: unknown } | undefined)?.short : undefined
        setError(Array.isArray(who) && who.length > 0 ? `JWD가 부족한 사람이 있습니다: ${who.join(', ')}` : multiErrorMessage(e.code))
      } else setError(multiErrorMessage('network'))
      void refresh()
      return false
    } finally {
      if (alive.current) setBusy(false)
    }
  }, [apply, refresh, roomId])

  const ready = useCallback((value: boolean) => { void send({ action: 'ready', ready: value, stake: viewRef.current?.room.stake ?? 0 }) }, [send])
  const pick = useCallback((value: string) => { void send({ action: 'pick', pick: value }) }, [send])
  const start = useCallback(() => { void send({ action: 'start' }) }, [send])
  const join = useCallback(() => { void send({ action: 'join' }) }, [send])
  const settings = useCallback((options: Record<string, string>, stake: number) => { void send({ action: 'settings', options, stake }) }, [send])
  const leave = useCallback(async () => {
    try {
      await multi({ action: 'leave', room_id: roomId })
      return true
    } catch (e) {
      setError(multiErrorMessage(e instanceof ApiError ? e.code : 'network'))
      return false
    }
  }, [roomId])

  /** 결과 보고: 응답을 잃으면 같은 보고를 다시 보낸다(서버는 두 번째를 무시하고 지금 상태를 돌려준다). 마감까지 */
  const report = useCallback((roundId: string, payload: unknown) => {
    const deadline = viewRef.current?.round?.deadline ?? now() + REPORT_RETRY_MAX_MS
    const attempt = (wait: number) => {
      multi({ action: 'report', room_id: roomId, round_id: roundId, payload })
        .then((v) => apply(v))
        .catch((e) => {
          const retryable = !(e instanceof ApiError) || e.status >= 500 || e.code === 'network'
          if (retryable && alive.current && now() + wait < deadline) setTimeout(() => attempt(Math.min(wait * 2, REPORT_RETRY_MAX_MS)), wait)
          else void refresh()
        })
    }
    attempt(REPORT_RETRY_MS)
  }, [apply, refresh, roomId])

  return { view, error, fatal, busy, join, ready, pick, start, settings, leave, report }
}
