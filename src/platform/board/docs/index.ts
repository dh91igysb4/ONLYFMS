import fishingGuide from './fishing-guide.wiki?raw'
import onlyfms from './onlyfms.wiki?raw'
import farmGuide from './farm-guide.wiki?raw'

/**
 * 게시판 문서(설계 2026-11-30 board §7). 글쓰기는 없고, 문서는 저장소의 `.wiki` 파일(나무위키식 문법, `sections.ts`)이다.
 * 고치려면 파일을 바꾸고 `updated`를 그날(KST)로 올려 PR로 낸다. 목록 순서가 이 배열 순서다.
 */
export type BoardDoc = {
  /** 주소 `/board/<id>` (영문 소문자·숫자·`-`) */
  id: string
  title: string
  /** 분류(나무위키 문서 아래 "분류") */
  category: string
  /** 최근 수정일 `YYYY-MM-DD` (KST) */
  updated: string
  body: string
}

export const BOARD_DOCS: readonly BoardDoc[] = [
  { id: 'onlyfms', title: 'ONLYFMS/역사', category: '온펨', updated: '2026-12-01', body: onlyfms },
  { id: 'fishing-guide', title: '펨타듀 밸리 가이드북', category: '펨타듀 낚시', updated: '2026-12-05', body: fishingGuide },
  { id: 'farm-guide', title: '개인 농장 가이드북', category: '펨타듀 낚시', updated: '2026-12-05', body: farmGuide },
]

export function getBoardDoc(id: string): BoardDoc | null {
  return BOARD_DOCS.find((d) => d.id === id) ?? null
}
