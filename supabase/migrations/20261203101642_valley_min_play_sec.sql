-- 미니게임 최소 한 판 시간 다시 정하기 (밸리 경제 개편 최종 검토 R15).
-- min_play_sec = max(p5, min(10, floor(간격 중앙값/2))) — p5≈0이면 너무 빠른 판 무시가 의미 없어서, 중앙값의 절반(최대 10초)을 바닥으로 둔다.
-- 표본이 적은 게임(양치, n<30)은 p5 자리에 floor(중앙값/2). gold_per_point·gold_play_cap은 20261203073459_valley_free_rates.sql과 같다.
update public.game_modes set gold_per_point = 0.5905, gold_play_cap = 240, min_play_sec = 10 where game_id = 'ball-run';
update public.game_modes set gold_per_point = 4.0431, gold_play_cap = 170, min_play_sec = 7 where game_id = 'career-quiz';
update public.game_modes set gold_per_point = 3.4397, gold_play_cap = 290, min_play_sec = 10 where game_id = 'neon-rider';
update public.game_modes set gold_per_point = 0.2498, gold_play_cap = 700, min_play_sec = 10 where game_id = 'sneak-exam';
update public.game_modes set gold_per_point = 38.5525, gold_play_cap = 1200, min_play_sec = 45 where game_id = 'missing-11';
update public.game_modes set gold_per_point = 25.1056, gold_play_cap = 940, min_play_sec = 41 where game_id = 'toothbrush';
update public.game_modes set gold_per_point = 42.1067, gold_play_cap = 1430, min_play_sec = 26 where game_id = 'who-are-ya';
