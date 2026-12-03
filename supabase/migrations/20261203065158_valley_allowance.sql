-- 쌓이는 활동 한도 (밸리 경제 개편, 설계 docs/superpowers/specs/2026-12-03-valley-economy-design.md §4)
-- 사이트 하루 상한(KST 하루 합계 구간 적분)을 없애고, 지갑마다 쌓이는 활동 한도(wallets.allowance)로 바꾼다.
--   * 하루 충전량 C = _econ_rate(투자액), 투자액 = 숨김이 아닌 게임의 game_records 'econ_invest' 합. 최대 BANK_DAYS(3)일치 이월.
--   * 한도가 걸리는 지급은 p_delta > 0 이고 reason이 free·world일 때뿐. 남은 한도까지 전액, 넘은 몫은 world 50%·free 0.
--   * allowance_at이 null(새 지갑·기존 지갑)이면 첫 지급은 그 시점 C의 하루치로 시작한다.
--   * 상수 원본 src/games/economy.ts(ECON_CURVE·BANK_DAYS·OVER_PER_MILLE_WORLD·DAILY_PRIZES), economy.test.ts가 _economy()와 비교한다.
--   * 장부 reason에 farm(농장)을 더한다. 데일리 상금은 2배 표.
--   * _economy()에서 사이트 상한·free_bonus_max_pct 키는 뺀다. _free_bonus_pct는 least()가 NULL을 무시하므로 상한 없이 합만 남아 계속 동작한다(Task 3에서 정리).

alter table public.wallets add column allowance bigint not null default 0;
alter table public.wallets add column allowance_at timestamptz;

alter table public.gold_ledger drop constraint gold_ledger_reason_check;
alter table public.gold_ledger add constraint gold_ledger_reason_check
  check (reason in ('migrate', 'world', 'free', 'daily_prize', 'duel_stake', 'duel_payout',
                    'duel_refund', 'contest_fee', 'contest_prize', 'contest_refund', 'admin', 'shop',
                    'multi_stake', 'multi_payout', 'multi_refund', 'farm'));

create or replace function public._economy() returns jsonb
language sql immutable security definer set search_path = public as $$
  select '{"daily_prizes": [12300, 10240, 8200, 6140, 4920, 4100], "stake_max": 41000, "fee_max": 41000, "econ_curve": [[0, 8180], [1500, 14780], [2300, 15160], [7300, 20520], [15300, 23700], [16800, 25450], [31800, 37130], [36800, 38570], [41800, 41630], [81800, 51660], [131800, 58960], [132800, 58960], [134300, 58960], [136300, 58960], [166300, 61620], [298300, 70070], [746300, 76330], [1010300, 89420], [1090300, 91710], [1420300, 94200], [2412300, 107120], [2572300, 109560]], "bank_days": 3, "over_per_mille_world": 500}'::jsonb
$$;
revoke execute on function public._economy() from public, anon, authenticated;

create function public._econ_invest(p_user uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(greatest(floor(r.value), 0)), 0)::bigint
    from public.game_records r
   where r.user_id = p_user
     and r.key = 'econ_invest'
     and not public._is_hidden_game(r.game_id)
$$;
revoke execute on function public._econ_invest(uuid) from public, anon, authenticated;

-- economy.ts econRate와 같다: 곡선 구간 선형 보간 내림, 양끝은 끝 rate
create function public._econ_rate(p_invest bigint) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare
  v_pts  jsonb := public._economy() -> 'econ_curve';
  v_n    int := jsonb_array_length(public._economy() -> 'econ_curve');
  v_x    bigint := coalesce(p_invest, 0);
  v_x0   bigint; v_r0 bigint; v_x1 bigint; v_r1 bigint;
  i      int;
begin
  if v_x <= (v_pts -> 0 ->> 0)::bigint then
    return (v_pts -> 0 ->> 1)::bigint;
  end if;
  if v_x >= (v_pts -> (v_n - 1) ->> 0)::bigint then
    return (v_pts -> (v_n - 1) ->> 1)::bigint;
  end if;
  for i in 1 .. v_n - 1 loop
    v_x1 := (v_pts -> i ->> 0)::bigint;
    if v_x <= v_x1 then
      v_x0 := (v_pts -> (i - 1) ->> 0)::bigint;
      v_r0 := (v_pts -> (i - 1) ->> 1)::bigint;
      v_r1 := (v_pts -> i ->> 1)::bigint;
      return (v_r0 * (v_x1 - v_x) + v_r1 * (v_x - v_x0)) / (v_x1 - v_x0);  -- 양수 정수 나눗셈 = 내림
    end if;
  end loop;
  return (v_pts -> (v_n - 1) ->> 1)::bigint;
end
$$;
revoke execute on function public._econ_rate(bigint) from public, anon, authenticated;

-- economy.ts allowanceNow와 같다. 쓰지 않고 계산만 한다.
create function public._allowance_now(p_user uuid, p_now timestamptz) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare
  v_c     bigint := public._econ_rate(public._econ_invest(p_user));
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
revoke execute on function public._allowance_now(uuid, timestamptz) from public, anon, authenticated;

create or replace function public._gold_move(
  p_user uuid, p_delta bigint, p_reason text, p_ref text,
  p_game text default null, p_note text default null) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  v_bal   bigint;
  v_got   bigint := p_delta;
  v_raw   bigint;
  v_left  bigint;
  v_over  bigint;
  v_newal bigint;
  v_per   int;
begin
  -- 1) 지갑을 먼저 잠근다 (중복 확인·한도는 잠근 뒤에 읽어야 동시 요청이 같은 값을 보지 않는다)
  v_bal := public._wallet_lock(p_user);
  if p_delta is null or p_delta = 0 then
    return v_bal;
  end if;

  -- 2) 같은 지급은 한 번만
  if exists (select 1 from public.gold_ledger l
              where l.user_id = p_user and l.reason = p_reason and l.ref = p_ref) then
    return v_bal;
  end if;

  -- 3) 활동 한도 (free·world 수입만). 남은 한도까지 전액, 넘은 몫은 world 50%·free 0
  if p_delta > 0 and p_reason in ('free', 'world') then
    v_left := greatest(public._allowance_now(p_user, now()), 0);
    if p_delta <= v_left then
      v_got   := p_delta;
      v_newal := v_left - p_delta;
    else
      v_over := p_delta - v_left;
      v_per  := (public._economy() ->> 'over_per_mille_world')::int;
      v_got  := v_left + case when p_reason = 'world' then (v_over * v_per) / 1000 else 0 end;
      v_newal := 0;
    end if;
    update public.wallets set allowance = v_newal, allowance_at = now() where user_id = p_user;
    if v_got <= 0 then
      return v_bal;
    end if;
    if v_got < p_delta then
      v_raw := p_delta;
    end if;
  end if;

  -- 4) 잔액 음수 금지
  if v_bal + v_got < 0 then
    raise exception using errcode = 'P0001', message = 'not_enough_gold';
  end if;

  update public.wallets set balance = v_bal + v_got, updated_at = now() where user_id = p_user;
  insert into public.gold_ledger (user_id, delta, balance_after, reason, ref, game_id, note, raw_delta)
  values (p_user, v_got, v_bal + v_got, p_reason, p_ref, p_game, p_note, v_raw);
  return v_bal + v_got;
end
$$;
revoke execute on function public._gold_move(uuid, bigint, text, text, text, text) from public, anon, authenticated;
