-- 멀티 방·타임어택 (레이싱 멀티플레이어 설계 docs/superpowers/specs/2026-11-29-racer-multiplayer-design.md §2.1·§2.4)
--
-- 원칙
--   * 방(multi_rooms)·멤버(multi_members)·판(multi_rounds)의 쓰기는 Edge Function `multi`(소유자 연결)만 한다.
--     클라이언트는 RLS로 읽기만: 방 멤버는 자기 방 전부, 승인 사용자는 공개 방과 그 멤버.
--   * 판돈 맡기기: multi 함수가 start에서 방 행을 잡은 트랜잭션 안에서 _gold_move(…, −stake, 'multi_stake', 판 id, 게임 id).
--   * 지급·환불은 트리거 _multi_settle_stakes 한 곳. 판 status가 active → finished/void로 바뀔 때 장부 multi_stake 줄
--     (실제로 빠진 돈)을 보고 _multi_payouts로 나눈다. 완주 0명·무효·받을 사람 계정이 없으면 맡긴 사람마다 환불.
--   * 잠금 순서: 판 행(트리거가 그 update 안에서 돈다) → 지갑 user_id 오름차순.
--   * 판돈은 사람 사이 돈이라 사이트 하루 상한과 무관하다(_gold_move는 world·free만 상한을 건다).
--   * 타임어택: 사람·게임·코스·코스 번호(rev)마다 최단 기록 하나. 기록은 브라우저가 보고하므로 코스별 하한
--     (자동 주행 기록의 절반)보다 짧으면 거부한다(설계 §2.4 부정 방지 한계).

alter table public.gold_ledger drop constraint gold_ledger_reason_check;
alter table public.gold_ledger add constraint gold_ledger_reason_check
  check (reason in ('migrate', 'world', 'free', 'daily_prize', 'duel_stake', 'duel_payout',
                    'duel_refund', 'contest_fee', 'contest_prize', 'contest_refund', 'admin', 'shop',
                    'multi_stake', 'multi_payout', 'multi_refund'));

-- ------------------------------------------------------------------ 테이블
create table public.multi_rooms (
  id          uuid primary key default gen_random_uuid(),
  game_id     text not null references public.game_modes(game_id) on delete cascade,
  code        text not null unique check (code ~ '^[A-Z0-9]{10}$'),
  host        uuid references public.profiles(id) on delete set null,
  visibility  text not null default 'invite' check (visibility in ('public', 'invite')),
  options     jsonb not null default '{}'::jsonb,
  stake       int not null default 0 check (stake between 0 and 41000),
  status      text not null default 'lobby' check (status in ('lobby', 'racing', 'closed')),
  round_no    int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index multi_rooms_open on public.multi_rooms (status, visibility) where status <> 'closed';

-- 한 사람은 한 방에만 있다(다른 방에 들어가면 함수가 옛 방에서 뺀다)
create table public.multi_members (
  room_id    uuid not null references public.multi_rooms(id) on delete cascade,
  user_id    uuid not null unique references public.profiles(id) on delete cascade,
  seat_order int not null,
  ready      boolean not null default false,
  joined_at  timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.multi_rounds (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.multi_rooms(id) on delete cascade,
  round_no      int not null,
  game_id       text not null,
  logic_version int not null,
  options       jsonb not null default '{}'::jsonb,
  stake         int not null default 0 check (stake between 0 and 41000),
  -- 출발한 사람(좌석 = 배열 순서)
  players       uuid[] not null check (cardinality(players) between 2 and 6),
  start_at      timestamptz not null,
  deadline      timestamptz not null,
  status        text not null default 'active' check (status in ('active', 'finished', 'void')),
  -- 로직 상태(보고들)
  state         jsonb not null default '{}'::jsonb,
  -- 좌석별 완주 틱(미완주 null), 끝날 때 채운다
  ticks         int[],
  created_at    timestamptz not null default now(),
  finished_at   timestamptz,
  unique (room_id, round_no)
);
create index multi_rounds_active on public.multi_rounds (deadline) where status = 'active';

-- ------------------------------------------------------------------ 읽기 권한(RLS)
create function public._multi_member_of(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.multi_members m where m.room_id = p_room and m.user_id = auth.uid())
$$;
create function public._multi_room_public(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.multi_rooms r where r.id = p_room and r.visibility = 'public' and r.status <> 'closed'
                   and (public.is_admin() or not public._is_hidden_game(r.game_id)))
$$;
revoke execute on function public._multi_member_of(uuid) from public, anon;
revoke execute on function public._multi_room_public(uuid) from public, anon;
grant execute on function public._multi_member_of(uuid) to authenticated;
grant execute on function public._multi_room_public(uuid) to authenticated;

alter table public.multi_rooms   enable row level security;
alter table public.multi_members enable row level security;
alter table public.multi_rounds  enable row level security;

create policy multi_rooms_read on public.multi_rooms for select to authenticated
  using (public.is_approved() and (public._multi_member_of(id) or public._multi_room_public(id)));
create policy multi_members_read on public.multi_members for select to authenticated
  using (public.is_approved() and (public._multi_member_of(room_id) or public._multi_room_public(room_id)));
create policy multi_rounds_read on public.multi_rounds for select to authenticated
  using (public.is_approved() and (public._multi_member_of(room_id) or auth.uid() = any (players)));

revoke all on table public.multi_rooms, public.multi_members, public.multi_rounds from anon, authenticated;
grant select on table public.multi_rooms, public.multi_members, public.multi_rounds to authenticated;

-- ------------------------------------------------------------------ 분배
-- 총액 p_total을 출발 p_n명의 좌석별 기록 p_ticks(짧을수록 위, null 미완주)로 나눈 좌석별 금액. 완주자가 없으면 null(환불).
-- n ≤ 2: 1등 독식. n ≥ 3: 1·2·3등 60/30/10. 비는 등수 몫은 1등 묶음. 동률 묶음은 차지한 등수 몫의 합을 균등히,
-- 나누고 남은 원은 1등 묶음의 앞 좌석부터 1씩.
create function public._multi_payouts(p_total bigint, p_n int, p_ticks int[]) returns bigint[]
language plpgsql immutable set search_path = public as $$
declare
  v_shares  int[] := case when p_n <= 2 then array[100] else array[60, 30, 10] end;
  v_out     bigint[] := array_fill(0::bigint, array[cardinality(p_ticks)]);
  v_first   int[];      -- 1등 묶음 좌석(1부터)
  v_pos     int := 1;   -- 다음 등수(1부터)
  v_given   bigint := 0;
  v_pct     int;
  v_amt     bigint;
  g         record;
  s         int;
  k         int;
begin
  if not exists (select 1 from unnest(p_ticks) t where t is not null) then
    return null;
  end if;
  for g in
    select t.v, array_agg(t.i order by t.i) as seats
      from unnest(p_ticks) with ordinality as t(v, i)
     where t.v is not null
     group by t.v
     order by t.v
  loop
    if v_first is null then v_first := g.seats; end if;
    v_pct := 0;
    for k in v_pos .. v_pos + cardinality(g.seats) - 1 loop
      if k <= cardinality(v_shares) then v_pct := v_pct + v_shares[k]; end if;
    end loop;
    v_amt := (p_total * v_pct / 100) / cardinality(g.seats);
    foreach s in array g.seats loop
      v_out[s] := v_amt;
      v_given := v_given + v_amt;
    end loop;
    v_pos := v_pos + cardinality(g.seats);
  end loop;
  -- 비는 등수 몫과 나머지: 1등 묶음에 균등, 남는 원은 앞 좌석부터
  v_amt := (p_total - v_given) / cardinality(v_first);
  foreach s in array v_first loop
    v_out[s] := v_out[s] + v_amt;
    v_given := v_given + v_amt;
  end loop;
  k := 1;
  while v_given < p_total loop
    v_out[v_first[k]] := v_out[v_first[k]] + 1;
    v_given := v_given + 1;
    k := k % cardinality(v_first) + 1;
  end loop;
  return v_out;
end
$$;

-- ------------------------------------------------------------------ 지급·환불 (한 곳)
create function public._multi_settle_stakes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ref   text := new.id::text;
  v_total bigint;
  v_pay   bigint[];
  r       record;
begin
  select coalesce(sum(-l.delta), 0)::bigint into v_total
    from public.gold_ledger l where l.reason = 'multi_stake' and l.ref = v_ref;
  if v_total <= 0 then
    return null;
  end if;

  if new.status = 'finished' and new.ticks is not null and cardinality(new.ticks) = cardinality(new.players) then
    v_pay := public._multi_payouts(v_total, cardinality(new.players), new.ticks);
  end if;
  -- 받을 사람 계정이 지워졌으면 환불(판 종료를 막지 않게)
  if v_pay is not null and exists (
       select 1 from unnest(new.players, v_pay) as t(uid, amt)
        where t.amt > 0 and not exists (select 1 from public.profiles p where p.id = t.uid)) then
    v_pay := null;
  end if;

  if v_pay is not null then
    for r in
      select t.uid, t.amt from unnest(new.players, v_pay) as t(uid, amt) where t.amt > 0 order by t.uid
    loop
      perform public._gold_move(r.uid, r.amt, 'multi_payout', v_ref, new.game_id);
    end loop;
  else
    for r in
      select l.user_id, -l.delta as amount from public.gold_ledger l
       where l.reason = 'multi_stake' and l.ref = v_ref order by l.user_id
    loop
      perform public._gold_move(r.user_id, r.amount, 'multi_refund', v_ref, new.game_id);
    end loop;
  end if;
  return null;
end
$$;

create trigger multi_rounds_settle_stakes
  after update of status on public.multi_rounds
  for each row
  when (old.status = 'active' and new.status in ('finished', 'void'))
  execute function public._multi_settle_stakes();

revoke execute on function public._multi_payouts(bigint, int, int[]) from public, anon, authenticated;
revoke execute on function public._multi_settle_stakes() from public, anon, authenticated;

-- ------------------------------------------------------------------ 타임어택
create table public.time_attack (
  user_id       uuid not null references public.profiles(id) on delete cascade,
  game_id       text not null references public.game_modes(game_id) on delete cascade,
  course        text not null,
  course_rev    int not null,
  ticks         int not null check (ticks > 0),
  logic_version int not null,
  updated_at    timestamptz not null default now(),
  primary key (user_id, game_id, course, course_rev)
);
alter table public.time_attack enable row level security;
revoke all on table public.time_attack from anon, authenticated;
-- 읽기·쓰기 모두 RPC로만

-- 기록을 받는 코스(지금 번호)와 하한(틱 = 1/60초). 코스 모양을 바꾸면(COURSE_REV) 새 마이그레이션에서 이 함수를 바꾼다.
-- 하한 = 자동 주행 기록(course/drive.test.ts, 2026-11-29)의 절반.
create function public._time_attack_courses(p_game text)
returns table (ord int, course text, course_rev int, floor_ticks int)
language sql immutable set search_path = public as $$
  select * from (values
    (1, 'neon-1', 1, 4290), (2, 'neon-street', 1, 3726), (3, 'coast', 1, 3675), (4, 'canyon', 1, 3615), (5, 'touge', 1, 4182)
  ) as v(ord, course, course_rev, floor_ticks)
  where p_game = 'duel-racer'
$$;
revoke execute on function public._time_attack_courses(text) from public, anon, authenticated;

create function public.submit_time(p_game text, p_course text, p_course_rev int, p_ticks int, p_version int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_floor int;
  v_best  int;
  v_old   int;
begin
  perform public._require_approved();
  if public._is_hidden_game(p_game) and not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'invalid_game';
  end if;
  select c.floor_ticks into v_floor from public._time_attack_courses(p_game) c
   where c.course = p_course and c.course_rev = p_course_rev;
  if v_floor is null then
    raise exception using errcode = 'P0001', message = 'invalid_course';
  end if;
  if p_ticks is null or p_ticks < v_floor then
    raise exception using errcode = 'P0001', message = 'too_fast';
  end if;
  select t.ticks into v_old from public.time_attack t
   where t.user_id = v_uid and t.game_id = p_game and t.course = p_course and t.course_rev = p_course_rev;
  insert into public.time_attack (user_id, game_id, course, course_rev, ticks, logic_version)
  values (v_uid, p_game, p_course, p_course_rev, p_ticks, p_version)
  on conflict (user_id, game_id, course, course_rev) do update
    set ticks = excluded.ticks, logic_version = excluded.logic_version, updated_at = now()
    where excluded.ticks < public.time_attack.ticks
  returning ticks into v_best;
  if v_best is null then v_best := v_old; end if;
  return jsonb_build_object('best', v_best, 'improved', v_old is null or p_ticks < v_old);
end
$$;

-- 코스별(지금 번호) 상위 3과 내 기록
create function public.time_attack_board(p_game text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  perform public._require_approved();
  if public._is_hidden_game(p_game) and not public.is_admin() then
    return jsonb_build_object('courses', '[]'::jsonb);
  end if;
  return jsonb_build_object('courses', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'course', c.course, 'rev', c.course_rev,
             'top', (select coalesce(jsonb_agg(jsonb_build_object('handle', x.handle, 'ticks', x.ticks) order by x.rn), '[]'::jsonb)
                       from (select p.handle::text as handle, t.ticks,
                                    row_number() over (order by t.ticks, t.updated_at, p.handle) as rn
                               from public.time_attack t
                               join public.profiles p on p.id = t.user_id and p.status = 'approved'
                              where t.game_id = p_game and t.course = c.course and t.course_rev = c.course_rev) x
                      where x.rn <= 3),
             'mine', (select t.ticks from public.time_attack t
                       where t.user_id = v_uid and t.game_id = p_game and t.course = c.course and t.course_rev = c.course_rev))
           order by c.ord), '[]'::jsonb)
      from public._time_attack_courses(p_game) c));
end
$$;

revoke execute on function public.submit_time(text, text, int, int, int) from public, anon, authenticated;
revoke execute on function public.time_attack_board(text) from public, anon, authenticated;
grant execute on function public.submit_time(text, text, int, int, int) to authenticated;
grant execute on function public.time_attack_board(text) to authenticated;

-- ------------------------------------------------------------------ 명예의 전당: times 묶음 추가
-- times: 타임어택 코스(지금 번호)마다 최단 상위 3 { game_id, course, handle, ticks, avatar }. 그 밖은 20261125111129와 같다.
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
           where g.key not in ('avatar', 'free_bonus', 'areas')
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

-- ------------------------------------------------------------------ 1대1 레이싱 대국 정리
-- 레이싱은 대전에서 멀티로 옮겼다(등록부 duels에서 빠짐). 남은 대기·진행 대국은 무효로 끝낸다(_duel_settle_stakes가 판돈 환불).
update public.duel_matches set status = 'void', end_reason = 'void', ended_at = now()
 where game_id = 'duel-racer' and status in ('waiting', 'active');
