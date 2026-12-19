-- 낚시 제철 개편(logic v53): 고급 자리 희귀를 계절·날씨로 묶고(boost), 늘 나오는 희귀 6종을 더했다.
-- 아로와나가 겨울에만 나와 산정 호수 해금 뒤 점이 내려가고(−6~10%), 갯벌 점이 오른다(+5%). simulate(BUY_ORDER)에서 다시 만든 곡선.
-- 원본 src/games/economy.ts ECON_CURVE, economy.test.ts가 비교한다. 나머지 키는 그대로.
create or replace function public._economy() returns jsonb
language sql immutable security definer set search_path = public as $$
  select '{"daily_prizes": [12300, 10240, 8200, 6140, 4920, 4100], "stake_max": 41000, "fee_max": 41000, "econ_curve": [[0, 8190], [1500, 14790], [2300, 15180], [7300, 20520], [15300, 23700], [16800, 25450], [31800, 37130], [36800, 38570], [41800, 41630], [81800, 51660], [131800, 61950], [132800, 61950], [134300, 61950], [136300, 61950], [166300, 62250], [298300, 65660], [746300, 71350], [1010300, 80820], [1090300, 82900], [1420300, 95800], [2412300, 109010], [2572300, 111490]], "bank_days": 3, "over_per_mille_world": 500, "vault_stages": [[600000, 15000], [1800000, 25000], [3800000, 35000], [7000000, 45000], [12000000, 55000]]}'::jsonb
$$;
revoke execute on function public._economy() from public, anon, authenticated;
