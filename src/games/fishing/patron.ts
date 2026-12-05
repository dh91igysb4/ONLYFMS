// 마을 금고 후원 칭호·한정 꾸미기 문턱(설계 2026-12-05-village-vault-design.md). 순수 데이터·함수(world 함수 번들 공용).
// 기준은 내 직접 기부 누계(ctx.donated). 자동 적립은 넣지 않는다.
export const PATRON_TITLES: readonly { id: string; need: number; title: string }[] = [
  { id: 'patron-1', need: 50_000, title: '마을 후원자' },
  { id: 'patron-2', need: 300_000, title: '마을의 기둥' },
  { id: 'patron-3', need: 1_000_000, title: '펨타듀의 은인' },
]
/** 기념 등불(섬 꾸미기)을 만들 수 있는 직접 기부 누계 */
export const LAMP_NEED = 100_000
/** 후원자 조끼(옷)가 열리는 직접 기부 누계 */
export const VEST_NEED = 500_000

export const isPatronTitle = (id: string): boolean => PATRON_TITLES.some((t) => t.id === id)
export const patronTitleOk = (id: string, donated: number): boolean => {
  const t = PATRON_TITLES.find((x) => x.id === id)
  return !!t && donated >= t.need
}
export const patronTitleText = (id: string): string | null => PATRON_TITLES.find((t) => t.id === id)?.title ?? null
