-- goalkeeper_dist: 골키퍼 슈팅 거리 옵션(dist: mix 기본·near·mid·far, 2026-12-16 사용자 요청).
-- 거리를 고른 판은 기준 봇 점수가 다르다(src/games/goalkeeper/gold.test.ts: mix 약 441, near 약 116, mid 약 456, far 약 633).
-- 가장 후한 far가 기준 시간당 골드를 넘지 않게 거리를 고른 판은 판당 금액의 70%.
update public.game_modes set gold_scale_option = 'dist', gold_scale_default = 'mix', gold_scale_pct = 70 where game_id = 'goalkeeper';
