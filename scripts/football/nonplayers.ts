// 축구 선수가 아닌 사람 거르기 (순수 함수). 위키데이터 직업(P106)에 '축구 선수'가 하나라도 붙으면 수집에 들어오므로,
// 유소년 경력만 있는 기자(아르만 솔딘)·정치인·래퍼·다른 종목 선수·여자 선수가 섞인다. 판정 결과는 manual/not_players.csv에 남기고
// 수집(football:fetch·add-players)이 그 사람을 받지 않는다. 도구: find-nonplayers.ts (npm run football:nonplayers)

/** 위키데이터 영어 설명이 축구 선수를 가리킨다(여러 언어 낱말 포함) */
const PLAYER_DESC = /foot ?baller|football(?:ing)? player|soccer player|goalkeeper|defender|midfielder|forward|striker|winger|calciatore|futbolista|footballeur|fußballspieler|fussballspieler|voetballer|fotbalista|piłkarz|futebolista|jugador|fodboldspiller|fotballspiller|fotbollsspelare|labdarúgó|nogometaš|fudbaler|ποδοσφαιριστής|футболист/i
/** 축구 선수가 아닌 분명한 다른 직업(영어 문서가 없을 때만 이걸로 판정) */
const OTHER_JOB = /journalist|politician|rapper|singer|actor|actress|musician|cricketer|rugby|basketball|tennis|handball|ice hockey|athlete|swimmer|boxer|volleyball|chess|cyclist|baseball|futsal|beach soccer|referee|businessman|lawyer|writer|model/i

/** 위키텍스트에 성인 클럽(clubsN) 또는 대표팀(nationalteamN) 칸이 채워진 축구 선수 정보상자가 있다 */
export function footballInfobox(text: string): boolean {
  if (!/\{\{\s*infobox (?:football|soccer) biography/i.test(text)) return false
  // 한 줄에 칸 여러 개(| years1 = … | clubs1 = …)도 있으므로 '|' 다음 칸 이름을 찾고, 값이 비지 않았는지 본다
  return /\|\s*(?:clubs|nationalteam)\d+[ \t]*=[ \t]*[^\s|}]/i.test(text)
}

/** 축구 선수가 아니면 그 이유, 선수로 볼 수 있거나 근거가 없으면 '' */
export function nonPlayerReason(o: { desc?: string; wikitext?: string; female?: boolean }): string {
  if (o.female) return '여자 선수(위키데이터 성별)'
  const desc = o.desc ?? ''
  if (PLAYER_DESC.test(desc)) return ''
  if (o.wikitext !== undefined) return footballInfobox(o.wikitext) ? '' : `영어 위키백과에 성인 경력이 있는 축구 선수 정보상자 없음 (설명: ${desc || '없음'})`
  return desc && OTHER_JOB.test(desc) ? `위키데이터 설명이 다른 직업 (${desc})` : ''
}

/** 선수 ID를 가리키는 줄(players.id, player_id, entity_id)을 모든 표에서 지운다. 지운 줄 수 */
export function applyNotPlayers(files: Record<string, Record<string, string>[]>, drop: ReadonlySet<string>): number {
  let n = 0
  for (const [name, rows] of Object.entries(files)) {
    const col = name === 'players' ? 'id' : rows.length && 'player_id' in rows[0] ? 'player_id' : rows.length && 'entity_id' in rows[0] ? 'entity_id' : ''
    if (!col) continue
    const kept = rows.filter((r) => !drop.has(r[col]))
    n += rows.length - kept.length
    rows.length = 0
    for (const r of kept) rows.push(r) // splice(...kept)는 줄이 많으면 스택이 넘친다
  }
  return n
}
