-- 밸리 경제 개편 최종 검토 고침 (설계 docs/superpowers/specs/2026-12-03-valley-economy-design.md, .superpowers/sdd/2026-12-03-valley-economy/progress.md "Final review")
--   1) 장부 reason에 reward(한 번뿐인 보상: 낚시 업적 골드 등)를 더한다. world 핸들러가 apply의 rewardGold를 이 reason으로
--      _gold_move에 넘긴다. _gold_move는 free·world만 활동 한도를 쓰므로 reward는 한도와 무관하게 전액 들어간다(R14).
--   2) 기존 지갑(allowance_at null)을 "하루치를 하루 전에 받은 것"으로 둔다(설계 §4.4). 배포 시점에 모두 하루치 C로 시작하고
--      그 뒤로는 보통처럼 3일치까지 충전된다. null로 두면 첫 지급까지 아무리 오래 쉬어도 하루치뿐이다.
--      이 마이그레이션 뒤에 생기는 지갑은 allowance_at null 그대로이고, 첫 지급이 그 시점 C로 시작한다.
--   3) _gold_move: allowance_at이 뒤로 가지 않게 한다(그 밖은 20261203065158_valley_allowance.sql과 같다).
--   4) free_plays (user_id, played_at) 색인: _free_plays_gold의 최소 한 판 시간 검사와 my_wallet의 last_free_at이 쓴다.
--   5) hall_of_fame: 기록 표에서 econ_invest(투자액, manifest records가 아님)를 뺀다(그 밖은 20261129131806_multi_rooms.sql과 같다).

alter table public.gold_ledger drop constraint gold_ledger_reason_check;
alter table public.gold_ledger add constraint gold_ledger_reason_check
  check (reason in ('migrate', 'world', 'free', 'daily_prize', 'duel_stake', 'duel_payout',
                    'duel_refund', 'contest_fee', 'contest_prize', 'contest_refund', 'admin', 'shop',
                    'multi_stake', 'multi_payout', 'multi_refund', 'farm', 'reward'));

-- 설계 §4.4: 배포 때 모두 하루치로 시작하고, 그 뒤로 보통처럼 최대 3일치까지 충전된다
update public.wallets set allowance = 0, allowance_at = now() - interval '1 day' where allowance_at is null;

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

create index if not exists free_plays_user_played_idx on public.free_plays (user_id, played_at);

create or replace function public.hall_of_fame(p_avatar_game text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_admin boolean;
begin
  perform public._require_approved();
  v_admin := public.is_admin();

  return jsonb_build_object(
    'records', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'game_id', r.game_id, 'key', r.key, 'handle', r.handle, 'value', r.value, 'detail', r.detail, 'avatar', r.avatar)
             order by r.game_id, r.key, r.rn), '[]'::jsonb)
        from (
          select g.game_id, g.key, p.handle::text as handle, g.value, g.detail, av.detail as avatar,
                 row_number() over (partition by g.game_id, g.key order by g.value desc, g.updated_at, p.handle) as rn
            from public.game_records g
            join public.profiles p on p.id = g.user_id and p.status = 'approved'
            left join public.game_records av on av.user_id = g.user_id and av.game_id = p_avatar_game and av.key = 'avatar'
           where g.key not in ('avatar', 'free_bonus', 'areas', 'econ_invest')
             and (v_admin or not public._is_hidden_game(g.game_id))
        ) r
       where r.rn <= 3
    ),
    'free', (
      with s as (
        select f.game_id, f.user_id, p.handle::text as handle,
               (count(*) filter (where f.solved))::int as wins,
               count(*)::int as plays,
               (count(*) filter (where f.solved))::numeric / count(*) as rate,
               round(max(f.score), 2) as best_score,
               avg(f.score) as avg_score
          from public.free_plays f
          join public.profiles p on p.id = f.user_id and p.status = 'approved'
         where v_admin or not public._is_hidden_game(f.game_id)
         group by f.game_id, f.user_id, p.handle
      ), ranked as (
        select 'wins' as by, s.*, row_number() over (partition by s.game_id order by s.wins desc, s.rate desc, s.handle) as rn from s
        union all
        select 'best', s.*, row_number() over (partition by s.game_id order by s.best_score desc, s.avg_score desc, s.plays desc, s.handle) from s
      )
      select coalesce(jsonb_agg(jsonb_build_object(
               'game_id', x.game_id, 'by', x.by, 'handle', x.handle, 'wins', x.wins, 'plays', x.plays,
               'best_score', x.best_score, 'avatar', av.detail)
             order by x.game_id, x.by desc, x.rn), '[]'::jsonb)
        from ranked x
        left join public.game_records av on av.user_id = x.user_id and av.game_id = p_avatar_game and av.key = 'avatar'
       where x.rn <= 3
    ),
    'duel', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'game_id', d.game_id, 'handle', d.handle, 'rating', d.rating, 'rated_games', d.rated_games, 'avatar', d.avatar)
             order by d.game_id, d.rn), '[]'::jsonb)
        from (
          select r.game_id, p.handle::text as handle, r.rating, r.rated_games, av.detail as avatar,
                 row_number() over (partition by r.game_id order by r.rating desc, r.rated_games desc, p.handle) as rn
            from public.duel_ratings r
            join public.profiles p on p.id = r.user_id and p.status = 'approved'
            left join public.game_records av on av.user_id = r.user_id and av.game_id = p_avatar_game and av.key = 'avatar'
           where r.rated_games > 0
             and (v_admin or not public._is_hidden_game(r.game_id))
        ) d
       where d.rn <= 3
    ),
    'times', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'game_id', x.game_id, 'course', x.course, 'handle', x.handle, 'ticks', x.ticks, 'avatar', x.avatar)
             order by x.game_id, x.ord, x.rn), '[]'::jsonb)
        from (
          select t.game_id, t.course, c.ord, p.handle::text as handle, t.ticks, av.detail as avatar,
                 row_number() over (partition by t.game_id, t.course order by t.ticks, t.updated_at, p.handle) as rn
            from public.time_attack t
            join lateral public._time_attack_courses(t.game_id) c on c.course = t.course and c.course_rev = t.course_rev
            join public.profiles p on p.id = t.user_id and p.status = 'approved'
            left join public.game_records av on av.user_id = t.user_id and av.game_id = p_avatar_game and av.key = 'avatar'
           where v_admin or not public._is_hidden_game(t.game_id)
        ) x
       where x.rn <= 3
    )
  );
end
$$;
