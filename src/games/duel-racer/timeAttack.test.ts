// 타임어택 코스 번호(COURSE_REV)는 DB `_time_attack_courses`(마이그레이션의 마지막 정의)와 같아야 한다(멀티 설계 §2.4)
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { COURSE_IDS, COURSE_REV } from './constants.ts'

test('COURSE_REV matches the last _time_attack_courses in the migrations, and every race course has one', () => {
  const dir = join(__dirname, '../../../supabase/migrations')
  let last: string | null = null
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(dir, f), 'utf8')
    const m = /function public\._time_attack_courses[\s\S]*?\$\$([\s\S]*?)\$\$/.exec(sql)
    if (m) last = m[1]
  }
  expect(last).not.toBeNull()
  const rows = [...last!.matchAll(/\(\d+, '([a-z0-9-]+)', (\d+), \d+\)/g)].map((r) => [r[1], Number(r[2])])
  expect(Object.fromEntries(rows)).toEqual(COURSE_REV)
  expect(Object.keys(COURSE_REV).sort()).toEqual([...COURSE_IDS].sort())
})
