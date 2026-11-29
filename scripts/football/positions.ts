// 포지션 보충 (순수 함수). 위키데이터 포지션(P413)이 없거나 축구 포지션이 아닌 선수(예: 더브라위너의 P413이 숫자 "10")를
// 영어 위키백과 정보상자 position 칸으로 채운다. 결과는 manual/positions.csv에 남고, 수집(football:fetch·add-players)이
// 빈 포지션에만 덮어쓴다. 도구: fill-positions.ts (npm run football:positions)

/** 정보상자 position 칸의 첫 포지션(링크면 표시 이름, 없으면 링크 대상의 괄호 앞). 없으면 '' */
export function infoboxPosition(text: string): string {
  const m = /^\s*\|\s*position\s*=\s*(.+)$/im.exec(text)
  if (!m) return ''
  const v = m[1].replace(/\{\{\s*(?:nowrap|hlist|plainlist)\s*\|/gi, '')
  const link = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(v)
  if (link && v.indexOf('[[') === v.search(/\S/)) return (link[2] ?? link[1].replace(/\s*\(.*\)$/, '')).replace(/#.*/, '').trim()
  return v.split(/<br\s*\/?>|,|\/|\{\{|\[\[/i)[0].replace(/'''?/g, '').trim()
}

export type ManualPosition = { player_id: string; position: string; position_detail: string }

/** manual/positions.csv를 포지션이 빈 선수에게만 적용한다. 바꾼 선수 수 */
export function applyManualPositions(players: { id: string; position: string; position_detail: string }[], manual: readonly ManualPosition[]): number {
  const m = new Map(manual.filter((r) => r.player_id && r.position).map((r) => [r.player_id, r]))
  let n = 0
  for (const p of players) {
    const r = m.get(p.id)
    if (r && !p.position) { p.position = r.position; p.position_detail = r.position_detail ?? ''; n++ }
  }
  return n
}
