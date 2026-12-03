// 낚시 세이브 → game_records `econ_invest` 일회성 백필 (밸리 경제 설계 §5.3). 세이브는 쓰지 않는다.
// 입력(stdin): [{ user_id, state, logic_version }] JSON(없으면 빈 입력 = 행 없음). 출력(stdout): psql로 보낼 SQL.
// 사용은 scripts/econ-backfill.sh (DATABASE_URL 필요).
import { econInvest } from '../src/games/fishing/invest.ts'
import { logic } from '../src/games/fishing/logic.ts'

export type SaveRow = { user_id: string; state: unknown; logic_version: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * 행마다 migrate → econInvest → upsert(저장값보다 클 때만 올린다). uuid는 정규식, 값은 정수만 SQL에 들어간다.
 * 현재 logic.version보다 새 세이브는 건너뛴다(handler의 version_newer 규칙과 같다: 옛 코드로 읽으면 틀린 값이 된다).
 * 계산이 던지는 세이브 하나는 stderr에 알리고 건너뛴다.
 */
export function backfillSql(rows: readonly SaveRow[]): string {
  const stmts: string[] = []
  let newer = 0
  for (const r of rows) {
    if (!UUID.test(r.user_id)) throw new Error(`user_id가 uuid가 아닙니다: ${String(r.user_id).slice(0, 40)}`)
    if (r.logic_version > logic.version) {
      newer++
      continue
    }
    try {
      const v = econInvest(logic.migrate(r.state, r.logic_version))
      if (!Number.isInteger(v) || v < 0) throw new Error(`투자액이 0 이상 정수가 아닙니다: ${v}`)
      stmts.push(
        `insert into public.game_records (user_id, game_id, key, value) values ('${r.user_id.toLowerCase()}', 'fishing', 'econ_invest', ${v}) ` +
          `on conflict (user_id, game_id, key) do update set value = greatest(public.game_records.value, excluded.value), updated_at = now();`,
      )
    } catch (e) {
      process.stderr.write(`econ 백필: ${r.user_id} 건너뜀: ${e instanceof Error ? e.message : String(e)}\n`)
    }
  }
  if (newer > 0) process.stderr.write(`econ 백필: 현재 logic.version(${logic.version})보다 새 세이브 ${newer}개를 건너뜀\n`)
  return stmts.join('\n') + (stmts.length ? '\n' : '')
}

async function main(): Promise<void> {
  const chunks: Buffer[] = []
  for await (const c of process.stdin) chunks.push(c as Buffer)
  const text = Buffer.concat(chunks).toString('utf8').trim()
  const rows: SaveRow[] = text && text !== 'null' ? JSON.parse(text) : []
  process.stdout.write(backfillSql(rows))
  process.stderr.write(`econ 백필: 세이브 ${rows.length}개\n`)
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
