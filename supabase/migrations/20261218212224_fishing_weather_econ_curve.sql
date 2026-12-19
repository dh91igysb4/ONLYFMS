-- 낚시 날씨 개편(logic v52): 날씨가 9종(+무지개) 사슬이 되고 계절마다 비율이 달라 econSim의 조건 평균이 조금 바뀌었다.
-- 충전량 곡선(econ_curve)을 simulate(BUY_ORDER)에서 다시 만든 값으로 바꾼다(점마다 ±20 JWD 안). 나머지 키는 그대로.
-- 원본 src/games/economy.ts ECON_CURVE, economy.test.ts가 비교한다.
create or replace function public._economy() returns jsonb
language sql immutable security definer set search_path = public as $$
  select '{"daily_prizes": [12300, 10240, 8200, 6140, 4920, 4100], "stake_max": 41000, "fee_max": 41000, "econ_curve": [[0, 8190], [1500, 14790], [2300, 15180], [7300, 20520], [15300, 23700], [16800, 25450], [31800, 37130], [36800, 38570], [41800, 41630], [81800, 51660], [131800, 58950], [132800, 58950], [134300, 58950], [136300, 58950], [166300, 61620], [298300, 70050], [746300, 76310], [1010300, 89430], [1090300, 91720], [1420300, 94210], [2412300, 107140], [2572300, 109580]], "bank_days": 3, "over_per_mille_world": 500, "vault_stages": [[600000, 15000], [1800000, 25000], [3800000, 35000], [7000000, 45000], [12000000, 55000]]}'::jsonb
$$;
revoke execute on function public._economy() from public, anon, authenticated;
