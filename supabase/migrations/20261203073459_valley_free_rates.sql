-- 미니게임 지급을 운영 실측(2026-12-03) 한 판 시간·평균 점수와 econRate(0)=8180 기준으로 다시 맞춘다 (밸리 경제 개편 설계 §7).
-- gold_daily_cap은 더는 지급에 쓰지 않는다(그대로 둠). min_play_sec은 직전 판과 간격 하한(초).
update public.game_modes set gold_per_point = 0.5905, gold_play_cap = 240, min_play_sec = 0 where game_id = 'ball-run';
update public.game_modes set gold_per_point = 4.0431, gold_play_cap = 170, min_play_sec = 6 where game_id = 'career-quiz';
update public.game_modes set gold_per_point = 38.5525, gold_play_cap = 1200, min_play_sec = 45 where game_id = 'missing-11';
update public.game_modes set gold_per_point = 3.4397, gold_play_cap = 290, min_play_sec = 5 where game_id = 'neon-rider';
update public.game_modes set gold_per_point = 0.2498, gold_play_cap = 700, min_play_sec = 4 where game_id = 'sneak-exam';
update public.game_modes set gold_per_point = 25.1056, gold_play_cap = 940, min_play_sec = 41 where game_id = 'toothbrush';
update public.game_modes set gold_per_point = 42.1067, gold_play_cap = 1430, min_play_sec = 26 where game_id = 'who-are-ya';
