-- 자유 플레이 최소 간격을 모든 게임 3초로 (2026-12-03, src/games/economy.ts FREE_MIN_PLAY_SEC).
-- 실측 간격 5백분위(p5)로 정한 값은 가장 빠른 판을 0으로 만들었고, 퀴즈형 게임에서는 그게 빨리 맞힌(잘한) 판이었다.
-- 하루 총액은 활동 한도가 막으므로 이 값은 동시에 낸 판·스크립트 기록만 막으면 된다. gold_per_point·gold_play_cap은 그대로.
update public.game_modes set gold_per_point = 0.5905, gold_play_cap = 240, min_play_sec = 3 where game_id = 'ball-run';
update public.game_modes set gold_per_point = 4.0431, gold_play_cap = 170, min_play_sec = 3 where game_id = 'career-quiz';
update public.game_modes set gold_per_point = 3.4397, gold_play_cap = 290, min_play_sec = 3 where game_id = 'neon-rider';
update public.game_modes set gold_per_point = 0.2498, gold_play_cap = 700, min_play_sec = 3 where game_id = 'sneak-exam';
update public.game_modes set gold_per_point = 38.5525, gold_play_cap = 1200, min_play_sec = 3 where game_id = 'missing-11';
update public.game_modes set gold_per_point = 25.1056, gold_play_cap = 940, min_play_sec = 3 where game_id = 'toothbrush';
update public.game_modes set gold_per_point = 42.1067, gold_play_cap = 1430, min_play_sec = 3 where game_id = 'who-are-ya';
