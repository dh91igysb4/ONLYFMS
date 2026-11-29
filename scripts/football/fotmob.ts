// FotMob 현재 스쿼드(data/fotmob_squads.json)로 지금 시즌 소속을 채운다 (순수 함수). 도구: apply-fotmob.ts (npm run football:fotmob)
// 위키데이터·위키백과가 최근 이적·재계약·1군 승격을 아직 반영하지 않아 지금 시즌 소속이 빈 선수(엔드릭·울라이히·유소년 승격 선수)에게
// 스쿼드 클럽 경력을 연도 단위(시작 = 그 시즌 여름, 추정)로 더한다. 소속이 이미 있는 선수는 건드리지 않는다(임대 여부를 알 수 없다).

/** 이름 낱말(악센트·기호 제거, 소문자) */
export function nameTokens(s: string): Set<string> {
  return new Set(s.normalize('NFKD').toLowerCase().replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean))
}

/** 같은 사람: 생일이 같고 이름 낱말이 둘 이상 겹친다(한 낱말 이름은 그 낱말이 있으면) */
export function samePerson(fmName: string, fmBirth: string, p: { birth_date: string; names: ReadonlySet<string> }): boolean {
  if (!fmBirth || p.birth_date !== fmBirth) return false
  const a = nameTokens(fmName)
  const k = [...a].filter((t) => p.names.has(t)).length
  return k >= 2 || (a.size === 1 && k === 1)
}

export type FotmobPlayer = { id: number; name: string; dateOfBirth?: string; role?: { fallback?: string } }

/**
 * 스쿼드 선수 → 더할 경력 줄(manual/spells.csv 형식). 같은 사람으로 확인되는 DB 선수가 정확히 한 명이고 지금 시즌 소속이 하나도 없을 때만.
 * 감독(Coach)은 뺀다
 */
export function fotmobRows(i: {
  squads: { team_id: string; club: string; players: readonly FotmobPlayer[] }[]
  players: readonly { id: string; birth_date: string; names: ReadonlySet<string> }[]
  hasSeason: ReadonlySet<string>; season: number; fetched: string
}): Record<string, string>[] {
  const byBirth = new Map<string, typeof i.players[number][]>()
  for (const p of i.players) byBirth.set(p.birth_date, [...(byBirth.get(p.birth_date) ?? []), p])
  const out: Record<string, string>[] = []
  const done = new Set<string>()
  for (const sq of i.squads) {
    for (const pl of sq.players) {
      if (pl.role?.fallback === 'Coach' || !pl.dateOfBirth) continue
      const m = (byBirth.get(pl.dateOfBirth) ?? []).filter((p) => samePerson(pl.name, pl.dateOfBirth!, p))
      if (m.length !== 1 || i.hasSeason.has(m[0].id) || done.has(m[0].id)) continue
      done.add(m[0].id)
      out.push({
        action: 'add', player_id: m[0].id, team_id: sq.team_id, source_ref: '', start_date: String(i.season), end_date: '', loan: 'false',
        source_url: `https://www.fotmob.com/players/${pl.id}`, note: `${pl.name} · FotMob ${sq.club} 스쿼드 (${i.fetched})`,
      })
    }
  }
  return out
}
