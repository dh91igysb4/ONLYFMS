-- 마을 금고: 테이블·자동 적립·충전량 바닥 (설계 docs/superpowers/specs/2026-12-05-village-vault-design.md §4, 계획 Task 2)
--   * vault(한 줄: 누계·완성 단계), vault_log(들어온 돈마다 한 줄, 직접 기부 gift·자동 적립 auto), vault_stages_done(단계 완성 기록).
--     세 테이블 모두 RLS만 켜고 정책을 두지 않는다(브라우저는 RPC로만 읽는다). vault_log.user_id는 FK를 두지 않는다
--     (탈퇴한 사람의 기록도 남아야 vault.total = vault_log 합이 맞는다).
--   * _vault_add: 같은 (user, kind, reason, ref)는 한 번만. 금고 행 잠금은 늘 마지막(세이브·대국·대회 → 지갑 → 금고).
--   * 단계 표는 _economy() -> 'vault_stages'([[누계 문턱, 바닥], …], 원본 src/games/economy.ts VAULT_STAGES).
--   * _econ_rate_of(user) = max(_econ_rate(_econ_invest(user)), _vault_floor()). 충전량을 읽는 곳(_allowance_now·
--     _free_plays_gold의 분자·my_wallet·user_econ_rate)을 이 함수로 바꾼다. 분모 _econ_rate(0)은 그대로.
--   * _gold_move: 활동 한도 분기에서 지급되지 않는 몫(p_delta − v_got)을 금고에 자동 적립(world 넘은 몫의 50%, free 넘은 몫 전부).
--     지급 0이면 장부 행이 없어 장부 중복 확인이 못 막으므로 금고 쪽은 vault_log 유일 키가 한 번만 넣는다.
--     그 밖은 20261203101640_valley_review_fixes.sql과 같다.
--   * 장부 reason에 vault(직접 기부 지출, Task 3)를 더한다.

alter table public.gold_ledger drop constraint gold_ledger_reason_check;
alter table public.gold_ledger add constraint gold_ledger_reason_check
  check (reason in ('migrate', 'world', 'free', 'daily_prize', 'duel_stake', 'duel_payout',
                    'duel_refund', 'contest_fee', 'contest_prize', 'contest_refund', 'admin', 'shop',
                    'multi_stake', 'multi_payout', 'multi_refund', 'farm', 'reward', 'vault'));

create table public.vault (
  id         boolean primary key default true check (id),
  total      bigint not null default 0 check (total >= 0),
  stage      int not null default 0,
  updated_at timestamptz
);
insert into public.vault (id) values (true);
alter table public.vault enable row level security;

create table public.vault_log (
  id         bigserial primary key,
  user_id    uuid not null,
  amount     bigint not null check (amount > 0),
  kind       text not null check (kind in ('gift', 'auto')),
  reason     text not null,
  ref        text not null,
  created_at timestamptz not null default now(),
  unique (user_id, kind, reason, ref)
);
create index vault_log_user_idx on public.vault_log (user_id);
alter table public.vault_log enable row level security;

create table public.vault_stages_done (
  stage   int primary key,
  done_at timestamptz not null default now(),
  closer  uuid,
  names   jsonb not null
);
alter table public.vault_stages_done enable row level security;

-- 완성된 단계의 바닥. 0단계면 0
create function public._vault_floor() returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when v.stage <= 0 then 0
                else (public._economy() -> 'vault_stages' -> (v.stage - 1) ->> 1)::bigint end
      from public.vault v where v.id), 0)
$$;
revoke execute on function public._vault_floor() from public, anon, authenticated;

-- 내 하루 충전량: 곡선 값과 금고 바닥 중 큰 값
create function public._econ_rate_of(p_user uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select greatest(public._econ_rate(public._econ_invest(p_user)), public._vault_floor())
$$;
revoke execute on function public._econ_rate_of(uuid) from public, anon, authenticated;

-- 그 사람의 직접 기부 누계 (자동 적립은 세지 않는다: 칭호·꾸미기 문턱용)
create function public._vault_given(p_user uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(l.amount), 0)::bigint from public.vault_log l where l.user_id = p_user and l.kind = 'gift'
$$;
revoke execute on function public._vault_given(uuid) from public, anon, authenticated;

-- 금고에 넣는다. 같은 (user, kind, reason, ref)가 이미 있으면 아무것도 하지 않고 false.
-- 새 누계가 넘은 단계마다(낮은 단계부터) 완성 기록을 남긴다: closer는 직접 기부면 그 사람, 자동 적립이면 null,
-- names는 그 순간 기여(직접 기부 + 자동 적립)가 있는 사람 전원, 합계 내림차순(동률이면 그 합계에 먼저 닿은 사람).
create function public._vault_add(p_user uuid, p_amount bigint, p_kind text, p_reason text, p_ref text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id     bigint;
  v_total  bigint;
  v_stage  int;
  v_stages jsonb := public._economy() -> 'vault_stages';
  v_n      int := jsonb_array_length(public._economy() -> 'vault_stages');
  v_names  jsonb;
begin
  insert into public.vault_log (user_id, amount, kind, reason, ref)
  values (p_user, p_amount, p_kind, p_reason, p_ref)
  on conflict (user_id, kind, reason, ref) do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;

  select v.total, v.stage into v_total, v_stage from public.vault v where v.id for update;
  v_total := v_total + p_amount;

  while v_stage < v_n and v_total >= (v_stages -> v_stage ->> 0)::bigint loop
    v_stage := v_stage + 1;
    if v_names is null then
      select coalesce(jsonb_agg(jsonb_build_object(
               'user_id', s.user_id, 'handle', p.handle::text, 'gift', s.gift, 'auto', s.auto)
             order by s.gift + s.auto desc, s.last_id), '[]'::jsonb)
        into v_names
        from (select l.user_id,
                     coalesce(sum(l.amount) filter (where l.kind = 'gift'), 0)::bigint as gift,
                     coalesce(sum(l.amount) filter (where l.kind = 'auto'), 0)::bigint as auto,
                     max(l.id) as last_id
                from public.vault_log l
               group by l.user_id) s
        left join public.profiles p on p.id = s.user_id;
    end if;
    insert into public.vault_stages_done (stage, done_at, closer, names)
    values (v_stage, now(), case when p_kind = 'gift' then p_user end, v_names);
  end loop;

  update public.vault set total = v_total, stage = v_stage, updated_at = now() where id;
  return true;
end
$$;
revoke execute on function public._vault_add(uuid, bigint, text, text, text) from public, anon, authenticated;

-- economy.ts allowanceNow와 같다. 쓰지 않고 계산만 한다. (충전량만 _econ_rate_of로, 그 밖은 20261203065158_valley_allowance.sql과 같다)
create or replace function public._allowance_now(p_user uuid, p_now timestamptz) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare
  v_c     bigint := public._econ_rate_of(p_user);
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
    -- 충전 시각은 뒤로 가지 않는다: now()는 트랜잭션 시작 시각이라, 먼저 시작해 잠금을 늦게 잡은 지급이
    -- 나중에 시작한 지급이 쓴 시각을 덮으면 그 사이를 다음 충전이 두 번 센다
    update public.wallets set allowance = v_newal, allowance_at = greatest(coalesce(allowance_at, now()), now())
     where user_id = p_user;
    -- 지급되지 않는 몫은 마을 금고에 자동 적립 (지갑을 잠근 뒤라 잠금 순서 지갑 → 금고).
    -- 지급 0이면 아래에서 장부 없이 돌아가므로 그 전에 부른다. 같은 (reason, ref)가 다시 와도 vault_log 유일 키가 한 번만 넣는다
    if p_delta - v_got > 0 then
      perform public._vault_add(p_user, p_delta - v_got, 'auto', p_reason, p_ref);
    end if;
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

-- 배율의 분자만 _econ_rate_of로 (그 밖은 20261203122119_free_gold_option_scale.sql과 같다)
create or replace function public._free_plays_gold() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_mode public.game_modes%rowtype;
  v_amt  bigint;
begin
  select * into v_mode from public.game_modes g where g.game_id = new.game_id;
  if not found or not v_mode.free or public._is_hidden_game(new.game_id) then
    return null;
  end if;

  v_amt := least(floor(new.score * v_mode.gold_per_point), v_mode.gold_play_cap)::bigint;
  if v_mode.gold_scale_option is not null
     and coalesce(new.options ->> v_mode.gold_scale_option, v_mode.gold_scale_default) is distinct from v_mode.gold_scale_default then
    v_amt := (v_amt * v_mode.gold_scale_pct) / 100;  -- 양수 bigint 나눗셈 = 내림
  end if;
  if v_amt <= 0 then
    return null;
  end if;

  -- 지갑을 먼저 잠근 뒤 다른 판·투자액을 읽는다 (동시에 들어온 두 판이 같은 값을 보지 않게)
  perform public._wallet_lock(new.user_id);

  -- 같은 사람의 다른 판(게임 무관, 이 행 제외) 중 played_at이 (이 판 − min_play_sec)보다 늦은 것이 있으면 지급 없음
  if v_mode.min_play_sec > 0 and exists (
       select 1 from public.free_plays f
        where f.user_id = new.user_id
          and f.client_id <> new.client_id
          and f.played_at > new.played_at - make_interval(secs => v_mode.min_play_sec)) then
    return null;
  end if;

  v_amt := (v_amt * public._econ_rate_of(new.user_id)) / public._econ_rate(0);
  if v_amt > 0 then
    perform public._gold_move(new.user_id, v_amt, 'free', new.client_id::text, new.game_id);
  end if;
  return null;
end
$$;
revoke execute on function public._free_plays_gold() from public, anon, authenticated;

-- 충전량만 _econ_rate_of로 (daily_charge·allowance_max·econ_rate가 바닥을 반영). 그 밖은 20261203070107_valley_free_gold.sql과 같다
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
  v_c := public._econ_rate_of(v_uid);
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
    'econ_rate', round(v_c::numeric / v_r0, 2),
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
revoke execute on function public.my_wallet() from public, anon, authenticated;
grant  execute on function public.my_wallet() to authenticated;

-- 프로필용 진행 배율 (분자만 _econ_rate_of로). 승인된 대상이 아니면 null
create or replace function public.user_econ_rate(p_handle text) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  v_target uuid;
begin
  perform public._require_approved();
  select p.id into v_target
    from public.profiles p
   where p.handle::text = lower(btrim(p_handle)) and p.status = 'approved';
  if v_target is null then
    return null;
  end if;
  return round(public._econ_rate_of(v_target)::numeric / public._econ_rate(0), 2);
end
$$;
revoke execute on function public.user_econ_rate(text) from public, anon, authenticated;
grant  execute on function public.user_econ_rate(text) to authenticated;
