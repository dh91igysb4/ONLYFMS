-- 마을 금고 단계(설계 village-vault): _economy()에 vault_stages 키를 더한다. 나머지 키는 그대로.
-- 원본 src/games/economy.ts VAULT_STAGES, economy.test.ts가 비교한다.
create or replace function public._economy() returns jsonb
language sql immutable security definer set search_path = public as $$
  select '{"daily_prizes": [12300, 10240, 8200, 6140, 4920, 4100], "stake_max": 41000, "fee_max": 41000, "econ_curve": [[0, 8180], [1500, 14780], [2300, 15160], [7300, 20520], [15300, 23700], [16800, 25450], [31800, 37130], [36800, 38570], [41800, 41630], [81800, 51660], [131800, 58960], [132800, 58960], [134300, 58960], [136300, 58960], [166300, 61620], [298300, 70070], [746300, 76330], [1010300, 89420], [1090300, 91710], [1420300, 94200], [2412300, 107120], [2572300, 109560]], "bank_days": 3, "over_per_mille_world": 500, "vault_stages": [[600000, 15000], [1800000, 25000], [3800000, 35000], [7000000, 45000], [12000000, 55000]]}'::jsonb
$$;
revoke execute on function public._economy() from public, anon, authenticated;
