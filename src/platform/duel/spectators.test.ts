import { expect, test, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'http://x', supabaseKey: 'k' }))
import { countSpectators } from './data.ts'

test('countSpectators counts only spectator metas, one per tab or per u', () => {
  expect(countSpectators({})).toBe(0)
  expect(countSpectators({ a: [{ s: true }], b: [{ s: true }], c: [{}], d: [{ s: false }] })).toBe(2)
  expect(countSpectators({ a: [{ s: true, u: 'x' }], b: [{ s: true, u: 'x' }], c: [{ s: true }] })).toBe(2)
})
