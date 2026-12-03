-- 퀴즈형 미니게임(후알야·Missing 11) 지급을 기존의 0.5배로 (2026-12-03, src/games/economy.ts FREE_QUIZ_PAY_SCALE).
-- gold_per_point는 이전 값 × 0.5(소수 4자리), gold_play_cap은 기준 한 판의 5배(10 단위). min_play_sec은 그대로 3. 다른 게임은 그대로.
update public.game_modes set gold_per_point = 19.2763, gold_play_cap = 600, min_play_sec = 3 where game_id = 'missing-11';
update public.game_modes set gold_per_point = 21.0533, gold_play_cap = 720, min_play_sec = 3 where game_id = 'who-are-ya';
