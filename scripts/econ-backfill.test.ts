import { describe, expect, it } from 'vitest'
import { backfillSql } from './econ-backfill.ts'
import { econInvest } from '../src/games/fishing/invest.ts'
import { logic } from '../src/games/fishing/logic.ts'

const U1 = '11111111-1111-4111-8111-111111111111'
const U2 = '22222222-2222-4222-8222-222222222222'

describe('backfillSql', () => {
  it('두 행 → 두 upsert, greatest, 세이브는 쓰지 않는다', () => {
    const s = { ...logic.init(), rodTier: 3 as const }
    const sql = backfillSql([
      { user_id: U1, state: logic.init(), logic_version: logic.version },
      { user_id: U2, state: s, logic_version: logic.version },
    ])
    expect(sql.match(/insert into public\.game_records/g)).toHaveLength(2)
    expect(sql).toContain('greatest(public.game_records.value, excluded.value)')
    expect(sql).toContain(`'${U2}'`)
    expect(sql).toContain(`'fishing', 'econ_invest', ${econInvest(s)}`)
    expect(sql).not.toMatch(/world_saves/)
  })
  it('옛 버전 state도 migrate 후 계산', () => {
    const old = JSON.parse(JSON.stringify({ ...logic.init(), rodTier: 4 }))
    delete old.stats
    const sql = backfillSql([{ user_id: U1, state: old, logic_version: 20 }])
    const want = econInvest(logic.migrate(old, 20))
    expect(sql).toContain(`'econ_invest', ${want}`)
    expect(want).toBeGreaterThan(0)
  })
  it('uuid 모양이 아니면 거부', () => {
    expect(() => backfillSql([{ user_id: "x'; drop table a;--", state: logic.init(), logic_version: 1 }])).toThrow()
  })
})
