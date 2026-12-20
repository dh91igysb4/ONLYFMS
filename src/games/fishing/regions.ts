// 신규 지역 기능 플래그(2026-12-20, 펨타듀 밸리 신규 지역 기획 https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP).
// 순수 상수만, 외부 의존 없음(data.ts가 import하므로 data.ts를 import하지 않는다).
// 서버와 클라이언트가 공유한다. 지역별 낚싯대 조건과 해금 비용은 data.ts에서 판정한다.
export const REGION_FLAGS = { gorge: true, cape: true, floe: true } as const
export type RegionId = keyof typeof REGION_FLAGS
export function regionOn(id: RegionId, flags: Readonly<Record<RegionId, boolean>> = REGION_FLAGS): boolean {
  return flags[id] === true
}
