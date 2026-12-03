-- 자유 플레이 지급·my_wallet (밸리 경제 개편 Task 3, 설계 docs/superpowers/specs/2026-12-03-valley-economy-design.md §4.3·§7·§8.1)
--   * 도전과제 보너스(_free_bonus_pct·user_free_bonus)와 게임별 하루 상한(gold_daily_cap 검사)은 없앤다.
--     gold_daily_cap 열 자체는 남기지만 지급에는 쓰지 않는다(registry.test.ts가 값을 비교하므로 열·manifest는 그대로).
--   * game_modes.min_play_sec: 같은 사람의 직전 free_plays(게임 무관, 이 행 제외)와의 간격이 이보다 짧으면 지급 없음(행은 남는다).
--   * 판당 금액 = least(floor(score × gold_per_point), gold_play_cap) × R(투자액) / R(0) (내림), 그다음 _gold_move('free')가 활동 한도를 적용한다.
--   * my_wallet: allowance·allowance_max·daily_charge·econ_invest·econ_rate·last_free_at 추가. free_bonus_pct는 옛 화면 호환으로 0.
--   * user_free_bonus(handle) → user_econ_rate(handle) (numeric, round(C / R(0), 2)).

alter table public.game_modes add column min_play_sec integer not null default 0 check (min_play_sec >= 0);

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
  if v_amt <= 0 then
    return null;
  end if;

  -- 지갑을 먼저 잠근 뒤 다른 판·투자액을 읽는다 (동시에 들어온 두 판이 같은 값을 보지 않게)
  perform public._wallet_lock(new.user_id);

  -- 같은 사람의 다른 판(게임 무관, 이 행 제외) 중 played_at이 (이 판 − min_play_sec)보다 늦은 것이 있으면 지급 없음.
  -- played_at은 트랜잭션 시작 시각이라 잠금 순서와 다를 수 있으므로 위쪽 경계를 두지 않는다:
  -- 더 늦은 시각의 판도 막으므로 동시 요청 중 잠금을 나중에 잡은 쪽이 거절된다. 다른 판이 없으면 지급
  if v_mode.min_play_sec > 0 and exists (
       select 1 from public.free_plays f
        where f.user_id = new.user_id
          and f.client_id <> new.client_id
          and f.played_at > new.played_at - make_interval(secs => v_mode.min_play_sec)) then
    return null;
  end if;

  v_amt := (v_amt * public._econ_rate(public._econ_invest(new.user_id))) / public._econ_rate(0);  -- 양수 bigint 나눗셈 = 내림
  if v_amt > 0 then
    perform public._gold_move(new.user_id, v_amt, 'free', new.client_id::text, new.game_id);
  end if;
  return null;
end
$$;
revoke execute on function public._free_plays_gold() from public, anon, authenticated;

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
  v_c := public._econ_rate(v_invest);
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

drop function public.user_free_bonus(text);
drop function public._free_bonus_pct(uuid);

-- 프로필용 진행 배율. 승인된 대상이 아니면 null (user_wallet과 같은 handle 규칙)
create function public.user_econ_rate(p_handle text) returns numeric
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
  return round(public._econ_rate(public._econ_invest(v_target))::numeric / public._econ_rate(0), 2);
end
$$;
revoke execute on function public.user_econ_rate(text) from public, anon, authenticated;
grant  execute on function public.user_econ_rate(text) to authenticated;
