-- 20261201060000_missing_11: Missing 11(missing-11) 자유 플레이 게임 등록
--   설계 docs/superpowers/specs/2026-12-01-missing-11-design.md
--
--   * game_modes: 자유 플레이만 켬. 점수 상한 10(기본).
--   * 공개로 시작한다(사용자 결정 2026-12-01, hidden_games 행 없음).
--   * 골드: src/games/missing-11/manifest.ts gold와 같아야 한다(registry.test.ts, gold.test.ts).

insert into game_modes (game_id, daily, contest, free) values ('missing-11', false, false, true);
update game_modes set gold_per_point = 19, gold_play_cap = 200, gold_daily_cap = 2050 where game_id = 'missing-11';
