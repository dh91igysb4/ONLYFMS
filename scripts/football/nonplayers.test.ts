// 축구 선수가 아닌 사람 거르기 (nonplayers.ts)
import { describe, expect, test } from 'vitest'
import { applyNotPlayers, footballInfobox, nonPlayerReason } from './nonplayers.ts'

const SOLDIN = `{{short description|Bosnian-born French journalist (1991–2023)}}
{{Infobox person
| name = Arman Soldin
| occupation = Journalist
}}`
const KLOPP = `{{Infobox football biography
| name = Jürgen Klopp
| youthclubs1 = SG Ellar
| years1 = 1987–1988 | clubs1 = [[1. FC Pforzheim]] | caps1 = 30
| manageryears1 = 2001–2008 | managerclubs1 = [[1. FSV Mainz 05|Mainz 05]]
}}`
const YOUTH_ONLY = `{{Infobox football biography
| name = X
| youthclubs1 = [[Stade Rennais F.C.|Rennes]]
| clubs1 =
| managerclubs1 = [[Some FC]]
}}`
const WEAH = `{{Infobox officeholder
| name = George Weah
| module = {{Infobox football biography | embed = yes
| years1 = 1985–1986 | clubs1 = [[Invincible Eleven]]
}}
}}`

describe('footballInfobox', () => {
  test('needs_senior_club_or_national_team', () => {
    expect(footballInfobox(KLOPP)).toBe(true)
    expect(footballInfobox(WEAH)).toBe(true) // 대통령 정보상자 안에 넣은 선수 정보상자
    expect(footballInfobox('{{Infobox football biography\n| nationalteam1 = [[Ghana national football team|Ghana]]\n}}')).toBe(true)
    expect(footballInfobox(SOLDIN)).toBe(false)
    expect(footballInfobox(YOUTH_ONLY)).toBe(false) // 유소년·감독 경력만이면 선수가 아니다
    expect(footballInfobox('')).toBe(false)
  })
})

describe('nonPlayerReason', () => {
  test('journalist_with_youth_spell_is_not_a_player', () => {
    expect(nonPlayerReason({ desc: 'Bosnian-born French journalist (1991–2023)', wikitext: SOLDIN })).toMatch(/정보상자/)
  })
  test('coach_who_played_is_kept', () => {
    expect(nonPlayerReason({ desc: 'German association football manager', wikitext: KLOPP })).toBe('')
    expect(nonPlayerReason({ desc: 'President of Liberia from 2018 to 2024', wikitext: WEAH })).toBe('')
  })
  test('footballer_description_is_trusted_even_without_infobox', () => {
    expect(nonPlayerReason({ desc: 'Latvian footballer (born 2000)', wikitext: 'stub without infobox' })).toBe('')
    expect(nonPlayerReason({ desc: 'Italian calciatore', wikitext: undefined })).toBe('')
  })
  test('without_english_article_only_clear_other_jobs_are_dropped', () => {
    expect(nonPlayerReason({ desc: 'Spanish politician', wikitext: undefined })).toMatch(/설명/)
    expect(nonPlayerReason({ desc: 'English cricketer (born 1959)', wikitext: undefined })).toMatch(/설명/)
    expect(nonPlayerReason({ desc: 'Turkish futsal player (born 1988)', wikitext: undefined })).toMatch(/설명/)
    expect(nonPlayerReason({ desc: '', wikitext: undefined })).toBe('') // 근거가 없으면 두고 보고서에만
    expect(nonPlayerReason({ desc: 'Brazilian player', wikitext: undefined })).toBe('')
  })
  test('women_are_dropped', () => {
    expect(nonPlayerReason({ desc: 'Dutch association football player', wikitext: KLOPP, female: true })).toMatch(/여자/)
  })
})

describe('applyNotPlayers', () => {
  test('removes_rows_that_refer_to_listed_people', () => {
    const files = {
      players: [{ id: 'Q1' }, { id: 'Q2' }],
      spells: [{ player_id: 'Q1', team_id: 'T' }, { player_id: 'Q2', team_id: 'T' }],
      aliases: [{ entity_id: 'Q1', alias: 'a' }, { entity_id: 'T', alias: 'b' }],
    }
    expect(applyNotPlayers(files, new Set(['Q1']))).toBe(3)
    expect(files).toEqual({ players: [{ id: 'Q2' }], spells: [{ player_id: 'Q2', team_id: 'T' }], aliases: [{ entity_id: 'T', alias: 'b' }] })
  })
})
