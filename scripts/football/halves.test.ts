// 본문 날짜 문장으로 반 시즌 정하기 (halves.ts)
import { describe, expect, test } from 'vitest'
import { bodySentences, clubWords, halfFromBody } from './halves.ts'

describe('halfFromBody', () => {
  const sw = clubWords(['Sheffield Wednesday F.C.', 'Sheffield Wednesday'])
  test('english_move_sentence_with_month', () => {
    const s = bodySentences("Wickham joined [[Sheffield Wednesday F.C.|Sheffield Wednesday]] on a six-month loan deal on 31 January 2020.<ref>x</ref> He scored.")
    expect(halfFromBody(s, 'en', sw, 2020)?.half).toBe('first')
    expect(halfFromBody(bodySentences('On 3 July 2020, Taiwo signed for Sheffield Wednesday.'), 'en', sw, 2020)?.half).toBe('second')
  })
  test('june_counts_as_next_season_and_may_is_skipped', () => {
    expect(halfFromBody(['On 8 June 2022, he joined Sheffield Wednesday.'], 'en', sw, 2022)?.half).toBe('second')
    expect(halfFromBody(['On 31 May 2021, he signed for Sheffield Wednesday.'], 'en', sw, 2021)).toBeNull()
  })
  test('english_needs_a_move_word_and_other_club_or_year_does_not_count', () => {
    expect(halfFromBody(['He scored against Sheffield Wednesday on 3 March 2020.'], 'en', sw, 2020)).toBeNull()
    expect(halfFromBody(['On 31 January 2020, he joined Leeds United.'], 'en', sw, 2020)).toBeNull()
    expect(halfFromBody(['On 31 January 2019, he joined Sheffield Wednesday.'], 'en', sw, 2020)).toBeNull()
  })
  test('conflicting_sentences_decide_nothing', () => {
    expect(halfFromBody(['In January 2020 he joined Sheffield Wednesday.', 'In August 2020 he returned to Sheffield Wednesday.'], 'en', sw, 2020)).toBeNull()
  })
  test('other_languages', () => {
    expect(halfFromBody(['Im Januar 2017 wurde er bis Saisonende an den RC Lens verliehen.'], 'de', clubWords(['RC Lens']), 2017)?.half).toBe('first')
    expect(halfFromBody(['El 27 de enero de 2023 rescindió su contrato para fichar por la Gimnástica Segoviana.'], 'es', clubWords(['Gimnástica Segoviana']), 2023)?.half).toBe('first')
    expect(halfFromBody(['Il 19 gennaio 2017 viene tesserato dalla Juve Stabia.'], 'it', clubWords(['S.S. Juve Stabia']), 2017)?.half).toBe('first')
  })
})
