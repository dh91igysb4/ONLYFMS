// 펨트랩 캐릭터 = 각자의 펨타듀 밸리 캐릭터(2026-12-09). 화면 전용.
// 프로필 캐릭터와 같은 길: RPC `user_records(p_handle)`의 밸리 avatar 행(옷차림 JSON) → decodeOutfit.
// 밸리 캐릭터가 없거나 불러오지 못하면 null(그리기는 기본 옷차림). 판 동안 이름마다 한 번만 부른다.
import { useEffect, useState } from 'react'
import { rpc } from '../../lib/api.ts'
import { AVATAR_RECORD_KEY } from '../types.ts'
import { manifest as valley } from '../fishing/manifest.ts'
import { decodeOutfit } from '../fishing/outfit.ts'
import type { Outfit } from '../fishing/wardrobe.ts'

type Row = { game_id: string; key: string; value: number; detail: string | null }

const cache = new Map<string, Promise<Outfit | null>>()

export function loadLook(handle: string): Promise<Outfit | null> {
  let p = cache.get(handle)
  if (!p) {
    p = rpc<Row[] | null>('user_records', { p_handle: handle })
      .then((rows) => {
        const row = (rows ?? []).find((r) => r.game_id === valley.id && r.key === AVATAR_RECORD_KEY)
        return row?.detail ? decodeOutfit(row.detail) : null
      })
      .catch(() => {
        cache.delete(handle)
        return null
      })
    cache.set(handle, p)
  }
  return p
}

/** 이름(핸들)마다 밸리 옷차림. 아직 없거나 모르면 null */
export function useLooks(handles: readonly (string | null)[]): (Outfit | null)[] {
  const key = handles.join('\u0000')
  const [looks, setLooks] = useState<(Outfit | null)[]>(() => handles.map(() => null))
  useEffect(() => {
    let alive = true
    const list = key.split('\u0000')
    setLooks(list.map(() => null))
    list.forEach((h, i) => {
      if (!h || h === '?') return
      void loadLook(h).then((o) => {
        if (!alive || !o) return
        setLooks((prev) => {
          const next = prev.slice()
          next[i] = o
          return next
        })
      })
    })
    return () => { alive = false }
  }, [key])
  return looks
}
