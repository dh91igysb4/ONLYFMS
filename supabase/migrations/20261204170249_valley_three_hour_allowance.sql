-- 하루 활동 한도 충전량은 기준 3시간분이다. 기존 한도 잔량과 충전 기록은 그대로 쓴다.
-- _econ_rate는 기준 시간당 수입이다. 미니게임 판당 지급 배율과 농장 이익 한도에 쓰인다.

create or replace function public._economy() returns jsonb
language sql immutable security definer set search_path = public as $$
  select '{"daily_prizes": [12300, 10240, 8200, 6140, 4920, 4100], "stake_max": 41000, "fee_max": 41000, "econ_curve": [[0, 8180], [1500, 14780], [2300, 15160], [7300, 20520], [15300, 23700], [16800, 25450], [31800, 37130], [36800, 38570], [41800, 41630], [81800, 51660], [131800, 58960], [132800, 58960], [134300, 58960], [136300, 58960], [166300, 61620], [298300, 70070], [746300, 76330], [1010300, 89420], [1090300, 91710], [1420300, 94200], [2412300, 107120], [2572300, 109560]], "allowance_hours_per_day": 3, "bank_days": 3, "over_per_mille_world": 500}'::jsonb
$$;

create function public._allowance_daily_charge(p_invest bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select public._econ_rate(p_invest) * (public._economy() ->> 'allowance_hours_per_day')::int
$$;
revoke execute on function public._allowance_daily_charge(bigint) from public, anon, authenticated;

create or replace function public._allowance_now(p_user uuid, p_now timestamptz) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare
  v_c     bigint := public._allowance_daily_charge(public._econ_invest(p_user));
  v_bank  int := (public._economy() ->> 'bank_days')::int;
  v_allow bigint;
  v_at    timestamptz;
  v_ms    bigint;
begin
  select w.allowance, w.allowance_at into v_allow, v_at from public.wallets w where w.user_id = p_user;
  if v_at is null then
    return v_c;
  end if;
  -- bank_days일보다 긴 간격은 어차피 상한에 걸리므로 잘라서 큰 곱셈을 피한다. 시계 역행(Δ < 0)은 0
  v_ms := least(greatest(floor(extract(epoch from (p_now - v_at)) * 1000), 0), v_bank::numeric * 86400000)::bigint;
  return least(v_allow + (v_c * v_ms) / 86400000, v_bank * v_c);
end
$$;

create or replace function public.my_wallet() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_invest bigint;
  v_c      bigint;
  v_r0     bigint := public._econ_rate(0);
begin
  perform public._require_approved();
  begin
    perform public.settle_due();
  exception when others then
    raise warning 'settle_due failed: % (%)', sqlerrm, sqlstate;
  end;
  v_invest := public._econ_invest(v_uid);
  v_c := public._allowance_daily_charge(v_invest);
  return jsonb_build_object(
    'balance', coalesce((select w.balance from public.wallets w where w.user_id = v_uid), 0),
    'today', coalesce((
      select jsonb_object_agg(t.game_id, t.total)
        from (select l.game_id, sum(coalesce(l.raw_delta, l.delta))::bigint as total
                from public.gold_ledger l
               where l.user_id = v_uid and l.reason = 'free' and l.game_id is not null
                 and l.created_at >= public._kst_today_start()
               group by l.game_id) t), '{}'::jsonb),
    'earned_today', public._earned_today(v_uid),
    'free_bonus_pct', 0,
    'allowance', public._allowance_now(v_uid, now()),
    'allowance_max', (public._economy() ->> 'bank_days')::int * v_c,
    'daily_charge', v_c,
    'econ_invest', v_invest,
    'econ_rate', round(public._econ_rate(v_invest)::numeric / v_r0, 2),
    'last_free_at', (select max(f.played_at) from public.free_plays f where f.user_id = v_uid),
    'prizes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', l.id, 'reason', l.reason, 'contest_id', l.ref, 'game_id', l.game_id,
               'amount', l.delta, 'note', l.note, 'at', l.created_at) order by l.id desc)
        from (select * from public.gold_ledger g
               where g.user_id = v_uid and g.reason in ('daily_prize', 'contest_prize')
                 and g.created_at >= now() - interval '3 days'
               order by g.id desc
               limit 10) l), '[]'::jsonb));
end
$$;
