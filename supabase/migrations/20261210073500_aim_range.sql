-- 20261210073500_aim_range: 에임 훈련장(aim-range) 자유 플레이 점수 게임 등록 (설계 docs/superpowers/specs/2026-12-10-aim-range-design.md)
--
--   * game_modes: 자유 플레이만 켬, score_max 1000. src/games/aim-range/manifest.ts의 modes·scoreMax·gold와 같아야 한다.
--   * 숨기지 않고 바로 공개한다(요청자 결정): hidden_games 행 없음.
--   * 골드 수치는 봇 추정값이다(src/games/aim-range/gold.test.ts). 공개 1주 뒤 운영 기록으로 다시 맞춘다.

insert into game_modes (game_id, daily, contest, free, score_max) values ('aim-range', false, false, true, 1000);
-- gold_daily_cap은 지급에 쓰지 않지만 운영 게임은 모두 2,050으로 둔다(supabase/tests/17_free_gold.test.sql)
update public.game_modes set gold_per_point = 0.3181, gold_play_cap = 800, gold_daily_cap = 2050 where game_id = 'aim-range';
update public.game_modes set gold_per_point = 0.3181, gold_play_cap = 800, min_play_sec = 3 where game_id = 'aim-range';
