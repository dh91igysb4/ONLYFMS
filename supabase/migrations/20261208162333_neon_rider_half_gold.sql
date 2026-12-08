-- 네온 라이더 자유 플레이 골드 절반 (2026-12-09 사용자 결정). 판당 금액 3.4397 → 1.7199 JWD/점, 판당 상한 290 → 150.
-- 기준(manifest gold·gold.test.ts의 FREE_RIDER_PAY_SCALE 0.5)과 같이 바꾼다.
update public.game_modes set gold_per_point = 1.7199, gold_play_cap = 150, min_play_sec = 3 where game_id = 'neon-rider';
