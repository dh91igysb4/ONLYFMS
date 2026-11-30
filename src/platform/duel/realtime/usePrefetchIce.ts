// 대국·멀티 방에 들어오면 TURN 자격을 미리 받아 둔다(연결을 열 때 바로 쓰게). 실패해도 STUN으로 그대로 돈다
import { useEffect } from 'react'
import { turnCredentials } from '../../../lib/api.ts'
import { prefetchIce } from './ice.ts'

export function usePrefetchIce(): void {
  useEffect(() => {
    void prefetchIce(turnCredentials)
  }, [])
}
