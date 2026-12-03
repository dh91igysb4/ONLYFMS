-- 후알야 미니게임 지급을 처음의 0.35배로 (2026-12-03, src/games/economy.ts FREE_WYA_PAY_SCALE). gold_per_point = 42.1067 × 0.35, gold_play_cap = 기준 한 판의 5배(10 단위).
update public.game_modes set gold_per_point = 14.7373, gold_play_cap = 500, min_play_sec = 3 where game_id = 'who-are-ya';
