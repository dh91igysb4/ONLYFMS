-- goalkeeper: 골키퍼(goalkeeper) 자유 플레이 점수 게임 등록. 학교 운동장에서 리매치식 3인칭 키퍼로 슛 20개를 막는다.
--
--   * game_modes: 자유 플레이만 켬, score_max 1000. src/games/goalkeeper/manifest.ts의 modes·scoreMax·gold와 같아야 한다.
--   * 숨김으로 등록한다(hidden_games 행). 관리자만 본다.
--   * 골드 수치는 봇 추정값이다(src/games/goalkeeper/gold.test.ts). 공개 1주 뒤 운영 기록으로 다시 맞춘다.

insert into game_modes (game_id, daily, contest, free, score_max) values ('goalkeeper', false, false, true, 1000);
insert into hidden_games (game_id) values ('goalkeeper');
update public.game_modes set gold_per_point = 0.5236, gold_play_cap = 1200, gold_daily_cap = 2050 where game_id = 'goalkeeper';
update public.game_modes set gold_per_point = 0.5236, gold_play_cap = 1200, min_play_sec = 3 where game_id = 'goalkeeper';
