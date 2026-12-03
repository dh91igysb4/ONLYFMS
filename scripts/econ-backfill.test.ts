import { describe, expect, it, vi } from 'vitest'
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
  it('현재보다 새 logic_version 행은 건너뛰고 stderr에 개수를 알린다', () => {
    const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const sql = backfillSql([
      { user_id: U1, state: logic.init(), logic_version: logic.version + 1 },
      { user_id: U2, state: logic.init(), logic_version: logic.version },
    ])
    const msg = err.mock.calls.map((c) => String(c[0])).join('')
    err.mockRestore()
    expect(sql.match(/insert into/g)).toHaveLength(1)
    expect(sql).toContain(U2)
    expect(sql).not.toContain(U1)
    expect(msg).toContain('새 세이브 1개')
  })
  it('계산이 던지는 세이브 하나는 user_id와 이유를 stderr에 알리고 건너뛴다', () => {
    const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const real = logic.migrate.bind(logic)
    const mig = vi.spyOn(logic, 'migrate').mockImplementation((st, v) => {
      if (st === 'broken') throw new Error('boom')
      return real(st, v)
    })
    const sql = backfillSql([
      { user_id: U1, state: 'broken', logic_version: logic.version },
      { user_id: U2, state: logic.init(), logic_version: logic.version },
    ])
    const msg = err.mock.calls.map((c) => String(c[0])).join('')
    err.mockRestore()
    mig.mockRestore()
    expect(sql.match(/insert into/g)).toHaveLength(1)
    expect(sql).toContain(U2)
    expect(msg).toContain(U1)
    expect(msg).toContain('boom')
  })
})
