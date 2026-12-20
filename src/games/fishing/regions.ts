// 신규 지역 기능 플래그(2026-12-20, 펨타듀 밸리 신규 지역 기획 https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP).
// 순수 상수만, 외부 의존 없음(data.ts가 import하므로 data.ts를 import하지 않는다).
// 꺼져 있으면 그 지역·어종·해금·도전과제·지도 출구가 데이터에 아예 없다(지금 게임과 같다).
// 3D 쪽(valley-blockout: 지형·어획 모델·전시)이 준비된 뒤 켠다: 값을 true로 바꾸고 fishing logic.version을 올린 뒤
// world 함수를 다시 배포한다(2026-12-20 사용자 결정: 신규 지역 3D 모델·장식은 따로 만든다).
export const REGION_FLAGS = { gorge: false, cape: false, floe: false } as const
export type RegionId = keyof typeof REGION_FLAGS
export function regionOn(id: RegionId, flags: Readonly<Record<RegionId, boolean>> = REGION_FLAGS): boolean {
  return flags[id] === true
}
