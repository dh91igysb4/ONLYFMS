-- tree_chop: 나무 베기(tree-chop) 자유 플레이 점수 게임 등록. 밸리 벌목 미니게임(fishing logic v51)의 무한 모드.
--
--   * game_modes: 자유 플레이만 켬, score_max 2500. src/games/tree-chop/manifest.ts의 modes·scoreMax·gold와 같아야 한다.
--   * 숨김으로 등록하고 관리자 확인 뒤 공개한다(hidden_games 행).
--   * 골드 수치는 기준 봇 추정값이다(src/games/tree-chop/gold.test.ts). 공개 1주 뒤 운영 기록으로 다시 맞춘다.

insert into game_modes (game_id, daily, contest, free, score_max) values ('tree-chop', false, false, true, 2500);
insert into hidden_games (game_id) values ('tree-chop');
-- gold_daily_cap은 지급에 쓰지 않지만 운영 게임은 모두 2,050으로 둔다(supabase/tests/17_free_gold.test.sql)
update public.game_modes set gold_per_point = 0.5131, gold_play_cap = 800, gold_daily_cap = 2050 where game_id = 'tree-chop';
update public.game_modes set gold_per_point = 0.5131, gold_play_cap = 800, min_play_sec = 3 where game_id = 'tree-chop';
