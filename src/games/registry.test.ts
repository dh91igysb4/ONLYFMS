import { expect, test } from 'vitest'
import { duels, games, getDuel, getGame, getMulti, getWorld, multis, worlds } from './index.ts'
import { AVATAR_RECORD_KEY, ECON_INVEST_RECORD_KEY } from './types.ts'
import { getPublicView, getWorldPreview } from './ui.ts'
import { FREE_MIN_PLAY_SEC, type FreeGold } from './economy.ts'

test('every game has unique id, valid id format, and options defaults in choices', () => {
  expect(games.length).toBeGreaterThan(0)
  const ids = games.map((g) => g.manifest.id)
  expect(new Set(ids).size).toBe(ids.length)
  for (const g of games) {
    expect(g.manifest.id).toMatch(/^[a-z0-9-]+$/)
    expect(getGame(g.manifest.id)).toBe(g)
    for (const o of g.manifest.options) {
      expect(o.choices.map((c) => c.value)).toContain(o.default)
    }
  }
  expect(getGame('nope')).toBeUndefined()
})

test('manifest shop declarations match shop options', () => {
  for (const g of [...games, ...duels, ...worlds, ...multis]) {
    const m = g.manifest
    const shopOpts = m.options.filter((o) => o.shop)
    if (!m.shop) {
      expect(shopOpts.map((o) => o.key), `${m.id}: shop 옵션이 있으면 shop 선언이 필요`).toEqual([])
      continue
    }
    const opt = shopOpts.find((o) => o.key === m.shop!.option)
    expect(opt, `${m.id}: shop.option은 shop: true 옵션의 key`).toBeDefined()
    const ids = m.shop.items.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual(opt!.choices.map((c) => c.value).sort())
    for (const i of m.shop.items) expect(Number.isInteger(i.price) && i.price >= 0).toBe(true)
    expect(m.shop.items.find((i) => i.id === opt!.default)?.price).toBe(0)
  }
})

/**
 * 마이그레이션 SQL을 파일 이름순, 파일 안에서는 글 순서대로 적용해 hidden_games 최종 집합을 구한다.
 * `insert into hidden_games … values (...)`는 추가, `delete from hidden_games where game_id = '…'`
 * / `where game_id in ('…', …)`는 제거.
 */
function hiddenGamesFromMigrations(files: Record<string, string>): Set<string> {
  const stmt =
    /insert\s+into\s+(?:public\.)?hidden_games\s*(?:\([^)]*\))?\s*values\s*([^;]+);|delete\s+from\s+(?:public\.)?hidden_games\s+where\s+game_id\s*(?:=|in)\s*([^;]+);/gi
  const result = new Set<string>()
  for (const name of Object.keys(files).sort()) {
    for (const m of files[name].matchAll(stmt)) {
      const ids = [...(m[1] ?? m[2]).matchAll(/'([^']*)'/g)].map((v) => v[1])
      for (const id of ids) {
        if (m[1] !== undefined) result.add(id)
        else result.delete(id)
      }
    }
  }
  return result
}

test('hiddenGamesFromMigrations applies later deletes in filename order', () => {
  const files = {
    '../../supabase/migrations/0009_unhide.sql':
      "delete from public.hidden_games where game_id = 'a-game';\ndelete from hidden_games where game_id in ('c-game', 'x');",
    '../../supabase/migrations/0002_seed.sql':
      "insert into hidden_games (game_id) values ('a-game'), ('b-game');\ninsert into public.hidden_games values ('c-game');",
  }
  expect([...hiddenGamesFromMigrations(files)].sort()).toEqual(['b-game'])
})

test('hidden games match hidden_games seed in migrations', () => {
  // supabase/migrations/*.sql 원문 (Vite glob, node 타입 없이 읽는다)
  const sqlFiles = import.meta.glob('../../supabase/migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>
  expect(Object.keys(sqlFiles).length).toBeGreaterThan(0)

  const seeded = hiddenGamesFromMigrations(sqlFiles)
  const hidden = [...games, ...duels, ...worlds, ...multis].filter((g) => g.manifest.hidden).map((g) => g.manifest.id)
  expect([...seeded].sort()).toEqual([...hidden].sort())
})

test('duel modules: category duel, all solo modes off, turnSeconds default in choices, ids unique across games and duels', () => {
  for (const d of duels) {
    expect(d.manifest.category).toBe('duel')
    expect(d.manifest.id).toMatch(/^[a-z0-9-]+$/)
    expect(getDuel(d.manifest.id)).toBe(d)
    expect(d.manifest.modes).toEqual({ daily: false, contest: false, free: false })
    const ts = d.manifest.duel?.turnSeconds
    expect(ts).toBeDefined()
    expect(ts!.choices).toContain(ts!.default)
    expect(getGame(d.manifest.id)).toBeUndefined()
  }
  const ids = [...games, ...duels].map((g) => g.manifest.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(getDuel('nope')).toBeUndefined()
})

test('duel prepare RPC names are lowercase letters and underscores (서버가 SQL에 끼우는 이름)', () => {
  for (const d of duels) {
    const p = d.manifest.duel?.prepare
    if (p !== undefined) expect(p).toMatch(/^[a-z_]+$/)
  }
  for (const g of [...games, ...worlds]) expect(g.manifest.duel?.prepare).toBeUndefined()
})

test('multi modules: category multi, all modes off, 2–6 players, ids unique across all registries', () => {
  expect(multis.map((m) => m.manifest.id)).toContain('duel-racer')
  for (const m of multis) {
    expect(m.manifest.category).toBe('multi')
    expect(m.manifest.modes).toEqual({ daily: false, contest: false, free: false })
    expect(m.manifest.multi!.maxPlayers).toBeGreaterThanOrEqual(2)
    expect(m.manifest.multi!.maxPlayers).toBeLessThanOrEqual(6)
    expect(getMulti(m.manifest.id)).toBe(m)
    expect(getGame(m.manifest.id)).toBeUndefined()
    expect(getDuel(m.manifest.id)).toBeUndefined()
  }
  const ids = [...games, ...duels, ...worlds, ...multis].map((g) => g.manifest.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(getMulti('nope')).toBeUndefined()
})

test('world modules: category world, all modes off, ids unique across all registries', () => {
  for (const w of worlds) {
    expect(w.manifest.category).toBe('world')
    expect(w.manifest.modes).toEqual({ daily: false, contest: false, free: false })
    expect(getWorld(w.manifest.id)).toBe(w)
    expect(getGame(w.manifest.id)).toBeUndefined()
    expect(getDuel(w.manifest.id)).toBeUndefined()
  }
  const ids = [...games, ...duels, ...worlds, ...multis].map((g) => g.manifest.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(getWorld('nope')).toBeUndefined()
})

test('world modules: 지갑 계약 — legacyGold는 wallet 게임만 (설계 §6)', () => {
  for (const w of worlds) {
    expect([undefined, true, false]).toContain(w.logic.wallet)
    if (w.logic.legacyGold) expect(w.logic.wallet, `${w.manifest.id}: legacyGold에는 wallet: true가 필요하다`).toBe(true)
  }
})

test('manifest records keys are unique per game', () => {
  for (const { manifest: m } of [...games, ...duels, ...worlds, ...multis]) {
    const keys = (m.records ?? []).map((r) => r.key)
    expect(new Set(keys).size, m.id).toBe(keys.length)
  }
})

test('world avatar: manifest avatar ⇔ logic.avatar, avatar key is not a record key', () => {
  for (const w of worlds) {
    expect(!!w.manifest.avatar, w.manifest.id).toBe(typeof w.logic.avatar === 'function')
    expect((w.manifest.records ?? []).map((r) => r.key)).not.toContain(AVATAR_RECORD_KEY)
  }
  for (const g of [...games, ...duels]) expect(g.manifest.avatar).toBeUndefined()
})

test('econ_invest key (밸리 투자액) is not a record key', () => {
  for (const w of worlds) expect((w.manifest.records ?? []).map((r) => r.key)).not.toContain(ECON_INVEST_RECORD_KEY)
})

test('solo modules have no duel category', () => {
  for (const g of games) expect(g.manifest.category ?? 'solo').toBe('solo')
})

type Modes = { daily: boolean; contest: boolean; free: boolean }
type Gold = Omit<FreeGold, 'optionScale'> & { optionScale?: { option: string; default: string; pct: number } }
type ModeRow = Modes & { scoreMax: number; gold: Gold }
const NO_GOLD: Gold = { perPoint: 0, playCap: 0, minPlaySec: 0 }

/**
 * 마이그레이션 SQL을 파일 이름순으로 적용해 game_modes 최종 내용을 구한다.
 * `insert into game_modes (game_id, daily, contest, free[, score_max]) values ('id', true, true, true[, 99999]), …`는
 * 추가(같은 id면 덮어씀), `delete from game_modes where game_id = '…'` / `in ('…', …)`는 제거.
 * 열 순서는 (game_id, daily, contest, free, score_max)로 고정하고, score_max가 없으면 열 기본값 10이다.
 * 자유 플레이 골드(지갑 설계 §7.1)는 고정 형식 한 문장만 읽는다:
 * `update (public.)game_modes set gold_per_point = X, gold_play_cap = Y, gold_daily_cap = Z where game_id = 'id';` (옛 형식, minPlaySec는 바꾸지 않는다) 또는
 * `update (public.)game_modes set gold_per_point = X, gold_play_cap = Y, min_play_sec = Z where game_id = 'id';` (새 형식, gold_daily_cap은 더는 지급에 쓰지 않아 읽지 않는다)
 * 옵션 배율은 고정 형식 `update (public.)game_modes set gold_scale_option = 'opt', gold_scale_default = 'def', gold_scale_pct = N where game_id = 'id';`
 * (gold_scale_option = null이면 지운다). 위 gold_per_point 형식은 옵션 배율을 그대로 둔다.
 * 보상 기준점은 `update (public.)game_modes set gold_score_midpoint = N where game_id = 'id';` (null이면 해제).
 * insert는 골드 0/0/0(열 기본값, min_play_sec 0)으로 덮어쓴다. 그 밖의 `update game_modes …`는 읽지 않는다 — 쓰게 되면 여기도 고친다.
 */
function gameModesFromMigrations(files: Record<string, string>): Map<string, ModeRow> {
  const stmt =
    /insert\s+into\s+(?:public\.)?game_modes\s*(?:\(\s*game_id\s*,\s*daily\s*,\s*contest\s*,\s*free\s*(?:,\s*score_max\s*)?\))?\s*values\s*([^;]+);|delete\s+from\s+(?:public\.)?game_modes\s+where\s+game_id\s*(?:=|in)\s*([^;]+);|update\s+(?:public\.)?game_modes\s+set\s+gold_per_point\s*=\s*([0-9.]+)\s*,\s*gold_play_cap\s*=\s*([0-9]+)\s*,\s*(?:gold_daily_cap\s*=\s*[0-9]+|min_play_sec\s*=\s*([0-9]+))\s+where\s+game_id\s*=\s*'([^']*)'\s*;|update\s+(?:public\.)?game_modes\s+set\s+gold_scale_option\s*=\s*(null|'[^']*')\s*,\s*gold_scale_default\s*=\s*(null|'[^']*')\s*,\s*gold_scale_pct\s*=\s*([0-9]+)\s+where\s+game_id\s*=\s*'([^']*)'\s*;|update\s+(?:public\.)?game_modes\s+set\s+gold_score_midpoint\s*=\s*(null|[0-9]+)\s+where\s+game_id\s*=\s*'([^']*)'\s*;/gi
  const row =
    /\(\s*'([^']*)'\s*,\s*(true|false)\s*,\s*(true|false)\s*,\s*(true|false)\s*(?:,\s*([0-9]+(?:\.[0-9]+)?)\s*)?\)/gi
  const result = new Map<string, ModeRow>()
  for (const name of Object.keys(files).sort()) {
    for (const m of files[name].matchAll(stmt)) {
      if (m[1] !== undefined) {
        for (const r of m[1].matchAll(row)) {
          result.set(r[1], {
            daily: r[2].toLowerCase() === 'true',
            contest: r[3].toLowerCase() === 'true',
            free: r[4].toLowerCase() === 'true',
            scoreMax: r[5] === undefined ? 10 : Number(r[5]),
            gold: { ...NO_GOLD },
          })
        }
      } else if (m[6] !== undefined) {
        const cur = result.get(m[6])
        if (cur) cur.gold = { ...cur.gold, perPoint: Number(m[3]), playCap: Number(m[4]), minPlaySec: m[5] === undefined ? cur.gold.minPlaySec : Number(m[5]) }
      } else if (m[10] !== undefined) {
        const cur = result.get(m[10])
        if (cur) {
          const { optionScale: _drop, ...rest } = cur.gold
          const unq = (v: string) => v.slice(1, -1)
          cur.gold = m[7].toLowerCase() === 'null' ? rest : { ...rest, optionScale: { option: unq(m[7]), default: unq(m[8]), pct: Number(m[9]) } }
        }
      } else if (m[12] !== undefined) {
        const cur = result.get(m[12])
        if (cur) {
          if (m[11].toLowerCase() === 'null') delete cur.gold.scoreMidpoint
          else cur.gold.scoreMidpoint = Number(m[11])
        }
      } else if (m[2] !== undefined) {
        for (const v of m[2].matchAll(/'([^']*)'/g)) result.delete(v[1])
      }
    }
  }
  return result
}

test('gameModesFromMigrations applies inserts and later deletes in filename order', () => {
  const files = {
    '../../supabase/migrations/0009_drop.sql': "delete from public.game_modes where game_id = 'b-game';",
    '../../supabase/migrations/0003_seed.sql':
      "insert into game_modes (game_id, daily, contest, free) values ('a-game', true, false, true), ('b-game', false, true, false);",
    '../../supabase/migrations/0010_score.sql':
      "insert into game_modes (game_id, daily, contest, free, score_max) values ('c-game', false, false, true, 99999);",
    '../../supabase/migrations/0011_gold.sql':
      "update public.game_modes set gold_per_point = 0.62, gold_play_cap = 2860, gold_daily_cap = 20500 where game_id = 'c-game';\n" +
      "update game_modes set gold_per_point = 9, gold_play_cap = 9, gold_daily_cap = 9 where game_id = 'zz-missing';",
    '../../supabase/migrations/0012_rates.sql':
      "update public.game_modes set gold_per_point = 0.5, gold_play_cap = 300, min_play_sec = 7 where game_id = 'c-game';\n" +
      "update public.game_modes set gold_per_point = 1.25, gold_play_cap = 400, gold_daily_cap = 9 where game_id = 'a-game';",
    '../../supabase/migrations/0013_scale.sql':
      "update public.game_modes set gold_scale_option = 'league', gold_scale_default = 'all', gold_scale_pct = 40 where game_id = 'c-game';\n" +
      "update public.game_modes set gold_scale_option = 'tier', gold_scale_default = 'easy', gold_scale_pct = 50 where game_id = 'a-game';",
    '../../supabase/migrations/0014_unscale.sql':
      "update public.game_modes set gold_score_midpoint = 200 where game_id = 'c-game';\n" +
      "update public.game_modes set gold_score_midpoint = 5 where game_id = 'a-game';\n" +
      "update public.game_modes set gold_score_midpoint = null where game_id = 'a-game';\n" +
      "update public.game_modes set gold_scale_option = null, gold_scale_default = null, gold_scale_pct = 100 where game_id = 'a-game';\n" +
      "update public.game_modes set gold_per_point = 0.6, gold_play_cap = 300, min_play_sec = 7 where game_id = 'c-game';",
  }
  expect(Object.fromEntries(gameModesFromMigrations(files))).toEqual({
    'a-game': { daily: true, contest: false, free: true, scoreMax: 10, gold: { perPoint: 1.25, playCap: 400, minPlaySec: 0 } },
    'c-game': { daily: false, contest: false, free: true, scoreMax: 99999, gold: { perPoint: 0.6, playCap: 300, minPlaySec: 7, scoreMidpoint: 200, optionScale: { option: 'league', default: 'all', pct: 40 } } },
  })
})

/** manifest gold를 DB 모양으로: optionScale의 default는 그 옵션의 manifest default */
function manifestGold(m: { gold?: FreeGold; options?: { key: string; default: string }[] }): Gold {
  if (!m.gold) return NO_GOLD
  const { optionScale, ...rest } = m.gold
  if (!optionScale) return rest
  const def = m.options?.find((o) => o.key === optionScale.option)?.default
  return { ...rest, optionScale: { option: optionScale.option, default: def ?? '(옵션 없음)', pct: optionScale.pct } }
}

function seededGameModes(): Map<string, ModeRow> {
  const sqlFiles = import.meta.glob('../../supabase/migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>
  return gameModesFromMigrations(sqlFiles)
}

test('game_modes match registry manifests', () => {
  const seeded = new Map(
    [...seededGameModes()].map(([id, { daily, contest, free }]) => [id, { daily, contest, free }]),
  )
  const fromRegistry = new Map([...games, ...duels, ...worlds, ...multis].map((g) => [g.manifest.id, { ...g.manifest.modes }]))
  expect(Object.fromEntries(seeded)).toEqual(Object.fromEntries(fromRegistry))
})

test('game_modes.score_max matches manifest scoreMax (default 10)', () => {
  const seeded = seededGameModes()
  for (const { manifest: m } of [...games, ...duels, ...worlds, ...multis]) {
    expect(seeded.get(m.id)?.scoreMax, m.id).toBe(m.scoreMax ?? 10)
  }
})

test('scoreMax other than 10 requires a free-only score game', () => {
  for (const { manifest: m } of games) {
    if ((m.scoreMax ?? 10) !== 10) {
      expect(m.freeStats, m.id).toBe('score')
      expect(m.modes.daily, m.id).toBe(false)
      expect(m.modes.contest, m.id).toBe(false)
    }
    if (m.scoreMax !== undefined) expect(Number.isFinite(m.scoreMax) && m.scoreMax > 0, m.id).toBe(true)
    if (m.scoreDecimals !== undefined) expect([0, 1, 2], m.id).toContain(m.scoreDecimals)
  }
})

test('game_modes gold_* matches manifest gold (없으면 0/0/0, 지갑 설계 §7.1·밸리 경제 설계 §7)', () => {
  const seeded = seededGameModes()
  for (const { manifest: m } of [...games, ...duels, ...worlds, ...multis]) {
    expect(seeded.get(m.id)?.gold, m.id).toEqual(manifestGold(m))
  }
})

test('manifest gold는 자유 플레이 게임에만, minPlaySec는 모든 게임 FREE_MIN_PLAY_SEC (밸리 경제 설계 §7)', () => {
  for (const { manifest: m } of [...games, ...duels, ...worlds, ...multis]) {
    if (!m.gold) continue
    expect(m.modes.free, m.id).toBe(true)
    expect(m.gold.minPlaySec, m.id).toBe(FREE_MIN_PLAY_SEC)
    if (m.gold.scoreMidpoint !== undefined) {
      expect(Number.isInteger(m.gold.scoreMidpoint), m.id).toBe(true)
      expect(m.gold.scoreMidpoint, m.id).toBeGreaterThan(0)
      expect(m.gold.scoreMidpoint, m.id).toBeLessThanOrEqual(m.scoreMax ?? 10)
    }
    if (m.gold.optionScale) {
      expect(m.options?.some((o) => o.key === m.gold!.optionScale!.option), m.id).toBe(true)
      expect(Number.isInteger(m.gold.optionScale.pct) && m.gold.optionScale.pct >= 0 && m.gold.optionScale.pct <= 100, m.id).toBe(true)
    }
    expect(m.gold.perPoint, m.id).toBeGreaterThan(0)
    expect(Number.isInteger(m.gold.playCap) && m.gold.playCap > 0, m.id).toBe(true)
    // numeric(10,4)에 그대로 들어가는 값
    expect(Math.round(m.gold.perPoint * 10000) / 10000, m.id).toBe(m.gold.perPoint)
  }
})

/**
 * 마이그레이션 SQL을 파일 이름순으로 적용해 shop_items 최종 내용(게임 → 품목 → 가격)을 구한다 (네온 라이더 차 설계 §7.2, §10).
 * 고정 형식 두 가지만 읽는다:
 *   `insert into (public.)shop_items (game_id, item_id, price) values ('g', 'i', N), …;`
 *   `update (public.)shop_items set price = N where game_id = 'g' and item_id = 'i';`
 * shop_items에 쓰는 그 밖의 insert·update·delete 문장은 읽지 못하므로 던진다(형식을 지키게).
 */
function shopItemsFromMigrations(files: Record<string, string>): Record<string, Record<string, number>> {
  const anyWrite = /\b(?:insert\s+into|update|delete\s+from)\s+(?:public\.)?shop_items\b[^;]*;/gi
  const insert =
    /^insert\s+into\s+(?:public\.)?shop_items\s*\(\s*game_id\s*,\s*item_id\s*,\s*price\s*\)\s*values\s*(\(\s*'[^']*'\s*,\s*'[^']*'\s*,\s*[0-9]+\s*\)(?:\s*,\s*\(\s*'[^']*'\s*,\s*'[^']*'\s*,\s*[0-9]+\s*\))*)\s*;$/i
  const row = /\(\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*([0-9]+)\s*\)/g
  const update =
    /^update\s+(?:public\.)?shop_items\s+set\s+price\s*=\s*([0-9]+)\s+where\s+game_id\s*=\s*'([^']*)'\s+and\s+item_id\s*=\s*'([^']*)'\s*;$/i
  const result: Record<string, Record<string, number>> = {}
  for (const name of Object.keys(files).sort()) {
    for (const [text] of files[name].matchAll(anyWrite)) {
      const ins = text.match(insert)
      const upd = text.match(update)
      if (ins) {
        for (const r of ins[1].matchAll(row)) (result[r[1]] ??= {})[r[2]] = Number(r[3])
      } else if (upd && result[upd[2]]?.[upd[3]] !== undefined) {
        result[upd[2]][upd[3]] = Number(upd[1])
      } else if (!upd) {
        throw new Error(`${name}: shop_items 문장이 고정 형식이 아니다: ${text}`)
      }
    }
  }
  return result
}

test('shopItemsFromMigrations applies inserts and later price updates in filename order', () => {
  const files = {
    '../../supabase/migrations/0012_price.sql':
      "update public.shop_items set price = 7000 where game_id = 'a-game' and item_id = 'hat';\n" +
      "update shop_items set price = 9 where game_id = 'zz-missing' and item_id = 'x';",
    '../../supabase/migrations/0011_shop.sql':
      "create table public.shop_items (game_id text, item_id text, price bigint);\n" +
      "insert into public.shop_items (game_id, item_id, price) values ('a-game', 'cap', 0), ('a-game', 'hat', 5000), ('b-game', 'x', 1);",
  }
  expect(shopItemsFromMigrations(files)).toEqual({ 'a-game': { cap: 0, hat: 7000 }, 'b-game': { x: 1 } })
})

test('shopItemsFromMigrations rejects shop_items writes in another form', () => {
  for (const sql of [
    "insert into public.shop_items values ('a-game', 'hat', 5000);",
    "insert into public.shop_items (game_id, item_id, price) select 'a-game', 'hat', 5000;",
    "update public.shop_items set price = price + 1 where game_id = 'a-game' and item_id = 'hat';",
    "update public.shop_items set price = 1 where game_id = 'a-game';",
    "delete from public.shop_items where game_id = 'a-game';",
  ]) {
    expect(() => shopItemsFromMigrations({ '../../supabase/migrations/0011_x.sql': sql }), sql).toThrow(/고정 형식/)
  }
})

test('shop_items in migrations match manifest shop.items (설계 §7.2)', () => {
  const sqlFiles = import.meta.glob('../../supabase/migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>
  const fromRegistry = Object.fromEntries(
    [...games, ...duels, ...worlds, ...multis]
      .filter((g) => g.manifest.shop)
      .map((g) => [g.manifest.id, Object.fromEntries(g.manifest.shop!.items.map((i) => [i.id, i.price]))]),
  )
  expect(Object.keys(fromRegistry).length).toBeGreaterThan(0)
  expect(shopItemsFromMigrations(sqlFiles)).toEqual(fromRegistry)
})

test('world previewData keys are not record, avatar or econ_invest keys', () => {
  for (const w of worlds) {
    const keys = Object.keys(w.logic.previewData?.(w.logic.init()) ?? {})
    const taken = [...(w.manifest.records ?? []).map((r) => r.key), AVATAR_RECORD_KEY, ECON_INVEST_RECORD_KEY]
    for (const k of keys) expect(taken, `${w.manifest.id}:${k}`).not.toContain(k)
  }
})

test('solo and duel modules have no preview', () => {
  for (const g of [...games, ...duels]) expect(g.manifest.preview).toBeUndefined()
})

test('world preview: manifest preview ⇔ getWorldPreview', () => {
  for (const w of worlds) expect(!!w.manifest.preview, w.manifest.id).toBe(!!getWorldPreview(w.manifest.id))
  expect(worlds.some((w) => w.manifest.preview)).toBe(true)
})

test('public view: manifest publicView ⇔ getPublicView, never on hidden games', () => {
  const all = [...games, ...duels, ...multis, ...worlds]
  for (const g of all) {
    expect(!!g.manifest.publicView, g.manifest.id).toBe(!!getPublicView(g.manifest.id))
    if (g.manifest.publicView) expect(g.manifest.hidden, g.manifest.id).toBe(false)
  }
  expect(getPublicView('campus-3d')).toBeDefined()
})
